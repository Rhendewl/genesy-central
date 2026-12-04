import { act, createElement, useRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AUDIENCIA_PADRAO, espectadoresSimulados } from "@/lib/aovivo/audiencia";
import { ContadorEspectadores, useEspectadoresSimulados } from "../ContadorSimulado";
import { SimulacaoAudiencia } from "../admin/SimulacaoAudiencia";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cfg = { ...AUDIENCIA_PADRAO, ativo: true };
const inicioMs = Date.parse("2026-12-04T23:00:00Z");

function Sonda({ offset, ligado = true }: { offset: number; ligado?: boolean }) {
  const ref = useRef(offset);
  const valor = useEspectadoresSimulados({ cfg: ligado ? cfg : null, semente: "sessao-x", inicioMs, duracaoSeg: 5400, offsetRef: ref });
  return valor === null ? createElement("span", null, "sem contador") : createElement(ContadorEspectadores, { valor });
}

describe("contador simulado na sala", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("mostra o mesmo número calculado pelo servidor e marca como simulado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(inicioMs + 30 * 60_000);
    const el = document.createElement("div");
    document.body.appendChild(el);
    await act(async () => createRoot(el).render(createElement(Sonda, { offset: 0 })));
    const esperado = espectadoresSimulados({ cfg, semente: "sessao-x", inicioMs, duracaoTransmissaoSeg: 5400, agoraMs: inicioMs + 30 * 60_000 });
    expect(el.textContent).toContain(esperado.toLocaleString("pt-BR"));
    expect(el.textContent).toContain("Simulado");
    expect(el.querySelector("svg")).not.toBeNull();
  });

  it("não aparece quando a simulação está desligada", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    await act(async () => createRoot(el).render(createElement(Sonda, { offset: 0, ligado: false })));
    expect(el.textContent).toBe("sem contador");
  });

  it("painel: simulação só liga no modo de demonstração e valida os números", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    const props = { eventoId: "e1", cfg, duracaoTransmissaoSeg: 3600, onDemonstracao: vi.fn(), onChange: vi.fn() };
    await act(async () => root.render(createElement(SimulacaoAudiencia, { ...props, demonstracao: false })));
    expect(el.textContent).toContain("Simulação de audiência");
    expect(el.textContent).toContain("Disponível só no modo de demonstração");
    expect(el.textContent).not.toContain("Pico máximo");

    await act(async () => root.render(createElement(SimulacaoAudiencia, { ...props, demonstracao: true })));
    for (const rotulo of ["Espectadores iniciais", "Pico máximo", "Limite mínimo", "Retenção final", "Intensidade de variação", "Duração do evento"]) {
      expect(el.textContent).toContain(rotulo);
    }
    expect(el.querySelector("svg[role=img]")).not.toBeNull();

    await act(async () => root.render(createElement(SimulacaoAudiencia, { ...props, demonstracao: true, cfg: { ...cfg, minimo: 9999 } })));
    expect(el.textContent).toContain("O limite mínimo precisa ser menor que o pico máximo");
  });

  it("etiqueta usa as cores escolhidas para o tema e continua dizendo Simulado", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const cores = { cor_tag_claro: "#ff6600", cor_tag_escuro: "#5b21b6", cor_texto_claro: "#111111", cor_texto_escuro: "#fde68a" };
    await act(async () => createRoot(el).render(createElement(ContadorEspectadores, { valor: 500, cfg: cores, tema: "escuro" })));
    const etiqueta = [...el.querySelectorAll("span")].find((s) => s.textContent?.startsWith("Simulado")) as HTMLElement;
    expect(etiqueta.style.background).toContain("91, 33, 182");
    expect(etiqueta.style.color).toBe("rgb(253, 230, 138)");
  });
});
