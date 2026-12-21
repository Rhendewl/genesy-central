-- Meu WhatsApp: cada corretor conecta o próprio WhatsApp (uma conta no AstraCalls)
-- e o lead novo que cai para ele no CRM recebe na hora 2 mensagens curtas.
-- RLS ligado sem policy: só as rotas do app (chave de serviço) leem e gravam.

CREATE TABLE IF NOT EXISTS public.wa_corretor_conexoes (
  profile_id     uuid PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sessao_id      text,
  numero         text,
  estado         text NOT NULL DEFAULT 'desconectado' CHECK (estado IN ('desconectado', 'aguardando', 'conectado')),
  ativo          boolean NOT NULL DEFAULT false,
  conectado_em   timestamptz,
  ultimo_erro    text,
  ultimo_erro_em timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_corretor_conexoes_owner ON public.wa_corretor_conexoes (owner_id);

CREATE TABLE IF NOT EXISTS public.wa_corretor_modelos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id  uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome        text NOT NULL,
  padrao      boolean NOT NULL DEFAULT false,
  formularios text[] NOT NULL DEFAULT '{}',
  dados       jsonb NOT NULL DEFAULT '{}'::jsonb,
  bloco1      text NOT NULL,
  bloco2      text NOT NULL,
  ativo       boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_corretor_modelos_profile ON public.wa_corretor_modelos (profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS wa_corretor_modelos_um_padrao ON public.wa_corretor_modelos (profile_id) WHERE padrao;

CREATE TABLE IF NOT EXISTS public.wa_corretor_envios (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id          uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  profile_id       uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  owner_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  modelo_id        uuid REFERENCES public.wa_corretor_modelos(id) ON DELETE SET NULL,
  lead_nome        text,
  telefone         text,
  jid              text,
  status           text NOT NULL DEFAULT 'fila' CHECK (status IN ('fila', 'enviando', 'enviada', 'falhou', 'pulada')),
  motivo           text,
  mensagem_ids     text[] NOT NULL DEFAULT '{}',
  blocos_enviados  smallint NOT NULL DEFAULT 0,
  tentativas       smallint NOT NULL DEFAULT 0,
  proxima_em       timestamptz NOT NULL DEFAULT now(),
  enviada_em       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
-- Cada lead recebe a resposta rápida uma vez só.
CREATE UNIQUE INDEX IF NOT EXISTS wa_corretor_envios_lead ON public.wa_corretor_envios (lead_id);
CREATE INDEX IF NOT EXISTS wa_corretor_envios_fila ON public.wa_corretor_envios (status, proxima_em);
CREATE INDEX IF NOT EXISTS wa_corretor_envios_profile ON public.wa_corretor_envios (profile_id, created_at DESC);

ALTER TABLE public.wa_corretor_conexoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_corretor_modelos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_corretor_envios   ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
