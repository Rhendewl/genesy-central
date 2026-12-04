import { describe, expect, it } from "vitest";
import {
  AUDIENCIA_PADRAO,
  contraste,
  coresEtiqueta,
  normalizarCor,
  espectadoresSimulados,
  normalizarAudiencia,
  proximaAtualizacaoEm,
  serieAudiencia,
  validarAudiencia,
  type AudienciaSimulada,
} from "../audiencia";

const inicioMs = Date.parse("2026-12-04T23:00:00Z");
const DURACAO = 90 * 60;
const cfg: AudienciaSimulada = { ...AUDIENCIA_PADRAO, ativo: true, inicial: 40, pico: 400, minimo: 25, final: 150 };

function aos(seg: number, c = cfg, semente = "sessao-1") {
  return espectadoresSimulados({ cfg: c, semente, inicioMs, duracaoTransmissaoSeg: DURACAO, agoraMs: inicioMs + seg * 1000 });
}

function serie(c = cfg, semente = "sessao-1", passo = 1) {
  const out: number[] = [];
  for (let s = 0; s <= DURACAO; s += passo) out.push(aos(s, c, semente));
  return out;
}

describe("audiência simulada", () => {
  it("nunca passa do pico nem fica abaixo do mínimo", () => {
    for (const intensidade of ["baixa", "moderada", "alta"] as const) {
      for (const semente of ["a", "b", "c", "d"]) {
        const valores = serie({ ...cfg, intensidade }, semente, 3);
        expect(Math.max(...valores)).toBeLessThanOrEqual(cfg.pico);
        expect(Math.min(...valores)).toBeGreaterThanOrEqual(cfg.minimo);
      }
    }
  });

  it("respeita limites mesmo com audiência pequena e faixa estreita", () => {
    const pequeno = { ...cfg, inicial: 8, pico: 12, minimo: 6, final: 7, intensidade: "alta" as const };
    const valores = serie(pequeno, "x", 2);
    expect(Math.max(...valores)).toBeLessThanOrEqual(12);
    expect(Math.min(...valores)).toBeGreaterThanOrEqual(6);
  });

  it("é igual em qualquer aparelho e não reinicia ao recarregar", () => {
    expect(aos(1234)).toBe(aos(1234));
    expect(serie(cfg, "sessao-1", 30)).toEqual(serie(cfg, "sessao-1", 30));
  });

  it("começa no valor inicial e cresce nos primeiros minutos", () => {
    expect(aos(0)).toBe(cfg.inicial);
    const aosDoisMin = aos(120);
    const aosDozeMin = aos(12 * 60);
    expect(aosDoisMin).toBeGreaterThan(cfg.inicial);
    expect(aosDozeMin).toBeGreaterThan(aosDoisMin);
  });

  it("chega perto do pico no meio e cai até perto da retenção final", () => {
    const valores = serie(cfg, "sessao-1", 5);
    expect(Math.max(...valores)).toBeGreaterThan(cfg.pico * 0.9);
    const fim = aos(DURACAO - 5);
    expect(Math.abs(fim - cfg.final)).toBeLessThan(cfg.final * 0.15);
    // A segunda metade da queda tem média menor que o patamar.
    const meio = valores.slice(Math.floor(valores.length * 0.4), Math.floor(valores.length * 0.6));
    const ultimos = valores.slice(-40);
    const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(media(ultimos)).toBeLessThan(media(meio));
  });

  it("não é estático: oscila para cima e para baixo", () => {
    const valores = serie(cfg, "sessao-1", 1).slice(20 * 60, 50 * 60);
    let sobe = 0;
    let desce = 0;
    for (let i = 1; i < valores.length; i++) {
      if (valores[i] > valores[i - 1]) sobe++;
      if (valores[i] < valores[i - 1]) desce++;
    }
    expect(sobe).toBeGreaterThan(20);
    expect(desce).toBeGreaterThan(20);
  });

  it("atualiza em intervalos variáveis e tem períodos parados", () => {
    const valores = serie({ ...cfg, intensidade: "baixa" }, "sessao-1", 1);
    const intervalos: number[] = [];
    let ultimo = 0;
    for (let i = 1; i < valores.length; i++) {
      if (valores[i] !== valores[i - 1]) {
        intervalos.push(i - ultimo);
        ultimo = i;
      }
    }
    expect(new Set(intervalos).size).toBeGreaterThan(10);
    expect(Math.max(...intervalos)).toBeGreaterThanOrEqual(60);
    expect(proximaAtualizacaoEm({ cfg, semente: "sessao-1", inicioMs, duracaoTransmissaoSeg: DURACAO, agoraMs: inicioMs + 600_000 })).toBeGreaterThan(0);
  });

  it("varia em proporção ao tamanho da audiência", () => {
    const passoMedio = (c: AudienciaSimulada) => {
      const v = serie(c, "sessao-1", 1).slice(25 * 60, 45 * 60);
      const passos = v.slice(1).map((x, i) => Math.abs(x - v[i])).filter((d) => d > 0);
      return passos.reduce((a, b) => a + b, 0) / passos.length;
    };
    const pequeno = passoMedio({ ...cfg, inicial: 20, pico: 120, minimo: 10, final: 40 });
    const grande = passoMedio({ ...cfg, inicial: 400, pico: 6000, minimo: 300, final: 1800 });
    expect(grande).toBeGreaterThan(pequeno * 5);
  });

  it("usa a duração configurada quando informada", () => {
    const curta = { ...cfg, duracao_min: 30 };
    const fim = espectadoresSimulados({ cfg: curta, semente: "s", inicioMs, duracaoTransmissaoSeg: DURACAO, agoraMs: inicioMs + 29.9 * 60_000 });
    expect(Math.abs(fim - cfg.final)).toBeLessThan(cfg.final * 0.2);
    expect(serieAudiencia(curta, "s", DURACAO, 10).at(-1)?.seg).toBe(30 * 60);
  });

  it("normaliza e valida a configuração", () => {
    expect(normalizarAudiencia(null)).toEqual(AUDIENCIA_PADRAO);
    expect(normalizarAudiencia({ ativo: true, intensidade: "x", pico: "500" })).toMatchObject({ ativo: true, intensidade: "moderada", pico: 500 });
    expect(validarAudiencia({ ...cfg, minimo: 500 })).toMatch(/mínimo/);
    expect(validarAudiencia({ ...cfg, inicial: 999 })).toMatch(/iniciais/);
    expect(validarAudiencia({ ...cfg, final: 1 })).toMatch(/final/);
    expect(validarAudiencia(cfg)).toBeNull();
  });

  it("cores da etiqueta: aceita só #rrggbb e mantém o texto legível", () => {
    expect(normalizarCor("#FF6600")).toBe("#ff6600");
    expect(normalizarCor("red")).toBeNull();
    expect(normalizarAudiencia({ cor_tag_escuro: "#00ff88", cor_texto_claro: "x" })).toMatchObject({ cor_tag_escuro: "#00ff88", cor_texto_claro: null });

    const semCor = { cor_tag_claro: null, cor_tag_escuro: null, cor_texto_claro: null, cor_texto_escuro: null };
    expect(coresEtiqueta(semCor, "claro")).toEqual({ fundo: null, texto: "#5b6474", ajustado: false });

    // Fundo escolhido, texto automático com bom contraste.
    const amarelo = coresEtiqueta({ ...semCor, cor_tag_claro: "#ffd400" }, "claro");
    expect(amarelo.texto).toBe("#111111");

    // Texto escolhido com contraste bom é respeitado.
    const marca = coresEtiqueta({ ...semCor, cor_tag_escuro: "#5b21b6", cor_texto_escuro: "#fde68a" }, "escuro");
    expect(marca).toEqual({ fundo: "#5b21b6", texto: "#fde68a", ajustado: false });

    // Texto igual ao fundo é trocado para preto ou branco.
    const invisivel = coresEtiqueta({ ...semCor, cor_tag_claro: "#2563eb", cor_texto_claro: "#2563eb" }, "claro");
    expect(invisivel.ajustado).toBe(true);
    expect(contraste(invisivel.texto, "#2563eb")).toBeGreaterThanOrEqual(3);

    // Sem fundo, o texto é comparado com a superfície do tema.
    const claroSobreEscuro = coresEtiqueta({ ...semCor, cor_texto_escuro: "#1a1a1a" }, "escuro");
    expect(claroSobreEscuro.ajustado).toBe(true);
  });
});
