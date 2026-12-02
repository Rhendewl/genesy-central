-- =============================================================================
-- Apresentações: vários modelos por conta (ex.: "Padrão" e "Com social media").
--
-- apresentacoes_modelo (uma linha por conta) continua guardando as premissas do
-- cálculo. Os modelos de slides passam para apresentacoes_modelos. O modelo
-- antigo de cada conta vira "Padrão" e ganha uma cópia "Com social media".
-- Acesso só pelas rotas do app (service role): RLS ligado e nenhuma policy.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.apresentacoes_modelos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome        text NOT NULL DEFAULT 'Modelo',
  social      boolean NOT NULL DEFAULT false,
  edicoes     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS apresentacoes_modelos_owner_idx ON public.apresentacoes_modelos (owner_id, created_at);

DROP TRIGGER IF EXISTS apresentacoes_modelos_updated_at ON public.apresentacoes_modelos;
CREATE TRIGGER apresentacoes_modelos_updated_at BEFORE UPDATE ON public.apresentacoes_modelos
  FOR EACH ROW EXECUTE FUNCTION public.apresentacoes_set_updated_at();

ALTER TABLE public.apresentacoes_modelos ENABLE ROW LEVEL SECURITY;

INSERT INTO public.apresentacoes_modelos (owner_id, nome, social, edicoes)
SELECT m.owner_id, 'Padrão', false, m.edicoes
FROM public.apresentacoes_modelo m
WHERE NOT EXISTS (SELECT 1 FROM public.apresentacoes_modelos x WHERE x.owner_id = m.owner_id);

INSERT INTO public.apresentacoes_modelos (owner_id, nome, social, edicoes)
SELECT m.owner_id, 'Com social media', true, m.edicoes
FROM public.apresentacoes_modelo m
WHERE NOT EXISTS (SELECT 1 FROM public.apresentacoes_modelos x WHERE x.owner_id = m.owner_id AND x.social);

NOTIFY pgrst, 'reload schema';
