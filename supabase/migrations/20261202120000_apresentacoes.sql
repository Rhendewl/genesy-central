-- =============================================================================
-- Apresentações de venda (módulo /apresentacoes)
--
-- Cada apresentação guarda os dados do cliente (ficha), as respostas do
-- diagnóstico feito ao vivo e as edições de texto/foto daquele cliente.
-- O modelo (um por conta) guarda as edições padrão e as premissas do cálculo.
--
-- Acesso só pelas rotas do app com a service role (dono/admin/sócio conferido
-- no servidor): RLS ligado e nenhuma policy.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.apresentacoes_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.apresentacoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cliente     text NOT NULL DEFAULT '',
  dados       jsonb NOT NULL DEFAULT '{}'::jsonb,
  diag        jsonb NOT NULL DEFAULT '{}'::jsonb,
  edicoes     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS apresentacoes_owner_idx ON public.apresentacoes (owner_id, updated_at DESC);

DROP TRIGGER IF EXISTS apresentacoes_updated_at ON public.apresentacoes;
CREATE TRIGGER apresentacoes_updated_at BEFORE UPDATE ON public.apresentacoes
  FOR EACH ROW EXECUTE FUNCTION public.apresentacoes_set_updated_at();

CREATE TABLE IF NOT EXISTS public.apresentacoes_modelo (
  owner_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  edicoes     jsonb NOT NULL DEFAULT '{}'::jsonb,
  premissas   jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS apresentacoes_modelo_updated_at ON public.apresentacoes_modelo;
CREATE TRIGGER apresentacoes_modelo_updated_at BEFORE UPDATE ON public.apresentacoes_modelo
  FOR EACH ROW EXECUTE FUNCTION public.apresentacoes_set_updated_at();

ALTER TABLE public.apresentacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apresentacoes_modelo ENABLE ROW LEVEL SECURITY;

-- Fotos dos slides e logos dos clientes (público: as URLs entram no palco).
INSERT INTO storage.buckets (id, name, public)
VALUES ('apresentacoes-midia', 'apresentacoes-midia', true)
ON CONFLICT (id) DO UPDATE SET public = true;

NOTIFY pgrst, 'reload schema';
