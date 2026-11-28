-- =============================================================================
-- Produtos vendidos no CRM
--
-- Quando um lead entra numa etapa de venda ganha (crm_stages.is_won), o CRM
-- pergunta o que foi vendido e o valor. O produto vira um catálogo da conta
-- (como as etiquetas): o primeiro uso cria, os próximos só selecionam.
--
-- * crm_products: catálogo por conta (user_id = dono da conta). Nome único por
--   conta, sem diferenciar maiúsculas, minúsculas e espaços nas pontas.
-- * leads.product_id: o produto da venda. O valor continua em leads.deal_value
--   e a data da venda continua no histórico de etapas.
-- * leads.sale_billing: 'mensal' (deal_value é o valor do mês) ou 'unico'
--   (deal_value é o valor total do contrato).
-- * revenues.lead_id / revenues.crm_product_id: receitas do Financeiro lançadas
--   pela venda. Evitam lançar a mesma venda duas vezes e ligam CRM e Financeiro.
-- =============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.crm_products (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT public.effective_owner_id() REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_products_user_name_key
  ON public.crm_products (user_id, lower(btrim(name)));

ALTER TABLE public.crm_products ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_products TO authenticated;
GRANT ALL ON public.crm_products TO service_role;

DROP POLICY IF EXISTS crm_products_access ON public.crm_products;
CREATE POLICY crm_products_access ON public.crm_products FOR ALL TO authenticated
  USING (user_id = public.effective_owner_id())
  WITH CHECK (user_id = public.effective_owner_id());

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.crm_products(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS leads_product_idx
  ON public.leads (product_id) WHERE product_id IS NOT NULL;

ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS sale_billing text;
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_sale_billing_check;
ALTER TABLE public.leads ADD CONSTRAINT leads_sale_billing_check
  CHECK (sale_billing IS NULL OR sale_billing IN ('mensal', 'unico'));

ALTER TABLE public.revenues
  ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL;
ALTER TABLE public.revenues
  ADD COLUMN IF NOT EXISTS crm_product_id uuid REFERENCES public.crm_products(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS revenues_lead_idx
  ON public.revenues (lead_id) WHERE lead_id IS NOT NULL;

COMMIT;

-- O Supabase self-host guarda a estrutura do banco em cache; sem isto a API
-- não enxerga as colunas novas até reiniciar.
NOTIFY pgrst, 'reload schema';
