-- Papel de parede da plataforma: uma linha por empresa, com um fundo por tema e tipo de tela.
-- Lido e gravado só pela API (/api/papel-de-parede). Campo vazio = fundo padrão.
CREATE TABLE IF NOT EXISTS public.papel_de_parede (
  owner_id           uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  escuro_computador  text,
  escuro_celular     text,
  claro_computador   text,
  claro_celular      text,
  updated_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.papel_de_parede ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public)
VALUES ('papel-de-parede', 'papel-de-parede', true)
ON CONFLICT (id) DO UPDATE SET public = true;

NOTIFY pgrst, 'reload schema';
