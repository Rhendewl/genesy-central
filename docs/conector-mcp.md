# Conector MCP da plataforma Genesy

Um único servidor MCP, dentro do próprio app (`/api/mcp`), dá ao Alfred, ao Bruce e aos projetos do claude.ai as mesmas ferramentas sobre os mesmos dados.

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `listar_clientes` | Clientes da agência (id, nome, tipo, status). Filtro por nome e status. |
| `ver_cliente` | Contato, metas de tráfego, contas de anúncio e os 10 últimos criativos. |
| `salvar_criativo` | Baixa a imagem/vídeo de um link https (ex.: exportação do Canva), guarda no bucket `criativos` (pasta `biblioteca/`) e registra em `criativos_biblioteca`. Devolve URL pública permanente. |
| `listar_criativos` | Biblioteca por cliente e status. |
| `atualizar_criativo` | Status (rascunho, aprovado, em_campanha, arquivado), título, notas, id da campanha na Meta. |
| `criar_tarefa` | Tarefa no Workspace do dono (quadro padrão, coluna A fazer, atribuída ao dono). |
| `listar_tarefas` | Tarefas abertas (ou por status). |
| `listar_financeiro` | Receitas e despesas do mês com totais (recebido, a receber, despesas, resultado). |
| `registrar_receita` | Entrada na aba Receitas (padrão: paga hoje, pix; pendente com vencimento para cobranças). |
| `registrar_despesa` | Saída na aba Despesas (categoria, fixa/variável, centro de custo, cliente opcional). |
| `marcar_receita_paga` | Baixa de uma receita pendente/atrasada. |
| `esteira_registrar` | Item, evento ou aprendizado na Esteira das IAs (mesma lógica de `/api/esteira/agente/*`). |
| `guia_landing_page` | A estrutura das landing pages (7 blocos), o nome e o limite de cada campo, as regras de copy, os ícones e um exemplo. O bot lê antes de escrever qualquer copy de LP. |
| `listar_landing_pages` | Pastas de clientes e páginas (links, visitas, leads) e o que o padrão de cada cliente já traz. |
| `ver_landing_page` | A copy atual de uma página nos campos do guia e o que falta no painel. |
| `criar_landing_page` | Cria a página em rascunho na pasta do cliente, com a copy aplicada num dos três modelos. Nunca publica. Herda o padrão do cliente. `chamada` escolhe entre `formulario` (padrão) e `whatsapp` (só o botão; `whatsapp_link` e `whatsapp_botao`). |
| `editar_landing_page` | Troca só os textos enviados. Em página publicada exige `confirmado=true`. Página com o botão do WhatsApp e sem link não publica. |
| `ritmo_sinais` | O que o agente precisa para escrever pautas do Instagram do dono: guia da fala dele, dores do público (sem identificação), o que rendeu, concorrentes, temas que não repetem e o que ele mudou ou descartou. |
| `ritmo_criar_pautas` | Entrega pautas como ideias para o dono escolher no Ritmo. O Revisor (`src/lib/ritmo/revisor.ts`) recusa cara de IA, número sem fonte, link que não abre, tema repetido e tamanho errado. |

## Acesso

- Variáveis no Coolify: `GENESY_MCP_SECRET` (≥ 32 caracteres) e, opcional, `GENESY_MCP_OWNER_ID` (se faltar, usa `ESTEIRA_OWNER_ID`). Sem elas, a rota responde 503.
- Alfred e Bruce: `POST https://dash.genesycompany.com/api/mcp` com `Authorization: Bearer <segredo>` (configurado com `claude mcp add -s user`, fora da pasta versionada).
- claude.ai (conector personalizado): `https://dash.genesycompany.com/api/mcp/<segredo>` — o campo de URL não aceita cabeçalho. Quem tiver essa URL tem o acesso; para revogar, troque o segredo no Coolify.

Transporte: Streamable HTTP sem sessão, só POST com respostas JSON (GET devolve 405, permitido pela especificação). Versões aceitas: 2025-06-18, 2025-03-26, 2024-11-05.

## Segurança

- Financeiro sem exclusão: corrigir ou apagar lançamento continua só pela plataforma. Todo lançamento leva a nota "Lançado pela IA (conector Genesy)."

- Tudo roda com o service role, sempre filtrado por `user_id = dono`.
- `salvar_criativo` aceita só https público: recusa localhost, `.internal`/`.local`, IPs privados, nomes que resolvem para IP privado e redirecionamentos para eles; até 25 MB; PNG, JPG, WEBP, GIF, MP4, MOV.
- Erros internos não vazam detalhes para o modelo (ficam no log como `[mcp] <ferramenta>: …`).

## Banco

Migração `20261125150000_criativos_biblioteca.sql`: tabela `criativos_biblioteca`, leitura no painel via `esteira_pode_ver(user_id)` (dono ou admin), escrita só pelo service role. Depois de aplicar, reiniciar o PostgREST (`supabase_supabase_rest`).
