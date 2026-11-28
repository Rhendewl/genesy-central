-- =============================================================================
-- Cliente da venda
--
-- A janela "Registrar venda" do CRM pergunta o cliente. Escolher um cliente da
-- agência liga a venda a ele; um nome novo é cadastrado em agency_clients com
-- os dados do lead. As receitas lançadas pela venda já levam o client_id.
-- leads.agency_client_id guarda o cliente da venda, para cruzar CRM, Clientes e
-- Financeiro.
-- =============================================================================
BEGIN;

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS agency_client_id uuid REFERENCES public.agency_clients(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS leads_agency_client_idx
  ON public.leads (agency_client_id) WHERE agency_client_id IS NOT NULL;

COMMIT;

-- O Supabase self-host guarda a estrutura do banco em cache; sem isto a API
-- não enxerga as colunas novas até reiniciar.
NOTIFY pgrst, 'reload schema';
