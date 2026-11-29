-- ═══════════════════════════════════════════════════════════════════════════════
-- Conversa com os agentes (Alfred, Bruce) pela plataforma
--
-- Mensagens para o agente (escritas no módulo Agentes ou pedidas pelo Gideon,
-- sempre depois de a pessoa confirmar) ficam pendentes; o servidor dos agentes
-- pega (agentes_claim_mensagens) e escreve na sessão tmux do agente. O agente
-- responde pela rota /api/agentes/agente/responder e a resposta aparece aqui.
-- Escrita sem $$ para rodar no SQL Editor do Supabase self-hosted.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.agentes_mensagens (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agente         text NOT NULL CHECK (agente IN ('alfred', 'bruce')),
  direcao        text NOT NULL CHECK (direcao IN ('para_agente', 'do_agente')),
  origem         text NOT NULL DEFAULT 'plataforma' CHECK (origem IN ('plataforma', 'gideon', 'agente')),
  autor_user_id  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  autor_nome     text,
  texto          text NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 4000),
  responde_a     uuid REFERENCES public.agentes_mensagens(id) ON DELETE SET NULL,
  status         text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'entregue', 'respondida', 'registrada')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  entregue_at    timestamptz
);
CREATE INDEX IF NOT EXISTS agentes_mensagens_conversa_idx ON public.agentes_mensagens (owner_id, agente, created_at DESC);
CREATE INDEX IF NOT EXISTS agentes_mensagens_fila_idx ON public.agentes_mensagens (owner_id, status, created_at) WHERE direcao = 'para_agente';

ALTER TABLE public.agentes_mensagens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agentes_mensagens_admin_select ON public.agentes_mensagens;
CREATE POLICY agentes_mensagens_admin_select ON public.agentes_mensagens
  FOR SELECT TO authenticated USING (public.is_admin_of_owner(owner_id));
GRANT SELECT ON public.agentes_mensagens TO authenticated;

-- Entrega as mensagens pendentes uma única vez (o servidor dos agentes chama a cada poucos segundos).
-- Só entrega para os agentes com a sessão ligada (p_agentes), para nada se perder.
CREATE OR REPLACE FUNCTION public.agentes_claim_mensagens(p_owner uuid, p_agentes text[])
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS '
  WITH pegas AS (
    UPDATE public.agentes_mensagens SET status = ''entregue'', entregue_at = now()
    WHERE id IN (
      SELECT id FROM public.agentes_mensagens
      WHERE owner_id = p_owner AND direcao = ''para_agente'' AND status = ''pendente'' AND agente = ANY(p_agentes)
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 10
    )
    RETURNING id, agente, origem, autor_nome, texto, created_at
  )
  SELECT jsonb_build_object(''mensagens'', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at) FROM pegas m), ''[]''::jsonb))
';
REVOKE ALL ON FUNCTION public.agentes_claim_mensagens(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agentes_claim_mensagens(uuid, text[]) TO service_role;

COMMENT ON TABLE public.agentes_mensagens IS 'Conversa da plataforma (e do Gideon) com os agentes do Telegram: pedidos e respostas.';

NOTIFY pgrst, 'reload schema';
