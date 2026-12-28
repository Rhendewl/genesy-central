-- Central do WhatsApp: agendas do Google ligadas ao atendimento por IA.
-- Conexões próprias (independentes do módulo de calendário), para a IA ver os
-- horários livres e marcar a reunião na agenda de quem vai atender.

CREATE TABLE IF NOT EXISTS public.wa_agendas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome             text NOT NULL DEFAULT '',
  google_email     text NOT NULL,
  access_token     text NOT NULL,
  refresh_token    text NOT NULL,
  token_expires_at timestamptz,
  -- A IA marca reuniões nesta agenda.
  recebe_reunioes  boolean NOT NULL DEFAULT true,
  -- Conexão recusada pelo Google (acesso revogado): precisa reconectar.
  erro             text,
  criado_por       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, google_email)
);

CREATE TABLE IF NOT EXISTS public.wa_agenda_config (
  owner_id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ativa               boolean NOT NULL DEFAULT false,
  reuniao_minutos     integer NOT NULL DEFAULT 60 CHECK (reuniao_minutos BETWEEN 15 AND 240),
  antecedencia_horas  integer NOT NULL DEFAULT 24 CHECK (antecedencia_horas BETWEEN 0 AND 336),
  -- Por dia da semana (0 = domingo): [hora de início, hora de fim] ou null.
  horarios            jsonb NOT NULL DEFAULT '{"1":[9,19],"2":[9,19],"3":[9,19],"4":[9,19],"5":[9,19],"6":[9,13]}'::jsonb,
  titulo              text NOT NULL DEFAULT 'Reunião Genesy',
  endereco_presencial text NOT NULL DEFAULT '',
  stage_reuniao_id    uuid,
  -- Link para outra pessoa (o closer) conectar a agenda dela sem entrar na plataforma.
  convite_token       text,
  convite_expira_em   timestamptz,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wa_reunioes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contato_id       uuid REFERENCES public.wa_contatos(id) ON DELETE SET NULL,
  lead_id          uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  agenda_id        uuid REFERENCES public.wa_agendas(id) ON DELETE SET NULL,
  inicio           timestamptz NOT NULL,
  fim              timestamptz NOT NULL,
  formato          text NOT NULL DEFAULT 'meet' CHECK (formato IN ('meet', 'presencial')),
  google_event_id  text,
  google_event_url text,
  meet_url         text,
  status           text NOT NULL DEFAULT 'marcada' CHECK (status IN ('marcada', 'cancelada')),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_reunioes_owner_idx ON public.wa_reunioes (owner_id, inicio);

ALTER TABLE public.wa_agendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_agenda_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_reunioes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_agendas, public.wa_agenda_config, public.wa_reunioes FROM anon, authenticated;
GRANT ALL ON public.wa_agendas, public.wa_agenda_config, public.wa_reunioes TO service_role;

NOTIFY pgrst, 'reload schema';
