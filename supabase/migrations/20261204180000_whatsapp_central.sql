-- =============================================================================
-- Central do WhatsApp (painel em /whatsapp)
--
-- Fase 1: tudo funciona em MODO SIMULAÇÃO. Nada é enviado de verdade; a fila
-- marca as mensagens como "simulada". A conexão com a API oficial entra depois,
-- trocando o provedor em wa_config (modo = 'ativo').
--
-- • wa_config: regras da conta (modo, horário de envio, ritmo, limite por contato).
-- • wa_contatos: uma pessoa por número, com consentimento, pedido de parar e a
--   janela de 24h (last_inbound_at).
-- • wa_modelos: mensagens que precisam de aprovação da Meta para sair fora da janela.
-- • wa_disparos: envio em massa para um público filtrado do CRM.
-- • wa_automacoes / wa_execucoes: sequência disparada por um gatilho e o andamento
--   de cada pessoa dentro dela.
-- • wa_mensagens: a fila única de envio e o histórico das conversas.
--
-- Acesso só pelas rotas do app com a service role: RLS ligado e nenhuma policy.
-- A nutrição atual do Guia do Impulsionar (whatsapp_lead_sequences, AstraCalls)
-- não é alterada por esta migration.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.wa_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.wa_config (
  owner_id             uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  modo                 text NOT NULL DEFAULT 'simulacao' CHECK (modo IN ('simulacao', 'ativo')),
  provedor             text,
  numero               text,
  remetente            text NOT NULL DEFAULT '',
  hora_inicio          integer NOT NULL DEFAULT 9 CHECK (hora_inicio BETWEEN 0 AND 23),
  hora_fim             integer NOT NULL DEFAULT 19 CHECK (hora_fim BETWEEN 1 AND 24),
  envia_domingo        boolean NOT NULL DEFAULT true,
  max_por_minuto       integer NOT NULL DEFAULT 20 CHECK (max_por_minuto BETWEEN 1 AND 600),
  limite_contato_dia   integer NOT NULL DEFAULT 3 CHECK (limite_contato_dia BETWEEN 1 AND 50),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_fim > hora_inicio)
);
DROP TRIGGER IF EXISTS wa_config_updated_at ON public.wa_config;
CREATE TRIGGER wa_config_updated_at BEFORE UPDATE ON public.wa_config
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

CREATE TABLE IF NOT EXISTS public.wa_contatos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone             text NOT NULL,
  match_key         text NOT NULL,
  nome              text NOT NULL DEFAULT '',
  lead_id           uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  opt_in_at         timestamptz,
  opt_in_origem     text,
  opt_out_at        timestamptz,
  opt_out_motivo    text,
  last_inbound_at   timestamptz,
  last_outbound_at  timestamptz,
  assumido_por      uuid,
  assumido_em       timestamptz,
  nao_lidas         integer NOT NULL DEFAULT 0,
  ultima_previa     text,
  ultima_em         timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, match_key)
);
CREATE INDEX IF NOT EXISTS wa_contatos_conversas_idx ON public.wa_contatos (owner_id, ultima_em DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS wa_contatos_lead_idx ON public.wa_contatos (lead_id);
DROP TRIGGER IF EXISTS wa_contatos_updated_at ON public.wa_contatos;
CREATE TRIGGER wa_contatos_updated_at BEFORE UPDATE ON public.wa_contatos
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

CREATE TABLE IF NOT EXISTS public.wa_modelos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome            text NOT NULL DEFAULT '',
  categoria       text NOT NULL DEFAULT 'marketing' CHECK (categoria IN ('marketing', 'utilidade')),
  idioma          text NOT NULL DEFAULT 'pt_BR',
  corpo           text NOT NULL DEFAULT '',
  midia_tipo      text CHECK (midia_tipo IN ('imagem', 'video', 'documento')),
  midia_url       text,
  midia_nome      text,
  status          text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'em_analise', 'aprovado', 'recusado')),
  motivo_recusa   text,
  provedor_id     text,
  origem          text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'disparo', 'automacao')),
  resposta_rapida boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_modelos_owner_idx ON public.wa_modelos (owner_id, updated_at DESC);
DROP TRIGGER IF EXISTS wa_modelos_updated_at ON public.wa_modelos;
CREATE TRIGGER wa_modelos_updated_at BEFORE UPDATE ON public.wa_modelos
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

CREATE TABLE IF NOT EXISTS public.wa_disparos (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome             text NOT NULL DEFAULT '',
  filtros          jsonb NOT NULL DEFAULT '{}'::jsonb,
  modelo_id        uuid REFERENCES public.wa_modelos(id) ON DELETE SET NULL,
  corpo            text NOT NULL DEFAULT '',
  midia_tipo       text CHECK (midia_tipo IN ('imagem', 'video', 'documento')),
  midia_url        text,
  midia_nome       text,
  status           text NOT NULL DEFAULT 'rascunho'
                   CHECK (status IN ('rascunho', 'agendado', 'enviando', 'concluido', 'pausado', 'cancelado')),
  agendado_para    timestamptz,
  ritmo_por_minuto integer NOT NULL DEFAULT 20 CHECK (ritmo_por_minuto BETWEEN 1 AND 600),
  total            integer NOT NULL DEFAULT 0,
  criado_por       uuid,
  iniciado_em      timestamptz,
  concluido_em     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_disparos_owner_idx ON public.wa_disparos (owner_id, created_at DESC);
DROP TRIGGER IF EXISTS wa_disparos_updated_at ON public.wa_disparos;
CREATE TRIGGER wa_disparos_updated_at BEFORE UPDATE ON public.wa_disparos
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

CREATE TABLE IF NOT EXISTS public.wa_automacoes (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome               text NOT NULL DEFAULT '',
  status             text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'ativa', 'pausada')),
  gatilho_tipo       text NOT NULL
                     CHECK (gatilho_tipo IN ('lead_novo', 'entrou_etapa', 'tag_adicionada', 'mensagem_recebida', 'sem_resposta', 'fora_horario')),
  gatilho_config     jsonb NOT NULL DEFAULT '{}'::jsonb,
  passos             jsonb NOT NULL DEFAULT '[]'::jsonb,
  parar_ao_responder boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_automacoes_ativas_idx ON public.wa_automacoes (owner_id, gatilho_tipo) WHERE status = 'ativa';
DROP TRIGGER IF EXISTS wa_automacoes_updated_at ON public.wa_automacoes;
CREATE TRIGGER wa_automacoes_updated_at BEFORE UPDATE ON public.wa_automacoes
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

-- Uma pessoa entra uma vez só em cada automação.
CREATE TABLE IF NOT EXISTS public.wa_execucoes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL,
  automacao_id  uuid NOT NULL REFERENCES public.wa_automacoes(id) ON DELETE CASCADE,
  contato_id    uuid NOT NULL REFERENCES public.wa_contatos(id) ON DELETE CASCADE,
  lead_id       uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  status        text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'concluida', 'respondeu', 'parada', 'falhou')),
  passo         integer NOT NULL DEFAULT 0,
  passos        jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (automacao_id, contato_id)
);
CREATE INDEX IF NOT EXISTS wa_execucoes_contato_idx ON public.wa_execucoes (contato_id) WHERE status = 'ativa';
DROP TRIGGER IF EXISTS wa_execucoes_updated_at ON public.wa_execucoes;
CREATE TRIGGER wa_execucoes_updated_at BEFORE UPDATE ON public.wa_execucoes
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();

CREATE TABLE IF NOT EXISTS public.wa_mensagens (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL,
  contato_id       uuid NOT NULL REFERENCES public.wa_contatos(id) ON DELETE CASCADE,
  lead_id          uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  direcao          text NOT NULL CHECK (direcao IN ('saida', 'entrada')),
  origem           text NOT NULL CHECK (origem IN ('disparo', 'automacao', 'manual', 'lead')),
  disparo_id       uuid REFERENCES public.wa_disparos(id) ON DELETE SET NULL,
  automacao_id     uuid REFERENCES public.wa_automacoes(id) ON DELETE SET NULL,
  execucao_id      uuid REFERENCES public.wa_execucoes(id) ON DELETE SET NULL,
  passo            integer,
  modelo_id        uuid REFERENCES public.wa_modelos(id) ON DELETE SET NULL,
  corpo            text NOT NULL DEFAULT '',
  midia_tipo       text CHECK (midia_tipo IN ('imagem', 'video', 'documento')),
  midia_url        text,
  midia_nome       text,
  status           text NOT NULL DEFAULT 'fila'
                   CHECK (status IN ('fila', 'processando', 'aguardando_aprovacao', 'simulada', 'enviada', 'entregue', 'lida', 'recebida', 'falhou', 'pulada', 'cancelada')),
  motivo           text,
  agendada_para    timestamptz NOT NULL DEFAULT now(),
  processando_ate  timestamptz,
  enviada_em       timestamptz,
  entregue_em      timestamptz,
  lida_em          timestamptz,
  provedor_msg_id  text,
  tentativas       integer NOT NULL DEFAULT 0,
  criado_por       uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (execucao_id, passo),
  UNIQUE (disparo_id, contato_id)
);
CREATE INDEX IF NOT EXISTS wa_mensagens_fila_idx ON public.wa_mensagens (agendada_para) WHERE status IN ('fila', 'aguardando_aprovacao');
CREATE INDEX IF NOT EXISTS wa_mensagens_conversa_idx ON public.wa_mensagens (contato_id, created_at);
CREATE INDEX IF NOT EXISTS wa_mensagens_owner_idx ON public.wa_mensagens (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wa_mensagens_disparo_idx ON public.wa_mensagens (disparo_id);
CREATE INDEX IF NOT EXISTS wa_mensagens_automacao_idx ON public.wa_mensagens (automacao_id);

ALTER TABLE public.wa_config     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_contatos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_modelos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_disparos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_automacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_execucoes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_mensagens  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_config, public.wa_contatos, public.wa_modelos, public.wa_disparos,
  public.wa_automacoes, public.wa_execucoes, public.wa_mensagens FROM anon, authenticated;
GRANT ALL ON public.wa_config, public.wa_contatos, public.wa_modelos, public.wa_disparos,
  public.wa_automacoes, public.wa_execucoes, public.wa_mensagens TO service_role;

-- Fotos e arquivos anexados às mensagens.
INSERT INTO storage.buckets (id, name, public)
VALUES ('wa-midia', 'wa-midia', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Fila de envio, a cada minuto. Reaproveita o comando do job
-- 'crm-lead-reminders-tick' (mesmo domínio e mesmo X-Cron-Secret).
DO $$
DECLARE
  base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; a fila da Central do WhatsApp não foi agendada.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('whatsapp-central-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule(
    'whatsapp-central-tick',
    '* * * * *',
    replace(base_command, '/api/cron/crm-reminders', '/api/cron/whatsapp-central')
  );
END $$;

NOTIFY pgrst, 'reload schema';
