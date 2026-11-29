-- ═══════════════════════════════════════════════════════════════════════════════
-- Gideon como agente: fila de pedidos entre a plataforma e a sessão "gideon"
-- (Claude Code no servidor dos agentes, plano Max — sem chave de API).
--
-- A plataforma grava o pedido (pergunta do chat ou "ler dados" de uma tela);
-- o servidor dos agentes pega os pendentes (gideon_claim_pedidos), entrega à
-- sessão e devolve a resposta pela rota /api/gideon/agente/responder.
-- Escrita sem $$ para rodar no SQL Editor do Supabase self-hosted.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.gideon_pedidos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome          text,
  tipo          text NOT NULL DEFAULT 'chat' CHECK (tipo IN ('chat', 'leitura')),
  contexto      jsonb,
  historico     jsonb NOT NULL DEFAULT '[]'::jsonb,
  pergunta      text NOT NULL,
  status        text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'entregue', 'respondido', 'erro', 'expirado')),
  resposta      jsonb,
  chave_cache   text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  entregue_at   timestamptz,
  respondido_at timestamptz
);
CREATE INDEX IF NOT EXISTS gideon_pedidos_fila_idx ON public.gideon_pedidos (owner_id, status, created_at);
CREATE INDEX IF NOT EXISTS gideon_pedidos_cache_idx ON public.gideon_pedidos (owner_id, chave_cache, respondido_at DESC) WHERE chave_cache IS NOT NULL;

ALTER TABLE public.gideon_pedidos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gideon_pedidos_proprio_select ON public.gideon_pedidos;
CREATE POLICY gideon_pedidos_proprio_select ON public.gideon_pedidos
  FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT SELECT ON public.gideon_pedidos TO authenticated;

-- Sinal de vida da sessão: atualizado a cada busca do servidor dos agentes.
CREATE TABLE IF NOT EXISTS public.gideon_agente_status (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  visto_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gideon_agente_status ENABLE ROW LEVEL SECURITY;

-- Entrega os pendentes uma única vez (o servidor dos agentes chama a cada poucos segundos).
CREATE OR REPLACE FUNCTION public.gideon_claim_pedidos(p_owner uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS '
  WITH vivo AS (
    INSERT INTO public.gideon_agente_status (owner_id, visto_em) VALUES (p_owner, now())
    ON CONFLICT (owner_id) DO UPDATE SET visto_em = now()
    RETURNING 1
  ), vencidos AS (
    UPDATE public.gideon_pedidos SET status = ''expirado''
    WHERE owner_id = p_owner AND status IN (''pendente'', ''entregue'') AND created_at < now() - interval ''15 minutes''
    RETURNING id
  ), pegos AS (
    UPDATE public.gideon_pedidos SET status = ''entregue'', entregue_at = now()
    WHERE id IN (
      SELECT id FROM public.gideon_pedidos
      WHERE owner_id = p_owner AND status = ''pendente'' AND created_at >= now() - interval ''15 minutes''
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 5
    )
    RETURNING id, tipo, nome, contexto, historico, pergunta, created_at
  )
  SELECT jsonb_build_object(
    ''pedidos'', COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at) FROM pegos p), ''[]''::jsonb),
    ''expirados'', (SELECT count(*) FROM vencidos),
    ''vivo'', (SELECT count(*) FROM vivo) > 0
  )
';
REVOKE ALL ON FUNCTION public.gideon_claim_pedidos(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gideon_claim_pedidos(uuid) TO service_role;

COMMENT ON TABLE public.gideon_pedidos IS 'Pedidos ao Gideon (chat e leituras de tela) respondidos pela sessão do agente no servidor.';

NOTIFY pgrst, 'reload schema';
