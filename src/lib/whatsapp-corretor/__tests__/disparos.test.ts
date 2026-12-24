import { describe, expect, it, vi } from "vitest";
import { AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import { runDisparosDoCorretor } from "../disparos-engine";
import { dentroDaJanela, intervaloMs, textoDoItem, validarDisparo, variacaoDoItem } from "../disparos-rules";
import type { AstraFila, CorretorDb } from "../engine";

describe("regras do disparo", () => {
  it("alterna as versões e troca o nome", () => {
    expect([0, 1, 2, 3, 4].map((i) => variacaoDoItem(i, 3))).toEqual([0, 1, 2, 0, 1]);
    expect(variacaoDoItem(7, 1)).toBe(0);
    expect(textoDoItem(["Oi, {primeiro_nome}!", "Fala, {nome}"], 1, "ana paula souza")).toBe("Fala, Ana");
    expect(textoDoItem(["Oi, {primeiro_nome}! Tudo bem?"], 0, null)).toBe("Oi! Tudo bem?");
  });
  it("intervalo sorteado fica dentro do ritmo", () => {
    expect(intervaloMs("normal", () => 0)).toBe(45_000);
    expect(intervaloMs("normal", () => 1)).toBe(120_000);
    expect(intervaloMs("cauteloso", () => 0.5)).toBe(180_000);
  });
  it("janela de horário em Fortaleza", () => {
    expect(dentroDaJanela(new Date("2026-12-24T12:00:00Z"), 8, 20)).toBe(true); // 9h
    expect(dentroDaJanela(new Date("2026-12-24T02:00:00Z"), 8, 20)).toBe(false); // 23h do dia anterior
    expect(dentroDaJanela(new Date("2026-12-24T02:00:00Z"), 0, 24)).toBe(true);
  });
  it("validação", () => {
    const base = { nome: "Plantão", selecao: { modo: "etiquetas", filtros: { tags: ["t1"] } }, variacoes: ["Oi {primeiro_nome}", " ", "Fala {nome}"] };
    const r = validarDisparo(base);
    expect(r.variacoes).toEqual(["Oi {primeiro_nome}", "Fala {nome}"]);
    expect(r.ritmo).toBe("normal");
    expect(() => validarDisparo({ ...base, selecao: { modo: "etiquetas", filtros: {} } })).toThrow(/etiqueta/);
    expect(() => validarDisparo({ ...base, variacoes: ["Oi {perfil}"] })).toThrow(/variáveis/);
    expect(() => validarDisparo({ ...base, variacoes: [] })).toThrow(/mensagem/);
    expect(validarDisparo({ ...base, variacoes: [], anexo: { tipo: "documento", url: "https://x/y.pdf", nome: "tabela.pdf" } }).anexo?.nome).toBe("tabela.pdf");
  });
});

// Supabase falso com o que a fila usa.
type Linha = Record<string, unknown>;
function fakeDb(tabelas: Record<string, Linha[]>) {
  return {
    from(nome: string) {
      const tabela = (tabelas[nome] ??= []);
      const filtros: ((l: Linha) => boolean)[] = [];
      let mudanca: Linha | null = null;
      let unico = false;
      let limite = Infinity;
      let ordem: { c: string; asc: boolean } | null = null;
      const q = {
        select: () => q, update: (m: Linha) => ((mudanca = m), q),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        in: (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), q),
        gte: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) >= v), q),
        lte: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) <= v), q),
        order: (c: string, o?: { ascending?: boolean }) => ((ordem = { c, asc: o?.ascending !== false }), q),
        limit: (n: number) => ((limite = n), q), maybeSingle: () => ((unico = true), q),
        then(ok: (r: { data: unknown; error: null }) => unknown) {
          let alvo = tabela.filter((l) => filtros.every((f) => f(l)));
          if (ordem) { const { c, asc } = ordem; alvo = [...alvo].sort((a, b) => (String(a[c] ?? "") < String(b[c] ?? "") ? -1 : 1) * (asc ? 1 : -1)); }
          if (mudanca) for (const l of alvo) Object.assign(l, mudanca);
          const dados = alvo.slice(0, limite).map((l) => ({ ...l }));
          return Promise.resolve({ data: unico ? dados[0] ?? null : dados, error: null }).then(ok);
        },
      };
      return q;
    },
  } as unknown as CorretorDb;
}

function astra(falha?: (jid: string) => Error | null) {
  const wa = {
    checkContact: vi.fn(async (tel: string) => ({ exists: !tel.endsWith("0000"), jid: `${tel}@s.whatsapp.net` })),
    newMessageId: vi.fn(async () => "M"),
    typing: vi.fn(async () => undefined),
    sendText: vi.fn(async (jid: string) => { const e = falha?.(jid); if (e) throw e; return { id: "W" }; }),
    sendImage: vi.fn(async () => ({ id: "W" })),
    sendDocument: vi.fn(async () => ({ id: "W" })),
  };
  return { fila: { listar: vi.fn(async () => []), cliente: vi.fn(() => wa) } as unknown as AstraFila, wa };
}

const agora = () => new Date();
const base = (extra: Partial<Linha> = {}) => ({
  wa_corretor_disparos: [{ id: "D1", profile_id: "P1", nome: "Teste", status: "agendado", selecao: {}, variacoes: ["Oi, {primeiro_nome}!", "Fala, {primeiro_nome}!"], anexo: null, ritmo: "rapido", janela_inicio: 0, janela_fim: 24, agendado_para: "2020-01-01T00:00:00Z", total: 3, enviados: 0, falhas: 0, pulados: 0, ultimo_erro: null, ...extra }],
  wa_corretor_disparo_itens: [
    { id: "I1", disparo_id: "D1", profile_id: "P1", lead_id: "L1", nome: "Maria Souza", telefone: "5583999990001", jid: null, variacao: 0, ordem: 0, status: "fila", tentativas: 0 },
    { id: "I2", disparo_id: "D1", profile_id: "P1", lead_id: "L2", nome: "João", telefone: "5583999990000", jid: null, variacao: 1, ordem: 1, status: "fila", tentativas: 0 },
    { id: "I3", disparo_id: "D1", profile_id: "P1", lead_id: "L3", nome: "Ana", telefone: "5583999990003", jid: null, variacao: 0, ordem: 2, status: "fila", tentativas: 0 },
  ],
} as Record<string, Linha[]>);

describe("fila do disparo", () => {
  it("começa o agendado, manda em ordem com a versão certa, pula quem não tem WhatsApp e conclui", async () => {
    const t = base();
    const { fila, wa } = astra();
    const r = await runDisparosDoCorretor(fakeDb(t), fila, { profile_id: "P1", sessao_id: "S" }, { agora: agora(), esperar: async () => undefined, aleatorio: () => 0, prazo: Date.now() + 60_000 });
    expect(r).toMatchObject({ enviados: 2, pulados: 1, falhas: 0, parou: false });
    expect(wa.sendText).toHaveBeenNthCalledWith(1, "5583999990001@s.whatsapp.net", "Oi, Maria!", "M");
    expect(wa.sendText).toHaveBeenNthCalledWith(2, "5583999990003@s.whatsapp.net", "Oi, Ana!", "M");
    expect(t.wa_corretor_disparos[0]).toMatchObject({ status: "concluido", enviados: 2, pulados: 1 });
  });

  it("respeita o intervalo: com pouco tempo na rodada manda um e deixa o resto", async () => {
    const t = base({ ritmo: "normal" });
    const { fila, wa } = astra();
    const r = await runDisparosDoCorretor(fakeDb(t), fila, { profile_id: "P1", sessao_id: "S" }, { agora: agora(), esperar: async () => undefined, aleatorio: () => 1, prazo: Date.now() + 20_000 });
    expect(r.enviados).toBe(1);
    expect(wa.sendText).toHaveBeenCalledTimes(1);
    expect(t.wa_corretor_disparos[0]).toMatchObject({ status: "enviando", enviados: 1 });
  });

  it("fora da janela não manda; pausado não manda", async () => {
    const t = base({ janela_inicio: 9, janela_fim: 9 });
    t.wa_corretor_disparos[0].janela_inicio = 3; t.wa_corretor_disparos[0].janela_fim = 4; // 3h–4h: quase nunca
    const { fila, wa } = astra();
    const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Fortaleza", hour: "2-digit", hour12: false })) % 24;
    if (h !== 3) {
      await runDisparosDoCorretor(fakeDb(t), fila, { profile_id: "P1", sessao_id: "S" }, { esperar: async () => undefined });
      expect(wa.sendText).not.toHaveBeenCalled();
    }
    const t2 = base({ status: "pausado" });
    await runDisparosDoCorretor(fakeDb(t2), fila, { profile_id: "P1", sessao_id: "S" }, { esperar: async () => undefined });
    expect(wa.sendText).not.toHaveBeenCalled();
  });

  it("sessão caída: para, não gasta tentativa e avisa", async () => {
    const t = base();
    const { fila } = astra(() => new AstraCallsError("not paired", 503));
    const r = await runDisparosDoCorretor(fakeDb(t), fila, { profile_id: "P1", sessao_id: "S" }, { esperar: async () => undefined, aleatorio: () => 0 });
    expect(r.parou).toBe(true);
    expect(t.wa_corretor_disparo_itens[0]).toMatchObject({ status: "fila", tentativas: 0 });
    expect(String(t.wa_corretor_disparos[0].ultimo_erro)).toMatch(/desconectou/);
  });

  it("outro erro: tenta de novo e depois marca falhou", async () => {
    const t = base();
    t.wa_corretor_disparo_itens = [t.wa_corretor_disparo_itens[0]];
    const { fila } = astra(() => new Error("boom"));
    await runDisparosDoCorretor(fakeDb(t), fila, { profile_id: "P1", sessao_id: "S" }, { esperar: async () => undefined, aleatorio: () => 0, prazo: Date.now() + 60_000 });
    expect(t.wa_corretor_disparo_itens[0]).toMatchObject({ status: "falhou", tentativas: 2 });
    expect(t.wa_corretor_disparos[0]).toMatchObject({ status: "concluido", falhas: 1 });
  });
});
