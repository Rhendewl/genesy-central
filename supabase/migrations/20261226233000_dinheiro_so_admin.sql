-- Dados de dinheiro só para admin (ou quem recebeu a permissão do módulo).
CREATE OR REPLACE FUNCTION public.membro_tem_modulo(p_chaves text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.current_member_has_full_crm_access() OR EXISTS (
    SELECT 1 FROM public.user_profiles p
    WHERE p.auth_user_id = auth.uid() AND p.is_active AND (
      to_jsonb(p.permissions) ?| p_chaves
      -- "marketing" sem submódulo marcado libera todos, inclusive o tráfego.
      OR ('marketing.trafego' = ANY (p_chaves) AND to_jsonb(p.permissions) ? 'marketing'
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(to_jsonb(p.permissions)) x WHERE x LIKE 'marketing.%'))
    )
  );
$$;
REVOKE ALL ON FUNCTION public.membro_tem_modulo(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.membro_tem_modulo(text[]) TO authenticated, service_role;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['expenses','financial_goals','recurring_revenues','clientes_recorrentes','lancamentos','client_cost_shares','collections'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS so_financeiro ON public.%I', t);
    EXECUTE format('CREATE POLICY so_financeiro ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY[''financeiro''])))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['campaign_metrics','campaign_geo_metrics','meta_ad_metrics','traffic_costs','investimentos_diarios','traffic_monthly_goals'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS so_trafego ON public.%I', t);
    EXECUTE format('CREATE POLICY so_trafego ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY[''trafego'',''clientes'',''portais'',''performance'',''marketing.trafego'',''marketing.inteligencia''])))', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS so_financeiro ON public.contracts;
CREATE POLICY so_financeiro ON public.contracts AS RESTRICTIVE FOR ALL TO authenticated
  USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['financeiro','clientes'])));

-- Receitas: quem vende pelo CRM ainda lança e confere a receita do próprio lead, e nada além dela.
DROP POLICY IF EXISTS receitas_ler ON public.revenues;
DROP POLICY IF EXISTS receitas_criar ON public.revenues;
DROP POLICY IF EXISTS receitas_editar ON public.revenues;
DROP POLICY IF EXISTS receitas_apagar ON public.revenues;
CREATE POLICY receitas_ler ON public.revenues AS RESTRICTIVE FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['financeiro'])) OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = revenues.lead_id));
CREATE POLICY receitas_criar ON public.revenues AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['financeiro'])) OR EXISTS (SELECT 1 FROM public.leads l WHERE l.id = revenues.lead_id));
CREATE POLICY receitas_editar ON public.revenues AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['financeiro'])));
CREATE POLICY receitas_apagar ON public.revenues AS RESTRICTIVE FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR (SELECT public.membro_tem_modulo(ARRAY['financeiro'])));

NOTIFY pgrst, 'reload schema';
