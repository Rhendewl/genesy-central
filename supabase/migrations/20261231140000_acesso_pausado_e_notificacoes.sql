-- Pausar o acesso com um aviso na tela da pessoa e escolher, por usuário, quais notificações ela recebe.
-- Pausado = is_active false + pausado_em preenchido. O login continua valendo só para a pessoa ver o aviso,
-- então o banco também precisa negar os dados a quem está inativo.
BEGIN;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS pausado_em        timestamptz,
  ADD COLUMN IF NOT EXISTS pausa_motivo      text,
  ADD COLUMN IF NOT EXISTS pausa_titulo      text,
  ADD COLUMN IF NOT EXISTS pausa_mensagem    text,
  ADD COLUMN IF NOT EXISTS avisos_ativos     boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avisos_desligados text[]  NOT NULL DEFAULT '{}';

-- Quem tem perfil mas está inativo não pertence a conta nenhuma. Sem perfil (aluno, por exemplo) segue igual.
CREATE OR REPLACE FUNCTION public.effective_owner_id()
RETURNS UUID LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.user_profiles WHERE auth_user_id = auth.uid())
      THEN (SELECT owner_id FROM public.user_profiles WHERE auth_user_id = auth.uid() AND is_active LIMIT 1)
    ELSE auth.uid()
  END;
$$;

-- Com login, responde sempre true ou false (NULL passaria por "IF NOT"). Sem login (servidor), segue NULL como antes.
CREATE OR REPLACE FUNCTION public.current_member_has_full_crm_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE coalesce(
    auth.uid() = public.effective_owner_id()
    OR EXISTS (
      SELECT 1
      FROM public.user_profiles me
      WHERE me.auth_user_id = auth.uid()
        AND me.is_active
        AND (
          me.role = 'admin'
          OR lower(translate(coalesce(me.job_title, ''), 'óôõöòÓÔÕÖÒ', 'oooooOOOOO')) = 'socio'
        )
    ), false) END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NOT public.current_member_has_full_crm_access() THEN
    NEW.role              := OLD.role;
    NEW.permissions       := OLD.permissions;
    NEW.is_active         := OLD.is_active;
    NEW.owner_id          := OLD.owner_id;
    NEW.crm_pipeline_id   := OLD.crm_pipeline_id;
    NEW.pausado_em        := OLD.pausado_em;
    NEW.pausa_motivo      := OLD.pausa_motivo;
    NEW.pausa_titulo      := OLD.pausa_titulo;
    NEW.pausa_mensagem    := OLD.pausa_mensagem;
    NEW.avisos_ativos     := OLD.avisos_ativos;
    NEW.avisos_desligados := OLD.avisos_desligados;
  END IF;
  RETURN NEW;
END;
$$;

-- Lembretes do CRM: só entram na central de quem não desligou esse tipo de aviso.
CREATE OR REPLACE FUNCTION public.deliver_due_crm_reminders() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
declare r public.crm_lead_reminders%rowtype; delivered integer:=0;
begin
 for r in select * from public.crm_lead_reminders where status='scheduled' and notified_at is null and notify_at<=now()
   order by notify_at limit 100 for update skip locked
 loop
   if exists(select 1 from public.user_profiles p where p.id=r.recipient_profile_id and p.auth_user_id=r.creator_auth_id and p.owner_id=r.owner_id and p.is_active
     and p.avisos_ativos and not ('crm_lembretes' = any(p.avisos_desligados))) then
     insert into public.workflow_notifications(user_id,recipient_user_id,lead_id,title,body,source,action_url,event_id)
       values(r.owner_id,r.recipient_profile_id,r.lead_id,'Lembrete: '||r.title,
         'Horário: '||to_char(r.start_at at time zone r.timezone,'DD/MM/YYYY HH24:MI')||' ('||r.timezone||'). Abra o lead para continuar.',
         'crm_lead_reminder','/crm?lead='||r.lead_id::text,'crm-reminder:'||r.id::text)
       on conflict(event_id,recipient_user_id) where event_id is not null do nothing;
     delivered:=delivered+1;
   end if;
   update public.crm_lead_reminders set notified_at=now() where id=r.id;
 end loop;
 return delivered;
end $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
