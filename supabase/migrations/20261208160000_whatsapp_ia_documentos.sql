-- Atendimento por IA: documentos de referência (.md, .txt, .pdf). O texto é extraído no envio
-- e guardado aqui; a IA lê os documentos ativos antes de cada resposta. Aditivo.
CREATE TABLE IF NOT EXISTS public.wa_ia_documentos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome        text NOT NULL,
  tipo        text NOT NULL CHECK (tipo IN ('md', 'txt', 'pdf')),
  texto       text NOT NULL,
  caracteres  integer NOT NULL,
  ativo       boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_ia_documentos_owner_idx ON public.wa_ia_documentos (owner_id, created_at);
ALTER TABLE public.wa_ia_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_ia_documentos FROM anon, authenticated;
GRANT ALL ON public.wa_ia_documentos TO service_role;

-- Observações do dono para a IA (correções de tom, erros vistos nos atendimentos).
-- Ela lê as ativas antes de cada resposta.
CREATE TABLE IF NOT EXISTS public.wa_ia_observacoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  texto       text NOT NULL,
  autor       text,
  ativo       boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_ia_observacoes_owner_idx ON public.wa_ia_observacoes (owner_id, created_at);
ALTER TABLE public.wa_ia_observacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_ia_observacoes FROM anon, authenticated;
GRANT ALL ON public.wa_ia_observacoes TO service_role;

NOTIFY pgrst, 'reload schema';
