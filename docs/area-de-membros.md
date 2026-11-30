# Área de membros (membros.genesycompany.com)

## O que é
- **Admin** (dashboard → Área de membros, `/area-de-membros`): dono, admin ou sócio cria formações → módulos → aulas, com capa, banner, link do vídeo (Panda, YouTube não listado, Vimeo, Bunny, Loom, Drive), descrição e materiais (arquivo ou link). Cria alunos com e-mail + senha e libera formações para cada um.
- **Aluno** (`membros.genesycompany.com`): login próprio, início com "continue de onde parou", formações, player com lista de aulas, materiais, marcar como concluída, troca de senha em "Minha conta".

## Como funciona
- Páginas do aluno em `src/app/membros`. No subdomínio, o middleware reescreve `/x` → `/membros/x` (URL sem prefixo). Em outros domínios (dash, localhost) elas ficam em `/membros/...`; para admin isso vira **modo visualização** (vê tudo, não grava progresso).
- Alunos são usuários do Supabase Auth com `user_metadata.genesy_tipo = 'aluno'`. O gatilho `on_auth_user_created` pula esses usuários (não ganham perfil de equipe) e a rota de criação ainda apaga qualquer perfil criado por engano. No dashboard, o middleware já desloga quem não tem `user_profiles` ativo.
- Tabelas `membros_*` com RLS ligado e sem policy: todo acesso passa pelas rotas do app (`src/lib/membros/server.ts`) com service role.
- Storage: `membros-capas` (público, capas/banners) e `membros-materiais` (privado; o aluno recebe link assinado de 10 min só se estiver matriculado). Uploads vão direto do navegador ao Storage com URL assinada.

## Implantação
1. Rodar `supabase/migrations/20261130220000_area_membros.sql` no Supabase.
2. DNS: registro `A` de `membros` → IP da VPS do Coolify (187.53.126.66).
3. Coolify → Genesy Dashboard → Domains: adicionar `https://membros.genesycompany.com` e fazer Redeploy.
4. Limite de upload: o Storage self-host aceita 50 MB por arquivo por padrão (`FILE_SIZE_LIMIT`).
