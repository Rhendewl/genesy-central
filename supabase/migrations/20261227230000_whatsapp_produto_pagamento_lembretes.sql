-- Central do WhatsApp: produto com pagamento adiantado (comprovante validado por
-- uma pessoa antes de marcar) e lembretes antes da chamada.

ALTER TABLE public.wa_ia_produtos
  ADD COLUMN IF NOT EXISTS pagamento_antes boolean NOT NULL DEFAULT false,
  -- [{ "minutos_antes": 1440, "corpo": "...", "modelo_id": "uuid ou null" }]
  ADD COLUMN IF NOT EXISTS lembretes jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Onde está o pagamento do produto que este contato aceitou.
ALTER TABLE public.wa_contatos ADD COLUMN IF NOT EXISTS ia_pagamento text;
ALTER TABLE public.wa_contatos DROP CONSTRAINT IF EXISTS wa_contatos_ia_pagamento_check;
ALTER TABLE public.wa_contatos ADD CONSTRAINT wa_contatos_ia_pagamento_check
  CHECK (ia_pagamento IS NULL OR ia_pagamento IN ('aguardando_comprovante', 'em_validacao', 'nao_localizado', 'confirmado'));

-- Foto ou documento que o lead mandou (ex.: comprovante): o id do arquivo na Meta, aberto sob demanda.
ALTER TABLE public.wa_mensagens ADD COLUMN IF NOT EXISTS midia_provedor_id text;

-- Lembrete de reunião: mensagem ligada a uma reunião marcada.
ALTER TABLE public.wa_mensagens ADD COLUMN IF NOT EXISTS reuniao_id uuid REFERENCES public.wa_reunioes(id) ON DELETE SET NULL;
ALTER TABLE public.wa_mensagens DROP CONSTRAINT IF EXISTS wa_mensagens_origem_check;
ALTER TABLE public.wa_mensagens ADD CONSTRAINT wa_mensagens_origem_check
  CHECK (origem IN ('disparo', 'automacao', 'manual', 'lead', 'ia', 'lembrete'));

ALTER TABLE public.wa_modelos DROP CONSTRAINT IF EXISTS wa_modelos_origem_check;
ALTER TABLE public.wa_modelos ADD CONSTRAINT wa_modelos_origem_check
  CHECK (origem IN ('manual', 'disparo', 'automacao', 'produto'));

NOTIFY pgrst, 'reload schema';
