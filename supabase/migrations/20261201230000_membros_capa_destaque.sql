-- Capa do módulo: texto menor + palavras em destaque (opcionais).
ALTER TABLE public.membros_modulos
  ADD COLUMN IF NOT EXISTS capa_texto text,
  ADD COLUMN IF NOT EXISTS capa_destaque text;

NOTIFY pgrst, 'reload schema';
