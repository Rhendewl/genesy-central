-- ═══════════════════════════════════════════════════════════════════════════════
-- Tráfego — conjuntos de anúncios, anúncios e métricas diárias por anúncio (Meta)
--
-- Base do Gerenciador do módulo de Tráfego: navegar conta → campanha →
-- conjunto → anúncio, com orçamento, miniatura do criativo e números por dia.
-- Preenchido pelo mesmo sync das campanhas (src/lib/meta-ad-sync.ts).
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.meta_adsets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform_account_id uuid NOT NULL REFERENCES public.ad_platform_accounts(id) ON DELETE CASCADE,
  campaign_id         uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  external_id         text NOT NULL,
  name                text NOT NULL,
  status              text,
  effective_status    text,
  daily_budget        numeric(12, 2),
  lifetime_budget     numeric(12, 2),
  optimization_goal   text,
  publico             text,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform_account_id, external_id)
);
CREATE INDEX IF NOT EXISTS meta_adsets_campaign_idx ON public.meta_adsets (campaign_id);

CREATE TABLE IF NOT EXISTS public.meta_ads (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform_account_id uuid NOT NULL REFERENCES public.ad_platform_accounts(id) ON DELETE CASCADE,
  campaign_id         uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  adset_id            uuid REFERENCES public.meta_adsets(id) ON DELETE SET NULL,
  external_id         text NOT NULL,
  name                text NOT NULL,
  status              text,
  effective_status    text,
  formato             text CHECK (formato IN ('video', 'imagem', 'carrossel')),
  thumbnail_url       text,
  permalink           text,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform_account_id, external_id)
);
CREATE INDEX IF NOT EXISTS meta_ads_campaign_idx ON public.meta_ads (campaign_id);
CREATE INDEX IF NOT EXISTS meta_ads_adset_idx ON public.meta_ads (adset_id);

CREATE TABLE IF NOT EXISTS public.meta_ad_metrics (
  ad_id               uuid NOT NULL REFERENCES public.meta_ads(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform_account_id uuid NOT NULL REFERENCES public.ad_platform_accounts(id) ON DELETE CASCADE,
  date                date NOT NULL,
  spend               numeric(12, 2) NOT NULL DEFAULT 0,
  impressions         integer NOT NULL DEFAULT 0,
  reach               integer NOT NULL DEFAULT 0,
  clicks              integer NOT NULL DEFAULT 0,
  link_clicks         integer NOT NULL DEFAULT 0,
  leads               integer NOT NULL DEFAULT 0,
  conversas           integer NOT NULL DEFAULT 0,
  resultados          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (ad_id, date)
);
CREATE INDEX IF NOT EXISTS meta_ad_metrics_account_date_idx ON public.meta_ad_metrics (platform_account_id, date);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['meta_adsets', 'meta_ads', 'meta_ad_metrics'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_owner', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.effective_owner_id() = user_id) WITH CHECK (public.effective_owner_id() = user_id)', t || '_owner', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
