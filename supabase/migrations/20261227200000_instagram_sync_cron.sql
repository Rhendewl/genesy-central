-- A sincronização dos posts do Instagram só rodava à mão (botão no Marketing) ou pelo cron da Vercel, que não existe no Coolify.
-- Agenda /api/cron/instagram-sync a cada 30 min, reaproveitando o comando (URL e segredo) do job crm-lead-reminders-tick.
DO $$
DECLARE base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; agende /api/cron/instagram-sync manualmente.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('instagram-sync-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule('instagram-sync-tick', '*/30 * * * *', replace(base_command, '/api/cron/crm-reminders', '/api/cron/instagram-sync'));
END $$;
