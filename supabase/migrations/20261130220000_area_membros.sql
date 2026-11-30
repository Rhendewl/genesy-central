-- =============================================================================
-- Área de membros (membros.genesycompany.com)
--
-- Formações → módulos → aulas → materiais, alunos com login próprio,
-- matrículas por formação e progresso por aula.
--
-- Todo acesso passa pelas rotas do app com a service role (admin e aluno
-- conferidos no servidor). Por isso as tabelas têm RLS ligado e nenhuma
-- policy: a chave anon/authenticated não lê nem grava nada direto.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.membros_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ── Configuração da área (uma por conta) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_config (
  owner_id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome_area        text NOT NULL DEFAULT 'Genesy Academy',
  link_comunidade  text,
  link_suporte     text,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- ── Formações ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_cursos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titulo      text NOT NULL,
  descricao   text,
  capa_url    text,
  banner_url  text,
  ordem       integer NOT NULL DEFAULT 0,
  publicado   boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membros_cursos_owner_idx ON public.membros_cursos (owner_id, ordem);

-- ── Módulos ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_modulos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  curso_id    uuid NOT NULL REFERENCES public.membros_cursos(id) ON DELETE CASCADE,
  titulo      text NOT NULL,
  descricao   text,
  capa_url    text,
  ordem       integer NOT NULL DEFAULT 0,
  publicado   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membros_modulos_curso_idx ON public.membros_modulos (curso_id, ordem);

-- ── Aulas ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_aulas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  curso_id      uuid NOT NULL REFERENCES public.membros_cursos(id) ON DELETE CASCADE,
  modulo_id     uuid NOT NULL REFERENCES public.membros_modulos(id) ON DELETE CASCADE,
  titulo        text NOT NULL,
  descricao     text,
  video_url     text,
  duracao_min   integer,
  ordem         integer NOT NULL DEFAULT 0,
  publicado     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membros_aulas_modulo_idx ON public.membros_aulas (modulo_id, ordem);
CREATE INDEX IF NOT EXISTS membros_aulas_curso_idx ON public.membros_aulas (curso_id);

-- ── Materiais da aula (arquivo enviado ou link) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_materiais (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  aula_id       uuid NOT NULL REFERENCES public.membros_aulas(id) ON DELETE CASCADE,
  tipo          text NOT NULL CHECK (tipo IN ('arquivo', 'link')),
  titulo        text NOT NULL,
  url           text,
  storage_path  text,
  nome_arquivo  text,
  tamanho_bytes bigint,
  ordem         integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (tipo = 'link' AND url IS NOT NULL)
    OR (tipo = 'arquivo' AND storage_path IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS membros_materiais_aula_idx ON public.membros_materiais (aula_id, ordem);

-- ── Alunos (login próprio, separado da equipe) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_alunos (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  auth_user_id       uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome               text NOT NULL,
  email              text NOT NULL,
  ativo              boolean NOT NULL DEFAULT true,
  senha_alterada_em  timestamptz,
  ultimo_acesso_em   timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membros_alunos_owner_idx ON public.membros_alunos (owner_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS membros_alunos_owner_email_uidx ON public.membros_alunos (owner_id, lower(email));

-- ── Matrículas (quais formações o aluno acessa) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_matriculas (
  aluno_id    uuid NOT NULL REFERENCES public.membros_alunos(id) ON DELETE CASCADE,
  curso_id    uuid NOT NULL REFERENCES public.membros_cursos(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, curso_id)
);
CREATE INDEX IF NOT EXISTS membros_matriculas_curso_idx ON public.membros_matriculas (curso_id);

-- ── Progresso (aula concluída) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.membros_progresso (
  aluno_id      uuid NOT NULL REFERENCES public.membros_alunos(id) ON DELETE CASCADE,
  aula_id       uuid NOT NULL REFERENCES public.membros_aulas(id) ON DELETE CASCADE,
  curso_id      uuid NOT NULL REFERENCES public.membros_cursos(id) ON DELETE CASCADE,
  concluida_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (aluno_id, aula_id)
);
CREATE INDEX IF NOT EXISTS membros_progresso_aluno_idx ON public.membros_progresso (aluno_id, concluida_em DESC);

-- ── Última aula aberta (para o "continue de onde parou") ─────────────────────
CREATE TABLE IF NOT EXISTS public.membros_ultima_aula (
  aluno_id    uuid PRIMARY KEY REFERENCES public.membros_alunos(id) ON DELETE CASCADE,
  aula_id     uuid NOT NULL REFERENCES public.membros_aulas(id) ON DELETE CASCADE,
  aberta_em   timestamptz NOT NULL DEFAULT now()
);

-- ── updated_at ───────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS membros_cursos_updated_at ON public.membros_cursos;
CREATE TRIGGER membros_cursos_updated_at BEFORE UPDATE ON public.membros_cursos
  FOR EACH ROW EXECUTE FUNCTION public.membros_set_updated_at();
DROP TRIGGER IF EXISTS membros_modulos_updated_at ON public.membros_modulos;
CREATE TRIGGER membros_modulos_updated_at BEFORE UPDATE ON public.membros_modulos
  FOR EACH ROW EXECUTE FUNCTION public.membros_set_updated_at();
DROP TRIGGER IF EXISTS membros_aulas_updated_at ON public.membros_aulas;
CREATE TRIGGER membros_aulas_updated_at BEFORE UPDATE ON public.membros_aulas
  FOR EACH ROW EXECUTE FUNCTION public.membros_set_updated_at();
DROP TRIGGER IF EXISTS membros_alunos_updated_at ON public.membros_alunos;
CREATE TRIGGER membros_alunos_updated_at BEFORE UPDATE ON public.membros_alunos
  FOR EACH ROW EXECUTE FUNCTION public.membros_set_updated_at();
DROP TRIGGER IF EXISTS membros_config_updated_at ON public.membros_config;
CREATE TRIGGER membros_config_updated_at BEFORE UPDATE ON public.membros_config
  FOR EACH ROW EXECUTE FUNCTION public.membros_set_updated_at();

-- ── RLS: liga e não cria policy (acesso só pelo servidor) ───────────────────
ALTER TABLE public.membros_config      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_cursos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_modulos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_aulas       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_materiais   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_alunos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_matriculas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_progresso   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_ultima_aula ENABLE ROW LEVEL SECURITY;

-- ── Storage ──────────────────────────────────────────────────────────────────
-- Capas e banners: públicos (aparecem na vitrine).
-- Materiais das aulas: privados; o app gera link assinado só para aluno
-- matriculado. Os uploads usam URL assinada gerada pelo servidor.
INSERT INTO storage.buckets (id, name, public)
VALUES ('membros-capas', 'membros-capas', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('membros-materiais', 'membros-materiais', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- ── Aluno não vira usuário da equipe ─────────────────────────────────────────
-- O gatilho de cadastro cria um perfil de administrador para todo usuário
-- novo do auth. Alunos são criados pelo app com
-- user_metadata.genesy_tipo = 'aluno' e não podem ganhar esse perfil.
-- (Mesma função de 20260759_invite_email_case_and_profile_uniqueness.sql,
-- com o retorno antecipado para alunos.)
CREATE OR REPLACE FUNCTION public.on_auth_user_created()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  is_invited_member boolean;
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'genesy_tipo', '') = 'aluno'
     OR COALESCE(NEW.raw_app_meta_data->>'genesy_tipo', '') = 'aluno' THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles
    WHERE lower(email) = lower(NEW.email)
      AND auth_user_id IS NULL
  ) INTO is_invited_member;

  IF is_invited_member THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_profiles (
    owner_id, auth_user_id, full_name, email, role, permissions, is_active
  )
  VALUES (
    NEW.id,
    NEW.id,
    COALESCE(split_part(NEW.email, '@', 1), 'Usuário'),
    NEW.email,
    'admin',
    '["dashboard","workspace","crm","clientes","financeiro","trafego","portais","formularios","configuracoes"]'::jsonb,
    true
  );

  INSERT INTO public.tags (user_id, name, color) VALUES
    (NEW.id, 'Tráfego Pago',        '#7d99ad'),
    (NEW.id, 'Social',              '#5b87a0'),
    (NEW.id, 'Indicação',           '#4a7a95'),
    (NEW.id, 'Corretor',            '#3d6d88'),
    (NEW.id, 'Dono de Imobiliária', '#22c55e')
  ON CONFLICT (user_id, name) DO NOTHING;

  INSERT INTO public.categories (user_id, name, color, type) VALUES
    (NEW.id, 'Tráfego Pago', '#ef4444', 'despesa'),
    (NEW.id, 'Vendas',       '#22c55e', 'receita'),
    (NEW.id, 'Recorrência',  '#10b981', 'receita'),
    (NEW.id, 'Operacional',  '#f59e0b', 'despesa'),
    (NEW.id, 'Marketing',    '#7d99ad', 'ambos')
  ON CONFLICT DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
