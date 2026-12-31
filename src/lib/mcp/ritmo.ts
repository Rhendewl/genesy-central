import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { GUIA_DAS_PAUTAS } from "@/lib/ritmo/guia";
import { diaDe, faltas, META_POSTS, semIdentificacao, TIPOS, type Fonte, type Pauta, type TipoPauta } from "@/lib/ritmo/regras";
import { nomeDa, revisar, revisarPlanta, type PautaDoAgente, type PlantaDoAgente } from "@/lib/ritmo/revisor";
import { postsLidos, situacao, type Banco } from "@/lib/ritmo/servidor";
import { lerPosts, notas, type Ficha } from "@/lib/ritmo/leitura";
import { ErroFerramenta, type McpFerramenta } from "./protocol";
import { conferirDestino, urlPublicaSegura } from "./seguranca";

// ─────────────────────────────────────────────────────────────────────────────
// Ritmo pelo conector: o agente lê as dores, o que rendeu e o guia (ritmo_sinais),
// escreve e entrega (ritmo_criar_pautas). Nada vai para a fila sem o dono escolher.
// ─────────────────────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const desde = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
const corta = (t: unknown, n: number) => (typeof t === "string" ? t.trim().slice(0, n) : "");

/** Uma parte que falha não derruba a rodada: volta vazia, com aviso. */
async function parte<T>(nome: string, avisos: string[], fn: () => Promise<T>, vazio: T): Promise<T> {
  try { return await fn(); } catch (e) {
    console.error(`[ritmo_sinais] ${nome}:`, e instanceof Error ? e.message : e);
    avisos.push(`Não consegui ler: ${nome}.`);
    return vazio;
  }
}
const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return (r.data ?? []) as T; };

async function lerDores(db: Banco, dono: string, conexao: string | null) {
  const frases = (linhas: Array<{ text: string | null }>, n: number) => Array.from(new Set(linhas.map((l) => semIdentificacao(l.text ?? "")).filter((t) => t.length >= 15 && t.split(" ").length >= 4))).slice(0, n).map((t) => t.slice(0, 280));
  const eventos = async (tipo: string, n: number) => conexao ? frases(ok(await db.from("marketing_instagram_automation_events").select("text").eq("connection_id", conexao).eq("event_type", tipo).gte("occurred_at", desde(30)).not("text", "is", null).order("occurred_at", { ascending: false }).limit(300)) as Array<{ text: string | null }>, n) : [];
  const [comentarios, direct, analises] = await Promise.all([
    eventos("comment", 40), eventos("message", 25),
    db.from("client_commercial_analyses").select("loss_reasons, blockers").eq("user_id", dono).gte("meeting_date", desde(45).slice(0, 10)).order("meeting_date", { ascending: false }).limit(40).then(ok) as Promise<Array<{ loss_reasons: string | null; blockers: string | null }>>,
  ]);
  return { comentarios, direct, motivos_de_perda: frases(analises.flatMap((a) => [{ text: a.loss_reasons }, { text: a.blockers }]), 20) };
}

async function lerDesempenho(db: Banco, conexao: string | null) {
  if (!conexao) return [];
  const posts = ok(await db.from("marketing_instagram_media").select("media_type, media_product_type, caption, published_at, reach, views, likes, comments, saved, shares").eq("connection_id", conexao).gte("published_at", desde(60)).order("published_at", { ascending: false }).limit(80)) as Array<Record<string, number | string | null>>;
  return posts.map((p) => ({ formato: p.media_product_type === "REELS" ? "reel" : p.media_type === "CAROUSEL_ALBUM" ? "carrossel" : "outro", dia: String(p.published_at).slice(0, 10), legenda: corta(p.caption, 260), alcance: p.reach, visualizacoes: p.views, curtidas: p.likes, comentarios: p.comments, salvamentos: p.saved, compartilhamentos: p.shares }))
    .sort((a, b) => (Number(b.curtidas) + Number(b.comentarios) * 2 + Number(b.salvamentos) * 3 + Number(b.compartilhamentos) * 3) - (Number(a.curtidas) + Number(a.comentarios) * 2 + Number(a.salvamentos) * 3 + Number(a.compartilhamentos) * 3));
}

async function lerConcorrentes(db: Banco, dono: string) {
  const posts = ok(await db.from("marketing_competitor_posts").select("caption, media_type, permalink, published_at, like_count, comments_count").eq("organization_id", dono).gte("published_at", desde(21)).order("comments_count", { ascending: false, nullsFirst: false }).limit(12)) as Array<Record<string, unknown>>;
  return posts.map((p) => ({ dia: String(p.published_at).slice(0, 10), tipo: p.media_type, legenda: corta(p.caption, 220), curtidas: p.like_count, comentarios: p.comments_count, link: p.permalink }));
}

const COMO_APRENDER = [
  "Metade das pautas da rodada é variação de um post em aprendizado.melhores: diga qual em inspiracao (post_id + o que se repete). A outra metade testa coisa nova.",
  "Repita o mecanismo, não o tema: o tipo de gancho, a pergunta, o cenário, o formato de série, o que aparece no primeiro segundo.",
  "Evite o que aparece em aprendizado.piores, a não ser que a pauta mude justamente o que falhou.",
  "Use as fichas (cenario, roupa, enquadramento, presenca_inicio, ritmo) para escrever o campo gravacao de cada pauta.",
  "Atenda os pedidos_do_dono nesta rodada; cada pedido é um botão que ele apertou na aba Números.",
  "Padrão com 3 posts ou menos é palpite: escreva como teste, não como regra.",
];

/** Hashtags dos posts dele, com o alcance médio de quem usou contra a mediana do perfil. */
function hashtagsQueRenderam(lidos: Array<{ legenda: string | null; alcance: number }>) {
  const com = lidos.filter((p) => p.alcance > 0);
  const ord = com.map((p) => p.alcance).sort((a, b) => a - b), mediana = ord.length ? ord[Math.floor(ord.length / 2)] : 0;
  const mapa = new Map<string, number[]>();
  for (const p of com) for (const t of Array.from(new Set((p.legenda ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/#[a-z0-9_]{3,30}/g) ?? []))) mapa.set(t, [...(mapa.get(t) ?? []), p.alcance]);
  const lista = Array.from(mapa.entries()).filter(([, v]) => v.length >= 2).map(([tag, v]) => { const m = Math.round(v.reduce((a, b) => a + b, 0) / v.length); return { tag, posts: v.length, alcance_medio: m, contra_mediana: mediana ? `${m >= mediana ? "+" : ""}${Math.round((m / mediana - 1) * 100)}%` : null }; })
    .sort((a, b) => b.alcance_medio - a.alcance_medio).slice(0, 12);
  return {
    como_usar: "De 3 a 5 hashtags na última linha da legenda: 1 ou 2 que já renderam (abaixo), 1 do tema da pauta e 1 local (#joaopessoa) quando fizer sentido. Minúsculas, sem acento, nada genérico (#reels, #viral, #instagood). Variar entre as pautas: não repita o mesmo bloco em todas.",
    mediana_alcance: mediana, que_renderam: lista,
    sugestoes_do_nicho: ["#mercadoimobiliario", "#imobiliaria", "#corretordeimoveis", "#marketingimobiliario", "#trafegopago", "#gestaocomercial", "#vendasimobiliarias", "#joaopessoa"],
  };
}

async function lerAprendizado(db: Banco, dono: string) {
  const { lidos, analises } = await postsLidos(db, dono, dono, 168);
  const { data: cfg } = await db.from("ritmo_avisos").select("pedidos").eq("user_id", dono).maybeSingle();
  const l = lerPosts(lidos, null);
  const ref = (m: (typeof l.melhores)[number]) => {
    const a = analises.get(m.id), p = lidos.find((x) => x.id === m.id);
    return { id: m.id, formato: m.tipo, legenda: m.legenda, link: m.link, nota: m.nota, porque: m.porque, numeros: m.selos, ficha: a ? (lidos.find((x) => x.id === m.id)?.ficha ?? null) : null, fala_inicio: a?.transcricao ? a.transcricao.slice(0, 280) : null, duracao: a?.duracao ?? null, cortes: a?.cortes ?? null, publicado: p?.t.slice(0, 10) };
  };
  const pendentes = Array.from(analises.values()).filter((a) => a.status === "decupado").length;
  return {
    como_usar: COMO_APRENDER,
    melhores: l.melhores.map(ref), piores: l.piores.map(ref),
    achados: [...(l.semana ? [`${l.semana.titulo}. ${l.semana.texto}`] : []), ...l.achados.map((a) => `${a.titulo}. ${a.texto}`)],
    pedidos_do_dono: ((cfg?.pedidos ?? []) as Array<{ texto: string; media_id?: string | null }>).map((p) => ({ texto: p.texto, post_id: p.media_id ?? null })),
    posts_esperando_analise: pendentes,
    hashtags: hashtagsQueRenderam(lidos),
    legendas_que_renderam: [...lidos].sort((a, b) => b.alcance - a.alcance).slice(0, 3).map((p) => ({ formato: p.tipo, alcance: p.alcance, comentarios: p.comentarios, legenda: corta(p.legenda, 900) })),
  };
}

const CAMPOS_FICHA: Array<[keyof Ficha, string]> = [
  ["resumo", "Em uma frase, por que o post foi bem ou mal (o mecanismo)."],
  ["cenario", "Onde foi gravado (escritório, carro, rua, obra, estúdio, tela gravada...)."],
  ["roupa", "O que ele veste e o tom (social, casual, camiseta preta...)."],
  ["enquadramento", "Plano e câmera (rosto de perto, meio corpo, selfie, tripé, celular na mão)."],
  ["presenca_inicio", "O que aparece no primeiro segundo (ele falando, texto, imagem, cena)."],
  ["texto_na_tela", "Tem texto na tela? Qual e como (legenda queimada, título, nenhum)."],
  ["gancho", "Tipo de gancho (pergunta, número, cena, polêmica, série) e a frase."],
  ["fala_inicio", "O que ele fala nos 3 primeiros segundos, da transcrição."],
  ["ritmo", "Ritmo de cortes e duração (ex.: 18 cortes em 40 s, rápido)."],
  ["fechamento", "Como termina (pergunta, CTA de palavra, convite pro direct...)."],
  ["repetir", "O que vale repetir nas próximas pautas."],
  ["evitar", "O que não repetir."],
];

const FERRAMENTAS_ANALISE: McpFerramenta[] = [
  {
    name: "ritmo_posts_para_analisar",
    title: "Ver os posts decupados que esperam análise",
    description: "Devolve até 4 posts do Instagram do dono já decupados pela plataforma, cada um com a folha de quadros (imagem: os 3 primeiros segundos em detalhe e depois um quadro a cada poucos segundos; nos carrosséis, as lâminas), a fala transcrita, a legenda, a duração, os cortes e os números. Olhe cada imagem com atenção e grave a ficha de cada um com ritmo_salvar_analise. Rode antes de ritmo_sinais na rodada de segunda.",
    readOnly: true,
    inputSchema: { type: "object", properties: { limite: { type: "integer", minimum: 1, maximum: 4 } }, additionalProperties: false },
    async handler(args, ctx) {
      const db = createAdminSupabaseClientSemCache();
      const limite = Math.min(4, Math.max(1, Math.round(Number(args.limite) || 4)));
      const { lidos, analises } = await postsLidos(db, ctx.ownerId, ctx.ownerId, 200);
      const nota = notas(lidos.filter((p) => new Date(p.t).getTime() > Date.now() - 84 * 86_400_000));
      const fila = lidos.filter((p) => analises.get(p.id)?.status === "decupado").sort((a, b) => b.t.localeCompare(a.t)).slice(0, limite);
      const _imagens: Array<{ data: string; mimeType: string }> = [], posts = [];
      for (const p of fila) {
        const a = analises.get(p.id)!;
        let imagem: number | null = null;
        if (a.folha_url) {
          try { const r = await fetch(a.folha_url, { cache: "no-store", signal: AbortSignal.timeout(20_000) }); if (r.ok) { _imagens.push({ data: Buffer.from(await r.arrayBuffer()).toString("base64"), mimeType: "image/jpeg" }); imagem = _imagens.length; } } catch { imagem = null; }
        }
        posts.push({ analise_id: a.id, imagem_n: imagem, formato: p.tipo, publicado: p.t.slice(0, 16), link: p.link, legenda: corta(p.legenda, 500), fala: a.transcricao ? corta(a.transcricao, 1500) : null, duracao_s: a.duracao, cortes: a.cortes, nota: nota.get(p.id) ?? null, numeros: { alcance: p.alcance, comentarios: p.comentarios, salvos: p.salvos, envios: p.envios, curtidas: p.curtidas, assistido_s: Math.round(p.assistido) } });
      }
      const restantes = Array.from(analises.values()).filter((a) => a.status === "decupado").length - posts.length;
      return { posts, restantes, como_ler: "imagem_n é a posição da folha de quadros entre as imagens desta resposta. Nota 1 = na mediana do perfil; 2 = o dobro.", campos_da_ficha: Object.fromEntries(CAMPOS_FICHA), _imagens };
    },
  },
  {
    name: "ritmo_salvar_analise",
    title: "Gravar a ficha de um post analisado",
    description: "Grava o que você viu em um post decupado (ritmo_posts_para_analisar). A ficha passa a valer para a leitura da aba Números e para as próximas rodadas de pautas. Descreva o que dá pra ver e ouvir; não invente o que não está na imagem nem na fala.",
    inputSchema: {
      type: "object",
      properties: {
        analise_id: { type: "string" },
        ficha: { type: "object", properties: Object.fromEntries(CAMPOS_FICHA.map(([k, d]) => [k, { type: "string", maxLength: 300, description: d }])), required: ["resumo", "cenario", "presenca_inicio", "gancho"], additionalProperties: false },
      },
      required: ["analise_id", "ficha"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      if (typeof args.analise_id !== "string" || !UUID.test(args.analise_id)) throw new ErroFerramenta("\"analise_id\" inválido.");
      const bruta = (args.ficha && typeof args.ficha === "object" ? args.ficha : {}) as Record<string, unknown>;
      const ficha = Object.fromEntries(CAMPOS_FICHA.map(([k]) => [k, corta(bruta[k], 300)]).filter(([, v]) => v));
      if (!ficha.resumo) throw new ErroFerramenta("A ficha precisa de pelo menos o resumo.");
      const db = createAdminSupabaseClientSemCache();
      const { data, error } = await db.from("ritmo_post_analise").update({ ficha, status: "analisado", analisado_em: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", args.analise_id).eq("owner_id", ctx.ownerId).select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new ErroFerramenta("Análise não encontrada para este dono.");
      return { ok: true };
    },
  },
];

/** Link que não existe derruba a pauta; site que barra robô só vira aviso. */
async function conferirFonte(f: Fonte): Promise<{ falha?: string; aviso?: string }> {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 8000);
  try {
    let url = urlPublicaSegura(f.url);
    for (let i = 0; i < 5; i++) {
      await conferirDestino(url);
      const r = await fetch(url, { signal: ctrl.signal, redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; GenesyBot/1.0)" } });
      void r.body?.cancel().catch(() => undefined);
      const para = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && para) { url = urlPublicaSegura(new URL(para, url).toString()); continue; }
      if (r.status === 404 || r.status === 410) return { falha: `a fonte não abre (${r.status}): ${f.url}` };
      return r.ok ? {} : { aviso: `Não consegui abrir a fonte para conferir (${r.status}): ${f.url}` };
    }
    return { aviso: `A fonte redireciona demais: ${f.url}` };
  } catch (e) {
    return e instanceof ErroFerramenta ? { falha: `fonte inválida (${e.message}): ${f.url}` } : { aviso: `A fonte demorou a responder: ${f.url}` };
  } finally { clearTimeout(t); }
}

function lerPautaDoAgente(v: unknown, i: number): PautaDoAgente {
  const p = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (p.tipo !== "reel" && p.tipo !== "carrossel" && p.tipo !== "frase") throw new ErroFerramenta(`Pauta ${i + 1}: "tipo" precisa ser reel, carrossel ou frase (stories ele faz por conta própria).`);
  const titulo = corta(p.titulo, 160), roteiro = corta(p.roteiro, 8000);
  if (!titulo || !roteiro) throw new ErroFerramenta(`Pauta ${i + 1}: faltou "titulo" ou "roteiro".`);
  const segundos = Math.round(Number(p.segundos));
  return {
    tipo: p.tipo as TipoPauta, titulo, roteiro,
    aberturas: (Array.isArray(p.aberturas) ? p.aberturas : []).map((a) => corta(a, 400)).filter(Boolean),
    porque: corta(p.porque, 600), observacao: corta(p.observacao, 1000),
    fontes: (Array.isArray(p.fontes) ? p.fontes : []).map((f) => ({ nome: corta((f as Fonte)?.nome, 200) || corta((f as Fonte)?.url, 200), url: corta((f as Fonte)?.url, 800) })).filter((f) => f.url).slice(0, 5),
    segundos: p.tipo === "reel" ? (segundos > 0 && segundos <= 180 ? segundos : 40) : null,
    legenda: p.tipo === "frase" ? null : corta(p.legenda, 2200) || null,
  };
}

/** inspiracao e gravacao de cada pauta (casadas pelo título), com o post de referência conferido. */
async function extrasDasPautas(db: Banco, dono: string, lista: unknown[]) {
  const brutos = lista.map((v) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>);
  const ids = brutos.map((b) => (b.inspiracao as { post_id?: string } | undefined)?.post_id).filter((x): x is string => typeof x === "string" && UUID.test(x));
  const { data } = ids.length ? await db.from("marketing_instagram_media").select("id, permalink, caption, organization_id").in("id", ids) : { data: [] };
  const posts = new Map((data ?? []).filter((p) => p.organization_id === dono).map((p) => [p.id as string, p]));
  const porTitulo = new Map<string, { inspiracao?: unknown; gravacao?: string }>();
  for (const b of brutos) {
    const ins = b.inspiracao as { post_id?: string; motivo?: string } | undefined, post = ins?.post_id ? posts.get(ins.post_id) : undefined;
    porTitulo.set(corta(b.titulo, 160), {
      ...(post ? { inspiracao: { media_id: post.id, link: post.permalink ?? null, legenda: corta(post.caption, 120), motivo: corta(ins?.motivo, 240) } } : {}),
      ...(corta(b.gravacao, 600) ? { gravacao: corta(b.gravacao, 600) } : {}),
    });
  }
  return { get: (p: PautaDoAgente) => porTitulo.get(p.titulo) };
}

const titulosRecentes = (pautas: Pauta[]) => pautas.filter((p) => p.status !== "publicada" && p.status !== "descartada" || new Date(p.publicada_em ?? (p as Pauta & { created_at: string }).created_at).getTime() > Date.now() - 21 * 86_400_000).map((p) => p.titulo);

export const FERRAMENTAS_RITMO: McpFerramenta[] = [
  {
    name: "ritmo_criar_plantas",
    title: "Entregar plantas pra Prancheta",
    description: "Entrega PLANTAS pra Prancheta da Obra Digital: ideias só com headline, tese e, em cada parte do roteiro ou slide do carrossel, o que abordar e como (o guia). O dono escreve com as próprias palavras ao lado de cada guia. Chame depois de ritmo_criar_pautas, com 6 plantas por rodada (3 reel, 2 carrossel, 1 frase), sem repetir os temas das pautas. Reel: 3 a 7 partes (Gancho, ..., Fechamento). Carrossel: 4 a 9 partes contando Capa e Fechamento. Frase: exatamente 2 partes (A frase do caderno, Legenda). ctas: 2 a 4 sugestões de fechamento na fala dele (frase: nenhuma).",
    inputSchema: {
      type: "object",
      properties: {
        rodada_id: { type: "string", description: "O rodada_id que ritmo_criar_pautas devolveu, se houver." },
        plantas: {
          type: "array", minItems: 1, maxItems: 8,
          items: {
            type: "object",
            properties: {
              tipo: { type: "string", enum: ["reel", "carrossel", "frase"] },
              headline: { type: "string", description: "A ideia numa frase forte, na fala dele, de 3 a 16 palavras." },
              tese: { type: "string", description: "A visão dele que a pauta defende, numa frase de que alguém possa discordar." },
              partes: { type: "array", items: { type: "object", properties: { rot: { type: "string", description: "Nome da parte: Gancho, Capa, O problema, Fechamento..." }, sub: { type: "string", description: "Opcional: \"0 a 3 s\", \"slide 2\", \"slide 6 · CTA\"." }, guia: { type: "string", description: "O que abordar nessa parte e como, em até 45 palavras, puxando a experiência dele (\"fale do que você vê nos clientes\"). Nunca o texto pronto." } }, required: ["rot", "guia"] } },
              ctas: { type: "array", items: { type: "string" }, description: "Sugestões de fechamento na fala dele." },
            },
            required: ["tipo", "headline", "tese", "partes"],
          },
        },
      },
      required: ["plantas"],
    },
    async handler(args, ctx) {
      const lista = Array.isArray(args.plantas) ? (args.plantas as Array<Record<string, unknown>>) : [];
      if (!lista.length) throw new ErroFerramenta("Mande pelo menos 1 planta em \"plantas\".");
      const db = createAdminSupabaseClientSemCache();
      const pessoa = ctx.ownerId;
      const [{ data: pautas }, { data: plantas }] = await Promise.all([
        db.from("ritmo_pautas").select("titulo").eq("user_id", pessoa).gte("created_at", new Date(Date.now() - 21 * 86_400_000).toISOString()),
        db.from("ritmo_plantas").select("headline").eq("user_id", pessoa).gte("created_at", new Date(Date.now() - 21 * 86_400_000).toISOString()),
      ]);
      const recentes = [...(pautas ?? []).map((p) => p.titulo as string), ...(plantas ?? []).map((p) => p.headline as string)];
      const boas: PlantaDoAgente[] = [];
      const recusadas: Array<{ headline: string; motivos: string[] }> = [];
      for (const bruta of lista) {
        const tipo = bruta.tipo === "carrossel" || bruta.tipo === "frase" ? bruta.tipo : "reel";
        const partes = Array.isArray(bruta.partes) ? (bruta.partes as Array<Record<string, unknown>>).map((x) => ({ rot: String(x?.rot ?? "").slice(0, 80), sub: x?.sub ? String(x.sub).slice(0, 40) : undefined, guia: String(x?.guia ?? "").slice(0, 600) })) : [];
        const p: PlantaDoAgente = { tipo, headline: String(bruta.headline ?? "").trim().slice(0, 200), tese: String(bruta.tese ?? "").trim().slice(0, 400), partes, ctas: Array.isArray(bruta.ctas) ? (bruta.ctas as unknown[]).map((c) => String(c).slice(0, 300)) : [] };
        const falhas = revisarPlanta(p, [...recentes, ...boas.map((b) => b.headline)]);
        if (falhas.length) recusadas.push({ headline: p.headline, motivos: falhas });
        else boas.push(p);
      }
      if (boas.length) {
        const rodada = typeof args.rodada_id === "string" ? args.rodada_id : null;
        const { error } = await db.from("ritmo_plantas").insert(boas.map((p) => ({ ...p, owner_id: ctx.ownerId, user_id: pessoa, rodada_id: rodada, origem: "claude", status: "nova" })));
        if (error) throw new ErroFerramenta(/ritmo_plantas/.test(error.message) ? "A Prancheta ainda não existe no banco: rode o SQL 20261229090000_ritmo_prancheta.sql." : `Não consegui gravar: ${error.message}`);
      }
      return { gravadas: boas.map((b) => b.headline), recusadas, proximo_passo: recusadas.length ? "Corrija só as recusadas e chame ritmo_criar_plantas de novo." : "Pronto. As plantas aparecem na Prancheta da Obra Digital." };
    },
  },
  {
    name: "ritmo_sinais",
    title: "Ler os sinais para as pautas do Instagram",
    description: "Tudo o que é preciso para escrever pautas e roteiros para o Instagram do dono: o guia de escrita na fala dele, as dores do público (comentários, Direct e motivos de perda, sem identificação), o que rendeu no perfil, o que os concorrentes publicaram, os temas recentes que não podem repetir e o que ele mudou ou descartou nas pautas anteriores. Chame ANTES de escrever qualquer pauta.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async handler(_args, ctx) {
      const db = createAdminSupabaseClientSemCache(), avisos: string[] = [];
      const { pautas, config, contagem } = await situacao(db, ctx.ownerId, ctx.ownerId);
      const conexao = config.instagram ? await parte("conta do Instagram", avisos, async () => ((ok(await db.from("marketing_instagram_connections").select("id").eq("organization_id", ctx.ownerId).eq("username", config.instagram!).limit(1)) as Array<{ id: string }>)[0]?.id ?? null), null) : null;
      if (!conexao) avisos.push("Nenhuma conta do Instagram escolhida na Obra Digital: sem desempenho e sem comentários.");
      const [dores, desempenho, concorrentes] = await Promise.all([
        parte("dores", avisos, () => lerDores(db, ctx.ownerId, conexao), { comentarios: [], direct: [], motivos_de_perda: [] }),
        parte("desempenho", avisos, () => lerDesempenho(db, conexao), []),
        parte("concorrentes", avisos, () => lerConcorrentes(db, ctx.ownerId), []),
      ]);
      return {
        hoje: new Date().toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "long", year: "numeric" }),
        guia: GUIA_DAS_PAUTAS,
        semana: { meta: `${META_POSTS} posts no feed, de qualquer formato (reel, carrossel ou estático)`, publicado: contagem, falta: faltas(contagem) },
        dores,
        desempenho: { mais_renderam: desempenho.slice(0, 6), menos_renderam: desempenho.length > 8 ? desempenho.slice(-3) : [] },
        concorrentes,
        temas_recentes: titulosRecentes(pautas),
        o_que_ele_mudou: pautas.filter((p) => p.original).slice(-5).map((p) => ({ titulo: p.titulo, antes: p.original, depois: { aberturas: p.aberturas, roteiro: p.roteiro } })),
        o_que_ele_descartou: pautas.filter((p) => p.status === "descartada" && p.origem !== "manual").slice(-15).map((p) => ({ titulo: p.titulo, motivo: p.motivo_descarte ?? "não disse" })),
        aprendizado: await parte("aprendizado", avisos, () => lerAprendizado(db, ctx.ownerId), null),
        avisos,
      };
    },
  },
  ...FERRAMENTAS_ANALISE,
  {
    name: "ritmo_criar_pautas",
    title: "Entregar pautas do Instagram para o dono escolher",
    description: "Entrega de 1 a 8 pautas prontas para gravar (a rodada semanal manda 8 principais e, em seguida, 8 de reserva com reserva: true). Elas aparecem no Ritmo como ideias novas e o dono escolhe quais usar; não precisa pedir aprovação antes. O Revisor recusa texto com cara de IA, número sem fonte, link que não abre, tema repetido e tamanho fora do formato: as boas são gravadas e as recusadas voltam com o motivo, para corrigir e mandar de novo só elas. Chame ritmo_sinais antes.",
    inputSchema: {
      type: "object",
      properties: {
        rodada_id: { type: "string", description: "Para reenviar pautas corrigidas ou para mandar a reserva: o rodada_id que a primeira entrega devolveu." },
        reserva: { type: "boolean", description: "true = estas pautas ficam guardadas, escondidas do dono, e só aparecem quando ele toca em \"Adiantar entrega\". Toda rodada semanal tem 8 principais (reserva ausente) e depois 8 de reserva, na segunda chamada, com o mesmo rodada_id." },
        pautas: {
          type: "array", minItems: 1, maxItems: 8,
          items: {
            type: "object",
            properties: {
              tipo: { type: "string", enum: ["reel", "carrossel", "frase"], description: "frase = foto de um caderno com uma frase escrita à mão (1 por lote)." },
              titulo: { type: "string", maxLength: 160, description: "Título de trabalho, curto. É o que aparece no aviso do celular." },
              aberturas: { type: "array", items: { type: "string", maxLength: 400 }, minItems: 3, maxItems: 8, description: "Reel e carrossel: exatamente 3 primeiras frases diferentes, para ele escolher. Frase: de 5 a 8 frases diferentes para o caderno (ele troca entre elas)." },
              roteiro: { type: "string", maxLength: 8000, description: "O que vem DEPOIS da abertura. Falas separadas por linha em branco. Carrossel: \"1. ...\". Frase: a legenda do post, com 3 a 5 hashtags na última linha." },
              porque: { type: "string", maxLength: 600, description: "Por que agora, em uma frase." },
              observacao: { type: "string", maxLength: 1000, description: "O que conferir, trocar por exemplo real ou deixar pronto antes de gravar." },
              segundos: { type: "integer", description: "Duração falada, só no reel (30 a 45)." },
              inspiracao: { type: "object", description: "Quando a pauta é variação de um post que deu certo: o id do post (campo id em aprendizado.melhores) e o que está sendo repetido. Metade da rodada deve ter.", properties: { post_id: { type: "string" }, motivo: { type: "string", maxLength: 240, description: "O que se repete do post de referência (formato de gancho, cenário, pergunta, série...)." } }, required: ["post_id", "motivo"], additionalProperties: false },
              legenda: { type: "string", maxLength: 2200, description: "Reel e carrossel (obrigatória): a legenda do post, pronta pra colar. Primeira linha que segura (não repete a abertura falada), 2 a 5 linhas curtas que completam a ideia, fecho com uma pergunta fácil ou \"Comenta PALAVRA\" (só material que existe), e na última linha de 3 a 5 hashtags minúsculas sem acento: nicho + tema + local (ver aprendizado.hashtags). Frase: não use; a legenda é o roteiro, com as hashtags no fim." },
              gravacao: { type: "string", maxLength: 600, description: "Como gravar, tirado das fichas dos melhores posts: cenário, roupa, enquadramento, o que aparece no primeiro segundo, ritmo de cortes. Frases curtas." },
              fontes: { type: "array", maxItems: 5, items: { type: "object", properties: { nome: { type: "string", description: "Veículo e data." }, url: { type: "string", description: "Link https da página aberta." } }, required: ["nome", "url"], additionalProperties: false } },
            },
            required: ["tipo", "titulo", "aberturas", "roteiro", "porque", "observacao"],
            additionalProperties: false,
          },
        },
        resumo: { type: "string", maxLength: 400, description: "Uma frase: de onde vieram as ideias desta rodada." },
        descartes: { type: "array", maxItems: 8, items: { type: "object", properties: { assunto: { type: "string", maxLength: 160 }, motivo: { type: "string", maxLength: 200 } }, required: ["assunto", "motivo"], additionalProperties: false } },
      },
      required: ["pautas"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const lista = Array.isArray(args.pautas) ? args.pautas : [];
      if (!lista.length || lista.length > 8) throw new ErroFerramenta("Mande de 1 a 8 pautas.");
      const db = createAdminSupabaseClientSemCache();
      let rodada: { id: string; quantidade: number; descartes: unknown[] } | null = null;
      if (args.rodada_id) {
        if (typeof args.rodada_id !== "string" || !UUID.test(args.rodada_id)) throw new ErroFerramenta("\"rodada_id\" não é um id válido.");
        const { data, error } = await db.from("ritmo_rodadas").select("id, quantidade, descartes").eq("id", args.rodada_id).eq("user_id", ctx.ownerId).maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new ErroFerramenta("Rodada não encontrada. Use o rodada_id que a primeira entrega devolveu.");
        rodada = data;
      }
      const pautas = lista.map(lerPautaDoAgente);
      const { data: atuais, error } = await db.from("ritmo_pautas").select("*").eq("user_id", ctx.ownerId).limit(500);
      if (error) throw new Error(error.message);
      const recentes = titulosRecentes((atuais ?? []) as Pauta[]);
      const recusadas: Array<{ titulo: string; corrigir: string[] }> = [], avisos: string[] = [], boas: PautaDoAgente[] = [];
      const links = await Promise.all(pautas.map((p) => Promise.all(p.fontes.map(conferirFonte))));
      for (const [i, p] of Array.from(pautas.entries())) {
        const falhas = revisar(p, [...recentes, ...boas.map((b) => b.titulo)], [...boas, ...((atuais ?? []) as Array<Pauta & { rodada_id?: string | null }>).filter((a) => rodada && a.rodada_id === rodada.id)].map((b) => [...b.aberturas, b.roteiro].join("\n")));
        for (const r of links[i]) { if (r.falha) falhas.push(r.falha); if (r.aviso) avisos.push(r.aviso); }
        // Matéria e estudo de fora são exceção: no máximo 1 pauta por lote apoiada em fonte (correção dele em 28/12/2026).
        const comFonte = [...boas, ...((atuais ?? []) as Array<Pauta & { rodada_id?: string | null; reserva?: boolean }>).filter((a) => rodada && a.rodada_id === rodada.id && Boolean(a.reserva) === Boolean(args.reserva))].filter((b) => b.fontes.length).length;
        if (p.fontes.length && comFonte >= 1) falhas.push("já tem uma pauta apoiada em matéria ou estudo neste lote: o resto é posicionamento, a visão dele, sem depender de fonte de fora");
        if (falhas.length) recusadas.push({ titulo: nomeDa(p), corrigir: falhas }); else boas.push(p);
      }
      // Primeira entrega abre a rodada: é ela que dispara o aviso no celular.
      if (boas.length && !rodada) {
        const { data, error: e } = await db.from("ritmo_rodadas").insert({ owner_id: ctx.ownerId, user_id: ctx.ownerId, origem: "pedido", dia: diaDe(new Date()) }).select("id, quantidade, descartes").single();
        if (e) throw new Error(e.message);
        rodada = data;
      }
      if (boas.length) {
        const extras = await extrasDasPautas(db, ctx.ownerId, lista);
        const { error: e } = await db.from("ritmo_pautas").insert(boas.map((p) => ({ ...p, ...(extras.get(p) ?? {}), owner_id: ctx.ownerId, user_id: ctx.ownerId, status: "sugerida", origem: "claude", rodada_id: rodada?.id ?? null, reserva: args.reserva === true })));
        if (e) throw new Error(e.message);
      }
      const descartes = (Array.isArray(args.descartes) ? args.descartes : []).map((d) => ({ assunto: corta((d as { assunto?: string })?.assunto, 160), motivo: corta((d as { motivo?: string })?.motivo, 200) })).filter((d) => d.assunto && d.motivo).slice(0, 8);
      if (rodada && boas.length && args.reserva !== true) {
        await db.from("ritmo_avisos").update({ pedidos: [] }).eq("user_id", ctx.ownerId);
        const { error: e } = await db.from("ritmo_rodadas").update({ entregue_em: new Date().toISOString(), quantidade: rodada.quantidade + boas.length, ...(corta(args.resumo, 400) ? { resumo: corta(args.resumo, 400) } : {}), ...(descartes.length ? { descartes } : {}) }).eq("id", rodada.id);
        if (e) throw new Error(e.message);
      }
      return { rodada_id: rodada?.id ?? null, gravadas: boas.map(nomeDa), recusadas, avisos, proximo_passo: recusadas.length ? "Corrija só as recusadas e chame ritmo_criar_pautas de novo, com o rodada_id acima, se ele veio preenchido." : args.reserva === true ? "Reserva guardada. Ela só aparece quando o dono adiantar a entrega." : "Pronto. O dono recebe o aviso e escolhe na Obra Digital. Se esta é a rodada semanal, mande agora as 8 de reserva com reserva: true e este rodada_id." };
    },
  },
];
