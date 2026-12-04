-- =============================================================================
-- Landing pages: padrão por cliente.
-- A pasta do cliente guarda a marca (logomarca, cores, rodapé, WhatsApp) e as
-- integrações (pixel, token da API de Conversões, webhook). Toda página nova
-- criada na pasta, pelo painel ou pelo bot, já nasce com esses valores.
-- Páginas que já existem não mudam.
-- =============================================================================

ALTER TABLE public.lp_pastas
  ADD COLUMN IF NOT EXISTS marca                     jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS meta_pixel_id             text,
  ADD COLUMN IF NOT EXISTS meta_capi_token_encrypted text,
  ADD COLUMN IF NOT EXISTS webhook_url               text;

NOTIFY pgrst, 'reload schema';
