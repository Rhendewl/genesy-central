-- Ritmo: pautas de conteúdo de cada pessoa, preferências de aviso e registro do que já foi avisado.
-- Lido e gravado só pela API (/api/ritmo) e pelo cron (/api/cron/ritmo-avisos).
CREATE TABLE IF NOT EXISTS public.ritmo_pautas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo           text NOT NULL CHECK (tipo IN ('reel', 'carrossel', 'stories')),
  titulo         text NOT NULL,
  aberturas      text[] NOT NULL DEFAULT '{}',
  abertura       smallint NOT NULL DEFAULT 0,
  roteiro        text NOT NULL DEFAULT '',
  porque         text,
  observacao     text,
  fontes         jsonb NOT NULL DEFAULT '[]'::jsonb,
  segundos       smallint,
  publicar_em    timestamptz,
  status         text NOT NULL DEFAULT 'pronta' CHECK (status IN ('pronta', 'gravada', 'publicada', 'descartada')),
  gravada_em     timestamptz,
  publicada_em   timestamptz,
  ig_media_id    text,
  ig_permalink   text,
  ig_ignorar     text[] NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ritmo_pautas_pessoa_idx ON public.ritmo_pautas (user_id, status, publicar_em);

CREATE TABLE IF NOT EXISTS public.ritmo_avisos (
  user_id       uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ativo         boolean NOT NULL DEFAULT true,
  hora          text NOT NULL DEFAULT '09:00',
  tom           text NOT NULL DEFAULT 'direto' CHECK (tom IN ('leve', 'direto', 'firme')),
  relembrar     boolean NOT NULL DEFAULT true,
  domingo       boolean NOT NULL DEFAULT true,
  instagram     text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ritmo_avisos_enviados (
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chave       text NOT NULL,
  dia         date NOT NULL,
  titulo      text NOT NULL,
  aceitos     smallint NOT NULL DEFAULT 0,
  enviado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, chave)
);

ALTER TABLE public.ritmo_pautas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ritmo_avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ritmo_avisos_enviados ENABLE ROW LEVEL SECURITY;

-- A cada 5 minutos, com o mesmo comando (endereço e segredo) dos lembretes do CRM.
DO $$
DECLARE base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; agende /api/cron/ritmo-avisos manualmente.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('ritmo-avisos-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule('ritmo-avisos-tick', '*/5 * * * *', replace(base_command, '/api/cron/crm-reminders', '/api/cron/ritmo-avisos'));
END $$;

NOTIFY pgrst, 'reload schema';
