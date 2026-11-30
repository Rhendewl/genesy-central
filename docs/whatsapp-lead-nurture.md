# WhatsApp para leads de landing page (AstraCalls)

Lead que preenche o formulário do **Guia do Impulsionar** (`genesycompany.com/impulsionar`) recebe o PDF no WhatsApp em até 1 minuto, enviado pelo número conectado no AstraCalls (API em `https://api.genesycompany.com`; o painel em `app.otomatic.com.br` usa essa API).

## Sequência

| Passo | Quando | Mensagem |
|---|---|---|
| 0 | Lead novo: na hora (próxima rodada do cron, até 1 min). Lead antigo: liberado aos poucos | PDF do guia com legenda de apresentação (Lancaster, da Genesy) |
| 1 | 3 min depois | Pergunta aberta sobre a experiência do lead (varia por perfil: corretor, imobiliária, construtora) |
| 2 | 24 h depois, entre 9h e 19h, só se não respondeu | "Passando só pra saber se você conseguiu abrir o guia…" (sem oferta) |

- Qualquer resposta do lead (webhook do AstraCalls) encerra a sequência, grava a resposta e avisa os admins (notificação com link para o lead no CRM).
- Textos em `src/lib/whatsapp-nurture/rules.ts`.
- Horário de envio: todos os dias, inclusive domingo, 9h às 19h (Fortaleza). O PDF do lead novo sai a qualquer hora, porque é resposta ao formulário.
- Um número recebe a sequência uma vez só por material (`user_id + sequence_key + DDD + 8 últimos dígitos`).
- Antes do primeiro envio o número é conferido em `/contacts/check`; número fora do WhatsApp vira `invalid`.
- Ritmo: no máximo `WHATSAPP_MAX_PER_MINUTE` leads por minuto (padrão 1), com prioridade para o PDF (passo 0), depois a pergunta (1) e por último o acompanhamento (2).
- Número desconectado (AstraCalls `503` / "not paired"): a rodada para na primeira falha, adia 5 min sem gastar tentativa e avisa os admins (uma vez por dia). Sequências que tinham virado `failed` por esse erro voltam sozinhas para a fila.
- Envio idempotente: o id da mensagem (`X-Message-ID`) é gerado e gravado antes do envio, então uma nova tentativa não duplica. Até 5 tentativas (2, 4, 8, 16 min), depois `failed`.

## Leads antigos

Entram com `status = 'queued'` e `origin = 'antigo'`. A cada minuto o worker libera no máximo um, se:
- estiver entre 9h e 19h (qualquer dia);
- o limite do dia não foi atingido (`WHATSAPP_BACKLOG_DAILY_LIMIT`, padrão 25);
- passou o intervalo desde o último (padrão 9 a 16 min, varia por lead; ajustável em `WHATSAPP_BACKLOG_GAP_MINUTES`, ex.: `4-6`);
- o AstraCalls não indica restrição do número (`/restriction-status`). Com restrição, mensagens para quem nunca respondeu podem sumir sem aviso.

Para enfileirar os leads antigos do guia (rodar no SQL do Supabase depois de conferir a prévia):

```sql
-- Prévia: quantos leads e em que etapa estão
SELECT s.name AS etapa, count(*) AS leads,
       count(*) FILTER (WHERE public.whatsapp_phone_match_key(l.contact) IS NULL) AS sem_whatsapp_valido
FROM public.leads l
LEFT JOIN public.crm_stages s ON s.id = l.stage_id
WHERE l.source = 'site_guia_impulsionar'
GROUP BY s.name ORDER BY leads DESC;

-- Enfileirar (não duplica quem já recebeu ou está na fila)
INSERT INTO public.whatsapp_lead_sequences
  (user_id, sequence_key, origin, lead_id, name, phone, match_key, status, step)
SELECT DISTINCT ON (l.user_id, public.whatsapp_phone_match_key(l.contact))
       l.user_id, 'guia_impulsionar', 'antigo', l.id, l.name,
       public.whatsapp_normalize_phone(l.contact), public.whatsapp_phone_match_key(l.contact), 'queued', 0
FROM public.leads l
WHERE l.source = 'site_guia_impulsionar'
  AND public.whatsapp_phone_match_key(l.contact) IS NOT NULL
ORDER BY l.user_id, public.whatsapp_phone_match_key(l.contact), l.created_at
ON CONFLICT (user_id, sequence_key, match_key) DO NOTHING;
```

Para pausar os antigos: `WHATSAPP_BACKLOG_DAILY_LIMIT=0`. Para tirar alguém da fila: `UPDATE public.whatsapp_lead_sequences SET status = 'stopped' WHERE ...`.

## Configuração (Coolify, app "Genesy Dashboard")

| Variável | Valor |
|---|---|
| `ASTRACALLS_URL` | `https://api.genesycompany.com` (a URL de API salva no login do painel, não o endereço do painel) |
| `ASTRACALLS_API_KEY` | API key do AstraCalls (a mesma do login do painel), marcada como Literal no Coolify |
| `ASTRACALLS_SESSION_ID` | id da sessão do número que envia |
| `ASTRACALLS_WEBHOOK_SECRET` | segredo aleatório (assina o webhook) |
| `WHATSAPP_NURTURE_ENABLED` | `true` liga; qualquer outro valor desliga tudo |
| `WHATSAPP_BACKLOG_DAILY_LIMIT` | opcional, padrão 25 |
| `WHATSAPP_MAX_PER_MINUTE` | opcional, quantos leads recebem mensagem por rodada (1 rodada por minuto), padrão 1 |
| `WHATSAPP_BACKLOG_GAP_MINUTES` | opcional, intervalo entre leads antigos em minutos, padrão `9-16` |

- Migration: `supabase/migrations/20261128160000_whatsapp_lead_nurture.sql` (tabelas, funções de telefone e cron `whatsapp-nurture-tick` a cada minuto via `pg_cron`/`pg_net`, mesmo segredo do Vault dos outros workers).
- O webhook `https://dash.genesycompany.com/api/whatsapp/astracalls/webhook` é cadastrado sozinho no AstraCalls na primeira rodada do worker (em `/webhooks`, sem mexer no webhook `default`), só com o evento `message`.

## Acompanhar

```sql
SELECT status, origin, count(*) FROM public.whatsapp_lead_sequences GROUP BY 1, 2 ORDER BY 1, 2;
SELECT name, phone, status, step, next_run_at, replied_at, last_reply, last_error
FROM public.whatsapp_lead_sequences ORDER BY updated_at DESC LIMIT 50;
```

Eventos crus do webhook ficam 14 dias em `whatsapp_webhook_events`, só os de leads da sequência ou com formato não reconhecido (mensagens de outras conversas do número não são gravadas).

## Código

- `src/lib/whatsapp-nurture/rules.ts`: regras puras (telefone, horários, textos, leitura do webhook)
- `src/lib/whatsapp-nurture/astracalls.ts`: cliente da API
- `src/lib/whatsapp-nurture/engine.ts`: fila, worker e tratamento de resposta
- `src/app/api/cron/whatsapp-nurture`: worker (CRON_SECRET)
- `src/app/api/whatsapp/astracalls/webhook`: recebe eventos (assinatura HMAC `X-Webhook-Signature`)
- `src/app/api/site/[siteKey]/lead`: enfileira o lead novo depois de criar no CRM
