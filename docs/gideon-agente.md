# Gideon como agente (sem chave de API)

O chat do Gideon e as leituras de tela são respondidos por uma sessão **"gideon" do Claude Code** no servidor dos agentes, a mesma família do Alfred e do Bruce, com o plano Max. A plataforma não usa a chave da Anthropic. O monitoramento automático (alertas, tarefas, escalonamento) não usa IA e segue igual.

## Como funciona

```
Chat do Gideon (plataforma)
  └─ POST /api/gideon/chat → gideon_pedidos (pendente) → { pedido_id }
       └─ o chat acompanha em GET /api/gideon/pedidos/:id

Servidor dos agentes
  └─ cron (1 min) → gideon-ponte.sh consulta a cada 3 s
       └─ gideon.sh pedidos → POST /api/gideon/agente/pedidos (gideon_claim_pedidos: entrega uma vez, marca sinal de vida)
            └─ grava gideon/pedidos/<id>.json e escreve "[Gideon] Novo pedido …" na sessão tmux "gideon"
                 └─ a sessão usa o conector genesy (ler_site, ler_trafego, resumo_crm…)
                      └─ gideon.sh responder <id> respostas/<id>.json → POST /api/gideon/agente/responder
```

- **Lançamentos financeiros nunca rodam direto.** A sessão manda o conector com o cabeçalho `X-Genesy-Agente: gideon`, e `registrar_receita`, `registrar_despesa` e `marcar_receita_paga` são recusados. A sessão devolve `propostas` e a pessoa confirma no cartão (`/api/gideon/acoes`), como antes.
- **Obra Digital:** no "Ler dados" de `/ritmo` a plataforma calcula o pacote (`src/lib/gideon/leitura/obra.ts`) e manda em `contexto.pacote`, com a Obra de quem pediu. No chat livre a sessão usa `ler_obra` (a Obra do dono). As decisões (`obra_marcar_pauta`, `obra_mudar_horario`, `obra_pedir_pauta`, `obra_adiantar_entrega`) voltam em `propostas` e só rodam com a confirmação no cartão.
- **Tarefas** a sessão cria direto pelo conector e informa em `acoes`, que entram no histórico (`gideon_acoes`).
- **Sinal de vida:** cada busca da ponte atualiza `gideon_agente_status`. Sem sinal há mais de 3 minutos, o chat avisa na hora que a sessão está desligada.
- Pedidos sem resposta em 15 minutos expiram.

## Configuração

Na plataforma (Coolify), nada novo: usa `ESTEIRA_AGENT_SECRET` e `ESTEIRA_OWNER_ID`, que já existem. Opcional:

| Variável | O que faz |
|---|---|
| `GIDEON_AGENT_SECRET` | segredo próprio da ponte (no lugar do da Esteira) |
| `GIDEON_MODO=api` | volta a responder pela chave da Anthropic (precisa de `ANTHROPIC_API_KEY`) |

No servidor dos agentes, como usuário `agentes`, com os arquivos de `scripts/gideon-agente/` numa pasta:

```bash
bash instalar.sh   # copia o conector do Alfred; ou GENESY_MCP_SECRET='...' bash instalar.sh
tmux attach -t gideon   # só na primeira vez: aceite a pasta e o conector, depois Ctrl+B D
```

O instalador cria `gideon/` (com `CLAUDE.md`, `.claude/settings.json` e `.mcp.json`), copia `gideon.sh` e `gideon-ponte.sh` para `ferramentas/`, põe a ponte no crontab e liga a sessão tmux. Pode rodar de novo para atualizar.

## Arquivos

- `supabase/migrations/20261129200000_gideon_pedidos.sql`: `gideon_pedidos`, `gideon_agente_status` e `gideon_claim_pedidos`.
- `src/lib/gideon/agente/ponte.ts`: modo, autenticação da ponte e validação da resposta.
- `src/app/api/gideon/agente/*`: rotas do servidor dos agentes (públicas no middleware; validam o segredo).
- `src/app/api/gideon/pedidos/[id]`: o chat acompanha o pedido.
- `src/lib/mcp/http.ts`: com `X-Genesy-Agente: gideon`, lançamentos viram proposta.
- `scripts/gideon-agente/`: `CLAUDE.md` da sessão, `settings.json` (permissões), `gideon.sh`, `gideon-ponte.sh` e `instalar.sh`.

## Conversa com o Alfred e o Bruce

- **Módulo Agentes → Conversa:** você escreve para o Alfred ou o Bruce. A mensagem fica em `agentes_mensagens` e a ponte entrega na sessão tmux do agente (só se ela estiver ligada), em até ~3 s.
- **Pelo Gideon:** quando a ação é do Alfred (verba, pausar, criativo) ou do Bruce (conteúdo), o Gideon mostra o cartão "Enviar ao Alfred/Bruce". Só depois da sua confirmação o pedido entra na conversa.
- **Resposta:** o agente responde com `bash ../ferramentas/agente.sh responder <agente> <id> "texto"`. A resposta aparece na conversa e vira notificação para os administradores ("Alfred respondeu"). Por iniciativa: `agente.sh enviar <agente> "texto"`.
- A mensagem entregue já traz o comando de resposta, então não é preciso mudar o CLAUDE.md do Alfred nem do Bruce.
- Tabela e entrega: `supabase/migrations/20261129220000_agentes_mensagens.sql` (`agentes_claim_mensagens`). Rotas do servidor: `/api/agentes/agente/*`, com o segredo da Esteira. Painel: `/api/agentes/mensagens`.
