-- Central do WhatsApp: produtos que a IA vende além do serviço mensal (ex.: uma
-- consultoria avulsa). Cada produto tem a própria linha de conversa e a própria
-- agenda. O disparo aponta para um produto, e o contato guarda em qual linha está.
-- Depende de 20261208210000_whatsapp_agenda.sql (wa_agendas, wa_reunioes).

CREATE TABLE IF NOT EXISTS public.wa_ia_produtos (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id                   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome                       text NOT NULL,
  o_que_e                    text NOT NULL DEFAULT '',
  entrega                    text NOT NULL DEFAULT '',
  preco                      text NOT NULL DEFAULT '',
  para_quem                  text NOT NULL DEFAULT '',
  conducao                   text NOT NULL DEFAULT '',
  nao_dizer                  text NOT NULL DEFAULT '',
  -- Enviada pela plataforma logo depois de marcar o horário (chave Pix, link do cartão).
  mensagem_pagamento         text NOT NULL DEFAULT '',
  -- Também é oferecido a quem não chega aos critérios do serviço mensal.
  oferecer_a_nao_qualificado boolean NOT NULL DEFAULT false,
  ativo                      boolean NOT NULL DEFAULT true,
  agenda_ativa               boolean NOT NULL DEFAULT false,
  agenda_id                  uuid REFERENCES public.wa_agendas(id) ON DELETE SET NULL,
  reuniao_minutos            integer NOT NULL DEFAULT 60 CHECK (reuniao_minutos BETWEEN 15 AND 240),
  antecedencia_horas         integer NOT NULL DEFAULT 24 CHECK (antecedencia_horas BETWEEN 0 AND 336),
  horarios                   jsonb NOT NULL DEFAULT '{"1":[9,18],"2":[9,18],"3":[9,18],"4":[9,18],"5":[9,18]}'::jsonb,
  stage_agendado_id          uuid,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_ia_produtos_owner_idx ON public.wa_ia_produtos (owner_id, created_at);
ALTER TABLE public.wa_ia_produtos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_ia_produtos FROM anon, authenticated;
GRANT ALL ON public.wa_ia_produtos TO service_role;

ALTER TABLE public.wa_disparos ADD COLUMN IF NOT EXISTS produto_id uuid REFERENCES public.wa_ia_produtos(id) ON DELETE SET NULL;
ALTER TABLE public.wa_contatos ADD COLUMN IF NOT EXISTS ia_produto_id uuid REFERENCES public.wa_ia_produtos(id) ON DELETE SET NULL;
ALTER TABLE public.wa_reunioes ADD COLUMN IF NOT EXISTS produto_id uuid REFERENCES public.wa_ia_produtos(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
