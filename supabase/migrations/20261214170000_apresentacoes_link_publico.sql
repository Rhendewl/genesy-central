-- Link público das apresentações: token na própria linha; a rota
-- /api/public/apresentacoes/[token] lê sem sessão (service role) e devolve só
-- o que o palco precisa. Vazio = não compartilhada.
ALTER TABLE public.apresentacoes ADD COLUMN IF NOT EXISTS link_token text;
CREATE UNIQUE INDEX IF NOT EXISTS apresentacoes_link_token_idx ON public.apresentacoes (link_token) WHERE link_token IS NOT NULL;
NOTIFY pgrst, 'reload schema';
