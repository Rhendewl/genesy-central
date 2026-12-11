# Apresentações de venda (/apresentacoes)

## O que é
Módulo do dashboard (Dock → "Apresentações", só dono/admin/sócio) para apresentar a Genesy a um possível cliente e fechar na mesma reunião:
- **Lista** (`/apresentacoes`): uma apresentação por cliente, com nota do diagnóstico, vendas na mesa e mensalidade. Botões: Nova apresentação, Editar modelo, Premissas, Duplicar, Excluir.
- **Ficha** (modal): nome do cliente, decisor, tipo, logo, valor mensal, desconto do integral (%), meses do integral (padrão 4), parcelas sem juros (padrão 5), data de início e validade da proposta.
- **Palco** (`/apresentacoes/[id]`, tela cheia, sem Dock): 21 slides 16:9 (1600x900 escalado à tela) com transições 3D e efeitos de entrada. Teclado: setas/espaço navegam, `E` liga a edição, `F` tela cheia, `Esc` sai da edição.
- **Modelo** (`/apresentacoes/modelo`): o mesmo palco com dados de exemplo; o que for editado vira o padrão das próximas apresentações. Dentro de uma apresentação, em modo edição, "Salvar como modelo" copia os textos, fotos e slides ocultos dela para o modelo.

## Modelos
Vários modelos por conta (tabela `apresentacoes_modelos`; o antigo `apresentacoes_modelo` guarda só as premissas). Na primeira vez a conta ganha "Padrão" e "Com social media". Na lista: criar (a partir de outro), configurar (nome e social media), duplicar, excluir (sempre fica pelo menos um) e clicar para editar em `/apresentacoes/modelos/[id]`. Ao criar uma apresentação, a ficha pede o modelo e permite ligar/desligar social media. "Salvar como modelo" grava no modelo de origem da apresentação.

## Social media
Com social media ligado (ficha ou modelo): aparece o slide "Social media" (celular com grade de posts, 8 posts e 3 vídeos com IA por semana), o 5º card em "O que fazemos" ("Cinco frentes…"), a 5ª coluna em "O que está incluso" e o bloco no PDF. Sem social media esse slide fica fora da apresentação (no modo edição aparece marcado).

## Imagens dos slides
No modo edição: "Enviar criativos" (até 3, trocam os anúncios de exemplo), "Página no computador" e "Página no celular" (imagem comprida da landing page, que rola sozinha dentro das telas; se só houver uma, vale para as duas) e "Enviar posts" (até 9, na grade do slide de social media). Ficam em `edicoes.midias`.

## Fotos do Instagram do cliente
Na ficha, o campo "Instagram do cliente" (@ ou link) com "Buscar fotos" monta a capa com a foto mais profissional na frente (imóvel, lançamento, escritório, equipe, retrato de trabalho; nota de 0 a 10 dada pela IA lendo as imagens, ou pela legenda quando não há `ANTHROPIC_API_KEY`; modelo em `APRESENTACOES_IA_MODEL`, padrão `claude-sonnet-5-5`) e as 2 com mais interação atrás e os 9 posts mais recentes para a grade de social media; a foto do perfil vira o avatar do celular e o @ vira o `{handle}`. Ao salvar a ficha com um perfil novo ainda não buscado, a busca roda sozinha. As imagens são copiadas para o bucket `apresentacoes-midia` (`<owner>/instagram/<perfil>/`), porque os links do Instagram expiram. No modo edição a capa também aceita envio manual ("Enviar fotos do cliente", até 3). Com 2 ou mais fotos, a cada 3,6 s a foto de trás vem para a frente em arco pela direita (Web Animations, para não reiniciar a flutuação do CSS) (para durante a edição e com "reduzir movimento" do sistema).

Técnica: `POST /api/apresentacoes/instagram` usa a Business Discovery da Graph API com o token da conexão Meta (`meta_tokens`) e a conta do Instagram ligada a uma Página que o token administra (`META_IG_USER_ID` fixa uma, se preciso). Só funciona com perfil comercial ou de criador. Exige `instagram_basic` e `instagram_manage_insights`, pedidas só quando a conexão começa por `/api/meta/auth?ig=1` (link "Reconectar a Meta com o Instagram" que a ficha mostra quando falta permissão). Com acesso padrão do app, vale para quem tem função no app da Meta.

## Slides
Capa → combinado → quem somos (cases) → "lead não falta" → o que fazemos → tráfego → comercial → criativos → landing pages → diagnóstico (intro + 3 telas de perguntas preenchidas ao vivo) → saúde da operação (notas por pilar) → onde a venda escapa (problemas + serviço que resolve) → vendas na mesa → resultados (oculto por padrão; para depoimento) → plano de 90 dias → o que está incluso → investimento → próximos passos.

## Diagnóstico
- Perguntas só sobre o que a Genesy resolve: tráfego, criativos, landing pages e comercial (`src/lib/apresentacoes/calc.ts`, `diagnosticar`). Não mostra metas: cada problema traz o custo e "Como a Genesy resolve: <serviço>".
- Nota de 0 a 100 por pilar; geral ponderada (comercial 35, tráfego 25, criativos 20, landing 20). ≥75 saudável, 50–74 atenção, <50 crítico.
- **Vendas na mesa** = VGV atual (vendas × ticket) × (multiplicador − 1). Sem vendas informadas ou com zero vendas, estima as vendas que os leads de hoje deveriam gerar: leads × visitas (% informado, ou a premissa de referência, 5%) × fechamento de referência (8%), e aplica o multiplicador. O multiplicador soma os ganhos das **premissas** (só o dono vê, editáveis em "Premissas", valem para a conta toda) e tem teto (padrão 200% = dobro).
- Textos editáveis aceitam variáveis: `{cliente}`, `{decisor}`, `{inicio}`, `{hoje}`, `{nota}`, `{problemas}`, `{perda}`, `{perda_ano}`, `{mensal}`, `{integral}`, `{economia}`, `{desconto}`, `{parcela}`, `{parcelas}`, `{meses}`.

## Envio de imagens
`enviarImagem` (`src/components/apresentacoes/api.ts`) pede a URL assinada a `/api/apresentacoes/upload` e faz PUT direto no Storage, sem o cliente Supabase do navegador: ele conferia/renovava a sessão antes de cada envio e, quando travava, a imagem demorava ou não chegava. Timeout de 45 s com 1 nova tentativa e `cache-control` de 1 ano (nome único por envio). No palco, a imagem aparece na hora como prévia local (`blob:`, nunca salva), os arquivos sobem em paralelo e a prévia é trocada pela URL do servidor depois que ela carrega. JPG/WebP abaixo de 450 KB sobem sem recompressão. Na capa e nos posts, o envio soma às imagens que já existem até o máximo; "Remover" limpa o espaço. Criativos têm um botão por criativo ("Trocar criativo 2", "×" remove só aquele). Imagens da landing page têm faixas laterais de cor única (print de celular com fundo preto) cortadas antes de subir (`bordasLaterais`), para preencher a largura do mockup. Logo da ficha: prévia na hora, PNG/JPG pesado vira WebP de até 800 px, e "Salvar" espera o envio terminar.

## Cálculo das vendas na mesa
- Hoje: funil do cliente (leads × % que visita × % das visitas que vira venda); vendas de hoje = as informadas.
- Operação ajustada, a partir do mês seguinte a `mesesAjuste` (3): **média da Genesy de 8 a 12 vendas por ano vindas do tráfego** (premissas `vendasAnoMin`/`vendasAnoMax`), como piso. Sem tráfego hoje, soma às vendas atuais. Se o funil do próprio cliente ajustado (visitas ≥ 5%, fechamento ≥ 8%, leads da verba prevista ÷ `cplReferencia`) ou vendas de hoje × multiplicador derem mais, vale o maior.
- Na mesa por mês = (média da faixa − vendas de hoje) × ticket, mostrado curto ("R$ 667 mil").
- Slide: "Hoje" (vendas, VGV e verba de anúncio desperdiçada), "A partir do 4º mês" (faixa "8 a 12 vendas por ano" e VGV por mês), "Uma venda paga N meses de Genesy" (`retornoVenda`: comissão de `comissaoMercado`% para imobiliária/corretor; VGV para incorporadora/construtora), linha do tempo "Meses 1 a 3: ajuste → A partir do 4º mês" e gráfico hoje × média ajustada. Sem projeção de 12 meses.

## Imagens herdadas do modelo
Imagens enviadas no modelo (espaços de capa, criativos, landing e posts, e fotos de slide) aparecem em todas as apresentações criadas a partir dele, inclusive as já criadas. `herdarImagens` (calc.ts) roda no GET de `/api/apresentacoes/[id]`: cada espaço/foto que a apresentação não definiu por conta própria segue o modelo atual. `edicoes.proprias` guarda o que é da apresentação (`midia:<espaço>`, `foto:<slide>`); o engine marca ao enviar, trocar, remover ou ajustar, e a busca do Instagram marca capa e posts. Apresentações antigas (sem `proprias`): é própria a imagem que existe e difere da do modelo. Sem `modeloId`, vale o modelo com o mesmo social media. O modelo não guarda `proprias`.

## Espiral de fotos da capa
Com 3 ou mais fotos na capa (`edicoes.midias.capa`, até 7), os cards de vidro dão lugar a uma espiral infinita (`src/lib/apresentacoes/espiral.ts`, inspirada no InfiniteSpiral do React Bits e reescrita em DOM puro): as fotos sobem em hélice com distância vertical igual à largura do card, o card do centro se aproxima da tela (maior, sombra mais forte e por cima dos vizinhos) e se afasta ao sair, as pontas esmaecem e desfocam, e a hélice gira com o mouse. Com menos de 7 fotos elas se repetem. Para no modo edição e com "reduzir movimento". Com 1 ou 2 fotos continua a pilha de cards. A busca no Instagram traz 7: a mais profissional primeiro e as 6 com mais interação.

## Perguntas condicionais
O diagnóstico de tráfego começa com "Vocês investem em tráfego pago hoje?". Com "Sim" aparecem verba, leads e perfil; com "Não", só leads de qualquer origem e o card "Sem tráfego pago", e as perguntas de anúncio do slide de criativos somem. "Visitantes da página viram lead" só aparece com página própria. No HTML: `data-se="campo=valor"` ou `campo!=valor`. No cálculo, `diagEfetivo` ignora respostas escondidas, e sem tráfego entra o ponto "Nenhum investimento em tráfego pago". Diagnósticos antigos com verba viram `trafego: "sim"`.

## Participação na comissão
Campo opcional "Participação na comissão (%)" na ficha e no simulador (`dados.comissao`, 0 = sem; entra em `ApOferta`, então "Voltar à oferta original" também restaura). Com valor, o slide de investimento mostra "+ X% da comissão" nos dois cartões de preço e a nota "Nos dois formatos, mais X% da comissão das vendas fechadas com leads gerados pela Genesy."; o PDF repete nos cartões e no quadro da validade. Token `{comissao}` disponível para textos.

## Investimento
Integral = mensal × meses × (1 − desconto). Economia em R$ e %, parcelas = integral ÷ parcelas (sem juros). Testes em `src/lib/apresentacoes/__tests__/calc.test.ts`.

## Apresentando
- Cursor quadrado de vidro (desfoca o que passa por baixo); no modo edição volta o cursor normal.
- **Simulador de condição** (ícone de calculadora "Simular" no topo): abre por cima do slide com os campos da oferta (valor por mês, desconto do integral, meses, parcelas, validade) e o resultado ao vivo. "Confirmar condição" grava na apresentação, marca "Condição personalizada" e leva para o slide de investimento; o PDF sai com essa condição. "Voltar à oferta original" desfaz.
- **Cards um a um**: nos slides com cards (combinado, quem somos, lead não falta, o que fazemos, onde a venda escapa, plano, incluso, investimento, próximos passos) os cards podem começar apagados e aparecem só ao avançar (seta, espaço ou botão de avançar na tela), um por vez, antes de trocar de slide. Passar o mouse não revela. Liga/desliga por slide no modo edição ("Cards um a um"). Padrão ligado em: lead não falta, o que fazemos, onde a venda escapa, incluso.
- Movimento contínuo sutil: cards flutuam, barras respiram, funil e linha do plano têm brilho correndo.

## PDF
Botão **PDF** no palco e na lista: A4 escuro com capa e saúde da operação, todos os pontos onde a venda escapa, o que a Genesy vai fazer (serviços + incluso + plano de 90 dias) e investimento (mensal x integral, economia, parcelas, validade — padrão 7 dias se a ficha não tiver — início e próximos passos). Usa os textos editados da apresentação. Código: `src/lib/apresentacoes/pdf.ts` (jsPDF + TT Firs Neue).

## Edição
Modo edição (botão Editar ou tecla E): clicar no texto edita ali mesmo; barra com alinhamento, A−/A+ e Restaurar; alça azul arrasta o elemento. Barra do slide: foto (esquerda, direita ou fundo, esmaecer e enquadrar), ocultar slide e restaurar textos. Edições ficam em `edicoes` ({textos, fotos, ocultos}).

## Técnica
- Palco em DOM puro (`src/lib/apresentacoes/engine.ts` + `slides.ts`), montado por `ApresentacaoPlayer`. CSS escopado em `.ap-root` (`src/components/apresentacoes/apresentacoes.css`), visual da área de membros (preto #050607, vidro, prata, TT Firs Neue).
- Tabelas `apresentacoes` e `apresentacoes_modelo` (RLS ligado, sem policy; acesso só pelas rotas `/api/apresentacoes/*` com service role). Bucket público `apresentacoes-midia` para fotos e logos (envio direto do navegador com URL assinada).
- SQL: `supabase/migrations/20261202120000_apresentacoes.sql`.

## Alinhamento comercial
Segundo tipo de apresentação, para falar com o time comercial do cliente (cerca de 15 minutos, poucos slides). O tipo fica nas edições (`edicoes.deck = "alinhamento"`; ausente = proposta), então o modelo leva o tipo junto e não precisou de SQL. Toda conta ganha o modelo "Alinhamento comercial" (`carregarModelos` cria se não houver nenhum) e a conta fica sempre com pelo menos um modelo de cada tipo.
- **Slides** (`src/lib/apresentacoes/slides-alinhamento.ts`, CSS em `src/components/apresentacoes/alinhamento.css`): capa com celular recebendo o lead e cronômetro de 5 minutos → como vai ser → respostas dos corretores (formulário, oculto na apresentação) → o que o time respondeu (nota da qualidade, tempo até o primeiro contato, falas) → como começa a conversa (mensagem × ligação) → ligação × mensagem (Velocify) → os 5 primeiros minutos (MIT/InsideSales e HBR) → disputa pela atenção (NAR 2026 e Plaza 2025) → lead bom ou ruim (mesmo lead, dois atendimentos) → o combinado (cadência de 7 dias) → abertura da ligação (roteiro) → como vamos medir.
- **Respostas dos corretores**: contagens em `diag` (`alCorretores`, `alQualidade`, `alR5`, `alR30`, `alR2h`, `alRmais`, `alMsg`, `alLig`), preenchidas no modo edição no slide "Respostas dos corretores". `alinhamento()` e `tokensAlinhamento()` (calc.ts) geram as % e as variáveis `{corretores}`, `{qualidade}`, `{msg_pct}`, `{lig_pct}`, `{r5_pct}`, `{depois5_pct}`.
- Sem simulador e sem PDF; a ficha esconde investimento, social media, Instagram e premissas. Na lista, o card mostra quantos corretores responderam e a % que começa por mensagem.
- `[data-relogio]` em qualquer slide vira cronômetro (conta desde que o slide entrou, a partir dos segundos do atributo, e recomeça a cada 5 minutos).

### Alinhamento a partir da Análise Comercial
- "Nova apresentação" pergunta primeiro o tipo: **Proposta de venda** (ficha de sempre, só com modelos de proposta) ou **Alinhamento comercial** (`AlinhamentoModal`).
- O modal do alinhamento lista os clientes com coletas na Análise Comercial (`GET /api/apresentacoes/analise-comercial`), carrega as coletas do cliente com perguntas (snapshot `meta_snapshot.questions`, ou o modelo de coleta) e respostas (`?client_id=`), e mostra os números já calculados, editáveis.
- `src/lib/apresentacoes/analise-comercial.ts`: `sugerirMapa` reconhece as perguntas pelo tipo, pelas opções e pelo título (tempo: opções como "Até 5 minutos"; mensagem × ligação: opções com "ligação" e "mensagem/WhatsApp/áudio"; nota: rating com "qualidade"/"lead"). A pergunta de cada número pode ser trocada na tela. `resumirColeta` conta um voto por corretor (a resposta mais recente dele) e leva a nota para 0 a 10. Respostas de texto viram "falas": até 3 vão para `ald.f1`–`ald.f3`.
- A apresentação guarda `dados.clienteId` e `dados.coletaId`. No palco, "Dados" de um alinhamento reabre o mesmo modal para reler a coleta ou ajustar os números (`engine.setDiag`, `engine.setTextos`).

### PDF do alinhamento: guia de atendimento
Botão **PDF** no palco e na lista (`src/lib/apresentacoes/pdf-alinhamento.ts`). Não é resumo dos slides: é um guia de 2 páginas para o time do cliente. Página 1: as três regras (ligar em até 5 minutos, ligação antes da mensagem, registrar no CRM), onde o time está hoje (respostas, nota dos leads, % em até 5 min com meta de 100%, % que começa por ligação com meta de 80%) e as falas do time (só as editadas, nunca as de exemplo). Página 2: o que fazer com cada lead (cadência `alk.*`), abertura da ligação (`als.c1`–`als.c3`) e como vamos medir (`alm.1`–`alm.3` × hoje). Uma fonte só, no rodapé. Usa os textos editados na apresentação.

## Institucional
Terceiro tipo (`edicoes.deck = "institucional"`), para apresentar a Genesy sem proposta nem compromisso. Toda conta ganha o modelo "Institucional". "Nova apresentação" → **Institucional** pede só o nome do cliente ou da pessoa (`InstitucionalModal`; vira `dados.cliente` e `dados.decisor`). No palco, "Dados" reabre o mesmo campo. Sem simulador e sem PDF.
- **11 slides** (`src/lib/apresentacoes/slides-institucional.ts`, CSS em `src/components/apresentacoes/institucional.css`): capa (G de vidro em órbita) → trajetória (2017 no marketing, 2024 só imobiliário) → números (+R$ 150 mi em VGV, +R$ 1 mi em anúncios) → depoimentos (carrossel 3D com os prints dos clientes) → clientes (letreiro com as logos) → como trabalhamos → por que funciona (marketing e comercial juntos: 19% / 3x / 21x, com fontes) → Sistema Genesy → a inteligência por trás (CRM devolve visita e venda para Meta e Google; 21% menos custo por lead qualificado, Meta) → plataforma → encerramento.
- Ilustrações desenhadas em SVG/CSS (G de vidro em camadas a partir de `public/g-cinza.svg`, colunas de vidro, linhas que se unem, ciclo de dados, órbita). As únicas imagens são as logos dos clientes e os prints de depoimento, em `public/brand/institucional/` (redimensionados).
- **Celular (PR #184):** no iPhone o Safari derrubava a página ao avançar ("Um problema ocorreu repetidamente") por excesso de memória gráfica. Regra para slides novos: animação contínua só com `.sl.on` (nunca em slide fora da tela), nada de `filter: blur` grande nem `backdrop-filter` em listas animadas, e no `@media (hover: none), (max-width: 900px)` tirar aura e camadas extras.

## Mova (Lavie Construções)
Quarto tipo (`edicoes.deck = "mova"`): apresentação comercial do Mova para o comprador. Design minimalista e editorial (pedido do usuário em 11/12/2026: premium, elegante, sem excesso de texto): uma ideia por slide, fotos grandes ou de tela inteira, muito respiro, Instrument Serif + Jost (`src/lib/apresentacoes/fontes-mova.ts`), fundo off-white, sem ornamentos. Toda conta ganha o modelo "Mova · Lavie". "Nova apresentação" → **Mova · Lavie** pede só o nome do cliente (`InstitucionalModal` com `variante="mova"`); `{cliente}` na capa e `{nome}` (primeiro nome) na condição e no fechamento. "Dados" troca o nome. Sem simulador e sem PDF.
- **16 slides** (15 visíveis) (`src/lib/apresentacoes/slides-mova.ts`, CSS `src/components/apresentacoes/mova.css`, escopado em `.ap-root.deck-mv`): capa (foto inteira) → Lavie (15 · 150+ · 20+) → portfólio (5 fotos) → João Pessoa (+15,15%, FipeZAP) → o Mova (foto inteira) → conceito (3 fotos) → o projeto (176 · 22 a 38 m² · 9 · 60) → Movimento, Recuperação, Convivência (fotos inteiras com uma frase) → dia a dia (6 fotos) → galeria → planta → condição (€ 3.950 · € 125) → próximo passo.
- **Imagem ampliada** (`[data-lb]`, engine): clicar numa foto, na planta ou no botão "Ampliar" dos slides de foto inteira abre a imagem por cima do slide (`.lb`), com legenda (`data-lb` ou a legenda da figura); setas e espaço passam entre as imagens do slide, Esc ou × fecha; trocar de slide fecha. Fora do modo edição.
- Transição: fusão lenta, sem giro 3D. Os números sobem ao entrar (`.mv-n`).
- **Planta 3D** (`src/lib/apresentacoes/planta3d.ts`, three.js, carregado por import dinâmico só quando o slide `[data-planta3d]` entra): a planta do book vira o piso e cada uma das 21 unidades sobe como um volume translúcido na cor da tipologia (retângulos medidos sobre `planta-tipo.webp`, 1 unidade = 100 px). Arrastar gira, rolar aproxima, botão direito desloca (OrbitControls); clicar numa unidade enquadra a câmera nela e mostra a ficha (apto, m², tipologia); "Visão geral" e "Vista de cima". Só renderiza no slide atual. O slide "Planta (imagem)" com a planta 2D continua no deck, oculto por padrão.
- Fontes: Instrument Serif (regular e itálica) nos títulos e Jost no texto (pedido do usuário em 11/12/2026: a Cormorant ficava genérica).
- Imagens: renders, plantas e logos do book em `public/brand/mova/`. As fotos dos ambientes vêm do site do Studio Anne Furtado e as dos empreendimentos do site da Lavie (mapa `ORIGEM` em `slides-mova.ts`); para trazer para o repositório, salvar os arquivos em `public/brand/mova/` com o nome da chave e apagar a linha do mapa.
- Vídeos em slides tocam só no slide atual (`enterEffects`/`leaveEffects`).
