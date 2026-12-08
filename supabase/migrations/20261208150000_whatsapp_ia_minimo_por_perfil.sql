-- Atendimento por IA: mínimo de tráfego pago por perfil e texto longo "quem ela é".
-- Aditivo. Quem já tinha um mínimo único salvo mantém esse valor para imobiliária e construtora.
ALTER TABLE public.wa_ia_config
  ADD COLUMN IF NOT EXISTS trafego_minimo_por_perfil jsonb NOT NULL DEFAULT '{"imobiliaria": 4000, "construtora": 4000, "corretor": 2000}'::jsonb,
  ADD COLUMN IF NOT EXISTS sobre text NOT NULL DEFAULT '';

UPDATE public.wa_ia_config
SET trafego_minimo_por_perfil = jsonb_build_object('imobiliaria', trafego_minimo, 'construtora', trafego_minimo, 'corretor', 2000)
WHERE trafego_minimo IS DISTINCT FROM 4000;

NOTIFY pgrst, 'reload schema';
