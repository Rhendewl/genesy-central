-- Sequência de WhatsApp (AstraCalls) para leads de landing page.
-- Hoje: Guia do Impulsionar (genesycompany.com/impulsionar).
--   passo 0: PDF do guia com legenda de apresentação (lead novo: em até 1 min)
--   passo 1: pergunta aberta sobre a experiência do lead (3 min depois)
--   passo 2: acompanhamento no dia seguinte, em horário comercial (só se não respondeu)
-- Uma resposta do lead (webhook do AstraCalls) encerra a sequência e avisa o dono.
-- Leads antigos entram como "queued" e o worker libera aos poucos, em horário comercial.

CREATE OR REPLACE FUNCTION public.whatsapp_normalize_phone(raw text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN d ~ '^55[0-9]{10,11}$' THEN d
    WHEN d ~ '^[0-9]{10,11}$' THEN '55' || d
    ELSE NULL
  END
  FROM (SELECT ltrim(regexp_replace(coalesce(raw, ''), '\D', '', 'g'), '0') AS d) s;
$$;

-- DDD + últimos 8 dígitos: ignora o 9º dígito na hora de comparar números.
CREATE OR REPLACE FUNCTION public.whatsapp_phone_match_key(raw text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p IS NULL THEN NULL ELSE substr(p, 3, 2) || right(p, 8) END
  FROM (SELECT public.whatsapp_normalize_phone(raw) AS p) s;
$$;

CREATE TABLE IF NOT EXISTS public.whatsapp_lead_sequences (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL,
  sequence_key     text NOT NULL,
  origin           text NOT NULL CHECK (origin IN ('novo', 'antigo')),
  lead_id          uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  site_lead_id     uuid,
  name             text,
  phone            text NOT NULL,
  match_key        text NOT NULL,
  jid              text,
  lid              text,
  status           text NOT NULL DEFAULT 'active'
                   CHECK (status IN ('queued', 'active', 'replied', 'completed', 'invalid', 'failed', 'stopped')),
  step             integer NOT NULL DEFAULT 0,
  next_run_at      timestamptz,
  started_at       timestamptz,
  attempts         integer NOT NULL DEFAULT 0,
  processing_until timestamptz,
  replied_at       timestamptz,
  last_reply       text,
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, sequence_key, match_key)
);
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_due_idx ON public.whatsapp_lead_sequences (next_run_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_queued_idx ON public.whatsapp_lead_sequences (created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_match_idx ON public.whatsapp_lead_sequences (match_key);
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_jid_idx ON public.whatsapp_lead_sequences (jid);
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_lid_idx ON public.whatsapp_lead_sequences (lid);
CREATE INDEX IF NOT EXISTS whatsapp_lead_sequences_lead_idx ON public.whatsapp_lead_sequences (lead_id);

CREATE TABLE IF NOT EXISTS public.whatsapp_lead_messages (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_id   uuid NOT NULL REFERENCES public.whatsapp_lead_sequences(id) ON DELETE CASCADE,
  step          integer NOT NULL,
  message_id    text NOT NULL,
  wa_message_id text,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  content       text,
  error         text,
  sent_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sequence_id, step)
);

-- Eventos crus do webhook: só de leads da sequência ou com formato não reconhecido (diagnóstico).
-- O worker apaga os com mais de 14 dias.
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event               text,
  payload             jsonb NOT NULL,
  matched_sequence_id uuid REFERENCES public.whatsapp_lead_sequences(id) ON DELETE SET NULL,
  received_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_webhook_events_received_idx ON public.whatsapp_webhook_events (received_at);

ALTER TABLE public.whatsapp_lead_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_lead_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_lead_sequences, public.whatsapp_lead_messages, public.whatsapp_webhook_events FROM anon, authenticated;
GRANT ALL ON public.whatsapp_lead_sequences, public.whatsapp_lead_messages, public.whatsapp_webhook_events TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net')
     AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'webhook_delivery_cron_secret') THEN
    BEGIN PERFORM cron.unschedule('whatsapp-nurture-tick'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule(
      'whatsapp-nurture-tick', '* * * * *',
      $cron$
      SELECT net.http_post(
        url := 'https://dash.genesycompany.com/api/cron/whatsapp-nurture',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'X-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'webhook_delivery_cron_secret' LIMIT 1)
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 55000
      );
      $cron$
    );
  ELSE
    RAISE NOTICE 'pg_cron, pg_net ou o segredo webhook_delivery_cron_secret não estão disponíveis: agende a rota manualmente.';
  END IF;
END $$;
