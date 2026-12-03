-- Análise Comercial: o corretor pode se identificar pelo próprio link, sem cadastro prévio.
-- E-mail passa a ser opcional (só quem tem e-mail recebe o link por e-mail).

ALTER TABLE public.commercial_brokers
  ALTER COLUMN email DROP NOT NULL;

ALTER TABLE public.commercial_brokers
  ADD COLUMN IF NOT EXISTS self_registered boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.commercial_brokers.email IS
  'Opcional. Sem e-mail, o corretor responde pelo link, mas não recebe os envios automáticos.';
COMMENT ON COLUMN public.commercial_brokers.self_registered IS
  'true quando o corretor se identificou digitando o nome no formulário público.';

NOTIFY pgrst, 'reload schema';
