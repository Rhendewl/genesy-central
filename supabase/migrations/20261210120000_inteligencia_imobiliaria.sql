-- =============================================================================
-- Inteligência Imobiliária (Marketing → /marketing/inteligencia)
--
-- 1. marketing_vgv_sales ganha os dados do imóvel, do comprador, do pagamento e
--    da origem da venda. Todos opcionais no banco, para não quebrar vendas
--    antigas nem integrações; o formulário público passa a exigir os principais.
-- 2. market_indicators guarda os números públicos do mercado (FipeZAP, Índice
--    Creci 360°, IVV, notícias), por cidade e bairro, mês a mês. É uma base
--    da plataforma inteira: qualquer usuário autenticado lê; só a service role
--    grava (cargas mensais e a futura coleta automática).
-- =============================================================================

-- ── 1. Vendas do VGV ─────────────────────────────────────────────────────────

ALTER TABLE public.marketing_vgv_sales
  ADD COLUMN IF NOT EXISTS property_type            text,
  ADD COLUMN IF NOT EXISTS private_area_m2          numeric(8,2),
  ADD COLUMN IF NOT EXISTS property_city            text,
  ADD COLUMN IF NOT EXISTS neighborhood             text,
  ADD COLUMN IF NOT EXISTS construction_stage       text,
  ADD COLUMN IF NOT EXISTS buyer_city               text,
  ADD COLUMN IF NOT EXISTS buyer_state              text,
  ADD COLUMN IF NOT EXISTS buyer_country            text,
  ADD COLUMN IF NOT EXISTS buyer_age                smallint,
  ADD COLUMN IF NOT EXISTS purchase_purpose         text,
  ADD COLUMN IF NOT EXISTS household                text,
  ADD COLUMN IF NOT EXISTS payment_method           text,
  ADD COLUMN IF NOT EXISTS down_payment_percentage  numeric(5,2),
  ADD COLUMN IF NOT EXISTS lead_channel             text,
  ADD COLUMN IF NOT EXISTS purchase_reason          text;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_property_type_chk
    CHECK (property_type IS NULL OR property_type IN ('studio','um_quarto','dois_quartos','tres_quartos','quatro_mais','casa','cobertura','lote','comercial'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_area_chk
    CHECK (private_area_m2 IS NULL OR (private_area_m2 > 0 AND private_area_m2 < 100000));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_stage_chk
    CHECK (construction_stage IS NULL OR construction_stage IN ('na_planta','em_obra','pronto'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_buyer_state_chk
    CHECK (buyer_state IS NULL OR buyer_state ~ '^[A-Z]{2}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_buyer_age_chk
    CHECK (buyer_age IS NULL OR buyer_age BETWEEN 18 AND 110);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_purpose_chk
    CHECK (purchase_purpose IS NULL OR purchase_purpose IN ('morar','investir_temporada','investir_aluguel','segunda_residencia'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_household_chk
    CHECK (household IS NULL OR household IN ('sozinho','casal','casal_filhos','outro'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_payment_chk
    CHECK (payment_method IS NULL OR payment_method IN ('financiamento','direto_construtora','a_vista','mcmv','permuta'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_down_payment_chk
    CHECK (down_payment_percentage IS NULL OR down_payment_percentage BETWEEN 0 AND 100);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_channel_chk
    CHECK (lead_channel IS NULL OR lead_channel IN ('anuncio_formulario','direct_instagram','whatsapp','site_lp','indicacao','portal','plantao','outro'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.marketing_vgv_sales ADD CONSTRAINT marketing_vgv_sales_reason_chk
    CHECK (purchase_reason IS NULL OR purchase_reason IN ('localizacao','preco_condicao','valorizacao','vista','lazer','prazo_entrega','outro'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS marketing_vgv_sales_org_neighborhood_idx
  ON public.marketing_vgv_sales (organization_id, property_city, neighborhood, sale_date DESC);

COMMENT ON COLUMN public.marketing_vgv_sales.buyer_city IS 'Onde o comprador mora hoje (sem dado pessoal: só cidade, UF e país).';

-- ── 2. Dados públicos do mercado ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.market_indicators (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city              text NOT NULL,
  neighborhood      text,
  metric            text NOT NULL,
  dimension         text,
  value             numeric(16,4) NOT NULL,
  unit              text NOT NULL CHECK (unit IN ('brl','brl_m2','pct','unidades','brl_milhoes')),
  reference_month   date NOT NULL,
  period_label      text,
  source            text NOT NULL CHECK (source IN ('fipezap','creci_360','ivv','noticia','outro')),
  source_label      text NOT NULL,
  source_url        text,
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS market_indicators_unique_idx
  ON public.market_indicators (city, coalesce(neighborhood, ''), metric, coalesce(dimension, ''), reference_month, source);
CREATE INDEX IF NOT EXISTS market_indicators_city_month_idx
  ON public.market_indicators (city, reference_month DESC);

ALTER TABLE public.market_indicators ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS market_indicators_read ON public.market_indicators;
CREATE POLICY market_indicators_read ON public.market_indicators
  FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.market_indicators TO authenticated;

SELECT public.ensure_updated_at_trigger('market_indicators');

COMMENT ON TABLE public.market_indicators IS
  'Números públicos do mercado imobiliário por cidade/bairro e mês. Leitura para autenticados; escrita só pela service role.';

-- Carga inicial: João Pessoa e Cabedelo (fontes públicas, conferidas em dez/2026).
INSERT INTO public.market_indicators
  (city, neighborhood, metric, dimension, value, unit, reference_month, period_label, source, source_label, source_url, notes)
VALUES
  -- FipeZAP · preço anunciado do m² e variação em 12 meses (agosto de 2026)
  ('João Pessoa', NULL, 'm2_anunciado', NULL, 8387, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', 'Média da cidade'),
  ('João Pessoa', NULL, 'valorizacao_12m', NULL, 8.12, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', 'Média da cidade'),
  ('João Pessoa', 'Cabo Branco', 'm2_anunciado', NULL, 12541, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Cabo Branco', 'valorizacao_12m', NULL, 7.8, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Jardim Oceania', 'm2_anunciado', NULL, 10872, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Jardim Oceania', 'valorizacao_12m', NULL, 12.1, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Altiplano Cabo Branco', 'm2_anunciado', NULL, 10550, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Altiplano Cabo Branco', 'valorizacao_12m', NULL, 14.3, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Brisamar', 'm2_anunciado', NULL, 9306, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Brisamar', 'valorizacao_12m', NULL, 10.4, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Aeroclube', 'm2_anunciado', NULL, 9066, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Aeroclube', 'valorizacao_12m', NULL, 17.7, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Manaíra', 'm2_anunciado', NULL, 8924, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Manaíra', 'valorizacao_12m', NULL, 9.9, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Bessa', 'm2_anunciado', NULL, 8533, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Bessa', 'valorizacao_12m', NULL, 7.9, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Jardim Cidade Universitária', 'm2_anunciado', NULL, 5856, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Jardim Cidade Universitária', 'valorizacao_12m', NULL, 19.6, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Portal do Sol', 'm2_anunciado', NULL, 5722, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Portal do Sol', 'valorizacao_12m', NULL, 6.5, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Torre', 'm2_anunciado', NULL, 5600, 'brl_m2', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  ('João Pessoa', 'Torre', 'valorizacao_12m', NULL, 3.8, 'pct', '2026-08-01', 'ago/2026', 'fipezap', 'Índice FipeZAP via Paraíba Business', 'https://paraibabusiness.com.br/quanto-custa-morar-nas-areas-mais-valorizadas-de-joao-pessoa/', NULL),
  -- FipeZAP · histórico do m² da cidade
  ('João Pessoa', NULL, 'm2_anunciado', NULL, 6113, 'brl_m2', '2024-02-01', 'fev/2024', 'fipezap', 'Índice FipeZAP', NULL, NULL),
  ('João Pessoa', NULL, 'm2_anunciado', NULL, 7965, 'brl_m2', '2026-02-01', 'fev/2026', 'fipezap', 'Índice FipeZAP', NULL, NULL),
  ('João Pessoa', NULL, 'm2_anunciado', NULL, 8199, 'brl_m2', '2026-05-01', 'mai/2026', 'fipezap', 'Índice FipeZAP', NULL, NULL),
  -- Índice Creci 360° · imóveis novos vendidos (setembro de 2026)
  ('João Pessoa', NULL, 'unidades_vendidas', NULL, 300, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', 'Imóveis novos'),
  ('João Pessoa', NULL, 'vgv', NULL, 242.46, 'brl_milhoes', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', 'Imóveis novos'),
  ('João Pessoa', 'Altiplano Cabo Branco', 'unidades_vendidas', NULL, 51, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', 'Manaíra', 'unidades_vendidas', NULL, 49, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', 'Jardim Oceania', 'unidades_vendidas', NULL, 35, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', NULL, 'participacao_tipologia', 'apartamento', 71, 'pct', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', NULL, 'participacao_tipologia', 'studio', 22.67, 'pct', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', NULL, 'participacao_faixa_preco', '350_700_mil', 58, 'pct', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('João Pessoa', NULL, 'participacao_dormitorios', 'dois_quartos', 37.7, 'pct', '2026-05-01', 'mai/2026', 'creci_360', 'Índice Creci 360°', NULL, 'Tipologia líder do mês'),
  ('João Pessoa', NULL, 'participacao_estagio', 'em_obra', 55.4, 'pct', '2026-08-01', 'ago/2026', 'creci_360', 'Índice Creci 360°', NULL, 'Imóveis em construção'),
  ('Cabedelo', NULL, 'unidades_vendidas', NULL, 72, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', 'Imóveis novos'),
  ('Cabedelo', NULL, 'vgv', NULL, 70.62, 'brl_milhoes', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', 'Imóveis novos'),
  ('Cabedelo', 'Jacaré', 'unidades_vendidas', NULL, 14, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('Cabedelo', 'Poço', 'unidades_vendidas', NULL, 14, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  ('Cabedelo', 'Intermares', 'unidades_vendidas', NULL, 13, 'unidades', '2026-09-01', 'set/2026', 'creci_360', 'Índice Creci 360° via Paraíba Business', 'https://paraibabusiness.com.br/imoveis-de-r-350-mil-a-r-700-mil-concentram-58-das-vendas-em-joao-pessoa/', NULL),
  -- IVV · Minha Casa, Minha Vida na Paraíba (dez/2025 a jul/2026)
  ('Paraíba', NULL, 'participacao_programa', 'mcmv', 53.5, 'pct', '2026-07-01', 'dez/25 a jul/26', 'ivv', 'IVV Paraíba via Movimento Econômico', NULL, '3.224 de 6.027 unidades vendidas'),
  -- Notícias · comprador
  ('João Pessoa', NULL, 'compradores_fora_pb_alto_padrao', NULL, 45, 'pct', '2026-03-01', '1º tri/2026', 'noticia', 'Jornal do Brás', NULL, 'Compras acima de R$ 3 milhões feitas por quem não mora na Paraíba')
ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';
