-- =============================================================================
-- Ao Vivo — terceira etapa
--
-- • Banner e lista de benefícios na página de inscrição.
-- • Palavras bloqueadas: a mensagem aparece só para quem enviou.
-- • Contador de quem está assistindo (sempre o número real): mostrar ou não,
--   e a partir de quantas pessoas.
-- • Bucket público para as imagens do Ao Vivo.
-- =============================================================================

ALTER TABLE public.aovivo_eventos
  ADD COLUMN IF NOT EXISTS banner_url           text,
  ADD COLUMN IF NOT EXISTS beneficios           jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS palavras_bloqueadas  text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contador             jsonb NOT NULL DEFAULT '{"mostrar": true, "minimo": 0}'::jsonb;

ALTER TABLE public.aovivo_mensagens
  ADD COLUMN IF NOT EXISTS oculta boolean NOT NULL DEFAULT false;

INSERT INTO storage.buckets (id, name, public)
VALUES ('aovivo-midia', 'aovivo-midia', true)
ON CONFLICT (id) DO UPDATE SET public = true;

NOTIFY pgrst, 'reload schema';
