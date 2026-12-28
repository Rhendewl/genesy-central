-- =============================================================================
-- Central do WhatsApp › Grupo: sequências e convite de agenda nos eventos.
--
-- • sequencia_id / sequencia_ordem: blocos agendados juntos (texto, enquete,
--   evento, imagem) que saem em ordem, poucos segundos um depois do outro.
--   Postagem avulsa continua com sequencia_id nulo.
-- • evento_link_agenda: depois do evento nativo do WhatsApp, manda também um
--   texto com o link "adicionar à agenda" (Google Agenda). O evento nativo pode
--   não aparecer em alguns aparelhos quando sai pelo AstraCalls.
-- =============================================================================

ALTER TABLE public.wa_grupo_posts
  ADD COLUMN IF NOT EXISTS sequencia_id uuid,
  ADD COLUMN IF NOT EXISTS sequencia_ordem smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS evento_link_agenda boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS wa_grupo_posts_sequencia ON public.wa_grupo_posts (sequencia_id, sequencia_ordem) WHERE sequencia_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
