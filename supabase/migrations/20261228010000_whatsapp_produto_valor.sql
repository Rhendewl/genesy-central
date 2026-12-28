-- Central do WhatsApp: valor do negócio do produto, gravado no lead do CRM quando a venda fecha.
ALTER TABLE public.wa_ia_produtos ADD COLUMN IF NOT EXISTS valor numeric(12,2) NOT NULL DEFAULT 0;
NOTIFY pgrst, 'reload schema';
