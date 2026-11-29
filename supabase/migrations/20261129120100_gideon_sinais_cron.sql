-- ═══════════════════════════════════════════════════════════════════════════════
-- Gideon — agenda o motor de sinais a cada hora (minuto 7).
--
-- Reaproveita o comando do job 'crm-lead-reminders-tick' (mesmo domínio e o
-- mesmo X-Cron-Secret) e só troca a rota. Assim o segredo não aparece aqui.
-- ═══════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE EXCEPTION 'Job crm-lead-reminders-tick não encontrado; agende /api/cron/gideon-sinais manualmente.';
  END IF;

  BEGIN
    PERFORM cron.unschedule('gideon-sinais-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  PERFORM cron.schedule(
    'gideon-sinais-tick',
    '7 * * * *',
    replace(base_command, '/api/cron/crm-reminders', '/api/cron/gideon-sinais')
  );
END $$;
