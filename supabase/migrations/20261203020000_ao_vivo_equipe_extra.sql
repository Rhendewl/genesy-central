-- Ao Vivo: membros da equipe sem login na plataforma, para assinar mensagens do roteiro.
CREATE TABLE IF NOT EXISTS public.aovivo_equipe_extra (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL,
  nome       text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS aovivo_equipe_extra_owner_nome
  ON public.aovivo_equipe_extra (owner_id, lower(btrim(nome)));
ALTER TABLE public.aovivo_equipe_extra ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.aovivo_roteiro
  ADD COLUMN IF NOT EXISTS autor_extra_id uuid REFERENCES public.aovivo_equipe_extra(id) ON DELETE SET NULL;

ALTER TABLE public.aovivo_roteiro DROP CONSTRAINT IF EXISTS aovivo_roteiro_autor_tipo_check;
ALTER TABLE public.aovivo_roteiro
  ADD CONSTRAINT aovivo_roteiro_autor_tipo_check CHECK (autor_tipo IN ('apresentador', 'membro', 'extra'));

NOTIFY pgrst, 'reload schema';
