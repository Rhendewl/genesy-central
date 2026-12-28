import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { GUIA_DAS_PAUTAS } from "@/lib/ritmo/guia";
import { diaDe, faltas, META, semIdentificacao, TIPOS, type Fonte, type Pauta, type TipoPauta } from "@/lib/ritmo/regras";
import { nomeDa, revisar, type PautaDoAgente } from "@/lib/ritmo/revisor";
import { situacao, type Banco } from "@/lib/ritmo/servidor";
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
  if (p.tipo !== "reel" && p.tipo !== "carrossel") throw new ErroFerramenta(`Pauta ${i + 1}: "tipo" precisa ser reel ou carrossel (stories ele faz por conta própria).`);
  const titulo = corta(p.titulo, 160), roteiro = corta(p.roteiro, 8000);
  if (!titulo || !roteiro) throw new ErroFerramenta(`Pauta ${i + 1}: faltou "titulo" ou "roteiro".`);
  const segundos = Math.round(Number(p.segundos));
  return {
    tipo: p.tipo as TipoPauta, titulo, roteiro,
    aberturas: (Array.isArray(p.aberturas) ? p.aberturas : []).map((a) => corta(a, 400)).filter(Boolean),
    porque: corta(p.porque, 600), observacao: corta(p.observacao, 1000),
    fontes: (Array.isArray(p.fontes) ? p.fontes : []).map((f) => ({ nome: corta((f as Fonte)?.nome, 200) || corta((f as Fonte)?.url, 200), url: corta((f as Fonte)?.url, 800) })).filter((f) => f.url).slice(0, 5),
    segundos: p.tipo === "reel" ? (segundos > 0 && segundos <= 180 ? segundos : 40) : null,
  };
}

const titulosRecentes = (pautas: Pauta[]) => pautas.filter((p) => p.status !== "publicada" && p.status !== "descartada" || new Date(p.publicada_em ?? (p as Pauta & { created_at: string }).created_at).getTime() > Date.now() - 21 * 86_400_000).map((p) => p.titulo);

export const FERRAMENTAS_RITMO: McpFerramenta[] = [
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
        semana: { meta: META, publicado: contagem, falta: faltas(contagem) },
        dores,
        desempenho: { mais_renderam: desempenho.slice(0, 6), menos_renderam: desempenho.length > 8 ? desempenho.slice(-3) : [] },
        concorrentes,
        temas_recentes: titulosRecentes(pautas),
        o_que_ele_mudou: pautas.filter((p) => p.original).slice(-5).map((p) => ({ titulo: p.titulo, antes: p.original, depois: { aberturas: p.aberturas, roteiro: p.roteiro } })),
        o_que_ele_descartou: pautas.filter((p) => p.status === "descartada" && p.origem !== "manual").slice(-15).map((p) => ({ titulo: p.titulo, motivo: p.motivo_descarte ?? "não disse" })),
        avisos,
      };
    },
  },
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
              tipo: { type: "string", enum: ["reel", "carrossel"] },
              titulo: { type: "string", maxLength: 160, description: "Título de trabalho, curto. É o que aparece no aviso do celular." },
              aberturas: { type: "array", items: { type: "string", maxLength: 400 }, minItems: 3, maxItems: 3, description: "3 primeiras frases diferentes, para ele escolher." },
              roteiro: { type: "string", maxLength: 8000, description: "O que vem DEPOIS da abertura. Falas separadas por linha em branco. Carrossel: \"1. ...\". Stories: \"Tela 1. ...\"." },
              porque: { type: "string", maxLength: 600, description: "Por que agora, em uma frase." },
              observacao: { type: "string", maxLength: 1000, description: "O que conferir, trocar por exemplo real ou deixar pronto antes de gravar." },
              segundos: { type: "integer", description: "Duração falada, só no reel (30 a 45)." },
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
        const falhas = revisar(p, [...recentes, ...boas.map((b) => b.titulo)]);
        for (const r of links[i]) { if (r.falha) falhas.push(r.falha); if (r.aviso) avisos.push(r.aviso); }
        if (falhas.length) recusadas.push({ titulo: nomeDa(p), corrigir: falhas }); else boas.push(p);
      }
      // Primeira entrega abre a rodada: é ela que dispara o aviso no celular.
      if (boas.length && !rodada) {
        const { data, error: e } = await db.from("ritmo_rodadas").insert({ owner_id: ctx.ownerId, user_id: ctx.ownerId, origem: "pedido", dia: diaDe(new Date()) }).select("id, quantidade, descartes").single();
        if (e) throw new Error(e.message);
        rodada = data;
      }
      if (boas.length) {
        const { error: e } = await db.from("ritmo_pautas").insert(boas.map((p) => ({ ...p, owner_id: ctx.ownerId, user_id: ctx.ownerId, status: "sugerida", origem: "claude", rodada_id: rodada?.id ?? null, reserva: args.reserva === true })));
        if (e) throw new Error(e.message);
      }
      const descartes = (Array.isArray(args.descartes) ? args.descartes : []).map((d) => ({ assunto: corta((d as { assunto?: string })?.assunto, 160), motivo: corta((d as { motivo?: string })?.motivo, 200) })).filter((d) => d.assunto && d.motivo).slice(0, 8);
      if (rodada && boas.length && args.reserva !== true) {
        const { error: e } = await db.from("ritmo_rodadas").update({ entregue_em: new Date().toISOString(), quantidade: rodada.quantidade + boas.length, ...(corta(args.resumo, 400) ? { resumo: corta(args.resumo, 400) } : {}), ...(descartes.length ? { descartes } : {}) }).eq("id", rodada.id);
        if (e) throw new Error(e.message);
      }
      return { rodada_id: rodada?.id ?? null, gravadas: boas.map(nomeDa), recusadas, avisos, proximo_passo: recusadas.length ? "Corrija só as recusadas e chame ritmo_criar_pautas de novo, com o rodada_id acima, se ele veio preenchido." : args.reserva === true ? "Reserva guardada. Ela só aparece quando o dono adiantar a entrega." : "Pronto. O dono recebe o aviso e escolhe na Obra Digital. Se esta é a rodada semanal, mande agora as 8 de reserva com reserva: true e este rodada_id." };
    },
  },
];
