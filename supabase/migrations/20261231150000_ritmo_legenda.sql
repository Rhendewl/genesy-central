-- Legenda do post (com hashtags) entregue junto com a pauta. Na frase, a legenda continua no roteiro.
ALTER TABLE public.ritmo_pautas ADD COLUMN IF NOT EXISTS legenda text;
NOTIFY pgrst, 'reload schema';
