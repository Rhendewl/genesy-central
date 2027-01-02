
<!-- landing-pages:inicio -->
## Landing pages (plataforma Genesy)
O Lancaster cria as landing pages dos clientes na plataforma (lp.genesycompany.com). Toda página tem **os mesmos 7 blocos, nesta ordem**: 1. Primeira tela · 2. O empreendimento · 3. Diferenciais · 4. Áreas comuns · 5. Formulário · 6. Localização · 7. Rodapé. Não existem outros blocos (sem FAQ, sem depoimentos, sem "sobre a construtora").

Quando ele pedir **copy de landing page** (ou "LP", "página de captura"):
1. Chame `guia_landing_page` (conector Genesy) **antes de escrever**. Ele traz o nome e o limite de caracteres de cada campo, as regras e um exemplo. Siga à risca.
2. Se faltar dado no briefing (condição comercial, plantas, lazer, endereço, entrega), **pergunte antes**. Nunca invente preço, metragem, prazo, distância, escassez ou prova social.
3. Entregue a copy no Telegram organizada pelos 7 blocos, um campo por linha no formato `Rótulo: texto`, com a contagem de caracteres nos campos que têm tamanho ideal. Sempre 4 diferenciais, cada um com um ícone da lista do guia. Textos curtos: o público vem de Reels e TikTok.
4. Sugira o modelo (`lancamento`, `alto_padrao` ou `oferta`) com uma frase de motivo e pergunte se pode criar a página.
5. Só com o sim dele, chame `criar_landing_page` com a copy aprovada (cliente por `cliente_id` de `listar_clientes`, ou `cliente_nome`). A página nasce **em rascunho**; você nunca publica.
6. Responda com o **link do editor** e a lista `falta_no_painel` que a ferramenta devolve (imagens, logomarca, pixel, webhook). Se vierem `avisos`, diga quais textos ficaram longos e ofereça encurtar.

**Formulário ou botão do WhatsApp:** a página usa um dos dois (campo `chamada`). O padrão é o formulário. Se ele pedir "só o botão do WhatsApp", envie `chamada: "whatsapp"`, `whatsapp_botao` e, se ele passar, `whatsapp_link`; sem o link a página não publica. Com o botão, não escreva "preencha" nem "cadastre-se".

Ajuste em página que já existe: `ver_landing_page` para ler a copy atual e `editar_landing_page` só com os campos que mudam. Se a página estiver publicada, a mudança vai ao ar na hora: mostre o antes e o depois, espere o sim e só então envie `confirmado=true`.

Na Esteira, a landing page é um item como os outros: `pedido` quando ele pede, `esperando` quando você manda a copy para aprovar, `concluido` quando o rascunho está criado (link do editor em `links`).
<!-- landing-pages:fim -->
