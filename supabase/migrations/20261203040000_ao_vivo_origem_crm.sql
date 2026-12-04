-- =============================================================================
-- Ao Vivo — origem do CRM por evento
--
-- Cada evento pode ter uma origem própria (crm_lead_origins). Os inscritos que
-- viram lead entram com essa origem; sem ela, continua o source 'ao_vivo'.
-- =============================================================================

ALTER TABLE public.aovivo_eventos
  ADD COLUMN IF NOT EXISTS crm_origin_id uuid REFERENCES public.crm_lead_origins(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
