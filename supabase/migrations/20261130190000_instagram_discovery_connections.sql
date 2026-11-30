-- Contas do Instagram conectadas pelo Unified Login (Facebook Login para Empresas com
-- configuração da Meta) e usadas como origem das consultas Business Discovery do módulo
-- Concorrentes. Não depende de Página do Facebook nem das variáveis META_DISCOVERY_*.
-- Independente de marketing_instagram_connections (Instagram Login dos relatórios,
-- automações e agendamentos), que continua igual.
-- Tokens chegam criptografados pela aplicação (AES-256-GCM, TOKEN_ENCRYPTION_KEY).

create table if not exists public.marketing_discovery_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references auth.users(id) on delete cascade,
  connected_by uuid not null references auth.users(id) on delete cascade,
  instagram_user_id text not null check (instagram_user_id ~ '^[0-9]{1,30}$'),
  username text not null check (username ~ '^[A-Za-z0-9_.]{1,30}$'),
  name text,
  profile_picture_url text,
  encrypted_access_token text not null,
  token_expires_at timestamptz,
  status text not null default 'connected' check (status in ('connected', 'error')),
  last_error text,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, instagram_user_id)
);

create index if not exists marketing_discovery_connections_org_idx
  on public.marketing_discovery_connections (organization_id, status, updated_at desc);

-- Somente o servidor (service_role) lê e grava. As rotas validam sessão, papel e
-- organização antes de usar o cliente administrativo; o token nunca vai ao navegador.
alter table public.marketing_discovery_connections enable row level security;
revoke all on public.marketing_discovery_connections from anon, authenticated;
grant all on public.marketing_discovery_connections to service_role;
