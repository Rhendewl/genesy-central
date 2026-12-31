-- Quem está com o acesso pausado não entra na plataforma, mas continua na vez da roleta e recebe os
-- lembretes de lead. Desativado segue fora de tudo. Troca só a condição de "ativo" em três funções.
DO $$
DECLARE
  troca record;
  atual text;
BEGIN
  FOR troca IN SELECT * FROM (VALUES
    ('crm_distribute_form_lead',  'AND u.is_active AND u.auth_user_id', 'AND (u.is_active OR u.pausado_em IS NOT NULL) AND u.auth_user_id'),
    ('crm_save_roulette_queue',   'AND u.is_active AND u.auth_user_id', 'AND (u.is_active OR u.pausado_em IS NOT NULL) AND u.auth_user_id'),
    ('deliver_due_crm_reminders', 'p.owner_id=r.owner_id and p.is_active', 'p.owner_id=r.owner_id and (p.is_active or p.pausado_em is not null)')
  ) AS t(funcao, de, para) LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT atual
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = troca.funcao;
    IF position(troca.para IN atual) > 0 THEN CONTINUE; END IF;
    IF position(troca.de IN atual) = 0 THEN RAISE EXCEPTION 'Trecho esperado não encontrado em %', troca.funcao; END IF;
    EXECUTE replace(atual, troca.de, troca.para);
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
