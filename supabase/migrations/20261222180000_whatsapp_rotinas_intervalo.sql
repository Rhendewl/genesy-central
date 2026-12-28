-- Rotinas: intervalo entre grupos (segundos) e continuação do envio no próximo minuto.
ALTER TABLE public.wa_rotinas ADD COLUMN IF NOT EXISTS intervalo_seg smallint NOT NULL DEFAULT 4;
ALTER TABLE public.wa_rotina_envios ADD COLUMN IF NOT EXISTS continuar_em timestamptz;
NOTIFY pgrst, 'reload schema';
