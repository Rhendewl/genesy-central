-- =============================================================================
-- Central do WhatsApp — fase 2: conexão com a API oficial da Meta (Cloud API).
--
-- • wa_config: dados da conexão (conta do WhatsApp, número, token cifrado) e os
--   preços por mensagem informados pela conta, para estimar custo.
-- • wa_modelos: nome e idioma do modelo na Meta.
-- • wa_mensagens: variáveis de cada mensagem (para enviar como modelo), cobrança
--   informada pela Meta e proteção contra evento repetido do webhook.
--
-- Nada muda de modo aqui: a conta segue em 'simulacao' até ser ativada no painel.
-- =============================================================================

ALTER TABLE public.wa_config
  ADD COLUMN IF NOT EXISTS waba_id            text,
  ADD COLUMN IF NOT EXISTS phone_number_id    text,
  ADD COLUMN IF NOT EXISTS token_encrypted    text,
  ADD COLUMN IF NOT EXISTS nome_verificado    text,
  ADD COLUMN IF NOT EXISTS qualidade          text,
  ADD COLUMN IF NOT EXISTS conectado_em       timestamptz,
  ADD COLUMN IF NOT EXISTS conexao_erro       text,
  ADD COLUMN IF NOT EXISTS preco_marketing    numeric(10,4),
  ADD COLUMN IF NOT EXISTS preco_utilidade    numeric(10,4),
  ADD COLUMN IF NOT EXISTS preco_servico      numeric(10,4);

-- O webhook encontra a conta pelo número (mensagens) ou pela conta do WhatsApp (modelos).
CREATE UNIQUE INDEX IF NOT EXISTS wa_config_phone_number_idx ON public.wa_config (phone_number_id) WHERE phone_number_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS wa_config_waba_idx ON public.wa_config (waba_id) WHERE waba_id IS NOT NULL;

ALTER TABLE public.wa_modelos
  ADD COLUMN IF NOT EXISTS provedor_nome text,
  ADD COLUMN IF NOT EXISTS enviado_em    timestamptz;
CREATE INDEX IF NOT EXISTS wa_modelos_provedor_idx ON public.wa_modelos (provedor_id) WHERE provedor_id IS NOT NULL;

ALTER TABLE public.wa_mensagens
  ADD COLUMN IF NOT EXISTS variaveis          jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cobravel           boolean,
  ADD COLUMN IF NOT EXISTS cobranca_categoria text;

-- A Meta reenvia webhooks: a mesma mensagem (id da Meta) entra uma vez só.
CREATE UNIQUE INDEX IF NOT EXISTS wa_mensagens_provedor_msg_idx ON public.wa_mensagens (provedor_msg_id) WHERE provedor_msg_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
