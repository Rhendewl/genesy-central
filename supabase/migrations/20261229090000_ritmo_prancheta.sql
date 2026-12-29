-- Prancheta da Obra Digital: ideias em planta (headline, tese e o que abordar em cada parte) que o dono escreve
-- com as próprias palavras, e os rascunhos de quando ele reescreve uma ideia do canteiro.
CREATE TABLE IF NOT EXISTS public.ritmo_plantas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo        text NOT NULL CHECK (tipo IN ('reel', 'carrossel', 'frase')),
  headline    text NOT NULL,
  tese        text NOT NULL DEFAULT '',
  partes      jsonb NOT NULL DEFAULT '[]'::jsonb,
  ctas        jsonb NOT NULL DEFAULT '[]'::jsonb,
  rascunho    jsonb,
  status      text NOT NULL DEFAULT 'nova' CHECK (status IN ('nova', 'escrita', 'descartada')),
  origem      text NOT NULL DEFAULT 'claude' CHECK (origem IN ('claude', 'caixote')),
  pauta_id    uuid REFERENCES public.ritmo_pautas(id) ON DELETE SET NULL,
  rodada_id   uuid REFERENCES public.ritmo_rodadas(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ritmo_plantas_user_status_idx ON public.ritmo_plantas (user_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ritmo_plantas_caixote_idx ON public.ritmo_plantas (pauta_id) WHERE origem = 'caixote';
ALTER TABLE public.ritmo_plantas ENABLE ROW LEVEL SECURITY;
NOTIFY pgrst, 'reload schema';
