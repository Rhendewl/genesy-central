-- Landing page "A Semana do Corretor" (genesycompany.com/semana) no módulo Site Genesy.
-- Mesmo dono, pipeline, etapa, responsável, valor e Pixel da página "Guia do Impulsionar".
insert into public.site_analytics_settings (
  user_id, site_key, name, domain, sort_order,
  crm_pipeline_id, crm_stage_id, assigned_to, deal_value,
  meta_pixel_enabled, meta_pixel_id, meta_capi_token_encrypted
)
select
  base.user_id, 'semana-do-corretor', 'A Semana do Corretor', 'genesycompany.com/semana', 30,
  base.crm_pipeline_id, base.crm_stage_id, base.assigned_to, base.deal_value,
  base.meta_pixel_enabled, base.meta_pixel_id, base.meta_capi_token_encrypted
from public.site_analytics_settings base
where base.site_key = 'guia-impulsionar'
on conflict (user_id, site_key) do nothing;
