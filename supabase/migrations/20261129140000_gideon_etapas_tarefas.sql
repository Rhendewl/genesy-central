-- ═══════════════════════════════════════════════════════════════════════════════
-- Gideon — tipo de etapa do CRM e tarefas automáticas
--
-- crm_stages.stage_kind diz ao Gideon o que a etapa significa:
--   andamento  = lead sendo trabalhado (o Gideon cobra)
--   espera     = espera de propósito, como contato futuro (não cobra)
--   encerrada  = fim de linha, como perdido ou desqualificado (não cobra)
--   null       = ainda não revisada (o Gideon deduz pelo nome e pelas marcações de ganho e perda)
-- Não mexe em is_won, is_lost nem metric_type, que disparam automações.
--
-- gideon_sinais.task_id liga o alerta à tarefa que o Gideon criou no Workspace.
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.crm_stages
  ADD COLUMN IF NOT EXISTS stage_kind text
  CHECK (stage_kind IN ('andamento', 'espera', 'encerrada'));

ALTER TABLE public.gideon_sinais
  ADD COLUMN IF NOT EXISTS task_id uuid REFERENCES public.workspace_tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz;

CREATE INDEX IF NOT EXISTS gideon_sinais_task_idx ON public.gideon_sinais (task_id) WHERE task_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
