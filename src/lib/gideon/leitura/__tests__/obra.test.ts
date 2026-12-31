import { describe, expect, it } from "vitest";
import { calcularLeituraObra, type EntradaObra } from "../obra";
import type { PostLido } from "@/lib/ritmo/leitura";
import type { Pauta } from "@/lib/ritmo/regras";
import { lerContextoLeitura, lerRespostaAgente, chaveLeitura, perguntaDaLeitura } from "@/lib/gideon/agente/ponte";
import { ferramentaPorNome } from "@/lib/gideon/chat/ferramentas";

const AGORA = new Date("2026-12-31T16:00:00Z"); // quinta, 13h em Fortaleza
const DIA = 86_400_000;
const post = (id: string, d: number, tipo: PostLido["tipo"], alcance: number, extra: Partial<PostLido> = {}): PostLido => ({ id, t: new Date(AGORA.getTime() - d * DIA).toISOString(), tipo, alcance, views: alcance, curtidas: 10, comentarios: 4, salvos: 1, envios: 1, assistido: tipo === "reel" ? 10 : 0, legenda: id, link: null, ...extra });
const pauta = (id: string, status: Pauta["status"], publicar_em: string | null, extra: Partial<Pauta> = {}): Pauta => ({ id, tipo: "reel", titulo: id, aberturas: [], abertura: 0, roteiro: "", porque: null, observacao: null, fontes: [], segundos: 40, publicar_em, status, gravada_em: null, publicada_em: null, ig_media_id: null, ig_permalink: null, ig_ignorar: [], ...extra });

const antes = [30, 34, 38, 42, 46, 50].map((d, i) => post(`antes${i}`, d, i % 2 ? "carrossel" : "reel", 300));
const agora = [4, 8, 12, 16, 20, 24].map((d, i) => post(`agora${i}`, d, i % 2 ? "carrossel" : "reel", i % 2 ? 150 : 290));
const base: EntradaObra = { dias: 28, agora: AGORA, conectado: true, posts: [...antes, ...agora], leads: [], pautas: [], contagem: { reel: 1, carrossel: 0, foto: 0, stories: 0 }, reserva: 0 };
const textos = (e: EntradaObra) => calcularLeituraObra(e).sinais.map(s => s.texto).join(" | ");

describe("leitura da Obra Digital", () => {
  it("mostra a queda do alcance e o formato de onde ela veio", () => {
    const t = textos(base);
    expect(t).toContain("Alcance por post caiu 27%: mediana de 300 para 220 contas. O formato que mais mudou foi carrossel: 300 → 150.");
    expect(t).toContain("nenhum contato do Instagram entrou no CRM");
  });

  it("diz o que falta na semana contra o que está marcado", () => {
    expect(textos(base)).toContain("Faltam 2 posts para a meta da semana e nenhuma pauta está marcada até domingo (restam 4 dias, contando hoje).");
    const comPautas = { ...base, pautas: [pauta("a", "pronta", "2027-01-01T21:50:00Z"), pauta("b", "gravada", "2027-01-02T21:50:00Z")] };
    expect(textos(comPautas)).toContain("a semana já tem pauta marcada; 1 ainda não foi feita");
  });

  it("aponta pauta atrasada, menos a que já está agendada no Instagram", () => {
    const p = calcularLeituraObra({ ...base, pautas: [pauta("atrasada", "gravada", "2026-12-30T21:50:00Z"), pauta("agendada", "gravada", "2026-12-30T21:50:00Z", { programada: true })] });
    const semana = p.recortes.semana as { atrasadas: Array<{ pauta_id: string }> };
    expect(semana.atrasadas.map(x => x.pauta_id)).toEqual(["atrasada"]);
  });

  it("post com menos de 2 dias conta na quantidade e fica fora da mediana", () => {
    const p = calcularLeituraObra({ ...base, posts: [...base.posts, post("novo", 0.5, "reel", 5)] });
    expect(p.numeros.find(x => x.nome === "Posts publicados")?.atual).toBe(7);
    expect(p.numeros.find(x => x.nome === "Alcance por post (mediana)")?.atual).toBe(220);
  });

  it("com poucos posts não compara nem conclui", () => {
    const p = calcularLeituraObra({ ...base, posts: agora.slice(0, 2) });
    expect(p.dados_suficientes).toBe(false);
    expect(p.sinais.some(s => s.texto.startsWith("Alcance"))).toBe(false);
    expect(calcularLeituraObra({ ...base, conectado: false, posts: [] }).dados_suficientes).toBe(false);
  });

  it("os horários sugeridos nunca são redondos", () => {
    const noite = Array.from({ length: 5 }, (_, i) => ({ ...post(`n${i}`, 5 + i * 3, "reel", 500), t: `2026-12-${20 - i}T22:00:00Z` }));
    const manha = Array.from({ length: 5 }, (_, i) => ({ ...post(`m${i}`, 5 + i * 3, "reel", 200), t: `2026-12-${20 - i}T12:00:00Z` }));
    const achados = calcularLeituraObra({ ...base, posts: [...noite, ...manha] }).recortes.achados_84_dias as Array<{ hora_sugerida?: string }>;
    expect(achados.find(a => a.hora_sugerida)?.hora_sugerida).toBe("18:50");
  });
});

describe("Obra Digital na ponte do Gideon", () => {
  const ctx = lerContextoLeitura({ tela: "obra", nome: "Obra Digital", dias: 28, pacote: { falso: true } });
  it("aceita a tela, ignora pacote vindo do navegador e separa a leitura por pessoa", () => {
    expect(ctx).toEqual({ tela: "obra", nome: "Obra Digital", dias: 28 });
    expect(perguntaDaLeitura(ctx!)).toContain("contexto.pacote");
    expect(chaveLeitura(ctx!, "2026-12-31", "a")).not.toBe(chaveLeitura(ctx!, "2026-12-31", "b"));
  });
  it("toda decisão vira cartão e nada roda direto", () => {
    for (const tool of ["obra_marcar_pauta", "obra_mudar_horario", "obra_pedir_pauta", "obra_adiantar_entrega"]) {
      expect(ferramentaPorNome(tool)?.tipo).toBe("confirmar");
      expect(lerRespostaAgente({ texto: "ok", propostas: [{ tool, args: {} }] }).ok).toBe(true);
    }
    expect(ferramentaPorNome("obra_marcar_pauta")!.resumo!({ titulo: "Lead barato", quando: "2027-01-02T18:50" })).toBe('Postar "Lead barato" em 02/01 às 18:50');
  });
});
