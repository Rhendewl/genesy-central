-- =============================================================================
-- Landing pages (painel em /landing-pages, público em lp.genesycompany.com)
--
-- • lp_pastas: uma pasta por cliente.
-- • lp_paginas: a página (modelo, textos e imagens em `conteudo`, pixel, webhook).
-- • lp_leads: cada cadastro, com as respostas, a origem (UTM) e o resultado do
--   envio para o CRM do cliente (webhook).
-- • lp_visitas_dia: visitas por dia, para a taxa de conversão.
--
-- Acesso só pelas rotas do app com a service role: RLS ligado e nenhuma policy.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.lp_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.lp_pastas (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome               text NOT NULL DEFAULT '',
  agency_client_id   uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lp_pastas_owner_idx ON public.lp_pastas (owner_id, nome);

DROP TRIGGER IF EXISTS lp_pastas_updated_at ON public.lp_pastas;
CREATE TRIGGER lp_pastas_updated_at BEFORE UPDATE ON public.lp_pastas
  FOR EACH ROW EXECUTE FUNCTION public.lp_set_updated_at();

CREATE TABLE IF NOT EXISTS public.lp_paginas (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id                    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pasta_id                    uuid NOT NULL REFERENCES public.lp_pastas(id) ON DELETE CASCADE,
  slug                        text NOT NULL UNIQUE,
  nome                        text NOT NULL DEFAULT '',
  modelo                      text NOT NULL DEFAULT 'lancamento' CHECK (modelo IN ('lancamento', 'alto_padrao', 'oferta')),
  conteudo                    jsonb NOT NULL DEFAULT '{}'::jsonb,
  meta_pixel_id               text,
  meta_capi_token_encrypted   text,
  meta_test_event_code        text,
  webhook_url                 text,
  webhook_segredo             text,
  crm_pipeline_id             uuid,
  crm_stage_id                uuid,
  publicado                   boolean NOT NULL DEFAULT false,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lp_paginas_pasta_idx ON public.lp_paginas (pasta_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS lp_paginas_owner_idx ON public.lp_paginas (owner_id);

DROP TRIGGER IF EXISTS lp_paginas_updated_at ON public.lp_paginas;
CREATE TRIGGER lp_paginas_updated_at BEFORE UPDATE ON public.lp_paginas
  FOR EACH ROW EXECUTE FUNCTION public.lp_set_updated_at();

CREATE TABLE IF NOT EXISTS public.lp_leads (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pagina_id           uuid NOT NULL REFERENCES public.lp_paginas(id) ON DELETE CASCADE,
  owner_id            uuid NOT NULL,
  nome                text NOT NULL DEFAULT '',
  whatsapp            text NOT NULL DEFAULT '',
  email               text,
  respostas           jsonb NOT NULL DEFAULT '[]'::jsonb,
  origem              jsonb NOT NULL DEFAULT '{}'::jsonb,
  evento_id           text,
  webhook_status      text NOT NULL DEFAULT 'sem_webhook'
                      CHECK (webhook_status IN ('sem_webhook', 'pendente', 'enviado', 'falhou')),
  webhook_tentativas  integer NOT NULL DEFAULT 0,
  webhook_codigo      integer,
  webhook_erro        text,
  webhook_enviado_em  timestamptz,
  pixel_servidor      text,
  crm_lead_id         uuid,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lp_leads_pagina_idx ON public.lp_leads (pagina_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lp_leads_reenvio_idx ON public.lp_leads (created_at)
  WHERE webhook_status IN ('pendente', 'falhou');

CREATE TABLE IF NOT EXISTS public.lp_visitas_dia (
  pagina_id  uuid NOT NULL REFERENCES public.lp_paginas(id) ON DELETE CASCADE,
  dia        date NOT NULL,
  visitas    integer NOT NULL DEFAULT 0,
  PRIMARY KEY (pagina_id, dia)
);

-- Soma uma visita no dia (horário de Brasília). Chamado pela rota pública.
CREATE OR REPLACE FUNCTION public.lp_registrar_visita(p_pagina uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.lp_visitas_dia (pagina_id, dia, visitas)
  VALUES (p_pagina, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1)
  ON CONFLICT (pagina_id, dia) DO UPDATE SET visitas = public.lp_visitas_dia.visitas + 1;
$$;
REVOKE ALL ON FUNCTION public.lp_registrar_visita(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lp_registrar_visita(uuid) TO service_role;

ALTER TABLE public.lp_pastas      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lp_paginas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lp_leads       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lp_visitas_dia ENABLE ROW LEVEL SECURITY;

-- Imagens das páginas (fundo, logomarca e carrossel).
INSERT INTO storage.buckets (id, name, public)
VALUES ('lp-midia', 'lp-midia', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Reenvio automático dos webhooks que falharam, a cada 5 minutos. Reaproveita o
-- comando do job 'crm-lead-reminders-tick' (mesmo domínio e mesmo X-Cron-Secret).
DO $$
DECLARE
  base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; o reenvio automático dos webhooks das landing pages não foi agendado.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('lp-webhooks-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule(
    'lp-webhooks-tick',
    '*/5 * * * *',
    replace(base_command, '/api/cron/crm-reminders', '/api/cron/lp-webhooks')
  );
END $$;

NOTIFY pgrst, 'reload schema';
