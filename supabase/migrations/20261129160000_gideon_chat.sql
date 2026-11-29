-- ═══════════════════════════════════════════════════════════════════════════════
-- Gideon — chat: histórico de ações e controle de custo
--
-- gideon_acoes: tudo o que o Gideon gravou pelo chat (tarefa, nota, lançamento),
--               com quem pediu e o resultado. Só leitura para admins.
-- gideon_uso:   tokens e custo estimado por mês, para o teto mensal de IA.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.gideon_acoes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_user_id  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  tool           text NOT NULL,
  args           jsonb NOT NULL DEFAULT '{}'::jsonb,
  resumo         text NOT NULL,
  status         text NOT NULL CHECK (status IN ('feita', 'erro')),
  resultado      jsonb,
  erro           text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gideon_acoes_owner_idx ON public.gideon_acoes (owner_id, created_at DESC);

ALTER TABLE public.gideon_acoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gideon_acoes_admin_select ON public.gideon_acoes;
CREATE POLICY gideon_acoes_admin_select ON public.gideon_acoes
  FOR SELECT TO authenticated USING (public.is_admin_of_owner(owner_id));
GRANT SELECT ON public.gideon_acoes TO authenticated;

CREATE TABLE IF NOT EXISTS public.gideon_uso (
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mes            text NOT NULL,
  chamadas       integer NOT NULL DEFAULT 0,
  input_tokens   bigint NOT NULL DEFAULT 0,
  output_tokens  bigint NOT NULL DEFAULT 0,
  custo_usd      numeric(10, 4) NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, mes)
);

ALTER TABLE public.gideon_uso ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gideon_uso_admin_select ON public.gideon_uso;
CREATE POLICY gideon_uso_admin_select ON public.gideon_uso
  FOR SELECT TO authenticated USING (public.is_admin_of_owner(owner_id));
GRANT SELECT ON public.gideon_uso TO authenticated;

-- Soma o uso de uma chamada sem corrida entre requisições.
CREATE OR REPLACE FUNCTION public.gideon_registrar_uso(p_owner uuid, p_mes text, p_in bigint, p_out bigint, p_custo numeric)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.gideon_uso (owner_id, mes, chamadas, input_tokens, output_tokens, custo_usd, updated_at)
  VALUES (p_owner, p_mes, 1, p_in, p_out, p_custo, now())
  ON CONFLICT (owner_id, mes) DO UPDATE SET
    chamadas = gideon_uso.chamadas + 1,
    input_tokens = gideon_uso.input_tokens + EXCLUDED.input_tokens,
    output_tokens = gideon_uso.output_tokens + EXCLUDED.output_tokens,
    custo_usd = gideon_uso.custo_usd + EXCLUDED.custo_usd,
    updated_at = now();
$$;
REVOKE ALL ON FUNCTION public.gideon_registrar_uso(uuid, text, bigint, bigint, numeric) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
