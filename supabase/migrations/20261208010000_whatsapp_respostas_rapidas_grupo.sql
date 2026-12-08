-- Central do WhatsApp: categoria das respostas rápidas (ex.: "Objeções").
-- Texto livre; resposta sem categoria aparece em "Sem categoria". Aditivo.
ALTER TABLE public.wa_modelos ADD COLUMN IF NOT EXISTS grupo text;

NOTIFY pgrst, 'reload schema';
