import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import { astraAdmin, carregarConexao, contextoCorretor, erro, garantirSessao, sessaoPrincipal, vincularSessaoDoDono } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function publica(c: Awaited<ReturnType<typeof carregarConexao>>) {
  const { sessao_id: _s, ...resto } = c;
  void _s;
  return resto;
}

/** Estado atual do número (consulta o AstraCalls e grava). */
export async function GET(req: NextRequest) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  const astra = astraAdmin();
  await vincularSessaoDoDono(ctx.db, ctx.ownerId, ctx.alvo);
  const atual = await carregarConexao(ctx.db, ctx.alvo.id);
  if (!astra || !atual.sessao_id) return NextResponse.json({ conexao: publica(atual) });
  try {
    const sessao = (await astra.listar()).find((s) => s.id === atual.sessao_id);
    const conectado = Boolean(sessao && sessao.state === "open" && sessao.paired);
    const estado = conectado ? "conectado" : atual.estado === "aguardando" && sessao ? "aguardando" : "desconectado";
    if (estado !== atual.estado || (conectado && sessao?.numero && sessao.numero !== atual.numero)) {
      await ctx.db.from("wa_corretor_conexoes").update({
        estado,
        ...(conectado ? { numero: sessao?.numero ?? null, conectado_em: atual.estado === "conectado" ? atual.conectado_em : new Date().toISOString(), ultimo_erro: null } : {}),
        updated_at: new Date().toISOString(),
      }).eq("profile_id", ctx.alvo.id);
    }
    return NextResponse.json({ conexao: publica(await carregarConexao(ctx.db, ctx.alvo.id)) });
  } catch (e) {
    return NextResponse.json({ conexao: publica(atual), aviso: e instanceof Error ? e.message : "Não foi possível consultar o WhatsApp" });
  }
}

/** Começa a conexão: { modo: "qr" } devolve a imagem do QR; { modo: "codigo", telefone } devolve o código de 8 letras. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { modo?: string; telefone?: string; corretor?: string } | null;
  const ctx = await contextoCorretor(body?.corretor);
  if ("response" in ctx) return ctx.response;
  const astra = astraAdmin();
  if (!astra) return erro("O WhatsApp (AstraCalls) não está configurado no servidor.", 503);
  try {
    const sessaoId = await garantirSessao(ctx.db, astra, ctx.ownerId, ctx.alvo);
    await ctx.db.from("wa_corretor_conexoes").update({ estado: "aguardando", updated_at: new Date().toISOString() }).eq("profile_id", ctx.alvo.id).neq("estado", "conectado");
    if (body?.modo === "codigo") {
      const telefone = String(body.telefone ?? "").replace(/\D/g, "");
      const completo = telefone.length === 10 || telefone.length === 11 ? `55${telefone}` : telefone;
      if (!/^55\d{10,11}$/.test(completo)) return erro("Digite o número com DDD. Ex.: 83 99999-9999", 400);
      const codigo = await astra.codigoDePareamento(sessaoId, completo);
      return NextResponse.json({ codigo });
    }
    const { qr, conectado } = await astra.esperarQr(sessaoId, 20_000);
    if (conectado) return NextResponse.json({ conectado: true });
    if (!qr) return NextResponse.json({ qr: null });
    const imagem = qr.startsWith("data:image") ? qr : await QRCode.toDataURL(qr, { margin: 1, width: 320, errorCorrectionLevel: "L" });
    return NextResponse.json({ qr: imagem });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao conectar";
    return erro(msg, e instanceof AstraCallsError && e.status === 400 ? 400 : 502);
  }
}

/** Desconecta o WhatsApp e desliga a resposta automática. */
export async function DELETE(req: NextRequest) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  const astra = astraAdmin();
  const atual = await carregarConexao(ctx.db, ctx.alvo.id);
  try {
    // Desconectar a conta principal derruba também o grupo e as rotinas: avisa em vez de desconectar.
    if (atual.sessao_id && atual.sessao_id === sessaoPrincipal() && req.nextUrl.searchParams.get("confirmar") !== "principal") {
      return erro("Este é o número principal da conta: ele também posta no grupo e manda as rotinas. Para desconectar mesmo assim, use o painel do AstraCalls.", 400);
    }
    if (astra && atual.sessao_id) await astra.desconectar(atual.sessao_id).catch(() => undefined);
    await ctx.db.from("wa_corretor_conexoes").update({ estado: "desconectado", ativo: false, numero: null, updated_at: new Date().toISOString() }).eq("profile_id", ctx.alvo.id);
    return NextResponse.json({ conexao: publica(await carregarConexao(ctx.db, ctx.alvo.id)) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao desconectar");
  }
}
