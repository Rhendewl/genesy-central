-- =============================================================================
-- Inteligência Imobiliária · leitura dos criativos
--
-- 1. meta_ads passa a guardar a copy do anúncio (texto principal, título,
--    descrição e tipo de botão), vinda do object_story_spec / asset_feed_spec.
-- 2. creative_readings guarda o que a IA leu em cada criativo: o texto da
--    imagem, a frase que prende, a categoria do gancho, a oferta, os gatilhos e
--    a tese de por que funciona. Uma leitura por anúncio; mesma dona (user_id)
--    e mesma regra de acesso das tabelas de anúncios.
-- =============================================================================

ALTER TABLE public.meta_ads
  ADD COLUMN IF NOT EXISTS copy_texto     text,
  ADD COLUMN IF NOT EXISTS copy_titulo    text,
  ADD COLUMN IF NOT EXISTS copy_descricao text,
  ADD COLUMN IF NOT EXISTS cta_tipo       text;

CREATE TABLE IF NOT EXISTS public.creative_readings (
  ad_id             uuid PRIMARY KEY REFERENCES public.meta_ads(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  texto_imagem      text,
  headline          text,
  gancho            text CHECK (gancho IS NULL OR gancho IN ('preco_condicao','localizacao','investimento','escassez','estilo_vida','prova','produto','curiosidade','outro')),
  gancho_secundario text CHECK (gancho_secundario IS NULL OR gancho_secundario IN ('preco_condicao','localizacao','investimento','escassez','estilo_vida','prova','produto','curiosidade','outro')),
  frase_gancho      text,
  angulo            text,
  promessa          text,
  oferta            jsonb NOT NULL DEFAULT '{}'::jsonb,
  gatilhos          text[] NOT NULL DEFAULT '{}',
  cta               text,
  publico           text,
  visual            text,
  tese              text,
  imagem_lida       boolean NOT NULL DEFAULT false,
  modelo            text,
  erro              text,
  lido_em           timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creative_readings_user_idx ON public.creative_readings (user_id, gancho);

ALTER TABLE public.creative_readings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creative_readings_owner ON public.creative_readings;
CREATE POLICY creative_readings_owner ON public.creative_readings
  FOR ALL TO authenticated
  USING (public.effective_owner_id() = user_id)
  WITH CHECK (public.effective_owner_id() = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.creative_readings TO authenticated;

SELECT public.ensure_updated_at_trigger('creative_readings');

COMMENT ON TABLE public.creative_readings IS
  'Leitura por IA de cada criativo de anúncio (texto da imagem, gancho, oferta, tese). Uma linha por anúncio.';

NOTIFY pgrst, 'reload schema';
