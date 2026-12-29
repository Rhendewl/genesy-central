/**
 * Curva, na placa de vídeo, o trecho do vídeo de fundo que está atrás de um vidro do dock. Faz a mesma
 * conta do filtro SVG (FiltroDaLente), com o mesmo mapa de deslocamento. Só no Safari: lá o filtro SVG
 * roda no processador e, repetido a cada quadro do vídeo, trava a página.
 */
export interface LenteDoVidro { mapa: string; forca: number; desfoque: number }
export interface VideoNoVidro { fonte: HTMLVideoElement | HTMLCanvasElement; desligar: () => void }
type Fonte = HTMLVideoElement | HTMLCanvasElement;
const ehVideo = (f: Fonte): f is HTMLVideoElement => f instanceof HTMLVideoElement;
const larguraDe = (f: Fonte) => (ehVideo(f) ? f.videoWidth : f.width);
const alturaDe = (f: Fonte) => (ehVideo(f) ? f.videoHeight : f.height);

const VERTICE = "attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x+1.,1.-p.y)/2.;gl_Position=vec4(p,0.,1.);}";
/** `area`: canto e tamanho do vidro na tela, em px. `quadro`: canto e tamanho do vídeo na tela (cover). */
const COR = `precision highp float;varying vec2 uv;uniform sampler2D video,mapa;uniform vec4 area,quadro;uniform float forca,raio;uniform vec4 veu;
vec3 ler(vec2 q){return texture2D(video,clamp((q-quadro.xy)/quadro.zw,0.,1.)).rgb;}
void main(){vec2 q=area.xy+uv*area.zw+forca*(texture2D(mapa,uv).rg-.5);
vec3 c=ler(q)*.25+(ler(q+vec2(raio,0.))+ler(q-vec2(raio,0.))+ler(q+vec2(0.,raio))+ler(q-vec2(0.,raio)))*.125+(ler(q+vec2(raio))+ler(q-vec2(raio))+ler(q+vec2(raio,-raio))+ler(q+vec2(-raio,raio)))*.0625;
gl_FragColor=vec4(mix(c,veu.rgb,veu.a),1.);}`;

/**
 * Devolve null quando o aparelho não consegue; aí o vidro fica com a capa do vídeo, parada.
 * A fonte também pode ser um canvas em tela cheia (a cena da Torre no celular): aí o vidro curva a cena.
 */
export function ligarVideoNoVidro(alvo: HTMLElement, fonte: Fonte, lente: LenteDoVidro): VideoNoVidro | null {
  const veu = ehVideo(fonte) ? (fonte.parentElement?.dataset.veu ?? "").match(/[\d.]+/g)?.map(Number) : undefined;
  if (!alvo.parentElement) return null;
  if (ehVideo(fonte) ? !(fonte.crossOrigin || fonte.src.startsWith("blob:")) || fonte.readyState < 2 : !fonte.width) return null;
  const tela = document.createElement("canvas");
  const gl = tela.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  const programa = gl.createProgram()!;
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, COR]] as const) {
    const parte = gl.createShader(tipo)!;
    gl.shaderSource(parte, codigo); gl.compileShader(parte); gl.attachShader(programa, parte);
  }
  gl.linkProgram(programa);
  const soltar = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) { soltar(); return null; }
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(programa, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(programa, "p"), 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(programa, n);
  const textura = (vaga: number) => {
    gl.activeTexture(vaga);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  const enviar = (img: TexImageSource) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  textura(gl.TEXTURE1);
  gl.uniform1i(u("mapa"), 1);
  gl.uniform1i(u("video"), 0);
  gl.uniform1f(u("forca"), lente.forca);
  gl.uniform1f(u("raio"), lente.desfoque * 1.2);
  gl.uniform4f(u("veu"), (veu?.[0] ?? 0) / 255, (veu?.[1] ?? 0) / 255, (veu?.[2] ?? 0) / 255, veu?.[3] ?? 0);
  const area = u("area"), quadro = u("quadro");

  let vivo = true, pronto = false, vez = 0, medida = "";
  const desenhar = () => {
    if (!vivo || !pronto || (ehVideo(fonte) && fonte.readyState < 2) || !larguraDe(fonte)) return;
    const r = alvo.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    if (!r.width || r.top > H) return;
    const c = ehVideo(fonte) ? null : fonte.getBoundingClientRect();
    const nova = [r.left, r.top, r.width, r.height, W, H, c?.left ?? 0, c?.top ?? 0, c?.width ?? 0, c?.height ?? 0].map(Math.round).join();
    if (nova !== medida) {
      medida = nova;
      const d = Math.min(2, window.devicePixelRatio || 1);
      tela.width = Math.round(r.width * d); tela.height = Math.round(r.height * d);
      gl.viewport(0, 0, tela.width, tela.height);
      gl.uniform4f(area, r.left, r.top, r.width, r.height);
      if (c) gl.uniform4f(quadro, c.left, c.top, c.width, c.height);
      else { const e = Math.max(W / larguraDe(fonte), H / alturaDe(fonte)), w = larguraDe(fonte) * e, h = alturaDe(fonte) * e; gl.uniform4f(quadro, (W - w) / 2, (H - h) / 2, w, h); }
    }
    gl.activeTexture(gl.TEXTURE0);
    enviar(fonte);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  // Um desenho por quadro novo do vídeo, não por quadro da tela.
  // Canvas não avisa quadro novo: ~30 por segundo, como a cena parada.
  const quadroNovo = ehVideo(fonte) && "requestVideoFrameCallback" in fonte;
  const andar = () => {
    if (!vivo) return;
    desenhar();
    vez = quadroNovo ? (fonte as HTMLVideoElement).requestVideoFrameCallback(andar) : window.setTimeout(andar, ehVideo(fonte) ? 42 : 33);
  };
  textura(gl.TEXTURE0);
  try { enviar(fonte); } catch { soltar(); return null; }

  const mapa = new Image();
  mapa.onload = () => {
    if (!vivo) return;
    gl.activeTexture(gl.TEXTURE1);
    enviar(mapa);
    pronto = true;
    andar();
  };
  mapa.src = lente.mapa;
  tela.className = "vidro-em-video";
  // Canvas com filtro de cor (a Torre no celular): o vidro repete o mesmo filtro.
  if (!ehVideo(fonte)) { const f = getComputedStyle(fonte).filter; if (f && f !== "none") tela.style.filter = f; }
  alvo.before(tela);
  const redimensionou = () => desenhar();
  window.addEventListener("resize", redimensionou);
  return {
    fonte,
    desligar() {
      vivo = false;
      window.removeEventListener("resize", redimensionou);
      if (quadroNovo) (fonte as HTMLVideoElement).cancelVideoFrameCallback(vez); else window.clearTimeout(vez);
      tela.remove();
      soltar();
    },
  };
}
