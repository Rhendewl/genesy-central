-- Obra Digital: pauta já agendada no Instagram vai sozinha pra "No ar" no horário marcado.
alter table public.ritmo_pautas add column if not exists programada boolean not null default false;
