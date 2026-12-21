import { describe, expect, it, vi } from "vitest";
import { AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import { runCorretores, type AstraFila, type CorretorDb } from "../engine";

// Supabase falso em memória, só com o que a fila usa.
type Linha = Record<string, unknown>;
function fakeDb(tabelas: Record<string, Linha[]>) {
  let seq = 0;
  return {
    from(nome: string) {
      const tabela = (tabelas[nome] ??= []);
      const filtros: ((l: Linha) => boolean)[] = [];
      let mudanca: Linha | null = null;
      let novas: Linha[] | null = null;
      let unico = false;
      let limite = Infinity;
      const q = {
        select: () => q,
        update: (m: Linha) => ((mudanca = m), q),
        upsert: (linhas: Linha[]) => ((novas = linhas), q),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        is: (c: string, v: unknown) => (filtros.push((l) => (l[c] ?? null) === v), q),
        in: (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), q),
        gte: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) >= v), q),
        lte: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) <= v), q),
        lt: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) < v), q),
        not: (c: string) => (filtros.push((l) => l[c] != null), q),
        order: () => q,
        limit: (n: number) => ((limite = n), q),
        maybeSingle: () => ((unico = true), q),
        then(ok: (r: { data: unknown; error: null }) => unknown) {
          if (novas) {
            for (const n of novas) {
              if (!tabela.some((l) => l.lead_id === n.lead_id)) tabela.push({ id: `e${++seq}`, tentativas: 0, blocos_enviados: 0, mensagem_ids: [], jid: null, created_at: n.proxima_em, ...n });
            }
            return Promise.resolve({ data: null, error: null }).then(ok);
          }
          const alvo = tabela.filter((l) => filtros.every((f) => f(l)));
          if (mudanca) for (const l of alvo) Object.assign(l, mudanca);
          const dados = alvo.slice(0, limite).map((l) => ({ ...l }));
          return Promise.resolve({ data: unico ? dados[0] ?? null : dados, error: null }).then(ok);
        },
      };
      return q;
    },
  } as unknown as CorretorDb;
}

const AGORA = new Date("2027-01-10T15:00:00.000Z");
const ha = (min: number) => new Date(AGORA.getTime() - min * 60_000).toISOString();

function astra(opcoes: { conectado?: boolean; existe?: boolean; falha?: Error } = {}) {
  const wa = {
    checkContact: vi.fn(async () => ({ exists: opcoes.existe !== false, jid: "558399998888@s.whatsapp.net" })),
    newMessageId: vi.fn(async () => `M${Math.random()}`),
    typing: vi.fn(async () => undefined),
    sendText: vi.fn(async () => { if (opcoes.falha) throw opcoes.falha; return { id: "W" }; }),
  };
  const fila: AstraFila = {
    listar: vi.fn(async () => [{ id: "S1", name: null, state: opcoes.conectado === false ? "logged_out" : "open", paired: opcoes.conectado !== false, numero: "5583911112222" }]),
    cliente: vi.fn(() => wa),
  };
  return { fila, wa };
}

function base(extra: Partial<Record<string, Linha[]>> = {}) {
  return {
    wa_corretor_conexoes: [{ profile_id: "P1", owner_id: "O1", sessao_id: "S1", estado: "conectado", ativo: true }],
    user_profiles: [{ id: "P1", owner_id: "O1", auth_user_id: "U1", is_active: true }],
    wa_corretor_modelos: [
      { id: "MP", profile_id: "P1", nome: "Modelo padrão", padrao: true, formularios: [], dados: {}, bloco1: "Oi, {primeiro_nome}!", bloco2: "Procura para morar ou investir?", ativo: true },
      { id: "MO", profile_id: "P1", nome: "Origami", padrao: false, formularios: ["id:F1"], dados: {}, bloco1: "Oi, {primeiro_nome}! Aqui é o Diogo.", bloco2: "Studio com entrada de R$ 15 mil.", ativo: true },
    ],
    leads: [
      { id: "L1", user_id: "O1", assigned_to: "P1", name: "maria souza", contact: "(83) 99999-8888", form_id: "F1", form_name: "ORIGAMI", created_at: ha(2) },
      { id: "L2", user_id: "O1", assigned_to: "P2", name: "João", contact: "83988887777", form_id: "F1", form_name: "ORIGAMI", created_at: ha(1) },
      { id: "L3", user_id: "O1", assigned_to: "P1", name: "Antigo", contact: "83977776666", form_id: "F1", form_name: "ORIGAMI", created_at: ha(90) },
    ],
    wa_corretor_envios: [],
    ...extra,
  } as Record<string, Linha[]>;
}

describe("resposta rápida do corretor", () => {
  it("manda os 2 blocos do modelo do formulário para o lead novo do corretor, com o nome", async () => {
    const t = base();
    const { fila, wa } = astra();
    const r = await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    expect(r).toMatchObject({ corretores: 1, enfileirados: 1, enviadas: 1 });
    expect(wa.sendText).toHaveBeenCalledTimes(2);
    expect(wa.sendText).toHaveBeenNthCalledWith(1, "558399998888@s.whatsapp.net", "Oi, Maria! Aqui é o Diogo.", expect.any(String));
    expect(wa.sendText).toHaveBeenNthCalledWith(2, "558399998888@s.whatsapp.net", "Studio com entrada de R$ 15 mil.", expect.any(String));
    expect(t.wa_corretor_envios).toHaveLength(1);
    expect(t.wa_corretor_envios[0]).toMatchObject({ lead_id: "L1", status: "enviada", modelo_id: "MO", blocos_enviados: 2 });
  });

  it("não manda de novo para o mesmo lead", async () => {
    const t = base();
    const { fila, wa } = astra();
    await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    await runCorretores(fakeDb(t), fila, { agora: new Date(AGORA.getTime() + 60_000), esperar: async () => undefined });
    expect(wa.sendText).toHaveBeenCalledTimes(2);
  });

  it("resposta desligada ou número desconectado: nada sai", async () => {
    const t = base({ wa_corretor_conexoes: [{ profile_id: "P1", owner_id: "O1", sessao_id: "S1", estado: "conectado", ativo: false }] });
    const a = astra();
    expect((await runCorretores(fakeDb(t), a.fila, { agora: AGORA })).enviadas).toBe(0);
    const t2 = base();
    const b = astra({ conectado: false });
    expect((await runCorretores(fakeDb(t2), b.fila, { agora: AGORA })).enviadas).toBe(0);
    expect(t2.wa_corretor_conexoes[0].estado).toBe("desconectado");
    expect(b.wa.sendText).not.toHaveBeenCalled();
  });

  it("formulário sem modelo próprio usa o padrão; sem padrão, não envia e explica", async () => {
    const t = base();
    t.leads[0].form_id = "OUTRO";
    t.leads[0].form_name = "Outro";
    const { fila, wa } = astra();
    await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    expect(wa.sendText).toHaveBeenNthCalledWith(2, expect.any(String), "Procura para morar ou investir?", expect.any(String));

    const t2 = base({ wa_corretor_modelos: [] });
    const b = astra();
    await runCorretores(fakeDb(t2), b.fila, { agora: AGORA, esperar: async () => undefined });
    expect(t2.wa_corretor_envios[0]).toMatchObject({ status: "pulada" });
    expect(String(t2.wa_corretor_envios[0].motivo)).toMatch(/Sem modelo/);
  });

  it("número sem WhatsApp fica como não enviada", async () => {
    const t = base();
    const { fila, wa } = astra({ existe: false });
    await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    expect(wa.sendText).not.toHaveBeenCalled();
    expect(t.wa_corretor_envios[0]).toMatchObject({ status: "pulada", motivo: "O número do lead não tem WhatsApp." });
  });

  it("sessão caiu no envio: volta para a fila, marca o número como desconectado e não gasta tentativa", async () => {
    const t = base();
    const { fila } = astra({ falha: new AstraCallsError("session not paired", 503) });
    await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    expect(t.wa_corretor_envios[0]).toMatchObject({ status: "fila", tentativas: 0 });
    expect(t.wa_corretor_conexoes[0].estado).toBe("desconectado");
  });

  it("mesma pessoa cadastrada de novo em 7 dias não recebe outra vez", async () => {
    const t = base({
      wa_corretor_envios: [{ id: "antigo", lead_id: "L0", profile_id: "P1", owner_id: "O1", telefone: "5583999998888", status: "enviada", enviada_em: ha(60 * 24), created_at: ha(60 * 24) }],
    });
    const { fila, wa } = astra();
    await runCorretores(fakeDb(t), fila, { agora: AGORA, esperar: async () => undefined });
    expect(wa.sendText).not.toHaveBeenCalled();
    expect(t.wa_corretor_envios.find((e) => e.lead_id === "L1")).toMatchObject({ status: "pulada" });
  });

  it("dono da conta também responde os leads sem responsável", async () => {
    const t = base();
    t.leads[0].assigned_to = null;
    const a = astra();
    await runCorretores(fakeDb(t), a.fila, { agora: AGORA, esperar: async () => undefined });
    expect(a.wa.sendText).not.toHaveBeenCalled(); // corretor comum: lead sem responsável não é dele
    const t2 = base({ user_profiles: [{ id: "P1", owner_id: "O1", auth_user_id: "O1", is_active: true }] });
    t2.leads[0].assigned_to = null;
    const b = astra();
    await runCorretores(fakeDb(t2), b.fila, { agora: AGORA, esperar: async () => undefined });
    expect(b.wa.sendText).toHaveBeenCalledTimes(2);
  });

  it("sem AstraCalls configurado, não faz nada", async () => {
    expect(await runCorretores(fakeDb(base()), null, { agora: AGORA })).toMatchObject({ enviadas: 0 });
  });
});
