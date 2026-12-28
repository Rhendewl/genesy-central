/**
 * Carrossel em anel (slide de depoimentos da institucional), em DOM puro como a
 * espiral da capa: os cartões ficam num círculo 3D que gira devagar. Com o
 * mouse sobre um cartão o giro desacelera até parar; arrastar gira para frente
 * ou para trás, com inércia ao soltar; um clique traz o cartão para a frente.
 * Os cartões do fundo ficam mais apagados para o anel ser lido como círculo.
 */
const AUTO = -7; // graus por segundo
const GRAUS_POR_PX = 0.22;

export class Carrossel {
  private ang = 0;
  private vel = AUTO;
  private ult = 0;
  private alvo: number | null = null;
  private sobre = false;
  private arraste: { x: number; a: number; t: number; v: number; moveu: boolean } | null = null;
  private passo: number;

  constructor(
    private spin: HTMLElement,
    private cards: HTMLElement[],
  ) {
    this.passo = 360 / Math.max(1, cards.length);
  }

  /** Um quadro da animação. `mover` = falso em modo edição ou com movimento reduzido. */
  quadro(t: number, mover: boolean) {
    const dt = this.ult ? Math.min(0.05, (t - this.ult) / 1000) : 0;
    this.ult = t;
    if (!this.arraste) {
      if (this.alvo !== null) {
        this.ang += (this.alvo - this.ang) * Math.min(1, dt * 5);
        this.vel = 0;
        if (Math.abs(this.alvo - this.ang) < 0.05) this.alvo = null;
      } else {
        const desejada = this.sobre || !mover ? 0 : AUTO;
        this.vel += (desejada - this.vel) * Math.min(1, dt * (this.sobre ? 4 : 1.2));
        this.ang += this.vel * dt;
      }
    }
    this.spin.style.transform = `rotateX(-10deg) rotateY(${this.ang}deg)`;
    this.cards.forEach((c, i) => {
      const a = ((((i * this.passo + this.ang) % 360) + 540) % 360) - 180; // 0 = de frente
      const frente = (Math.cos((a * Math.PI) / 180) + 1) / 2;
      c.style.opacity = (0.18 + 0.82 * frente ** 1.6).toFixed(3);
    });
  }

  /** Reinicia o relógio ao voltar para o slide (sem salto). */
  retomar() {
    this.ult = 0;
  }

  setSobre(v: boolean) {
    this.sobre = v;
  }

  inicio(x: number, t: number) {
    this.alvo = null;
    this.arraste = { x, a: this.ang, t, v: 0, moveu: false };
    this.vel = 0;
  }

  mover(x: number, t: number) {
    const d = this.arraste;
    if (!d) return;
    if (Math.abs(x - d.x) > 4) d.moveu = true;
    const novo = d.a + (x - d.x) * GRAUS_POR_PX;
    const dt = Math.max(0.008, (t - d.t) / 1000);
    d.v = d.v * 0.6 + ((novo - this.ang) / dt) * 0.4;
    d.t = t;
    this.ang = novo;
  }

  /** Solta o arraste. Devolve verdadeiro se foi só um clique (sem arrastar). */
  fim(): boolean {
    const d = this.arraste;
    this.arraste = null;
    if (!d) return false;
    if (d.moveu) this.vel = Math.max(-160, Math.min(160, d.v));
    return !d.moveu;
  }

  /** Gira até o cartão `i` ficar de frente, pelo caminho mais curto. */
  irPara(i: number) {
    const atual = -this.ang / this.passo;
    let alvo = i;
    while (alvo - atual > this.cards.length / 2) alvo -= this.cards.length;
    while (atual - alvo > this.cards.length / 2) alvo += this.cards.length;
    this.alvo = -alvo * this.passo;
  }
}
