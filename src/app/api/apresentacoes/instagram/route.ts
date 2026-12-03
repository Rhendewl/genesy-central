import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { decryptToken } from "@/lib/crypto";
import { BUCKET_APRESENTACOES, erro, requireApresentacoesAdmin, type ApDb } from "@/lib/apresentacoes/server";
import { buscarPerfil, candidatasCapa, contasInstagram, escolherFotos, IgErro, lerPerfilInstagram } from "@/lib/apresentacoes/instagram";
import { notasProfissionais, type ImagemParaIa } from "@/lib/apresentacoes/instagram-ia";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;

type Baixada = { buf: Buffer; tipo: string };

async function baixar(url: string): Promise<Baixada | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const tipo = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    if (!tipo.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > MAX_BYTES) return null;
    return { buf, tipo };
  } catch {
    return null;
  }
}

/** Copia a imagem do CDN do Instagram (URLs expiram) para o bucket do módulo. */
async function guardar(db: ApDb, ownerId: string, perfil: string, url: string, pronta?: Baixada | null): Promise<string | null> {
  try {
    const baixada = pronta ?? (await baixar(url));
    if (!baixada) return null;
    const { buf, tipo } = baixada;
    const ext = tipo.includes("png") ? "png" : tipo.includes("webp") ? "webp" : "jpg";
    const nome = createHash("sha1").update(url.split("?")[0]).digest("hex").slice(0, 20);
    const path = `${ownerId}/instagram/${perfil}/${nome}.${ext}`;
    const { error } = await db.storage.from(BUCKET_APRESENTACOES).upload(path, buf, { contentType: tipo, upsert: true });
    if (error) return null;
    return db.storage.from(BUCKET_APRESENTACOES).getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

async function emLotes<T, R>(itens: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < itens.length; i += n) out.push(...(await Promise.all(itens.slice(i, i + n).map(fn))));
  return out;
}

/**
 * POST { perfil } → { username, nome, avatar, seguidores, capa[3], social[9] }
 * Fotos já copiadas para o Storage da Genesy.
 */
export async function POST(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const body = (await req.json().catch(() => null)) as { perfil?: string } | null;
  const perfil = lerPerfilInstagram(body?.perfil ?? "");
  if (!perfil) return erro("Informe o @ ou o link do perfil do Instagram.", 400);

  // Tokens da conexão Meta (de quem está usando e do dono da conta), do mais novo ao mais antigo.
  const { data: linhas } = await db
    .from("meta_tokens")
    .select("encrypted_token, updated_at")
    .in("user_id", Array.from(new Set([userId, ownerId])))
    .not("platform_account_id", "is", null)
    .neq("encrypted_token", "")
    .order("updated_at", { ascending: false })
    .limit(10);
  const tokens = Array.from(
    new Set(
      (linhas ?? []).flatMap((l) => {
        try {
          return [decryptToken(String(l.encrypted_token))];
        } catch {
          return [];
        }
      }),
    ),
  );
  if (!tokens.length) {
    return NextResponse.json({ error: "Nenhuma conexão Meta encontrada. Conecte a Meta com o Instagram liberado.", motivo: "reconectar" }, { status: 409 });
  }

  let ultimo: IgErro | null = null;
  for (const token of tokens) {
    try {
      const contas = await contasInstagram(token);
      const preferida = process.env.META_IG_USER_ID;
      const conta = contas.find((c) => c.id === preferida) ?? contas.find((c) => /genesy/i.test(c.username)) ?? contas[0];
      if (!conta) {
        ultimo = new IgErro("A conexão Meta não enxerga nenhum Instagram ligado a uma Página. Reconecte a Meta com o Instagram liberado.", "reconectar");
        continue;
      }
      const dados = await buscarPerfil(conta.id, perfil, token);
      const candidatas = candidatasCapa(dados.posts);
      if (!candidatas.length) return erro("Esse perfil não tem fotos públicas para usar.", 404);

      // Baixa as candidatas à capa e pede à IA a nota de "foto profissional" de cada uma.
      const baixadas = new Map<string, Baixada | null>();
      const arquivos = await emLotes(candidatas, 4, (p) => baixar(p.imagem as string));
      candidatas.forEach((p, i) => baixadas.set(p.imagem as string, arquivos[i]));
      const paraIa: ImagemParaIa[] = candidatas.flatMap((p, i) => {
        const a = arquivos[i];
        const tipo = a?.tipo === "image/png" || a?.tipo === "image/webp" || a?.tipo === "image/gif" ? a.tipo : "image/jpeg";
        return a && a.buf.length < 3_500_000 ? [{ id: p.id, legenda: p.legenda, base64: a.buf.toString("base64"), tipo }] : [];
      });
      const notas = await notasProfissionais(paraIa);
      const { capa, grade } = escolherFotos(dados.posts, notas ?? undefined);

      const urls = Array.from(new Set([...capa, ...grade].map((p) => p.imagem as string)));
      const guardadas = await emLotes(urls, 4, (u) => guardar(db, ownerId, dados.username, u, baixadas.get(u)));
      const mapa = new Map(urls.map((u, i) => [u, guardadas[i]]));
      const pegar = (lista: typeof capa) => lista.map((p) => mapa.get(p.imagem as string)).filter((u): u is string => !!u);
      const avatar = dados.avatar ? await guardar(db, ownerId, dados.username, dados.avatar) : null;

      const fotosCapa = pegar(capa);
      if (!fotosCapa.length) return erro("Não consegui copiar as fotos do perfil. Tente de novo ou envie à mão.", 502);
      return NextResponse.json({
        username: dados.username,
        nome: dados.nome,
        seguidores: dados.seguidores,
        avatar,
        capa: fotosCapa,
        social: pegar(grade),
      });
    } catch (e) {
      if (e instanceof IgErro) {
        if (e.motivo === "perfil") return NextResponse.json({ error: e.message, motivo: e.motivo }, { status: 404 });
        ultimo = e;
        continue;
      }
      return erro(e instanceof Error ? e.message : "Erro ao buscar o Instagram", 502);
    }
  }
  return NextResponse.json({ error: ultimo?.message ?? "Não foi possível buscar o Instagram.", motivo: ultimo?.motivo ?? "outro" }, { status: 409 });
}
