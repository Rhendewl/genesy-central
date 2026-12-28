-- Canteiro de Ideias: o caminhão só entra na primeira vez que o dono abre a Torre depois de uma rodada entregue.
ALTER TABLE public.ritmo_rodadas ADD COLUMN IF NOT EXISTS apresentada_em timestamptz;
NOTIFY pgrst, 'reload schema';
