-- Central do WhatsApp, fase 3: atendimento por IA.
-- Tudo aditivo. A IA nasce desligada (wa_ia_config.ativa = false).

ALTER TABLE public.wa_mensagens DROP CONSTRAINT IF EXISTS wa_mensagens_origem_check;
ALTER TABLE public.wa_mensagens ADD CONSTRAINT wa_mensagens_origem_check
  CHECK (origem IN ('disparo', 'automacao', 'manual', 'lead', 'ia'));

CREATE TABLE IF NOT EXISTS public.wa_ia_config (
  owner_id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ativa                 boolean NOT NULL DEFAULT false,
  nome                  text NOT NULL DEFAULT 'Gabi',
  apresentacao          text NOT NULL DEFAULT '',
  instrucoes            text NOT NULL DEFAULT '',
  base_conhecimento     text NOT NULL DEFAULT '',
  exemplos              text NOT NULL DEFAULT '',
  -- Critério de qualificação
  perfis_qualificados   text[] NOT NULL DEFAULT ARRAY['imobiliaria', 'construtora'],
  trafego_minimo        numeric(12,2) NOT NULL DEFAULT 4000,
  servico_minimo        numeric(12,2) NOT NULL DEFAULT 1699,
  servico_maximo        numeric(12,2) NOT NULL DEFAULT 3999,
  -- Etapas do CRM
  stage_ids             uuid[] NOT NULL DEFAULT '{}',
  stage_em_contato_id   uuid,
  stage_qualificado_id  uuid,
  stage_nutricao_id     uuid,
  atende_sem_lead       boolean NOT NULL DEFAULT true,
  -- Ritmo e limites
  so_no_horario         boolean NOT NULL DEFAULT false,
  espera_segundos       integer NOT NULL DEFAULT 20 CHECK (espera_segundos BETWEEN 0 AND 600),
  max_respostas_dia     integer NOT NULL DEFAULT 30 CHECK (max_respostas_dia BETWEEN 1 AND 200),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.wa_ia_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_ia_config FROM anon, authenticated;
GRANT ALL ON public.wa_ia_config TO service_role;

ALTER TABLE public.wa_contatos
  ADD COLUMN IF NOT EXISTS ia_estado          text CHECK (ia_estado IS NULL OR ia_estado IN ('ativa', 'nutricao', 'transferida')),
  ADD COLUMN IF NOT EXISTS ia_pendente_desde  timestamptz,
  ADD COLUMN IF NOT EXISTS ia_tentativas      integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ia_ficha           jsonb,
  ADD COLUMN IF NOT EXISTS ia_resumo          text,
  ADD COLUMN IF NOT EXISTS ia_motivo          text,
  ADD COLUMN IF NOT EXISTS ia_transferida_em  timestamptz;

CREATE INDEX IF NOT EXISTS wa_contatos_ia_pendente_idx ON public.wa_contatos (ia_pendente_desde) WHERE ia_pendente_desde IS NOT NULL;

-- Mover o lead de etapa pelo servidor (sem usuário logado). Mesma gravação de
-- crm_move_lead, com o dono informado. Não entra em etapa de venda ganha/perdida.
CREATE OR REPLACE FUNCTION public.wa_ia_move_lead(
  p_owner_id uuid,
  p_lead_id  uuid,
  p_stage_id uuid,
  p_note     text DEFAULT NULL
)
RETURNS TABLE (lead_id uuid, pipeline_id uuid, stage_id uuid, from_stage_id uuid)
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_from_stage_id uuid;
  v_from_column   text;
  v_pipeline_id   uuid;
  v_legacy_column text;
BEGIN
  SELECT l.stage_id, l.kanban_column INTO v_from_stage_id, v_from_column
  FROM leads l WHERE l.id = p_lead_id AND l.user_id = p_owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEAD_NOT_FOUND'; END IF;

  SELECT s.pipeline_id, s.legacy_column INTO v_pipeline_id, v_legacy_column
  FROM crm_stages s
  WHERE s.id = p_stage_id AND s.user_id = p_owner_id AND s.is_active = true
    AND COALESCE(s.is_won, false) = false AND COALESCE(s.is_lost, false) = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'STAGE_NOT_FOUND'; END IF;

  IF v_from_stage_id = p_stage_id THEN
    RETURN QUERY SELECT p_lead_id, v_pipeline_id, p_stage_id, v_from_stage_id;
    RETURN;
  END IF;

  UPDATE leads
  SET pipeline_id = v_pipeline_id, stage_id = p_stage_id, kanban_column = COALESCE(v_legacy_column, kanban_column), updated_at = now()
  WHERE id = p_lead_id;

  INSERT INTO crm_lead_stage_history (lead_id, pipeline_id, stage_id, from_stage_id, from_column, to_column, moved_by, note)
  VALUES (p_lead_id, v_pipeline_id, p_stage_id, v_from_stage_id, v_from_column, v_legacy_column, NULL, p_note);

  IF v_from_column IS NOT NULL AND v_legacy_column IS NOT NULL AND v_from_column <> v_legacy_column THEN
    INSERT INTO lead_movements (lead_id, from_column, to_column) VALUES (p_lead_id, v_from_column, v_legacy_column);
  END IF;

  RETURN QUERY SELECT p_lead_id, v_pipeline_id, p_stage_id, v_from_stage_id;
END;
$$;
REVOKE ALL ON FUNCTION public.wa_ia_move_lead(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_ia_move_lead(uuid, uuid, uuid, text) TO service_role;

NOTIFY pgrst, 'reload schema';
