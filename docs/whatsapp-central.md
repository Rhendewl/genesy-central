# Central do WhatsApp

Módulo em `/whatsapp` (área Marketing, só dono e administradores) que reúne disparos, automações, modelos, conversas e regras de envio, pela API oficial da Meta.

## Modos

- **Simulação** (padrão): a mensagem passa pela fila e por todas as regras e termina como `simulada`. Nada chega ao WhatsApp de ninguém. Modelos são aprovados pelos botões da aba Modelos.
- **Envio real**: ligado em Contatos e regras, depois de conectar a conta. As mensagens saem pela API oficial da Meta (WhatsApp Cloud API) e a Meta cobra por mensagem entregue.

Trocar de modo, nos dois sentidos, cancela o que está na fila, pausa as automações e encerra os disparos em andamento. Ao ligar o envio real, os modelos aprovados na simulação voltam a rascunho (a aprovação da simulação não vale na Meta).

A nutrição do Guia do Impulsionar (AstraCalls, `src/lib/whatsapp-nurture`) não foi alterada.

## Conexão com a Meta

Na tela (Contatos e regras › API oficial da Meta): identificação da conta do WhatsApp, identificação do número e o token permanente de um usuário do sistema (permissões `whatsapp_business_messaging` e `whatsapp_business_management`). O token é guardado cifrado (`TOKEN_ENCRYPTION_KEY`) e nunca volta para a tela. Ao salvar, a plataforma lê o número na Meta e liga o app à conta (`subscribed_apps`).

O endereço de webhook do app na Meta **não muda**: ele continua em `/api/crm/conversation-intelligence/webhook`, usado pela Inteligência de conversa do CRM. Ao conectar, a plataforma registra um desvio só para a conta do WhatsApp da Central (`override_callback_uri` em `subscribed_apps`), que passa a enviar seus eventos para `https://dash.genesycompany.com/api/whatsapp-central/webhook`. O desvio vale para os campos que o app já assina; se `message_template_status_update` não estiver assinado no app, a aprovação dos modelos chega pela conferência que a fila faz a cada 15 min.

Variáveis no Coolify (as da direita valem como reserva):

| Variável | Para quê |
|---|---|
| `WHATSAPP_APP_SECRET` ou `META_APP_SECRET` | conferir a assinatura do webhook |
| `WHATSAPP_VERIFY_TOKEN` ou `META_VERIFY_TOKEN` | verificação do endereço do webhook |
| `WHATSAPP_APP_ID` ou `META_APP_ID` | enviar o arquivo de exemplo de modelos com anexo |
| `TOKEN_ENCRYPTION_KEY` | cifrar o token |
| `WHATSAPP_GRAPH_VERSION` | opcional, padrão `v24.0` |

## Modelos na Meta

- O texto usa `{nome}`, `{primeiro_nome}` e `{perfil}`; na Meta viram parâmetros nomeados (`{{nome}}`). Sem valor, o parâmetro recebe um texto neutro ("tudo bem", "profissional do mercado"), porque a Meta não aceita parâmetro vazio.
- A Meta recusa texto que começa ou termina com variável, ou com duas variáveis coladas: a plataforma barra antes de enviar (`problemasDoModelo`).
- Anexo vira cabeçalho do modelo (JPG, PNG, MP4 ou PDF).
- Mudar o texto de um modelo já enviado apaga a versão antiga na Meta e cria outra, que passa por nova análise.
- A situação chega pelo webhook; a cada 15 min a fila também confere na Meta os modelos em análise.

## Custo

Desde 01/10/2026 a Meta cobra por mensagem entregue em todas as categorias: marketing, utilidade (inclusive dentro da janela de 24h) e atendimento (texto livre dentro da janela), esta com 1.000 mensagens grátis por número por mês. Dentro da janela aberta por anúncio de clique para o WhatsApp (até 7 dias) não há cobrança.

A API não informa o preço. A conta registra o preço por categoria em Contatos e regras, e a plataforma estima o custo dos disparos e do mês a partir das mensagens que a Meta marcou como cobráveis no webhook (`cobravel`, `cobranca_categoria`). A estimativa do mês não desconta as 1.000 grátis de atendimento além do que a própria Meta já marca como não cobrável.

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

Texto livre de disparo ou de automação vira um modelo em análise automaticamente (origem `disparo` ou `automacao`) e, com o envio real ligado, é enviado à Meta na hora.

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

- `src/lib/whatsapp-central/`: `types.ts`, `rules.ts` (regras puras, com testes), `meta.ts` (API da Meta e leitura do webhook, com testes), `server.ts` (acesso, público, conexão), `engine.ts` (fila, automações, entrada, modelos, webhook), `automacoes-server.ts`
- `src/lib/event-bus/whatsapp-central/consumer.ts`: liga os eventos do CRM às automações
- `src/app/api/whatsapp-central/*`: rotas do painel, `conexao` (conectar e trocar de modo) e `webhook` (público, assinado pela Meta); `src/app/api/cron/whatsapp-central`: fila (a cada minuto, `CRON_SECRET`)
- `src/components/whatsapp-central/*`: telas
- `supabase/migrations/20261204180000_whatsapp_central.sql`: tabelas `wa_*`, bucket `wa-midia`, job `whatsapp-central-tick`
- `supabase/migrations/20261204210000_whatsapp_central_meta.sql`: conexão, preços, variáveis e cobrança das mensagens

Pausar a fila na hora: `select cron.alter_job(job_id := jobid, active := false) from cron.job where jobname = 'whatsapp-central-tick';`

## Ainda não existe

- Atendimento por IA.
- Mídia recebida do lead (imagem, áudio, documento) aparece só como marcação, por exemplo `[áudio]`; o arquivo não é baixado.
- Números de fora do Brasil são ignorados (a normalização de telefone é brasileira).
- Limite diário de conversas iniciadas da conta na Meta não é lido; só a qualidade do número.
- Botões nos modelos.
- Editor em canvas (hoje a automação é uma sequência de mensagens em ordem).
- Mover o lead de etapa automaticamente quando ele responde.
- Migrar a nutrição do Guia do Impulsionar para cá.

## Fase 3: atendimento por IA

Aba **Atendimento IA** (`src/components/whatsapp-central/Ia.tsx`). Nasce desligada.

- **Como funciona.** O lead escreve → `registrarEntrada` marca `wa_contatos.ia_pendente_desde` → o cron (a cada minuto) chama `runIa` antes de `runFila` → depois da pausa configurada, `responderContato` monta as instruções (`montarSistema`) e a conversa, chama o modelo (`WHATSAPP_IA_MODEL`, padrão `claude-sonnet-5-5`, chave `ANTHROPIC_API_KEY`) com a ferramenta `responder` e põe as mensagens na fila com origem `ia`.
- **Não é treinada.** A cada resposta ela lê nome, apresentação, "como falar", base de conhecimento e exemplos de `wa_ia_config`. O simulador da tela (`POST /api/whatsapp-central/ia/testar`) usa o que está no formulário, não grava e não envia.
- **Quem decide a transferência é o servidor.** O modelo preenche a ficha e propõe uma decisão; `conferirDecisao` só aceita "qualificado" com os três critérios na ficha (perfil na lista, tráfego acima do mínimo, aceita o investimento). Sem isso volta a "continuar".
- **Decisões.** `qualificado`: nota com a ficha no lead, move para a etapa de qualificado, avisa os admins, `ia_estado = transferida` e ela para. `nao_qualificado`: nota, move para a etapa de nutrição (se houver), `ia_estado = nutricao`, segue tirando dúvidas e ninguém é avisado. `encaminhar` (cliente atual, reclamação): avisa e para, sem mover de etapa.
- **Etapas.** Só responde lead que está em `stage_ids` (ou na etapa de nutrição). Fora delas não fala e a equipe é avisada da resposta. Mover de etapa usa a função `wa_ia_move_lead` (a `crm_move_lead` exige usuário logado) e publica `lead.stage.left` / `lead.stage.entered`.
- **Envio.** A resposta da IA não entra no limite diário nem no horário de disparo; não sai se uma pessoa assumiu, se o contato pediu para parar ou se a janela de 24h fechou. Limite próprio: `max_respostas_dia` por contato.
- **Assumir atendimento** cancela a resposta pendente; **Devolver ao automático** devolve a conversa para ela.
- **Honestidade.** Ela não anuncia cargo técnico, mas não nega ser IA se o lead perguntar diretamente.

Migration: `20261204230000_whatsapp_central_ia.sql` (aplicar antes do deploy: `CONTATO_COLUNAS` lê as colunas novas).
