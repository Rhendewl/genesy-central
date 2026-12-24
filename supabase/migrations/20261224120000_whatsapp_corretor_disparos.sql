-- Disparos pelo WhatsApp do próprio usuário (AstraCalls, não oficial).
-- Cada usuário conectado em Meu WhatsApp pode mandar uma mensagem (com até 3 variações
-- e um anexo) para leads escolhidos por etiqueta, etapa, origem, período, inatividade
-- ou seleção manual, num ritmo lento e aleatório para proteger o número.

CREATE TABLE IF NOT EXISTS public.wa_corretor_disparos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id     uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  owner_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome           text NOT NULL,
  status         text NOT NULL DEFAULT 'agendado' CHECK (status IN ('agendado', 'enviando', 'pausado', 'concluido', 'cancelado')),
  selecao        jsonb NOT NULL DEFAULT '{}'::jsonb,
  variacoes      text[] NOT NULL DEFAULT '{}',
  anexo          jsonb,
  ritmo          text NOT NULL DEFAULT 'normal' CHECK (ritmo IN ('cauteloso', 'normal', 'rapido')),
  janela_inicio  smallint NOT NULL DEFAULT 8,
  janela_fim     smallint NOT NULL DEFAULT 20,
  agendado_para  timestamptz NOT NULL DEFAULT now(),
  total          integer NOT NULL DEFAULT 0,
  enviados       integer NOT NULL DEFAULT 0,
  falhas         integer NOT NULL DEFAULT 0,
  pulados        integer NOT NULL DEFAULT 0,
  iniciado_em    timestamptz,
  concluido_em   timestamptz,
  ultimo_erro    text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_corretor_disparos_profile ON public.wa_corretor_disparos (profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wa_corretor_disparos_ativos ON public.wa_corretor_disparos (status, agendado_para) WHERE status IN ('agendado', 'enviando');

CREATE TABLE IF NOT EXISTS public.wa_corretor_disparo_itens (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disparo_id   uuid NOT NULL REFERENCES public.wa_corretor_disparos(id) ON DELETE CASCADE,
  profile_id   uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  lead_id      uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  nome         text,
  telefone     text NOT NULL,
  jid          text,
  variacao     smallint NOT NULL DEFAULT 0,
  ordem        integer NOT NULL DEFAULT 0,
  status       text NOT NULL DEFAULT 'fila' CHECK (status IN ('fila', 'enviado', 'falhou', 'pulado')),
  motivo       text,
  mensagem_id  text,
  tentativas   smallint NOT NULL DEFAULT 0,
  enviado_em   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_corretor_disparo_itens_fila ON public.wa_corretor_disparo_itens (disparo_id, status, ordem);
CREATE INDEX IF NOT EXISTS wa_corretor_disparo_itens_profile ON public.wa_corretor_disparo_itens (profile_id, enviado_em DESC);

ALTER TABLE public.wa_corretor_disparos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_corretor_disparo_itens ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
