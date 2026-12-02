-- =============================================================================
-- Ao Vivo (módulo /ao-vivo, página pública aovivo.genesycompany.com)
--
-- Sessões programadas de um vídeo gravado: cada sessão tem horário fixo e
-- todos assistem ao mesmo ponto do vídeo. O chat é real (só pessoas da mesma
-- sessão). O roteiro dispara mensagens e a oferta fixada no minuto definido.
-- Mensagens do roteiro só podem sair em nome do apresentador ou de alguém da
-- equipe com login (autor_profile_id), conferido no servidor.
--
-- Acesso só pelas rotas do app com a service role: RLS ligado e nenhuma policy.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.aovivo_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.aovivo_eventos (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id              uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug                  text NOT NULL UNIQUE,
  titulo                text NOT NULL DEFAULT '',
  descricao             text NOT NULL DEFAULT '',
  apresentador_nome     text NOT NULL DEFAULT '',
  video_url             text NOT NULL DEFAULT '',
  video_duracao_seg     integer NOT NULL DEFAULT 0,
  tema_padrao           text NOT NULL DEFAULT 'claro' CHECK (tema_padrao IN ('claro', 'escuro')),
  selo                  text NOT NULL DEFAULT 'Estreia',
  agenda                jsonb NOT NULL DEFAULT '{}'::jsonb,
  tolerancia_min        integer NOT NULL DEFAULT 20,
  fechar_inscricao_min  integer NOT NULL DEFAULT 10,
  crm_pipeline_id       uuid,
  crm_stage_id          uuid,
  publicado             boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aovivo_eventos_owner_idx ON public.aovivo_eventos (owner_id, updated_at DESC);

DROP TRIGGER IF EXISTS aovivo_eventos_updated_at ON public.aovivo_eventos;
CREATE TRIGGER aovivo_eventos_updated_at BEFORE UPDATE ON public.aovivo_eventos
  FOR EACH ROW EXECUTE FUNCTION public.aovivo_set_updated_at();

CREATE TABLE IF NOT EXISTS public.aovivo_roteiro (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id         uuid NOT NULL REFERENCES public.aovivo_eventos(id) ON DELETE CASCADE,
  segundo           integer NOT NULL CHECK (segundo >= 0),
  tipo              text NOT NULL DEFAULT 'mensagem' CHECK (tipo IN ('mensagem', 'fixar', 'desafixar')),
  autor_tipo        text NOT NULL DEFAULT 'apresentador' CHECK (autor_tipo IN ('apresentador', 'membro')),
  autor_profile_id  uuid,
  autor_nome        text NOT NULL DEFAULT '',
  selo              text,
  texto             text NOT NULL DEFAULT '',
  botao_texto       text,
  botao_url         text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aovivo_roteiro_evento_idx ON public.aovivo_roteiro (evento_id, segundo);

DROP TRIGGER IF EXISTS aovivo_roteiro_updated_at ON public.aovivo_roteiro;
CREATE TRIGGER aovivo_roteiro_updated_at BEFORE UPDATE ON public.aovivo_roteiro
  FOR EACH ROW EXECUTE FUNCTION public.aovivo_set_updated_at();

CREATE TABLE IF NOT EXISTS public.aovivo_sessoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id   uuid NOT NULL REFERENCES public.aovivo_eventos(id) ON DELETE CASCADE,
  inicio      timestamptz NOT NULL,
  fim         timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (evento_id, inicio)
);
CREATE INDEX IF NOT EXISTS aovivo_sessoes_evento_idx ON public.aovivo_sessoes (evento_id, inicio DESC);

CREATE TABLE IF NOT EXISTS public.aovivo_inscricoes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id     uuid NOT NULL REFERENCES public.aovivo_eventos(id) ON DELETE CASCADE,
  sessao_id     uuid NOT NULL REFERENCES public.aovivo_sessoes(id) ON DELETE CASCADE,
  token         text NOT NULL UNIQUE,
  nome          text NOT NULL DEFAULT '',
  whatsapp      text NOT NULL DEFAULT '',
  email         text,
  crm_lead_id   uuid,
  entrou_em     timestamptz,
  ultimo_ping   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aovivo_inscricoes_sessao_idx ON public.aovivo_inscricoes (sessao_id, ultimo_ping DESC);
CREATE INDEX IF NOT EXISTS aovivo_inscricoes_evento_idx ON public.aovivo_inscricoes (evento_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.aovivo_mensagens (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id       uuid NOT NULL REFERENCES public.aovivo_sessoes(id) ON DELETE CASCADE,
  inscricao_id    uuid REFERENCES public.aovivo_inscricoes(id) ON DELETE SET NULL,
  tipo            text NOT NULL DEFAULT 'chat' CHECK (tipo IN ('chat', 'pergunta')),
  autor_nome      text NOT NULL DEFAULT '',
  autor_tipo      text NOT NULL DEFAULT 'participante' CHECK (autor_tipo IN ('participante', 'apresentador', 'equipe')),
  selo            text,
  texto           text NOT NULL DEFAULT '',
  resposta        text,
  respondida_em   timestamptz,
  respondida_por  text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aovivo_mensagens_sessao_idx ON public.aovivo_mensagens (sessao_id, created_at);

ALTER TABLE public.aovivo_eventos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aovivo_roteiro    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aovivo_sessoes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aovivo_inscricoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aovivo_mensagens  ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
