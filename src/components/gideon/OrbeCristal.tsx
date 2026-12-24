"use client";

import { useEffect, useRef } from "react";
import { calcularAneis, N_ANEIS, type Aneis } from "./orbe-cristal-aneis";
import { ORBE_FRAG, ORBE_VERT } from "./orbe-cristal-shader";

// ─────────────────────────────────────────────────────────────────────────────
// OrbeCristal
//
// O orbe do Gideon em WebGL2: estrela azul, cinco anéis prateados em proporção
// áurea e um cristal fino em volta. Fundo transparente.
//   • pensando → a estrela pulsa e uma onda de luz acende os anéis
//   • tema     → claro e escuro se fundem, sem corte
//   • hover    → os anéis inclinam em direção ao mouse, com mola suave
// Pausa sozinho quando a aba some ou o orbe sai da tela.
// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  /** Diâmetro em px. */
  size: number;
  /** Raio do vidro em relação ao quadro (1 = encosta na borda). */
  raio?: number;
  pensando?: boolean;
  /** Com false, fica parado no último quadro (a menos que esteja pensando). */
  ativo?: boolean;
  claro?: boolean;
  /** Reage ao mouse (hover e inclinação dos anéis). */
  interativo?: boolean;
}

// Mola dos anéis seguindo o mouse: firme o bastante para acompanhar,
// levemente amortecida para não dar trancos.
const MOLA_K = 24;
/** Duração da passagem entre os temas; igual à do dock (dock-celular.css). */
const TROCA_DE_TEMA_S = 0.7;
const MOLA_C = 2 * Math.sqrt(MOLA_K) * 0.8;

function criarPrograma(gl: WebGL2RenderingContext) {
  const shader = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("[gideon-orbe]", gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, ORBE_VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, ORBE_FRAG));
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("[gideon-orbe]", gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (nome: string) => gl.getUniformLocation(prog, nome);
  return {
    uRes: u("uRes"),
    uTempo: u("uTempo"),
    uEnergia: u("uEnergia"),
    uPensa: u("uPensa"),
    uClaro: u("uClaro"),
    uRaio: u("uRaio"),
    uM: u("uM[0]"),
    uR: u("uR[0]"),
    uT: u("uT[0]"),
  };
}

export default function OrbeCristal({ size, raio = 0.96, pensando = false, ativo = true, claro = false, interativo = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Props que mudam sem recriar o WebGL
  const props = useRef({ pensando, ativo, claro, raio });
  props.current = { pensando, ativo, claro, raio };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    let gl: WebGL2RenderingContext | null = null;
    let loc: ReturnType<typeof criarPrograma> = null;
    const iniciar = () => {
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
      loc = gl ? criarPrograma(gl) : null;
    };
    iniciar();

    const est = {
      fase: Math.random() * 20,
      energia: 0, alvoEnergia: 0,
      pensa: props.current.pensando ? 1 : 0,
      claro: props.current.claro ? 1 : 0,
      mx: 0, my: 0, vx: 0, vy: 0, ax: 0, ay: 0,
    };
    const aneis: Aneis = {
      matrizes: new Float32Array(N_ANEIS * 9),
      raios: new Float32Array(N_ANEIS),
      espessuras: new Float32Array(N_ANEIS),
    };

    let visivelNaTela = true;
    let raf = 0;
    let antes = performance.now();
    const inicio = antes;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const desenhar = (agora: number) => {
      raf = 0;
      const p = props.current;
      const rodando = (p.ativo || p.pensando || est.claro !== (p.claro ? 1 : 0)) && visivelNaTela && !document.hidden;
      if (!rodando || !gl || !loc) return;

      const dt = Math.min(0.05, Math.max(0, (agora - antes) / 1000));
      antes = agora;
      const tempo = (agora - inicio) / 1000;
      est.energia += (est.alvoEnergia - est.energia) * (1 - Math.exp(-dt / 0.35));
      est.pensa += ((p.pensando ? 1 : 0) - est.pensa) * (1 - Math.exp(-dt / 0.9));
      // Avança pelo tempo de cada quadro (limitado acima): se a página engasgar ao trocar de
      // tema, a passagem continua de onde estava em vez de pular.
      const alvoClaro = p.claro ? 1 : 0;
      const passo = semMovimento ? 1 : dt / TROCA_DE_TEMA_S;
      est.claro = alvoClaro > est.claro ? Math.min(1, est.claro + passo) : Math.max(0, est.claro - passo);
      est.fase += dt * (1 - 0.25 * est.pensa) * 0.6;
      est.vx += ((est.ax - est.mx) * MOLA_K - est.vx * MOLA_C) * dt; est.mx += est.vx * dt;
      est.vy += ((est.ay - est.my) * MOLA_K - est.vy * MOLA_C) * dt; est.my += est.vy * dt;

      calcularAneis({ fase: est.fase, tempo, pensa: est.pensa, mouse: [est.mx, est.my] }, aneis);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.uRes, canvas.width, canvas.height);
      gl.uniform1f(loc.uTempo, tempo);
      gl.uniform1f(loc.uEnergia, est.energia);
      gl.uniform1f(loc.uPensa, est.pensa);
      gl.uniform1f(loc.uClaro, est.claro * est.claro * (3 - 2 * est.claro));
      gl.uniform1f(loc.uRaio, p.raio);
      gl.uniformMatrix3fv(loc.uM, false, aneis.matrizes);
      gl.uniform1fv(loc.uR, aneis.raios);
      gl.uniform1fv(loc.uT, aneis.espessuras);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(desenhar);
    };
    const acordar = () => {
      if (raf) return;
      antes = performance.now();
      raf = requestAnimationFrame(desenhar);
    };
    // O laço para sozinho quando não deve rodar; um intervalo leve religa quando as props mudam.
    const vigia = window.setInterval(acordar, 250);
    acordar();

    const io = new IntersectionObserver(([e]) => { visivelNaTela = e.isIntersecting; if (visivelNaTela) acordar(); });
    io.observe(canvas);
    const aoMudarAba = () => { if (!document.hidden) acordar(); };
    document.addEventListener("visibilitychange", aoMudarAba);

    const perdeu = (ev: Event) => { ev.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = 0; gl = null; loc = null; };
    const voltou = () => { iniciar(); acordar(); };
    canvas.addEventListener("webglcontextlost", perdeu);
    canvas.addEventListener("webglcontextrestored", voltou);

    // Hover: energia + posição do mouse para a inclinação dos anéis
    const alvo = canvas.parentElement ?? canvas;
    const entrar = () => { est.alvoEnergia = 1; acordar(); };
    const sair = () => { est.alvoEnergia = 0; est.ax = 0; est.ay = 0; };
    const mover = (ev: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      est.ax = ((ev.clientX - r.left) / r.width) * 2 - 1;
      est.ay = 1 - ((ev.clientY - r.top) / r.height) * 2;
    };
    if (interativo) {
      alvo.addEventListener("pointerenter", entrar);
      alvo.addEventListener("pointerleave", sair);
      alvo.addEventListener("pointermove", mover);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearInterval(vigia);
      io.disconnect();
      document.removeEventListener("visibilitychange", aoMudarAba);
      canvas.removeEventListener("webglcontextlost", perdeu);
      canvas.removeEventListener("webglcontextrestored", voltou);
      if (interativo) {
        alvo.removeEventListener("pointerenter", entrar);
        alvo.removeEventListener("pointerleave", sair);
        alvo.removeEventListener("pointermove", mover);
      }
    };
  }, [size, interativo]);

  return <canvas ref={canvasRef} aria-hidden="true" style={{ width: size, height: size, display: "block" }} />;
}
