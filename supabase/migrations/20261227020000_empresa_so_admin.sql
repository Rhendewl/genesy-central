-- Informação da empresa só para administradores e sócios: clientes, contratos, dinheiro, anúncios,
-- chaves de integração, portais, coletas, metas e automações. Tabela nova desse tipo precisa da mesma regra.
DO $$
DECLARE t text; p record;
BEGIN
  FOR p IN SELECT tablename, policyname FROM pg_policies WHERE schemaname='public'
    AND policyname IN ('so_financeiro','so_trafego','receitas_ler','receitas_criar','receitas_editar','receitas_apagar','so_admin') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
  FOREACH t IN ARRAY ARRAY[
    'agency_clients','contracts','contract_profiles','contract_templates','client_contract_documents','client_contract_signers','client_cost_shares','clientes_recorrentes','nps_records',
    'revenues','recurring_revenues','expenses','financial_goals','lancamentos','collections','categories',
    'ad_platform_accounts','campaigns','campaign_metrics','campaign_geo_metrics','meta_adsets','meta_ads','meta_ad_metrics','creative_readings','market_indicators',
    'traffic_client_settings','traffic_costs','traffic_monthly_goals','investimentos_diarios',
    'client_commercial_analyses','commercial_automation_checks','commercial_brokers','commercial_collection_deliveries','commercial_collection_skips','commercial_collections','commercial_intelligence_settings','commercial_responses','commercial_templates',
    'marketing_vgv_campaign_performance','marketing_vgv_forms','marketing_vgv_sales','portals','portal_accounts','portal_access_tokens',
    'meta_tokens','meta_page_subscriptions','meta_form_subscriptions','meta_sync_logs','integrations','company_profile','security_settings','user_invites',
    'performance_gamification_settings','performance_role_configs','crm_goals','workspace_note_folders',
    'workflow_automations','workflow_actions','workflow_conditions','workflow_execution_log','workflow_jobs'
  ] LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('CREATE POLICY so_admin ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.current_member_has_full_crm_access()))', t);
    END IF;
  END LOOP;
END $$;

DROP POLICY IF EXISTS registros_so_admin ON public.security_logs;
CREATE POLICY registros_so_admin ON public.security_logs AS RESTRICTIVE FOR SELECT TO authenticated USING ((SELECT public.current_member_has_full_crm_access()));

-- Avisos: cada um lê só os seus.
DROP POLICY IF EXISTS so_os_meus ON public.workflow_notifications;
CREATE POLICY so_os_meus ON public.workflow_notifications AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.current_member_has_full_crm_access()) OR recipient_user_id IN (SELECT id FROM public.user_profiles WHERE auth_user_id = auth.uid()));

-- Formulários: os nomes citam clientes. A página pública usa o servidor e não depende disto.
DROP POLICY IF EXISTS so_admin_ou_autor ON public.forms;
CREATE POLICY so_admin_ou_autor ON public.forms AS RESTRICTIVE FOR SELECT TO authenticated, anon
  USING (user_id = auth.uid() OR (SELECT public.current_member_has_full_crm_access()));

CREATE OR REPLACE FUNCTION public.mensalidades_dos_clientes()
RETURNS TABLE (client_id uuid, monthly_fee numeric) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.monthly_fee::numeric FROM public.agency_clients c
  WHERE c.user_id = public.effective_owner_id() AND (SELECT public.current_member_has_full_crm_access());
$$;
DROP FUNCTION IF EXISTS public.membro_tem_modulo(text[]);
NOTIFY pgrst, 'reload schema';
