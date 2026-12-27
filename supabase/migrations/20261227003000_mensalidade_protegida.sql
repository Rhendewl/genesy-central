-- A mensalidade do cliente só chega a administradores e a quem tem Clientes ou Financeiro.
CREATE OR REPLACE FUNCTION public.mensalidades_dos_clientes()
RETURNS TABLE (client_id uuid, monthly_fee numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.monthly_fee::numeric FROM public.agency_clients c
  WHERE c.user_id = public.effective_owner_id()
    AND (c.user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['clientes','financeiro'])));
$$;
REVOKE ALL ON FUNCTION public.mensalidades_dos_clientes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mensalidades_dos_clientes() TO authenticated, service_role;

-- Leitura coluna a coluna, sem monthly_fee. Coluna nova em agency_clients precisa entrar aqui com GRANT SELECT (coluna).
DO $$
DECLARE colunas text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ') INTO colunas
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'agency_clients' AND column_name <> 'monthly_fee';
  REVOKE SELECT ON public.agency_clients FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.agency_clients TO anon, authenticated', colunas);
END $$;

NOTIFY pgrst, 'reload schema';
