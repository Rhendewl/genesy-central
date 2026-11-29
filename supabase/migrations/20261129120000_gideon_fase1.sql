-- ═══════════════════════════════════════════════════════════════════════════════
-- Gideon — Fase 1: base de dados
--
-- 1. gideon_lead_origem: uma linha por lead com a cadeia completa
--    anúncio → lead → venda → receita (canal, campanha, anúncio, UTMs,
--    etapa, produto, cliente e receitas lançadas).
-- 2. gideon_regras: ajustes por conta (ligar/desligar regra, limites).
-- 3. gideon_sinais: alertas gerados pelo motor de sinais, sem IA.
--
-- Só administradores (dono ou role = 'admin') leem e alteram sinais e regras.
-- Os sinais são escritos pelo cron com a service role.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Origem do lead ─────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW public.gideon_lead_origem
WITH (security_invoker = true) AS
SELECT
  l.id                                   AS lead_id,
  l.user_id                              AS owner_id,
  l.created_at,
  l.pipeline_id,
  l.stage_id,
  s.name                                 AS stage_name,
  coalesce(s.is_won, false)              AS is_won,
  coalesce(s.is_lost, false)             AS is_lost,
  l.assigned_to,
  l.source,
  CASE
    WHEN l.source = 'meta_lead_ads'      THEN 'meta_ads'
    WHEN l.source = 'site'               THEN 'site'
    WHEN l.source = 'formulario_genesy'  THEN 'formulario'
    WHEN l.source = 'manual'             THEN 'manual'
    ELSE coalesce(nullif(l.source, ''), 'outro')
  END                                    AS canal,
  coalesce(nullif(l.campaign_name, ''), sess.utm_campaign) AS campanha,
  coalesce(nullif(l.ad_name, ''), sess.utm_content)        AS anuncio,
  meta.ad_id                             AS meta_ad_id,
  meta.adset_id                          AS meta_adset_id,
  sess.utm_source,
  sess.utm_medium,
  sess.utm_campaign,
  sess.utm_content,
  sess.utm_term,
  camp.id                                AS campaign_id,
  camp.platform_account_id,
  l.deal_value,
  l.sale_billing,
  l.product_id,
  p.name                                 AS produto,
  l.agency_client_id,
  coalesce(rev.receita_total, 0)         AS receita_total,
  coalesce(rev.receita_paga, 0)          AS receita_paga
FROM public.leads l
LEFT JOIN public.crm_stages s   ON s.id = l.stage_id
LEFT JOIN public.crm_products p ON p.id = l.product_id
LEFT JOIN LATERAL (
  SELECT w.payload->>'ad_id' AS ad_id, w.payload->>'adgroup_id' AS adset_id
  FROM public.meta_webhook_logs w
  WHERE w.lead_id = l.id AND w.payload ? 'ad_id'
  ORDER BY w.received_at DESC
  LIMIT 1
) meta ON true
LEFT JOIN LATERAL (
  SELECT x.utm_source, x.utm_medium, x.utm_campaign, x.utm_content, x.utm_term
  FROM (
    SELECT ss.utm_source, ss.utm_medium, ss.utm_campaign, ss.utm_content, ss.utm_term, sl.created_at AS at
    FROM public.site_analytics_leads sl
    JOIN public.site_analytics_sessions ss ON ss.id = sl.session_id
    WHERE sl.crm_lead_id = l.id
    UNION ALL
    SELECT fss.utm_source, fss.utm_medium, fss.utm_campaign, fss.utm_content, fss.utm_term, fs.created_at
    FROM public.form_submissions fs
    JOIN public.form_sessions fss ON fss.id = fs.session_id
    WHERE fs.lead_id = l.id
  ) x
  ORDER BY x.at DESC
  LIMIT 1
) sess ON true
LEFT JOIN LATERAL (
  -- Só campanhas das contas conectadas no módulo de Tráfego.
  SELECT c.id, c.platform_account_id
  FROM public.campaigns c
  JOIN public.ad_platform_accounts a ON a.id = c.platform_account_id AND a.status = 'connected'
  WHERE c.user_id = l.user_id
    AND c.name = coalesce(nullif(l.campaign_name, ''), sess.utm_campaign)
  ORDER BY c.updated_at DESC NULLS LAST
  LIMIT 1
) camp ON true
LEFT JOIN LATERAL (
  SELECT
    sum(r.amount) FILTER (WHERE r.status <> 'cancelado') AS receita_total,
    sum(r.amount) FILTER (WHERE r.status = 'pago')       AS receita_paga
  FROM public.revenues r
  WHERE r.lead_id = l.id
) rev ON true
WHERE coalesce(l.is_pipeline_copy, false) = false;

COMMENT ON VIEW public.gideon_lead_origem IS
  'Gideon: cadeia anúncio → lead → venda → receita, uma linha por lead (sem cópias de pipeline).';

-- ─── 2. Regras (ajustes por conta) ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gideon_regras (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code        text NOT NULL,
  enabled     boolean NOT NULL DEFAULT true,
  params      jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, code)
);

ALTER TABLE public.gideon_regras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gideon_regras_admin ON public.gideon_regras;
CREATE POLICY gideon_regras_admin ON public.gideon_regras
  FOR ALL TO authenticated
  USING (public.is_admin_of_owner(owner_id))
  WITH CHECK (public.is_admin_of_owner(owner_id));

-- ─── 3. Sinais ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.gideon_sinais (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_code      text NOT NULL,
  module         text NOT NULL CHECK (module IN ('crm','trafego','financeiro','atribuicao')),
  severity       text NOT NULL CHECK (severity IN ('alta','media','baixa')),
  fingerprint    text NOT NULL,
  title          text NOT NULL,
  detail         text NOT NULL,
  action_url     text,
  entity_type    text,
  entity_id      text,
  metrics        jsonb NOT NULL DEFAULT '{}'::jsonb,
  status         text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','visto','descartado','resolvido')),
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  seen_at        timestamptz,
  resolved_at    timestamptz,
  notified_at    timestamptz
);

-- Um sinal vivo por ocorrência. Depois de resolvido, uma nova ocorrência abre outra linha.
CREATE UNIQUE INDEX IF NOT EXISTS gideon_sinais_vivo_uidx
  ON public.gideon_sinais (owner_id, fingerprint)
  WHERE status <> 'resolvido';

CREATE INDEX IF NOT EXISTS gideon_sinais_owner_status_idx
  ON public.gideon_sinais (owner_id, status, last_seen_at DESC);

ALTER TABLE public.gideon_sinais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gideon_sinais_admin_select ON public.gideon_sinais;
CREATE POLICY gideon_sinais_admin_select ON public.gideon_sinais
  FOR SELECT TO authenticated
  USING (public.is_admin_of_owner(owner_id));

DROP POLICY IF EXISTS gideon_sinais_admin_update ON public.gideon_sinais;
CREATE POLICY gideon_sinais_admin_update ON public.gideon_sinais
  FOR UPDATE TO authenticated
  USING (public.is_admin_of_owner(owner_id))
  WITH CHECK (public.is_admin_of_owner(owner_id));

GRANT SELECT ON public.gideon_lead_origem TO authenticated;
GRANT SELECT, UPDATE ON public.gideon_sinais TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gideon_regras TO authenticated;

NOTIFY pgrst, 'reload schema';
