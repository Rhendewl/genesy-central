import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import sharp from "sharp";
import { decryptToken } from "@/lib/crypto";
import { getInstagramMediaArquivos } from "@/lib/instagram-api";
import type { Banco } from "./servidor";

// ────────────────────────────────────────────────────────────────────────────
// Decupagem dos posts da Obra Digital, no próprio servidor: baixa o vídeo (ou as lâminas),
// tira quadros (denso nos 3 primeiros segundos), conta os cortes, transcreve a fala com o
// Whisper e guarda uma folha de quadros. Um post por vez; o agente de segunda olha a folha.
// ────────────────────────────────────────────────────────────────────────────

const rodar = promisify(execFile);
const BALDE = "ritmo";
const MODELO_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin";
const MODELO = process.env.WHISPER_MODEL ?? join(tmpdir(), "whisper", "ggml-small-q5_1.bin");
let ocupado = false;

async function existe(cmd: string, args: string[] = ["-version"]) {
  try { await rodar(cmd, args, { timeout: 10_000 }); return true; } catch (e) { return (e as { code?: unknown }).code !== "ENOENT"; }
}
let whisperBin: string | null | undefined;
async function acharWhisper() {
  if (whisperBin !== undefined) return whisperBin;
  const locais = [process.env.WHISPER_BIN, join(process.cwd(), ".whisper", "whisper-cli")].filter(Boolean) as string[];
  for (const b of [...locais, "whisper-cli", "whisper-cpp", "whisper"]) if (await existe(b, ["--help"])) return (whisperBin = b);
  return (whisperBin = null);
}
async function baixar(url: string, destino: string, limite = 250_000_000) {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(120_000) });
  if (!r.ok || !r.body) throw new Error(`download ${r.status}`);
  const tam = Number(r.headers.get("content-length") ?? 0);
  if (tam > limite) throw new Error("arquivo grande demais");
  await pipeline(Readable.fromWeb(r.body as never), createWriteStream(destino));
}
async function garantirModelo() {
  try { if ((await stat(MODELO)).size > 50_000_000) return MODELO; } catch { /* baixa */ }
  await mkdir(join(MODELO, ".."), { recursive: true });
  const tmp = `${MODELO}.parte`;
  await baixar(MODELO_URL, tmp, 600_000_000);
  await rename(tmp, MODELO);
  return MODELO;
}

/** Diagnóstico das ferramentas do servidor (para conferir o build). */
export async function ferramentasDaDecupagem() {
  const [ffmpeg, whisper] = await Promise.all([existe("ffmpeg"), acharWhisper()]);
  let modelo = false;
  try { modelo = (await stat(MODELO)).size > 50_000_000; } catch { modelo = false; }
  return { ffmpeg, whisper, modelo };
}

async function duracaoDe(arq: string) {
  const { stdout } = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", arq], { timeout: 30_000 });
  return Number.parseFloat(stdout) || 0;
}
async function contarCortes(arq: string) {
  try {
    const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-i", arq, "-vf", "select='gt(scene,0.32)',showinfo", "-an", "-f", "null", "-"], { timeout: 180_000, maxBuffer: 20_000_000 });
    return (stderr.match(/pts_time:/g) ?? []).length;
  } catch { return null; }
}
async function transcrever(arq: string, pasta: string) {
  const bin = await acharWhisper();
  if (!bin) return null;
  const modelo = await garantirModelo();
  const wav = join(pasta, "fala.wav");
  await rodar("ffmpeg", ["-hide_banner", "-y", "-i", arq, "-ac", "1", "-ar", "16000", "-t", "240", wav], { timeout: 120_000 });
  const saida = join(pasta, "fala");
  await rodar(bin, ["-m", modelo, "-f", wav, "-l", "pt", "-nt", "-otxt", "-of", saida, "-t", "2"], { timeout: 600_000, maxBuffer: 20_000_000 });
  return (await readFile(`${saida}.txt`, "utf8")).replace(/\s+/g, " ").trim() || null;
}

const seg = (t: number) => `${t.toFixed(t < 10 && t % 1 ? 1 : 0).replace(".", ",")} s`;
async function folha(quadros: Array<{ arq: string; rotulo: string }>, larg: number, alt: number, colunas: number) {
  const linhas = Math.ceil(quadros.length / colunas), gap = 6;
  const W = colunas * larg + (colunas + 1) * gap, H = linhas * (alt + 22) + (linhas + 1) * gap;
  const partes = await Promise.all(quadros.map(async (q, i) => {
    const x = gap + (i % colunas) * (larg + gap), y = gap + Math.floor(i / colunas) * (alt + 22 + gap);
    const img = await sharp(q.arq).resize(larg, alt, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    const rot = Buffer.from(`<svg width="${larg}" height="22" xmlns="http://www.w3.org/2000/svg"><text x="4" y="16" font-family="sans-serif" font-size="14" font-weight="700" fill="#fff">${q.rotulo}</text></svg>`);
    return [{ input: img, left: x, top: y }, { input: rot, left: x, top: y + alt }];
  }));
  return sharp({ create: { width: W, height: H, channels: 3, background: "#111418" } }).composite(partes.flat()).jpeg({ quality: 80 }).toBuffer();
}

type Alvo = { analise: string | null; media: { id: string; instagram_media_id: string; tentativas: number }; dono: string; token: string };

async function proximo(db: Banco): Promise<Alvo | null> {
  const { data: donos } = await db.from("ritmo_avisos").select("user_id, instagram").not("instagram", "is", null);
  for (const d of donos ?? []) {
    const { data: con } = await db.from("marketing_instagram_connections").select("id, encrypted_access_token").eq("organization_id", d.user_id).eq("username", d.instagram).neq("status", "disconnected").limit(1).maybeSingle();
    if (!con?.encrypted_access_token) continue;
    const { data: posts } = await db.from("marketing_instagram_media").select("id, instagram_media_id").eq("connection_id", con.id)
      .gte("published_at", new Date(Date.now() - 200 * 86_400_000).toISOString()).order("published_at", { ascending: false }).limit(200);
    if (!posts?.length) continue;
    const { data: feitas } = await db.from("ritmo_post_analise").select("id, media_id, status, tentativas").in("media_id", posts.map((p) => p.id));
    const por = new Map((feitas ?? []).map((f) => [f.media_id as string, f]));
    for (const p of posts) {
      const f = por.get(p.id);
      if (f && (f.status === "decupado" || f.status === "analisado" || Number(f.tentativas) >= 3)) continue;
      return { analise: (f?.id as string | undefined) ?? null, media: { id: p.id, instagram_media_id: p.instagram_media_id, tentativas: Number(f?.tentativas ?? 0) }, dono: d.user_id, token: decryptToken(con.encrypted_access_token) };
    }
  }
  return null;
}

/** Decupa o próximo post que falta. Volta o que fez (ou por que não fez). */
export async function decuparProximo(db: Banco) {
  if (ocupado) return { ocupado: true };
  ocupado = true;
  let pasta = "";
  let alvo: Alvo | null = null;
  try {
    const ferr = await ferramentasDaDecupagem();
    if (!ferr.ffmpeg) return { erro: "ffmpeg não está instalado no servidor", ferramentas: ferr };
    alvo = await proximo(db);
    if (!alvo) return { nada: true, ferramentas: ferr };
    const base = { owner_id: alvo.dono, media_id: alvo.media.id, tentativas: alvo.media.tentativas + 1, status: "pendente", updated_at: new Date().toISOString() };
    const { error: e1 } = await db.from("ritmo_post_analise").upsert(base, { onConflict: "media_id" });
    if (e1) throw new Error(e1.message);

    pasta = await mkdtemp(join(tmpdir(), "decupa-"));
    const arq = await getInstagramMediaArquivos(alvo.media.instagram_media_id, alvo.token);
    let quadros: Array<{ arq: string; rotulo: string; t?: number }> = [], duracao: number | null = null, cortes: number | null = null, laminas: number | null = null, transcricao: string | null = null, buffer: Buffer;

    if (arq.media_type === "VIDEO" && arq.media_url) {
      const video = join(pasta, "post.mp4");
      await baixar(arq.media_url, video);
      duracao = await duracaoDe(video);
      const tempos = [0, 0.5, 1, 1.5, 2, 2.5].filter((t) => t < duracao!);
      const passo = Math.max(2, (duracao - 3) / 12);
      for (let t = 3.5; t < duracao - 0.3 && tempos.length < 18; t += passo) tempos.push(Math.round(t * 10) / 10);
      for (const [i, t] of Array.from(tempos.entries())) {
        const out = join(pasta, `q${i}.jpg`);
        await rodar("ffmpeg", ["-hide_banner", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=360:-2", out], { timeout: 30_000 });
        quadros.push({ arq: out, rotulo: seg(t), t });
      }
      cortes = await contarCortes(video);
      try { transcricao = await transcrever(video, pasta); } catch (e) { console.error("[decupagem] whisper:", e instanceof Error ? e.message : e); }
      buffer = await folha(quadros, 200, 356, 6);
    } else {
      const fontes = (arq.children?.data?.length ? arq.children.data : [arq]).map((c) => c.media_type === "VIDEO" ? c.thumbnail_url : c.media_url).filter((u): u is string => !!u).slice(0, 10);
      if (!fontes.length) throw new Error("post sem imagem disponível");
      laminas = fontes.length;
      quadros = [];
      for (const [i, u] of Array.from(fontes.entries())) { const out = join(pasta, `l${i}.jpg`); await baixar(u, out, 30_000_000); quadros.push({ arq: out, rotulo: `${i + 1}/${fontes.length}` }); }
      buffer = await folha(quadros, 270, 338, Math.min(5, quadros.length));
    }

    const caminho = `${alvo.dono}/analise/${alvo.media.id}.jpg`;
    let up = await db.storage.from(BALDE).upload(caminho, buffer, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    if (up.error && /bucket/i.test(up.error.message)) {
      await db.storage.createBucket(BALDE, { public: true, fileSizeLimit: 2_000_000, allowedMimeTypes: ["image/jpeg"] });
      up = await db.storage.from(BALDE).upload(caminho, buffer, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    }
    if (up.error) throw new Error(up.error.message);
    const folhaUrl = db.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl;
    const { error: e2 } = await db.from("ritmo_post_analise").update({
      status: "decupado", folha_url: folhaUrl, quadros: quadros.map((q) => q.t ?? null), duracao, cortes, laminas, transcricao, erro: null,
      decupado_em: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("media_id", alvo.media.id);
    if (e2) throw new Error(e2.message);
    return { feito: alvo.media.id, duracao, cortes, laminas, transcrito: !!transcricao, ferramentas: ferr };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (alvo) await db.from("ritmo_post_analise").update({ status: alvo.media.tentativas + 1 >= 3 ? "erro" : "pendente", erro: msg.slice(0, 500), updated_at: new Date().toISOString() }).eq("media_id", alvo.media.id);
    return { erro: msg };
  } finally {
    ocupado = false;
    if (pasta) await rm(pasta, { recursive: true, force: true }).catch(() => undefined);
  }
}
