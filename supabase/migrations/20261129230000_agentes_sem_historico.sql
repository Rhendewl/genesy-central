-- ═══════════════════════════════════════════════════════════════════════════════
-- Sem histórico: a conversa com os agentes e os pedidos do Gideon não ficam
-- guardados. A limpeza roda junto com a busca do servidor dos agentes (a cada
-- poucos segundos), então nada se acumula:
--   - conversa com Alfred/Bruce: some 24 h depois (dá tempo de ver a resposta);
--   - pedidos do Gideon (chat e leituras): somem 2 dias depois (a leitura do dia
--     continua guardada para reabrir na hora).
-- Escrita sem $$ para rodar no SQL Editor do Supabase self-hosted.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.agentes_claim_mensagens(p_owner uuid, p_agentes text[])
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS '
  WITH limpas AS (
    DELETE FROM public.agentes_mensagens
    WHERE owner_id = p_owner AND created_at < now() - interval ''24 hours''
    RETURNING id
  ), pegas AS (
    UPDATE public.agentes_mensagens SET status = ''entregue'', entregue_at = now()
    WHERE id IN (
      SELECT id FROM public.agentes_mensagens
      WHERE owner_id = p_owner AND direcao = ''para_agente'' AND status = ''pendente'' AND agente = ANY(p_agentes)
        AND created_at >= now() - interval ''24 hours''
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 10
    )
    RETURNING id, agente, origem, autor_nome, texto, created_at
  )
  SELECT jsonb_build_object(
    ''mensagens'', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at) FROM pegas m), ''[]''::jsonb),
    ''limpas'', (SELECT count(*) FROM limpas)
  )
';

CREATE OR REPLACE FUNCTION public.gideon_claim_pedidos(p_owner uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS '
  WITH vivo AS (
    INSERT INTO public.gideon_agente_status (owner_id, visto_em) VALUES (p_owner, now())
    ON CONFLICT (owner_id) DO UPDATE SET visto_em = now()
    RETURNING 1
  ), limpos AS (
    DELETE FROM public.gideon_pedidos
    WHERE owner_id = p_owner AND created_at < now() - interval ''2 days''
    RETURNING id
  ), vencidos AS (
    UPDATE public.gideon_pedidos SET status = ''expirado''
    WHERE owner_id = p_owner AND status IN (''pendente'', ''entregue'')
      AND created_at < now() - interval ''15 minutes'' AND created_at >= now() - interval ''2 days''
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
    ''limpos'', (SELECT count(*) FROM limpos),
    ''vivo'', (SELECT count(*) FROM vivo) > 0
  )
';

-- Limpa agora o que já passou do prazo.
DELETE FROM public.agentes_mensagens WHERE created_at < now() - interval '24 hours';
DELETE FROM public.gideon_pedidos WHERE created_at < now() - interval '2 days';

NOTIFY pgrst, 'reload schema';
