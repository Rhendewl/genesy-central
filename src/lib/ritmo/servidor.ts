import { NextResponse } from "next/server";
import { lerPosts as lerLeitura, type Ficha, type PostLido } from "./leitura";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { hasPermissionKey } from "@/lib/module-permissions";
import { dispatchPushToUser } from "@/lib/notifications/push-dispatcher";
import { avisosDaHora, CONFIG_PADRAO, contarSemana, diaDe, EntradaInvalida, ligarPosts, mudarStatus, programadasNoAr, semanaDe, type Aviso, type ConfigAvisos, type Pauta, type PostInstagram, type Rodada } from "./regras";
import { ANO_COMECA, anoDaTorre, trofeus } from "./torre";

export type Banco = ReturnType<typeof createAdminSupabaseClientSemCache>;
export const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });

/**
 * Administradores usam a própria Obra Digital. Um membro com o módulo "ritmo" liberado trabalha na Obra do
 * dono da conta (pautas, torre e conta do Instagram dele): `pessoa` vira o dono e `usuario` é quem está logado.
 */
export async function comAcesso(fn: (a: { db: Banco; dono: string; pessoa: string; usuario: string; membro: boolean }) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const sessao = await createServerSupabaseClient();
    const { data: { user } } = await sessao.auth.getUser();
    if (!user) return erro("Não autenticado", 401);
    const { data: membro } = await sessao.from("user_profiles").select("owner_id, role, job_title, is_active, permissions").eq("auth_user_id", user.id).maybeSingle();
    const dono = (membro?.owner_id as string | undefined) ?? user.id;
    if (isAdministrativeMember(membro, membro ? membro.owner_id === user.id : true)) {
      return await fn({ db: createAdminSupabaseClientSemCache(), dono, pessoa: user.id, usuario: user.id, membro: false });
    }
    const permissoes = Array.isArray(membro?.permissions) ? (membro.permissions as string[]) : [];
    if (!membro?.is_active || !hasPermissionKey(permissoes, "ritmo")) return erro("Você não tem acesso à Obra Digital", 403);
    return await fn({ db: createAdminSupabaseClientSemCache(), dono, pessoa: dono, usuario: user.id, membro: true });
  } catch (e) {
    if (e instanceof EntradaInvalida) return erro(e.message, 400);
    console.error("[ritmo]", e);
    return erro("Não foi possível concluir. Tente de novo.", 500);
  }
}

export async function lerPautas(db: Banco, pessoa: string): Promise<Pauta[]> {
  const { data, error } = await db.from("ritmo_pautas").select("*").eq("user_id", pessoa).eq("reserva", false).order("publicar_em", { ascending: true, nullsFirst: false }).order("created_at").limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as Pauta[];
}

export async function lerConfig(db: Banco, pessoa: string): Promise<ConfigAvisos> {
  const { data, error } = await db.from("ritmo_avisos").select("ativo, hora, tom, relembrar, domingo, ideias, instagram").eq("user_id", pessoa).maybeSingle();
  if (error) throw new Error(error.message);
  // Sem linha gravada o cron não avisa ninguém: a tela precisa mostrar desligado.
  return (data as ConfigAvisos | null) ?? { ...CONFIG_PADRAO, ativo: false };
}

export async function contasDoInstagram(db: Banco, dono: string): Promise<string[]> {
  const { data } = await db.from("marketing_instagram_connections").select("username").eq("organization_id", dono).neq("status", "disconnected").order("username");
  return (data ?? []).map((c) => c.username as string);
}

/** Formato do post no feed; story fica de fora. */
function tipoDaMidia(m: { media_type?: unknown; media_product_type?: unknown }): PostInstagram["tipo"] | null {
  if (m.media_product_type === "STORY") return null;
  if (m.media_product_type === "REELS") return "reel";
  if (m.media_type === "CAROUSEL_ALBUM") return "carrossel";
  if (m.media_type === "IMAGE") return "foto";
  return m.media_type === "VIDEO" ? "reel" : null;
}

/** Posts do feed dos últimos 15 dias da conta escolhida (a sincronização da plataforma já os guarda). */
async function lerPosts(db: Banco, dono: string, conta: string | null): Promise<PostInstagram[]> {
  if (!conta) return [];
  const { data: conexao } = await db.from("marketing_instagram_connections").select("id").eq("organization_id", dono).eq("username", conta).maybeSingle();
  if (!conexao) return [];
  const { data, error } = await db.from("marketing_instagram_media").select("instagram_media_id, media_type, media_product_type, permalink, published_at")
    .eq("connection_id", conexao.id).gte("published_at", new Date(Date.now() - 15 * 86_400_000).toISOString()).order("published_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((m): PostInstagram[] => {
    const tipo = tipoDaMidia(m);
    return tipo ? [{ id: m.instagram_media_id, tipo, publicado_em: m.published_at, permalink: m.permalink }] : [];
  });
}

/** Pautas com os posts do Instagram já ligados, e a contagem da semana. */
export async function situacao(db: Banco, dono: string, pessoa: string, agora = new Date()) {
  const [pautas, config] = await Promise.all([lerPautas(db, pessoa), lerConfig(db, pessoa)]);
  // Agendada no Instagram e o horário chegou: vai pra "No ar" sozinha (o post é ligado quando aparecer).
  for (const pauta of programadasNoAr(pautas, agora)) {
    const muda = { status: "publicada" as const, publicada_em: pauta.publicar_em, gravada_em: pauta.gravada_em ?? pauta.publicar_em };
    const { error } = await db.from("ritmo_pautas").update({ ...muda, updated_at: agora.toISOString() }).eq("id", pauta.id).eq("user_id", pessoa);
    if (!error) Object.assign(pauta, muda);
  }
  const posts = await lerPosts(db, dono, config.instagram);
  for (const { pauta, post } of ligarPosts(pautas, posts)) {
    const muda = { ig_media_id: post.id, ig_permalink: post.permalink, status: "publicada" as const, publicada_em: post.publicado_em, gravada_em: pauta.gravada_em ?? post.publicado_em };
    const { error } = await db.from("ritmo_pautas").update({ ...muda, updated_at: agora.toISOString() }).eq("id", pauta.id).eq("user_id", pessoa);
    if (!error) Object.assign(pauta, muda);
  }
  return { pautas, config, contagem: contarSemana(agora, pautas, posts) };
}

const COLUNAS_RODADA = "id, origem, tema, pedida_em, entregue_em, apresentada_em, quantidade, resumo, descartes";
export async function ultimaRodada(db: Banco, pessoa: string): Promise<Rodada | null> {
  const { data, error } = await db.from("ritmo_rodadas").select(COLUNAS_RODADA).eq("user_id", pessoa).order("pedida_em", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Rodada | null;
}

/** Grava antes de enviar: se dois ciclos se cruzarem, só um manda. */
async function enviar(db: Banco, pessoa: string, aviso: Aviso, agora: Date): Promise<boolean> {
  const { error } = await db.from("ritmo_avisos_enviados").insert({ user_id: pessoa, chave: aviso.chave, dia: diaDe(agora), titulo: aviso.titulo });
  if (error) return false;
  const r = await dispatchPushToUser(db, pessoa, aviso.titulo, aviso.corpo, { url: aviso.url, tag: aviso.chave });
  await db.from("ritmo_avisos_enviados").update({ aceitos: r.accepted }).eq("user_id", pessoa).eq("chave", aviso.chave);
  return r.accepted > 0;
}

export async function rodarAvisos(db: Banco, agora = new Date()) {
  const { data: pessoas, error } = await db.from("ritmo_avisos").select("user_id, owner_id").eq("ativo", true);
  if (error) throw new Error(error.message);
  let enviados = 0;
  const falhas: string[] = [];
  for (const { user_id: pessoa, owner_id: dono } of pessoas ?? []) {
    try {
      const { pautas, config, contagem } = await situacao(db, dono, pessoa, agora);
      const rodada = await ultimaRodada(db, pessoa);
      const { data: ja, error: e } = await db.from("ritmo_avisos_enviados").select("chave, dia").eq("user_id", pessoa).gte("dia", diaDe(new Date(agora.getTime() - 2 * 86_400_000)));
      if (e) throw new Error(e.message);
      const hoje = diaDe(agora);
      for (const aviso of avisosDaHora({ agora, config, pautas, contagem, rodada, enviados: new Set((ja ?? []).map((x) => x.chave as string)), enviadosHoje: (ja ?? []).filter((x) => x.dia === hoje).length })) {
        if (await enviar(db, pessoa, aviso, agora)) enviados++;
      }
    } catch (e) {
      console.error("[ritmo-avisos]", e);
      falhas.push(e instanceof Error ? e.message : "Falha desconhecida");
    }
  }
  return { pessoas: pessoas?.length ?? 0, enviados, falhas };
}

/** Tudo o que a Torre mostra: as 52 semanas reais, a vaga, os comentários da semana e os troféus. */
export async function dadosDaTorre(db: Banco, dono: string, pessoa: string, agora = new Date()) {
  const [pautas, config] = await Promise.all([lerPautas(db, pessoa), lerConfig(db, pessoa)]);
  let conexao: string | null = null;
  if (config.instagram) {
    const { data } = await db.from("marketing_instagram_connections").select("id").eq("organization_id", dono).eq("username", config.instagram).maybeSingle();
    conexao = (data?.id as string | undefined) ?? null;
  }
  const posts: PostInstagram[] = [];
  let maiorCurtidas = 0;
  if (conexao) {
    const { data, error } = await db.from("marketing_instagram_media")
      .select("instagram_media_id, media_type, media_product_type, permalink, published_at, likes")
      .eq("connection_id", conexao).gte("published_at", new Date(ANO_COMECA - 7 * 86_400_000).toISOString()).order("published_at").limit(1000);
    if (error) throw new Error(error.message);
    for (const m of data ?? []) {
      if (new Date(m.published_at as string).getTime() >= ANO_COMECA) maiorCurtidas = Math.max(maiorCurtidas, Number(m.likes ?? 0));
      const tipo = tipoDaMidia(m);
      if (tipo) posts.push({ id: m.instagram_media_id as string, tipo, publicado_em: m.published_at as string, permalink: (m.permalink as string | null) ?? null });
    }
  }
  let comentarios = 0;
  if (conexao) {
    const { inicio, fim } = semanaDe(agora);
    const { count } = await db.from("marketing_instagram_automation_events").select("id", { count: "exact", head: true })
      .eq("connection_id", conexao).eq("event_type", "comment").gte("occurred_at", inicio.toISOString()).lt("occurred_at", fim.toISOString());
    comentarios = count ?? 0;
  }
  const { data: doCrm } = await db.from("gideon_lead_origem").select("is_won").eq("owner_id", dono).ilike("canal", "%insta%").limit(2000);
  const { semanas, n, vaga } = anoDaTorre(agora, pautas, posts);
  return {
    semanas, n, vaga, comentarios,
    trofeus: trofeus(semanas, n, {
      reelsProntos: pautas.filter((p) => p.tipo === "reel" && p.status === "gravada").length,
      maiorCurtidas,
      leadsInstagram: doCrm?.length ?? 0,
      vendasInstagram: (doCrm ?? []).filter((l) => l.is_won).length,
    }),
  };
}

/** Os números de conteúdo dos últimos 84 dias: cada post com curtidas, comentários e views, mais os leads do Instagram no CRM. */
export async function numerosDoRitmo(db: Banco, dono: string, pessoa: string, agora = new Date()) {
  const config = await lerConfig(db, pessoa);
  let conexao: string | null = null;
  if (config.instagram) {
    const { data } = await db.from("marketing_instagram_connections").select("id").eq("organization_id", dono).eq("username", config.instagram).maybeSingle();
    conexao = (data?.id as string | undefined) ?? null;
  }
  // 84 dias de leitura e os 84 anteriores, só para comparar.
  const desde = new Date(agora.getTime() - 84 * 86_400_000), antes = new Date(agora.getTime() - 168 * 86_400_000);
  const posts: Array<{ t: string; tipo: "reel" | "carrossel" | "foto"; curtidas: number; comentarios: number; views: number; legenda: string | null; link: string | null }> = [];
  const lidos: PostLido[] = [];
  if (conexao) {
    const { data, error } = await db.from("marketing_instagram_media")
      .select("id, media_type, media_product_type, caption, permalink, published_at, likes, comments, views, reach, saved, shares, average_watch_time")
      .eq("connection_id", conexao).gte("published_at", antes.toISOString()).order("published_at").limit(1000);
    if (error) throw new Error(error.message);
    const { data: fichas } = await db.from("ritmo_post_analise").select("media_id, ficha").in("media_id", (data ?? []).map((m) => m.id as string)).not("ficha", "is", null);
    const fichaDe = new Map((fichas ?? []).map((f) => [f.media_id as string, f.ficha as Ficha]));
    for (const m of data ?? []) {
      const tipo = m.media_product_type === "REELS" ? ("reel" as const) : m.media_type === "CAROUSEL_ALBUM" ? ("carrossel" as const) : ("foto" as const);
      lidos.push({ id: m.id as string, t: m.published_at as string, tipo, alcance: Number(m.reach ?? 0), views: Number(m.views ?? 0), curtidas: Number(m.likes ?? 0), comentarios: Number(m.comments ?? 0), salvos: Number(m.saved ?? 0), envios: Number(m.shares ?? 0), assistido: Number(m.average_watch_time ?? 0) / 1000, legenda: (m.caption as string | null) ?? null, link: (m.permalink as string | null) ?? null, ficha: fichaDe.get(m.id as string) ?? null });
      posts.push({ t: m.published_at as string, tipo, curtidas: Number(m.likes ?? 0), comentarios: Number(m.comments ?? 0), views: Number(m.views ?? 0), legenda: ((m.caption as string | null) ?? null)?.slice(0, 90) ?? null, link: (m.permalink as string | null) ?? null });
    }
  }
  const { data: doCrm } = await db.from("gideon_lead_origem").select("is_won, created_at").eq("owner_id", dono).ilike("canal", "%insta%").gte("created_at", antes.toISOString()).limit(4000);
  const conta = (l: Array<{ is_won: boolean | null }>) => ({ contatos: l.length, vendas: l.filter((x) => !!x.is_won).length });
  const todos = (doCrm ?? []) as Array<{ is_won: boolean | null; created_at: string }>;
  const leads = { ...conta(todos.filter((l) => l.created_at >= desde.toISOString())), antes: conta(todos.filter((l) => l.created_at < desde.toISOString())) };
  return { desde: desde.toISOString(), antes: antes.toISOString(), conectado: !!conexao, posts, leads, leitura: lerLeitura(lidos, conexao ? leads : null, agora) };
}

/** "Adiantar entrega": solta a reserva que o agente deixou, numa rodada nova (o caminhão entra de novo). */
/** Puxa os posts novos da conta escolhida no Instagram, para a pauta recém-postada casar com o post na hora. Falha em silêncio. */
export async function sincronizarInstagram(db: Banco, dono: string, pessoa: string): Promise<void> {
  try {
    const config = await lerConfig(db, pessoa);
    if (!config.instagram) return;
    const { data } = await db.from("marketing_instagram_connections").select("id,organization_id,instagram_user_id,encrypted_access_token,token_expires_at,last_sync_at").eq("organization_id", dono).eq("username", config.instagram).maybeSingle();
    if (!data) return;
    if (data.last_sync_at && Date.now() - new Date(data.last_sync_at as string).getTime() < 2 * 60_000) return; // já sincronizou há pouco
    const { syncInstagramConnection } = await import("@/lib/instagram-sync");
    const { last_sync_at: _u, ...conexao } = data; void _u;
    await syncInstagramConnection(db as never, conexao as never);
  } catch { /* a sincronização diária cobre */ }
}

/** Quantas ideias de reserva esperam pelo "Adiantar entrega". */
export async function contarReserva(db: Banco, pessoa: string): Promise<number> {
  const { count, error } = await db.from("ritmo_pautas").select("id", { count: "exact", head: true }).eq("user_id", pessoa).eq("reserva", true).eq("status", "sugerida");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function adiantarReserva(db: Banco, dono: string, pessoa: string): Promise<{ quantidade: number; rodada_id: string | null }> {
  const { data: reserva, error } = await db.from("ritmo_pautas").select("id, rodada_id").eq("user_id", pessoa).eq("reserva", true).eq("status", "sugerida").order("created_at").limit(16);
  if (error) throw new Error(error.message);
  if (!reserva?.length) return { quantidade: 0, rodada_id: null };
  const agora = new Date();
  const { data: rodada, error: e } = await db.from("ritmo_rodadas").insert({ owner_id: dono, user_id: pessoa, origem: "pedido", dia: diaDe(agora), entregue_em: agora.toISOString(), quantidade: reserva.length, resumo: "Reserva da rodada, adiantada a pedido." }).select("id").single();
  if (e) throw new Error(e.message);
  const { error: e2 } = await db.from("ritmo_pautas").update({ reserva: false, rodada_id: rodada.id, updated_at: agora.toISOString() }).in("id", reserva.map((p) => p.id));
  if (e2) throw new Error(e2.message);
  return { quantidade: reserva.length, rodada_id: rodada.id as string };
}

/** Muda a hora das pautas da fila com dia futuro. As já agendadas no Instagram ficam: lá o horário não mudaria junto. */
export async function mudarHoraDaFila(db: Banco, pessoa: string, hora: string): Promise<number> {
  if (!/^(0[5-9]|1\d|2[0-3]):[0-5]\d$/.test(hora)) throw new EntradaInvalida("Hora inválida");
  const agora = new Date();
  const { data, error } = await db.from("ritmo_pautas").select("id, publicar_em, programada").eq("user_id", pessoa).in("status", ["pronta", "gravada"]).gte("publicar_em", agora.toISOString());
  if (error) throw new Error(error.message);
  let n = 0;
  for (const p of data ?? []) {
    const novo = new Date(`${diaDe(p.publicar_em as string)}T${hora}:00-03:00`);
    if (p.programada || novo <= agora) continue;
    const { error: e } = await db.from("ritmo_pautas").update({ publicar_em: novo.toISOString(), updated_at: agora.toISOString() }).eq("id", p.id).eq("user_id", pessoa);
    if (!e) n++;
  }
  return n;
}

/** Deixa um pedido para a próxima rodada do agente das pautas (guarda os 10 últimos). */
export async function deixarPedido(db: Banco, dono: string, pessoa: string, bruto: unknown, mediaId?: unknown): Promise<number> {
  const texto = (typeof bruto === "string" ? bruto : "").trim().slice(0, 300);
  if (!texto) throw new EntradaInvalida("Pedido vazio");
  const media = typeof mediaId === "string" && /^[0-9a-f-]{36}$/i.test(mediaId) ? mediaId : null;
  const { data: cfg, error } = await db.from("ritmo_avisos").select("user_id, pedidos").eq("user_id", pessoa).maybeSingle();
  if (error) throw new Error(error.message);
  const atuais = (Array.isArray(cfg?.pedidos) ? cfg!.pedidos : []) as Array<{ texto: string; media_id?: string | null; em: string }>;
  const lista = [...atuais.filter((p) => p.texto !== texto), { texto, media_id: media, em: new Date().toISOString() }].slice(-10);
  const r = cfg ? await db.from("ritmo_avisos").update({ pedidos: lista }).eq("user_id", pessoa) : await db.from("ritmo_avisos").insert({ user_id: pessoa, owner_id: dono, ativo: false, pedidos: lista });
  if (r.error) throw new Error(r.error.message);
  return lista.length;
}

/** Marca o dia e a hora de uma pauta; ideia do canteiro entra na fila. `quando` = AAAA-MM-DDTHH:MM em Fortaleza. */
export async function marcarPauta(db: Banco, pessoa: string, id: unknown, quando: unknown): Promise<Pauta> {
  const em = typeof quando === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando) ? new Date(`${quando}:00-03:00`) : null;
  if (!em || Number.isNaN(em.getTime())) throw new EntradaInvalida("Data inválida");
  const agora = new Date();
  if (em <= agora) throw new EntradaInvalida("Esse horário já passou. Peça outro dia ou outra hora.");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) throw new EntradaInvalida("Pauta não encontrada");
  const { data, error } = await db.from("ritmo_pautas").select("*").eq("id", id).eq("user_id", pessoa).maybeSingle();
  if (error) throw new Error(error.message);
  const p = data as Pauta | null;
  if (!p) throw new EntradaInvalida("Pauta não encontrada");
  if (p.programada) throw new EntradaInvalida("Essa pauta já está agendada no Instagram. Mude o horário por lá.");
  if (p.status === "publicada" || p.status === "descartada") throw new EntradaInvalida(`Essa pauta já foi ${p.status === "publicada" ? "publicada" : "descartada"}.`);
  const { data: nova, error: e } = await db.from("ritmo_pautas")
    .update({ ...(p.status === "sugerida" ? mudarStatus(p, "pronta", agora) : {}), publicar_em: em.toISOString(), updated_at: agora.toISOString() })
    .eq("id", id).eq("user_id", pessoa).select("*").single();
  if (e) throw new Error(e.message);
  return nova as Pauta;
}

/** Posts da conta escolhida na Obra Digital com métricas e ficha (para a leitura e para o agente). */
export async function postsLidos(db: Banco, dono: string, pessoa: string, dias = 168): Promise<{ conexao: string | null; lidos: PostLido[]; analises: Map<string, { id: string; status: string; transcricao: string | null; folha_url: string | null; duracao: number | null; cortes: number | null }> }> {
  const config = await lerConfig(db, pessoa);
  if (!config.instagram) return { conexao: null, lidos: [], analises: new Map() };
  const { data: con } = await db.from("marketing_instagram_connections").select("id").eq("organization_id", dono).eq("username", config.instagram).maybeSingle();
  const conexao = (con?.id as string | undefined) ?? null;
  if (!conexao) return { conexao: null, lidos: [], analises: new Map() };
  const { data, error } = await db.from("marketing_instagram_media")
    .select("id, media_type, media_product_type, caption, permalink, published_at, likes, comments, views, reach, saved, shares, average_watch_time")
    .eq("connection_id", conexao).gte("published_at", new Date(Date.now() - dias * 86_400_000).toISOString()).order("published_at").limit(1000);
  if (error) throw new Error(error.message);
  const { data: an } = await db.from("ritmo_post_analise").select("id, media_id, status, ficha, transcricao, folha_url, duracao, cortes").in("media_id", (data ?? []).map((m) => m.id as string));
  const analises = new Map((an ?? []).map((a) => [a.media_id as string, { id: a.id as string, status: a.status as string, transcricao: (a.transcricao as string | null) ?? null, folha_url: (a.folha_url as string | null) ?? null, duracao: a.duracao === null ? null : Number(a.duracao), cortes: a.cortes === null ? null : Number(a.cortes), ficha: a.ficha as Ficha | null }]));
  const lidos = (data ?? []).map((m) => ({
    id: m.id as string, t: m.published_at as string,
    tipo: m.media_product_type === "REELS" ? ("reel" as const) : m.media_type === "CAROUSEL_ALBUM" ? ("carrossel" as const) : ("foto" as const),
    alcance: Number(m.reach ?? 0), views: Number(m.views ?? 0), curtidas: Number(m.likes ?? 0), comentarios: Number(m.comments ?? 0),
    salvos: Number(m.saved ?? 0), envios: Number(m.shares ?? 0), assistido: Number(m.average_watch_time ?? 0) / 1000,
    legenda: (m.caption as string | null) ?? null, link: (m.permalink as string | null) ?? null, ficha: analises.get(m.id as string)?.ficha ?? null,
  }));
  return { conexao, lidos, analises };
}
