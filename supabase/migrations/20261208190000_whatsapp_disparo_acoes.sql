-- Central do WhatsApp: ações no CRM depois que a mensagem do disparo sai
-- (mover o lead de etapa e criar um lembrete).
ALTER TABLE public.wa_disparos
  ADD COLUMN IF NOT EXISTS acoes jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Só um lembrete por disparo avisa no horário; os outros ficam no cartão do lead.
  ADD COLUMN IF NOT EXISTS lembrete_avisado boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
