-- Obra Digital aprende com os posts: a plataforma decupa cada post (quadros, cortes, fala transcrita pelo Whisper),
-- o agente de segunda olha a folha de quadros e grava uma ficha (cenário, roupa, gancho...), e as pautas novas
-- dizem em que post se inspiraram e como gravar. Lido e gravado só pela API e pelo conector.
CREATE TABLE IF NOT EXISTS public.ritmo_post_analise (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  media_id      uuid NOT NULL UNIQUE REFERENCES public.marketing_instagram_media(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'decupado', 'analisado', 'erro')),
  tentativas    smallint NOT NULL DEFAULT 0,
  folha_url     text,
  quadros       jsonb NOT NULL DEFAULT '[]'::jsonb,
  duracao       numeric,
  cortes        integer,
  laminas       integer,
  transcricao   text,
  ficha         jsonb,
  erro          text,
  decupado_em   timestamptz,
  analisado_em  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ritmo_post_analise_owner_status_idx ON public.ritmo_post_analise (owner_id, status);
ALTER TABLE public.ritmo_post_analise ENABLE ROW LEVEL SECURITY;

-- Em que post a pauta se inspirou ({ media_id, link, legenda, nota, motivo }) e como gravar.
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS inspiracao jsonb;
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS gravacao text;
-- Pedidos do dono vindos dos botões da Leitura ("fazer outro assim"), lidos pelo agente na rodada seguinte.
ALTER TABLE public.ritmo_avisos ADD COLUMN IF NOT EXISTS pedidos jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Decupa um post por vez, a cada 10 minutos (reaproveita a URL e o segredo do job crm-lead-reminders-tick).
DO $$
DECLARE base_command text;
BEGIN
  SELECT command INTO base_command FROM cron.job WHERE jobname = 'crm-lead-reminders-tick';
  IF base_command IS NULL OR position('/api/cron/crm-reminders' in base_command) = 0 THEN
    RAISE NOTICE 'Job crm-lead-reminders-tick não encontrado; agende /api/cron/ritmo-decupar manualmente.';
    RETURN;
  END IF;
  BEGIN
    PERFORM cron.unschedule('ritmo-decupar-tick');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM cron.schedule('ritmo-decupar-tick', '*/10 * * * *', replace(base_command, '/api/cron/crm-reminders', '/api/cron/ritmo-decupar'));
END $$;

NOTIFY pgrst, 'reload schema';
