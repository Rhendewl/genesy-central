-- =============================================================================
-- Ao Vivo — modo de demonstração e audiência simulada
--
-- • demonstracao: o evento é fictício, para apresentar a plataforma. Nada vai
--   para o CRM, WhatsApp, pixel do Meta nem webhook de vendas.
-- • audiencia_simulada: configuração do contador simulado (só vale com
--   demonstracao = true). O número é calculado na hora a partir do início da
--   sessão; nada é gravado, então não se mistura com métricas reais.
-- =============================================================================

ALTER TABLE public.aovivo_eventos
  ADD COLUMN IF NOT EXISTS demonstracao        boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS audiencia_simulada  jsonb   NOT NULL DEFAULT '{"ativo": false, "inicial": 40, "pico": 380, "minimo": 25, "final": 140, "intensidade": "moderada", "duracao_min": 0}'::jsonb;

-- A simulação só pode estar ligada em evento de demonstração.
ALTER TABLE public.aovivo_eventos DROP CONSTRAINT IF EXISTS aovivo_audiencia_so_em_demonstracao;
ALTER TABLE public.aovivo_eventos
  ADD CONSTRAINT aovivo_audiencia_so_em_demonstracao
  CHECK (demonstracao OR coalesce((audiencia_simulada->>'ativo')::boolean, false) = false);

NOTIFY pgrst, 'reload schema';
