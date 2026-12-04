# Central do WhatsApp

Módulo em `/whatsapp` (área Marketing, só dono e administradores) que reúne disparos, automações, modelos, conversas e regras de envio.

## Fase 1: modo simulação

A API oficial ainda não está conectada. Tudo funciona de ponta a ponta, mas o único provedor é o de simulação: a mensagem passa pela fila e por todas as regras e termina com o status `simulada`. Nada chega ao WhatsApp de ninguém. A nutrição do Guia do Impulsionar (AstraCalls, `src/lib/whatsapp-nurture`) não foi alterada.

Para conectar a API oficial (fase 2): implementar um `Provedor` em `src/lib/whatsapp-central/engine.ts` (`provedorDaConta`), criar o webhook que chama `registrarEntrada` e atualiza entrega, leitura e aprovação de modelos, e mudar `wa_config.modo` para `ativo`.

## Telas

| Aba | O que faz |
|---|---|
| Visão geral | Números de 7 dias, regras em vigor, automações e a fila |
| Disparos | Público pelos filtros do CRM (pipeline, etapa, perfil, etiqueta, origem, campanha, responsável), texto livre com anexo ou modelo salvo, agora ou agendado, com ritmo |
| Automações | Sequência de mensagens por gatilho; seis automações prontas para ajustar |
| Modelos | Mensagens que precisam de aprovação da Meta e respostas rápidas |
| Conversas | Respostas dos leads, janela de 24h, assumir o atendimento, lead no CRM |
| Contatos e regras | Horário, ritmo, limite por contato, quem pediu para parar |

## Regras do envio (`rules.ts`, `decidirEnvio`)

Na ordem:

1. Quem pediu para parar nunca recebe (`parar`, `sair`, `stop`, `cancelar`, `descadastrar`, `não quero mais`).
2. Automação não envia para contato com atendimento assumido por uma pessoa.
3. Limite diário por contato (disparos e automações): passa para o dia seguinte.
4. Fora do horário de envio: espera a próxima abertura (menos mensagem escrita por uma pessoa e passos marcados para sair a qualquer hora).
5. Janela de 24h: dentro dela sai texto livre. Fora dela só sai modelo aprovado; modelo em análise deixa a mensagem em `aguardando_aprovacao`; recusado vira falha.

Texto livre de disparo ou de automação vira um modelo em análise automaticamente (origem `disparo` ou `automacao`). No modo simulação, a aprovação é feita pelos botões da aba Modelos.

## Gatilhos das automações

| Gatilho | De onde vem |
|---|---|
| Lead novo | `lead.stage.entered` com `fromStageId` nulo (o CRM não publica `lead.created`), filtrado por origem, pipeline e perfil |
| Entrou na etapa | `lead.stage.entered` |
| Ganhou etiqueta | `lead.tag.added` |
| Mensagem recebida / Fora do horário | `registrarEntrada` |
| Sem resposta há X dias | varredura a cada 15 min na fila |

Cada pessoa entra uma vez em cada automação. A resposta do lead encerra a sequência e avisa os administradores. Quem já está no meio de uma automação segue com as mensagens da hora em que entrou (`wa_execucoes.passos`).

## Código

- `src/lib/whatsapp-central/`: `types.ts`, `rules.ts` (regras puras, com testes), `server.ts` (acesso, público), `engine.ts` (fila, automações, entrada), `automacoes-server.ts`
- `src/lib/event-bus/whatsapp-central/consumer.ts`: liga os eventos do CRM às automações
- `src/app/api/whatsapp-central/*`: rotas do painel; `src/app/api/cron/whatsapp-central`: fila (a cada minuto, `CRON_SECRET`)
- `src/components/whatsapp-central/*`: telas
- `supabase/migrations/20261204180000_whatsapp_central.sql`: tabelas `wa_*`, bucket `wa-midia`, job `whatsapp-central-tick`

Pausar a fila na hora: `select cron.alter_job(job_id := jobid, active := false) from cron.job where jobname = 'whatsapp-central-tick';`

## Fora desta fase

- Conexão com a API oficial, custo por mensagem, entrega e leitura.
- Editor em canvas (hoje a automação é uma sequência de mensagens em ordem).
- Mover o lead de etapa automaticamente quando ele responde.
- Migrar a nutrição do Guia do Impulsionar para cá.
