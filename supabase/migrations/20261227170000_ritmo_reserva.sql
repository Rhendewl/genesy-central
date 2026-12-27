-- Reserva da rodada: o agente deixa 8 pautas a mais, escondidas; "Adiantar entrega" solta todas de uma vez.
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS reserva boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS ritmo_pautas_reserva_idx ON public.ritmo_pautas (user_id) WHERE reserva;
NOTIFY pgrst, 'reload schema';
