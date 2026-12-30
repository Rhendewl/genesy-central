-- Teleprompter da Obra Digital: roteiros que o dono escreve direto, fora das pautas.
CREATE TABLE IF NOT EXISTS public.ritmo_roteiros (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titulo      text NOT NULL DEFAULT '',
  texto       text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ritmo_roteiros_user_idx ON public.ritmo_roteiros (user_id, updated_at DESC);
ALTER TABLE public.ritmo_roteiros ENABLE ROW LEVEL SECURITY;
NOTIFY pgrst, 'reload schema';
