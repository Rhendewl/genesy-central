-- Ritmo: ideias escritas pelos agentes. Chegam como "sugerida" e só entram na fila quando a pessoa usa.
CREATE TABLE IF NOT EXISTS public.ritmo_rodadas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origem       text NOT NULL DEFAULT 'agenda' CHECK (origem IN ('agenda', 'pedido')),
  dia          date NOT NULL,
  tema         text,
  pedida_em    timestamptz NOT NULL DEFAULT now(),
  entregue_em  timestamptz,
  quantidade   smallint NOT NULL DEFAULT 0,
  resumo       text,
  descartes    jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS ritmo_rodadas_pessoa_idx ON public.ritmo_rodadas (user_id, pedida_em DESC);
-- Uma rodada automática por dia, mesmo se dois ciclos do cron se cruzarem.
CREATE UNIQUE INDEX IF NOT EXISTS ritmo_rodadas_agenda_idx ON public.ritmo_rodadas (user_id, dia) WHERE origem = 'agenda';
ALTER TABLE public.ritmo_rodadas ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual';
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS rodada_id uuid REFERENCES public.ritmo_rodadas(id) ON DELETE SET NULL;
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS original jsonb;
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS motivo_descarte text;
ALTER TABLE public.ritmo_pautas DROP CONSTRAINT IF EXISTS ritmo_pautas_status_check;
ALTER TABLE public.ritmo_pautas ADD CONSTRAINT ritmo_pautas_status_check CHECK (status IN ('sugerida', 'pronta', 'gravada', 'publicada', 'descartada'));

ALTER TABLE public.ritmo_avisos ADD COLUMN IF NOT EXISTS ideias boolean NOT NULL DEFAULT true;

NOTIFY pgrst, 'reload schema';
