import { describe, expect, it } from "vitest";
import {
  ErroGrupo,
  depoisDaFalha,
  horaDasBoasVindas,
  horaTexto,
  mensagemDaSala,
  normalizarParticipantes,
  novosParticipantes,
  relogioLocal,
  salaDeveEstarAberta,
  textoBoasVindas,
  validarPost,
  validarSequencia,
  dividirEmBlocos,
  linkGoogleAgenda,
  textoConviteAgenda,
} from "../rules";

// 2027-01-14 é quinta-feira. 22:30 UTC = 19:30 em Fortaleza.
const quinta1930 = new Date("2027-01-14T22:30:00Z");

describe("relógio de Fortaleza", () => {
  it("converte para o horário local", () => {
    expect(relogioLocal(quinta1930)).toEqual({ dia: 4, minutos: 19 * 60 + 30, data: "2027-01-14" });
  });
  it("vira o dia pelo horário local, não pelo UTC", () => {
    expect(relogioLocal(new Date("2027-01-15T02:00:00Z")).data).toBe("2027-01-14");
  });
  it("formata horas", () => {
    expect(horaTexto(1140)).toBe("19h");
    expect(horaTexto(1170)).toBe("19h30");
  });
});

describe("sala aberta", () => {
  const sala = { sala_ativa: true, sala_dia: 4, sala_inicio_min: 1140, sala_fim_min: 1200 };
  it("abre no dia e horário", () => expect(salaDeveEstarAberta(sala, quinta1930)).toBe(true));
  it("fecha no fim", () => expect(salaDeveEstarAberta(sala, new Date("2027-01-14T23:00:00Z"))).toBe(false));
  it("não abre em outro dia", () => expect(salaDeveEstarAberta(sala, new Date("2027-01-13T22:30:00Z"))).toBe(false));
  it("desligada não abre", () => expect(salaDeveEstarAberta({ ...sala, sala_ativa: false }, quinta1930)).toBe(false));
  it("troca os horários na mensagem", () => expect(mensagemDaSala("Aberta das {inicio} às {fim}", sala)).toBe("Aberta das 19h às 20h"));
});

describe("boas-vindas", () => {
  const lista = normalizarParticipantes([
    { jid: "5583999990000@s.whatsapp.net", phone: "5583999990000", admin: "superadmin" },
    { jid: "111@lid", lid: "60838698344603@lid", phone: "" },
    { jid: "5583988887777@s.whatsapp.net", phone: "5583988887777" },
    { jid: "5583988887777@s.whatsapp.net", phone: "5583988887777" },
  ]);
  it("normaliza sem duplicar e marca admin", () => {
    expect(lista).toHaveLength(3);
    expect(lista[0].admin).toBe(true);
    expect(lista[1].mencao).toBe("60838698344603");
  });
  it("na primeira leitura ninguém é novo", () => expect(novosParticipantes(null, lista)).toEqual([]));
  it("acha quem entrou e ignora administradores", () => {
    const novos = novosParticipantes(["60838698344603@lid"], lista);
    expect(novos.map((p) => p.mencao)).toEqual(["5583988887777"]);
  });
  it("monta o texto com as menções", () => {
    expect(textoBoasVindas("Oi {mencoes}!", lista.slice(1))).toBe("Oi @60838698344603 @5583988887777!");
    expect(textoBoasVindas("Bem-vindos", lista.slice(2))).toBe("@5583988887777\n\nBem-vindos");
    expect(textoBoasVindas("Oi {mencoes}", [])).toBeNull();
  });
  it("roda uma vez por dia a partir da hora", () => {
    const base = { boas_vindas_ativa: true, boas_vindas_hora: 10, boas_vindas_ultima: null };
    expect(horaDasBoasVindas(base, new Date("2027-01-14T12:00:00Z"))).toBe(false); // 9h local
    expect(horaDasBoasVindas(base, new Date("2027-01-14T13:00:00Z"))).toBe(true); // 10h local
    expect(horaDasBoasVindas({ ...base, boas_vindas_ultima: "2027-01-14" }, new Date("2027-01-14T13:00:00Z"))).toBe(false);
  });
});

describe("validação das postagens", () => {
  const quando = "2027-01-18T08:00:00-03:00";
  it("texto precisa de mensagem", () => {
    expect(() => validarPost({ tipo: "texto", texto: " ", agendada_para: quando })).toThrow(ErroGrupo);
    expect(validarPost({ tipo: "texto", texto: "*Oi*", agendada_para: quando })).toMatchObject({ tipo: "texto", agendada_para: "2027-01-18T11:00:00.000Z", status: "agendada" });
  });
  it("aceita rascunho", () => expect(validarPost({ tipo: "texto", texto: "x", agendada_para: quando, status: "rascunho" }).status).toBe("rascunho"));
  it("data é obrigatória e válida", () => {
    expect(() => validarPost({ tipo: "texto", texto: "x" })).toThrow(/data/);
    expect(() => validarPost({ tipo: "texto", texto: "x", agendada_para: "amanhã" })).toThrow(/data válida/);
  });
  it("imagem precisa de https", () => {
    expect(() => validarPost({ tipo: "imagem", imagem_url: "http://x.com/a.jpg", agendada_para: quando })).toThrow(/imagem/);
    expect(validarPost({ tipo: "imagem", imagem_url: "https://x.com/a.jpg", texto: "legenda", agendada_para: quando }).imagem_url).toBe("https://x.com/a.jpg");
  });
  it("enquete: 2 a 12 opções, sem repetição", () => {
    expect(() => validarPost({ tipo: "enquete", texto: "P?", enquete_opcoes: ["A"], agendada_para: quando })).toThrow(/2 a 12/);
    expect(() => validarPost({ tipo: "enquete", texto: "P?", enquete_opcoes: ["A", "a"], agendada_para: quando })).toThrow(/repetidas/);
    const ok = validarPost({ tipo: "enquete", texto: "P?", enquete_opcoes: [" A ", "B", ""], enquete_multipla: true, agendada_para: quando });
    expect(ok.enquete_opcoes).toEqual(["A", "B"]);
    expect(ok.enquete_multipla).toBe(true);
  });
  it("evento: nome, início e fim depois do início", () => {
    expect(() => validarPost({ tipo: "evento", evento_inicio: quando, agendada_para: quando })).toThrow(/nome/);
    expect(() => validarPost({ tipo: "evento", evento_nome: "Aula", evento_inicio: quando, evento_fim: "2027-01-18T07:00:00-03:00", agendada_para: quando })).toThrow(/depois/);
    expect(() => validarPost({ tipo: "evento", evento_nome: "Aula", evento_inicio: quando, evento_link: "meet.google.com/x", agendada_para: quando })).toThrow(/https/);
    expect(validarPost({ tipo: "evento", evento_nome: "Aula", evento_inicio: quando, agendada_para: quando }).evento_nome).toBe("Aula");
  });
  it("tipo desconhecido", () => expect(() => validarPost({ tipo: "video", agendada_para: quando })).toThrow(/tipo/));
});

describe("falhas", () => {
  const agora = new Date("2027-01-14T12:00:00Z");
  it("volta para a fila em 5 minutos", () => expect(depoisDaFalha(1, agora)).toEqual({ status: "agendada", agendada_para: "2027-01-14T12:05:00.000Z" }));
  it("desiste na terceira", () => expect(depoisDaFalha(3, agora)).toEqual({ status: "falhou" }));
});

describe("sequências", () => {
  const quando = "2027-01-18T08:00:00-03:00";
  it("valida cada bloco com a data e o status da sequência", () => {
    const blocos = validarSequencia({ agendada_para: quando, status: "agendada", titulo: "Live", blocos: [{ tipo: "texto", texto: "Oi" }, { tipo: "enquete", texto: "P?", enquete_opcoes: ["A", "B"] }] });
    expect(blocos).toHaveLength(2);
    expect(blocos.every((b) => b.agendada_para === "2027-01-18T11:00:00.000Z" && b.titulo === "Live")).toBe(true);
  });
  it("aponta o bloco com problema", () => {
    expect(() => validarSequencia({ agendada_para: quando, blocos: [{ tipo: "texto", texto: "Oi" }, { tipo: "texto", texto: "" }] })).toThrow(/Bloco 2/);
    expect(() => validarSequencia({ agendada_para: quando, blocos: [] })).toThrow(/bloco/);
    expect(() => validarSequencia({ agendada_para: quando, blocos: Array.from({ length: 16 }, () => ({ tipo: "texto", texto: "x" })) })).toThrow(/15/);
  });
  it("divide o texto pelos parágrafos", () => {
    expect(dividirEmBlocos("Um\nainda um\n\nDois de verdade\nlinha 2\n \n\nTrês\nlinha 2\n")).toEqual(["Um\nainda um", "Dois de verdade\nlinha 2", "Três\nlinha 2"]);
    expect(dividirEmBlocos("*Título*\n\nPrimeiro parágrafo.\n\nSegundo parágrafo.")).toEqual(["*Título*\n\nPrimeiro parágrafo.", "Segundo parágrafo."]);
    expect(dividirEmBlocos("Só um")).toEqual(["Só um"]);
  });
});

describe("convite de agenda", () => {
  const ev = { evento_nome: "Live de tráfego", evento_inicio: "2026-12-20T23:52:00.000Z", evento_fim: null, texto: "Tema: tráfego", evento_link: "https://meet.google.com/abc", evento_local: null };
  it("monta o link do Google Agenda com 1 hora de duração padrão", () => {
    const u = new URL(String(linkGoogleAgenda(ev)));
    expect(u.hostname).toBe("calendar.google.com");
    expect(u.searchParams.get("text")).toBe("Live de tráfego");
    expect(u.searchParams.get("dates")).toBe("20261220T235200Z/20261221T005200Z");
    expect(u.searchParams.get("location")).toBe("https://meet.google.com/abc");
  });
  it("texto com data local e links", () => {
    const t = String(textoConviteAgenda(ev));
    expect(t).toContain("📅 *Live de tráfego*");
    expect(t).toContain("Domingo, 20/12, às 20:52");
    expect(t).toContain("Link para entrar: https://meet.google.com/abc");
  });
  it("sem início não há link", () => expect(linkGoogleAgenda({ ...ev, evento_inicio: null })).toBeNull());
});
