-- Central do WhatsApp: guarda o código do erro da Meta, para reconhecer
-- "não foi possível entregar" (131026) sem depender do texto.
ALTER TABLE public.wa_mensagens ADD COLUMN IF NOT EXISTS erro_codigo integer;

NOTIFY pgrst, 'reload schema';
