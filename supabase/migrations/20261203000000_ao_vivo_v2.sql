-- =============================================================================
-- Ao Vivo — segunda etapa
--
-- • Sessões passam a ser cadastradas uma a uma (data, início e término);
--   a coluna agenda fica sem uso.
-- • Lembretes no WhatsApp, pixel do Meta e webhook de vendas por evento.
-- • Por inscrição: até onde assistiu, clique na oferta, compra e lembretes enviados.
-- • Job a cada minuto para os lembretes (mesmo segredo do crm-lead-reminders-tick).
-- =============================================================================

ALTER TABLE public.aovivo_eventos
  ADD COLUMN IF NOT EXISTS lembretes      jsonb NOT NULL DEFAULT '{"confirmacao": true, "dia": true, "hora": true, "inicio": true, "ativo": false}'::jsonb,
  ADD COLUMN IF NOT EXISTS meta_pixel_id  text,
  ADD COLUMN IF NOT EXISTS webhook_chave  text;

UPDATE public.aovivo_eventos
   SET webhook_chave = encode(gen_random_uuid()::text::bytea, 'hex')
 WHERE webhook_chave IS NULL;

ALTER TABLE public.aovivo_inscricoes
  ADD COLUMN IF NOT EXISTS assistiu_ate_seg    integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS clicou_oferta_em    timestamptz,
  ADD COLUMN IF NOT EXISTS comprou_em          timestamptz,
  ADD COLUMN IF NOT EXISTS valor_compra        numeric(12,2),
  ADD COLUMN IF NOT EXISTS lembretes_enviados  text[] NOT NULL DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS aovivo_sessoes_inicio_idx ON public.aovivo_sessoes (inicio);

DO $$
DECLARE
  base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; agende /api/cron/aovivo-lembretes manualmente.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('aovivo-lembretes-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule(
    'aovivo-lembretes-tick',
    '* * * * *',
    replace(base_command, '/api/cron/crm-reminders', '/api/cron/aovivo-lembretes')
  );
END $$;

NOTIFY pgrst, 'reload schema';
