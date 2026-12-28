-- Obra Digital: formato "frase" (foto de um caderno com uma frase escrita à mão).
-- As frases ficam em "aberturas" (5 a 8) e o roteiro é a legenda. Fica fora da meta da semana.
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'public.ritmo_pautas'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%tipo%' LOOP
    EXECUTE format('ALTER TABLE public.ritmo_pautas DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE public.ritmo_pautas ADD CONSTRAINT ritmo_pautas_tipo_check CHECK (tipo IN ('reel', 'carrossel', 'stories', 'frase'));
NOTIFY pgrst, 'reload schema';
