-- Rotinas de WhatsApp: mensagens que saem sozinhas, de tempos em tempos, para
-- um ou mais grupos (ex.: link da análise comercial toda semana).
-- Pelo AstraCalls (número do dono). RLS ligado sem policy: só as rotas do app.

CREATE TABLE IF NOT EXISTS public.wa_rotinas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome          text NOT NULL,
  ativa         boolean NOT NULL DEFAULT false,
  frequencia    text NOT NULL DEFAULT 'semanal' CHECK (frequencia IN ('diaria', 'semanal', 'mensal')),
  dias_semana   smallint[] NOT NULL DEFAULT '{}',
  dia_mes       smallint,
  hora_min      smallint NOT NULL DEFAULT 540,
  destinos      jsonb NOT NULL DEFAULT '[]'::jsonb,
  blocos        jsonb NOT NULL DEFAULT '[]'::jsonb,
  proxima_em    timestamptz,
  ultima_em     timestamptz,
  ultimo_status text,
  ultimo_erro   text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_rotinas_owner ON public.wa_rotinas (owner_id);
CREATE INDEX IF NOT EXISTS wa_rotinas_fila ON public.wa_rotinas (proxima_em) WHERE ativa;

CREATE TABLE IF NOT EXISTS public.wa_rotina_envios (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rotina_id     uuid NOT NULL REFERENCES public.wa_rotinas(id) ON DELETE CASCADE,
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agendada_para timestamptz NOT NULL,
  status        text NOT NULL DEFAULT 'enviando' CHECK (status IN ('enviando', 'enviada', 'parcial', 'falhou')),
  total         smallint NOT NULL DEFAULT 0,
  enviados      smallint NOT NULL DEFAULT 0,
  falhas        smallint NOT NULL DEFAULT 0,
  detalhes      jsonb NOT NULL DEFAULT '[]'::jsonb,
  erro          text,
  concluida_em  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS wa_rotina_envios_unico ON public.wa_rotina_envios (rotina_id, agendada_para);
CREATE INDEX IF NOT EXISTS wa_rotina_envios_rotina ON public.wa_rotina_envios (rotina_id, created_at DESC);

ALTER TABLE public.wa_rotinas       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_rotina_envios ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
