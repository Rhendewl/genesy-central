-- =============================================================================
-- Central do WhatsApp › Grupo (aba "Grupo" em /whatsapp)
--
-- Agenda de postagens para UM grupo de WhatsApp (ex.: "Do Lead à Venda"),
-- enviadas pelo AstraCalls (mesmo número e variáveis da nutrição antiga:
-- ASTRACALLS_URL, ASTRACALLS_API_KEY, ASTRACALLS_SESSION_ID). A API oficial da
-- Meta não serve aqui: grupos dela têm no máximo 8 participantes.
--
-- • wa_grupo_config: qual grupo, se o envio está ligado, sala aberta (o grupo
--   fica liberado para todos num dia/horário da semana) e boas-vindas em lote.
-- • wa_grupo_posts: cada postagem (texto, imagem, enquete ou evento) com data e
--   hora. A fila roda no cron da Central (whatsapp-central-tick, a cada minuto).
--
-- Acesso só pelas rotas do app com a service role: RLS ligado e nenhuma policy.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wa_grupo_config (
  owner_id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  grupo_jid             text,
  grupo_nome            text,
  ativo                 boolean NOT NULL DEFAULT false,
  -- Sala aberta: dia da semana (0 = domingo) e horário (minutos desde 0h, Fortaleza).
  sala_ativa            boolean NOT NULL DEFAULT false,
  sala_dia              smallint NOT NULL DEFAULT 4 CHECK (sala_dia BETWEEN 0 AND 6),
  sala_inicio_min       integer NOT NULL DEFAULT 1140 CHECK (sala_inicio_min BETWEEN 0 AND 1439),
  sala_fim_min          integer NOT NULL DEFAULT 1200 CHECK (sala_fim_min BETWEEN 1 AND 1440),
  sala_msg_abrir        text NOT NULL DEFAULT '',
  sala_msg_fechar       text NOT NULL DEFAULT '',
  sala_aberta_em        timestamptz,
  -- Boas-vindas em lote: uma vez por dia, a partir da hora escolhida.
  boas_vindas_ativa     boolean NOT NULL DEFAULT false,
  boas_vindas_hora      smallint NOT NULL DEFAULT 10 CHECK (boas_vindas_hora BETWEEN 0 AND 23),
  boas_vindas_texto     text NOT NULL DEFAULT '',
  boas_vindas_ultima    date,
  participantes_vistos  jsonb,
  ultimo_erro           text,
  ultimo_erro_em        timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (sala_fim_min > sala_inicio_min)
);
DROP TRIGGER IF EXISTS wa_grupo_config_updated_at ON public.wa_grupo_config;
CREATE TRIGGER wa_grupo_config_updated_at BEFORE UPDATE ON public.wa_grupo_config
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();
ALTER TABLE public.wa_grupo_config ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.wa_grupo_posts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo               text NOT NULL DEFAULT 'texto' CHECK (tipo IN ('texto', 'imagem', 'enquete', 'evento')),
  titulo             text NOT NULL DEFAULT '',
  texto              text NOT NULL DEFAULT '',
  imagem_url         text,
  enquete_opcoes     jsonb,
  enquete_multipla   boolean NOT NULL DEFAULT false,
  evento_nome        text,
  evento_inicio      timestamptz,
  evento_fim         timestamptz,
  evento_link        text,
  evento_local       text,
  agendada_para      timestamptz NOT NULL,
  status             text NOT NULL DEFAULT 'agendada'
                     CHECK (status IN ('rascunho', 'agendada', 'enviando', 'enviada', 'falhou', 'cancelada')),
  tentativas         integer NOT NULL DEFAULT 0,
  erro               text,
  mensagem_id        text,
  enviada_em         timestamptz,
  origem             text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'claude')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_grupo_posts_fila ON public.wa_grupo_posts (status, agendada_para);
CREATE INDEX IF NOT EXISTS wa_grupo_posts_dono ON public.wa_grupo_posts (owner_id, agendada_para DESC);
DROP TRIGGER IF EXISTS wa_grupo_posts_updated_at ON public.wa_grupo_posts;
CREATE TRIGGER wa_grupo_posts_updated_at BEFORE UPDATE ON public.wa_grupo_posts
  FOR EACH ROW EXECUTE FUNCTION public.wa_set_updated_at();
ALTER TABLE public.wa_grupo_posts ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
