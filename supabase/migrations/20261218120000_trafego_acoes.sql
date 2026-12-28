-- Tráfego: registro de cada mudança feita pela plataforma nas contas de anúncio
-- (pausar, ativar, mudar orçamento), com quem fez e o valor de antes e depois.
CREATE TABLE IF NOT EXISTS public.trafego_acoes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform_account_id uuid NOT NULL REFERENCES public.ad_platform_accounts(id) ON DELETE CASCADE,
  nivel               text NOT NULL CHECK (nivel IN ('campanha', 'conjunto', 'anuncio')),
  item_id             uuid NOT NULL,
  external_id         text NOT NULL,
  nome                text NOT NULL DEFAULT '',
  acao                text NOT NULL CHECK (acao IN ('pausar', 'ativar', 'orcamento')),
  antes               jsonb NOT NULL DEFAULT '{}'::jsonb,
  depois              jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trafego_acoes_conta_idx ON public.trafego_acoes (platform_account_id, created_at DESC);

ALTER TABLE public.trafego_acoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trafego_acoes_dono ON public.trafego_acoes;
CREATE POLICY trafego_acoes_dono ON public.trafego_acoes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT ON public.trafego_acoes TO authenticated;
GRANT ALL ON public.trafego_acoes TO service_role;

NOTIFY pgrst, 'reload schema';
