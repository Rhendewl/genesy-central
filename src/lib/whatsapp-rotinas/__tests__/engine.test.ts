import { describe, expect, it, vi } from "vitest";
import { AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import type { WaDb } from "@/lib/whatsapp-central/server";
import { runRotinas } from "../engine";

type Linha = Record<string, unknown>;
function fakeDb(tabelas: Record<string, Linha[]>) {
  let seq = 0;
  return {
    from(nome: string) {
      const tabela = (tabelas[nome] ??= []);
      const filtros: ((l: Linha) => boolean)[] = [];
      let mudanca: Linha | null = null;
      let nova: Linha | null = null;
      let unico = false;
      const q = {
        select: () => q,
        update: (m: Linha) => ((mudanca = m), q),
        insert: (l: Linha) => ((nova = l), q),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        lte: (c: string, v: string) => (filtros.push((l) => l[c] != null && String(l[c]) <= v), q),
        order: () => q,
        limit: () => q,
        maybeSingle: () => ((unico = true), q),
        then(ok: (r: { data: unknown; error: null }) => unknown) {
          if (nova) {
            const linha = { id: `e${++seq}`, detalhes: [], enviados: 0, falhas: 0, created_at: new Date().toISOString(), ...nova };
            tabela.push(linha);
            return Promise.resolve({ data: { ...linha }, error: null }).then(ok);
          }
          const alvo = tabela.filter((l) => filtros.every((f) => f(l)));
          if (mudanca) for (const l of alvo) Object.assign(l, mudanca);
          const dados = alvo.map((l) => ({ ...l }));
          return Promise.resolve({ data: unico ? dados[0] ?? null : dados, error: null }).then(ok);
        },
      };
      return q;
    },
  } as unknown as WaDb;
}

const AGORA = new Date("2026-12-21T12:00:30.000Z"); // segunda 9h00 em Fortaleza
const rotina = (extra: Linha = {}): Linha => ({
  id: "R1", owner_id: "O1", nome: "Análise", ativa: true, frequencia: "semanal", dias_semana: [1], dia_mes: null, hora_min: 540, intervalo_seg: 4,
  destinos: [{ jid: "a@g.us", nome: "Colmeia", link: "https://g.co/colmeia" }, { jid: "b@g.us", nome: "Lavie", link: "https://g.co/lavie" }],
  blocos: [{ tipo: "texto", texto: "Bom dia, {grupo}! Link: {link}", imagem_url: null, enquete_opcoes: null, enquete_multipla: false, evento_nome: null, evento_inicio: null, evento_fim: null, evento_link: null, evento_local: null, evento_link_agenda: false }],
  proxima_em: "2026-12-21T12:00:00.000Z", ultima_em: null, ultimo_status: null, ultimo_erro: null, created_at: "", updated_at: "",
  ...extra,
});
function cliente(falhaEm?: string, erro?: Error) {
  return {
    newMessageId: vi.fn(async () => "M"),
    sendText: vi.fn(async (jid: string) => { if (jid === falhaEm) throw erro ?? new Error("boom"); return { id: "W" }; }),
    sendImage: vi.fn(), sendPoll: vi.fn(), sendEvent: vi.fn(), groupParticipants: vi.fn(), setGroupAnnounce: vi.fn(),
  };
}
const semEspera = async () => undefined;

describe("rotinas", () => {
  it("manda para cada grupo com as variáveis dele e marca a próxima semana", async () => {
    const t = { wa_rotinas: [rotina()], wa_rotina_envios: [] as Linha[] };
    const c = cliente();
    const r = await runRotinas(fakeDb(t), c, { agora: AGORA, esperar: semEspera });
    expect(r).toMatchObject({ rotinas: 1, grupos_enviados: 2, grupos_falhos: 0 });
    expect(c.sendText).toHaveBeenNthCalledWith(1, "a@g.us", "Bom dia, Colmeia! Link: https://g.co/colmeia", "M");
    expect(c.sendText).toHaveBeenNthCalledWith(2, "b@g.us", "Bom dia, Lavie! Link: https://g.co/lavie", "M");
    expect(t.wa_rotinas[0]).toMatchObject({ ultimo_status: "enviada", proxima_em: "2026-12-28T12:00:00.000Z", ativa: true });
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "enviada", enviados: 2, falhas: 0 });
  });

  it("um grupo falha: parcial, com o erro no histórico", async () => {
    const t = { wa_rotinas: [rotina()], wa_rotina_envios: [] as Linha[] };
    await runRotinas(fakeDb(t), cliente("b@g.us"), { agora: AGORA, esperar: semEspera });
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "parcial", enviados: 1, falhas: 1 });
    expect(String(t.wa_rotinas[0].ultimo_erro)).toMatch(/1 grupo sem receber/);
  });

  it("número caído: não conta falha, volta em 5 min e não repete quem já recebeu", async () => {
    const t = { wa_rotinas: [rotina()], wa_rotina_envios: [] as Linha[] };
    await runRotinas(fakeDb(t), cliente("b@g.us", new AstraCallsError("not paired", 503)), { agora: AGORA, esperar: semEspera });
    expect(t.wa_rotinas[0]).toMatchObject({ ultimo_status: "aguardando", proxima_em: "2026-12-21T12:05:30.000Z" });
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "enviando", enviados: 1 });
    // Reconectou: a rodada seguinte manda só para o que faltou.
    const c = cliente();
    await runRotinas(fakeDb(t), c, { agora: new Date("2026-12-21T12:06:00.000Z"), esperar: semEspera });
    expect(c.sendText).toHaveBeenCalledTimes(1);
    expect(c.sendText).toHaveBeenCalledWith("b@g.us", expect.stringContaining("Lavie"), "M");
    expect(t.wa_rotina_envios).toHaveLength(1);
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "enviada", enviados: 2 });
  });

  it("vencida há mais de 2 horas é pulada para a próxima vez", async () => {
    const t = { wa_rotinas: [rotina()], wa_rotina_envios: [] as Linha[] };
    const c = cliente();
    await runRotinas(fakeDb(t), c, { agora: new Date("2026-12-21T15:00:00.000Z"), esperar: semEspera });
    expect(c.sendText).not.toHaveBeenCalled();
    expect(t.wa_rotinas[0]).toMatchObject({ ultimo_status: "pulada", proxima_em: "2026-12-28T12:00:00.000Z" });
  });

  it("intervalo de 1 minuto: um grupo por rodada do cron", async () => {
    const t = { wa_rotinas: [rotina({ intervalo_seg: 60 })], wa_rotina_envios: [] as Linha[] };
    const c = cliente();
    await runRotinas(fakeDb(t), c, { agora: AGORA, esperar: semEspera });
    expect(c.sendText).toHaveBeenCalledTimes(1);
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "enviando", enviados: 1 });
    expect(t.wa_rotina_envios[0].continuar_em).toBeTruthy();
    // 20 s depois ainda não é hora.
    await runRotinas(fakeDb(t), c, { agora: new Date(AGORA.getTime() + 20_000), esperar: semEspera });
    expect(c.sendText).toHaveBeenCalledTimes(1);
    // 70 s depois sai o segundo e a rotina fecha.
    await runRotinas(fakeDb(t), c, { agora: new Date(AGORA.getTime() + 70_000), esperar: semEspera });
    expect(c.sendText).toHaveBeenCalledTimes(2);
    expect(t.wa_rotina_envios[0]).toMatchObject({ status: "enviada", enviados: 2 });
    expect(t.wa_rotinas[0]).toMatchObject({ ultimo_status: "enviada", proxima_em: "2026-12-28T12:00:00.000Z" });
  });

  it("pausada ou ainda não vencida não sai", async () => {
    const t = { wa_rotinas: [rotina({ ativa: false }), rotina({ id: "R2", proxima_em: "2026-12-21T12:30:00.000Z" })], wa_rotina_envios: [] as Linha[] };
    const c = cliente();
    expect((await runRotinas(fakeDb(t), c, { agora: AGORA, esperar: semEspera })).rotinas).toBe(0);
  });
});
