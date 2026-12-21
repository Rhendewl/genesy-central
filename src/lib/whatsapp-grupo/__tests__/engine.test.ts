import { describe, expect, it, vi } from "vitest";
import { AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import { runGrupo } from "../engine";

// Supabase falso em memória: só o que a fila usa (select/update, eq, lte, lt, not is null, order, limit).
type Linha = Record<string, unknown>;
function fakeDb(tabelas: Record<string, Linha[]>) {
  return {
    from(nome: string) {
      const filtros: ((l: Linha) => boolean)[] = [];
      let mudanca: Linha | null = null;
      const ordens: string[] = [];
      let limite = Infinity;
      const linhas = () => (tabelas[nome] ??= []).filter((l) => filtros.every((f) => f(l)));
      const q = {
        select: () => q,
        update: (m: Linha) => ((mudanca = m), q),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        lte: (c: string, v: string) => (filtros.push((l) => String(l[c]) <= v), q),
        in: (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), q),
        lt: (c: string, v: string) => (filtros.push((l) => String(l[c]) < v), q),
        not: (c: string) => (filtros.push((l) => l[c] != null), q),
        order: (c: string) => (ordens.push(c), q),
        limit: (n: number) => ((limite = n), q),
        then(ok: (r: { data: Linha[]; error: null }) => unknown) {
          let alvo = linhas();
          if (mudanca) {
            for (const l of alvo) Object.assign(l, mudanca, { updated_at: new Date().toISOString() });
          }
          if (ordens.length) {
            alvo = [...alvo].sort((a, b) => {
              for (const c of ordens) {
                const [x, y] = [a[c] ?? 0, b[c] ?? 0];
                const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
                if (d) return d;
              }
              return 0;
            });
          }
          return Promise.resolve({ data: alvo.slice(0, limite).map((l) => ({ ...l })), error: null }).then(ok);
        },
      };
      return q;
    },
  };
}

const quinta1930 = new Date("2027-01-14T22:30:00Z"); // 19h30 em Fortaleza
const JID = "1203630@g.us";

function cliente() {
  return {
    newMessageId: vi.fn(async () => "MSG1"),
    sendText: vi.fn(async () => ({ id: "W1" })),
    sendImage: vi.fn(async () => ({ id: "W2" })),
    sendPoll: vi.fn(async () => ({ id: "W3" })),
    sendEvent: vi.fn(async () => ({ id: "W4" })),
    groupParticipants: vi.fn(async () => [{ jid: "a@lid", lid: "a@lid", phone: "5583911112222" }]),
    setGroupAnnounce: vi.fn(async () => undefined),
  };
}

function config(extra: Linha = {}): Linha {
  return { owner_id: "dono", grupo_jid: JID, grupo_nome: "Do Lead à Venda", ativo: true, sala_ativa: false, sala_dia: 4, sala_inicio_min: 1140, sala_fim_min: 1200, boas_vindas_ativa: false, boas_vindas_hora: 10, participantes_vistos: null, ...extra };
}
function post(extra: Linha = {}): Linha {
  return { id: "p1", owner_id: "dono", tipo: "texto", titulo: "", texto: "Oi grupo", enquete_opcoes: null, enquete_multipla: false, agendada_para: "2027-01-14T22:00:00.000Z", status: "agendada", tentativas: 0, mensagem_id: null, updated_at: "2027-01-14T22:00:00.000Z", ...extra };
}

describe("fila do grupo", () => {
  it("envia uma postagem vencida por minuto, com id idempotente", async () => {
    const tabelas = { wa_grupo_config: [config()], wa_grupo_posts: [post(), post({ id: "p2", agendada_para: "2027-01-14T22:10:00.000Z" })] };
    const c = cliente();
    const r = await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 });
    expect(r.enviadas).toBe(1);
    expect(c.sendText).toHaveBeenCalledWith(JID, "Oi grupo", "MSG1");
    expect(tabelas.wa_grupo_posts[0]).toMatchObject({ status: "enviada", mensagem_id: "W1" });
    expect(tabelas.wa_grupo_posts[1].status).toBe("agendada");
  });

  it("não envia o que é futuro, nem com o envio desligado", async () => {
    const t1 = { wa_grupo_config: [config()], wa_grupo_posts: [post({ agendada_para: "2027-01-15T00:00:00.000Z" })] };
    const c1 = cliente();
    expect((await runGrupo(fakeDb(t1) as never, { cliente: c1, agora: quinta1930 })).enviadas).toBe(0);
    const t2 = { wa_grupo_config: [config({ ativo: false })], wa_grupo_posts: [post()] };
    const c2 = cliente();
    await runGrupo(fakeDb(t2) as never, { cliente: c2, agora: quinta1930 });
    expect(c2.sendText).not.toHaveBeenCalled();
  });

  it("enquete e evento usam as rotas certas", async () => {
    const tabelas = { wa_grupo_config: [config()], wa_grupo_posts: [post({ tipo: "enquete", texto: "Gargalo?", enquete_opcoes: ["Lead", "Visita"] })] };
    const c = cliente();
    await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 });
    expect(c.sendPoll).toHaveBeenCalledWith(JID, { name: "Gargalo?", options: ["Lead", "Visita"], multipleAnswers: false }, "MSG1");

    const t2 = { wa_grupo_config: [config()], wa_grupo_posts: [post({ tipo: "evento", texto: "", evento_nome: "Aula", evento_inicio: "2027-01-21T22:00:00.000Z", evento_link: "https://meet.x" })] };
    const c2 = cliente();
    await runGrupo(fakeDb(t2) as never, { cliente: c2, agora: quinta1930 });
    expect(c2.sendEvent).toHaveBeenCalledWith(JID, expect.objectContaining({ name: "Aula", startTime: Date.parse("2027-01-21T22:00:00.000Z") / 1000, endTime: Date.parse("2027-01-21T23:00:00.000Z") / 1000, joinLink: "https://meet.x" }), "MSG1");
  });

  it("sessão caída não gasta tentativa; outro erro tenta de novo em 5 min", async () => {
    const t1 = { wa_grupo_config: [config()], wa_grupo_posts: [post()] };
    const c1 = cliente();
    c1.sendText.mockRejectedValueOnce(new AstraCallsError("not paired", 503));
    await runGrupo(fakeDb(t1) as never, { cliente: c1, agora: quinta1930 });
    expect(t1.wa_grupo_posts[0]).toMatchObject({ status: "agendada", tentativas: 0 });
    expect(String(t1.wa_grupo_config[0].ultimo_erro)).toMatch(/desconectado/);

    const t2 = { wa_grupo_config: [config()], wa_grupo_posts: [post()] };
    const c2 = cliente();
    c2.sendText.mockRejectedValueOnce(new AstraCallsError("bad request", 400));
    const r = await runGrupo(fakeDb(t2) as never, { cliente: c2, agora: quinta1930 });
    expect(r.falhas).toBe(1);
    expect(t2.wa_grupo_posts[0]).toMatchObject({ status: "agendada", tentativas: 1, agendada_para: "2027-01-14T22:35:00.000Z", mensagem_id: "MSG1" });
  });

  it("abre a sala no horário e fecha depois", async () => {
    const tabelas = { wa_grupo_config: [config({ sala_ativa: true, sala_msg_abrir: "Aberta até {fim}", sala_msg_fechar: "Fechada" })], wa_grupo_posts: [] as Linha[] };
    const c = cliente();
    expect((await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 })).sala).toBe("aberta");
    expect(c.setGroupAnnounce).toHaveBeenCalledWith(JID, false);
    expect(c.sendText).toHaveBeenCalledWith(JID, "Aberta até 20h", "MSG1");
    expect(tabelas.wa_grupo_config[0].sala_aberta_em).toBeTruthy();
    // Mesmo minuto de novo: já está aberta, não repete.
    expect((await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 })).sala).toBeUndefined();
    const r = await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: new Date("2027-01-14T23:01:00Z") });
    expect(r.sala).toBe("fechada");
    expect(c.setGroupAnnounce).toHaveBeenLastCalledWith(JID, true);
    expect(tabelas.wa_grupo_config[0].sala_aberta_em).toBeNull();
  });

  it("boas-vindas: primeira leitura só guarda a base; depois marca quem entrou", async () => {
    const tabelas = { wa_grupo_config: [config({ boas_vindas_ativa: true, boas_vindas_texto: "Oi {mencoes}" })], wa_grupo_posts: [] as Linha[] };
    const c = cliente();
    await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 });
    expect(c.sendText).not.toHaveBeenCalled();
    expect(tabelas.wa_grupo_config[0]).toMatchObject({ participantes_vistos: ["a@lid"], boas_vindas_ultima: "2027-01-14" });

    c.groupParticipants.mockResolvedValueOnce([{ jid: "a@lid", lid: "a@lid", phone: "5583911112222" }, { jid: "b@lid", lid: "b@lid", phone: "5583933334444" }]);
    const r = await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: new Date("2027-01-15T14:00:00Z") });
    expect(r.boas_vindas).toBe(1);
    expect(c.sendText).toHaveBeenCalledWith(JID, "Oi @5583933334444", "MSG1");
  });

  it("sequência sai inteira, em ordem, com pausa entre os blocos", async () => {
    const seq = "seq-1";
    const tabelas = {
      wa_grupo_config: [config()],
      wa_grupo_posts: [
        post({ id: "b2", sequencia_id: seq, sequencia_ordem: 1, tipo: "enquete", texto: "Qual?", enquete_opcoes: ["A", "B"] }),
        post({ id: "b1", sequencia_id: seq, sequencia_ordem: 0, texto: "Primeiro" }),
        post({ id: "b3", sequencia_id: seq, sequencia_ordem: 2, texto: "Terceiro" }),
      ],
    };
    const c = cliente();
    const ordem: string[] = [];
    c.sendText.mockImplementation(async (_j: string, t: string) => (ordem.push(t), { id: "W" }));
    c.sendPoll.mockImplementation(async () => (ordem.push("enquete"), { id: "W" }));
    const esperas: number[] = [];
    const r = await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930, esperar: async (ms) => void esperas.push(ms) });
    expect(r.enviadas).toBe(3);
    expect(ordem).toEqual(["Primeiro", "enquete", "Terceiro"]);
    expect(esperas).toEqual([3000, 3000]);
    expect(tabelas.wa_grupo_posts.every((p) => p.status === "enviada")).toBe(true);
  });

  it("bloco que falha segura os seguintes na mesma nova hora", async () => {
    const seq = "seq-2";
    const tabelas = {
      wa_grupo_config: [config()],
      wa_grupo_posts: [
        post({ id: "b1", sequencia_id: seq, sequencia_ordem: 0, texto: "Um" }),
        post({ id: "b2", sequencia_id: seq, sequencia_ordem: 1, texto: "Dois" }),
        post({ id: "b3", sequencia_id: seq, sequencia_ordem: 2, texto: "Três" }),
      ],
    };
    const c = cliente();
    c.sendText.mockResolvedValueOnce({ id: "W" }).mockRejectedValueOnce(new AstraCallsError("bad", 400));
    const r = await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930, esperar: async () => undefined });
    expect(r).toMatchObject({ enviadas: 1, falhas: 1 });
    const [b1, b2, b3] = tabelas.wa_grupo_posts;
    expect(b1.status).toBe("enviada");
    expect(b2).toMatchObject({ status: "agendada", tentativas: 1, agendada_para: "2027-01-14T22:35:00.000Z" });
    expect(b3).toMatchObject({ status: "agendada", agendada_para: "2027-01-14T22:35:00.000Z" });
  });

  it("depois da terceira falha, os blocos seguintes ficam como falha", async () => {
    const seq = "seq-3";
    const tabelas = {
      wa_grupo_config: [config()],
      wa_grupo_posts: [
        post({ id: "b1", sequencia_id: seq, sequencia_ordem: 0, texto: "Um", tentativas: 2 }),
        post({ id: "b2", sequencia_id: seq, sequencia_ordem: 1, texto: "Dois" }),
      ],
    };
    const c = cliente();
    c.sendText.mockRejectedValueOnce(new AstraCallsError("bad", 400));
    await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930, esperar: async () => undefined });
    expect(tabelas.wa_grupo_posts[0].status).toBe("falhou");
    expect(tabelas.wa_grupo_posts[1]).toMatchObject({ status: "falhou" });
    expect(String(tabelas.wa_grupo_posts[1].erro)).toMatch(/bloco 1/);
  });

  it("evento manda também o convite com o link da agenda", async () => {
    const tabelas = { wa_grupo_config: [config()], wa_grupo_posts: [post({ tipo: "evento", texto: "", evento_nome: "Live", evento_inicio: "2027-01-21T22:00:00.000Z", evento_link_agenda: true })] };
    const c = cliente();
    await runGrupo(fakeDb(tabelas) as never, { cliente: c, agora: quinta1930 });
    expect(c.sendEvent).toHaveBeenCalled();
    expect(c.sendText).toHaveBeenCalledWith(JID, expect.stringContaining("calendar.google.com"), "MSG1");

    const t2 = { wa_grupo_config: [config()], wa_grupo_posts: [post({ tipo: "evento", texto: "", evento_nome: "Live", evento_inicio: "2027-01-21T22:00:00.000Z", evento_link_agenda: false })] };
    const c2 = cliente();
    await runGrupo(fakeDb(t2) as never, { cliente: c2, agora: quinta1930 });
    expect(c2.sendText).not.toHaveBeenCalled();
  });
});
