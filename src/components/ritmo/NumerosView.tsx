"use client";

// A aba Números: o que os últimos 84 dias de conteúdo renderam, do jeito que se lê em 10 segundos.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import "./torre/torre.css";

type Post = { t: string; tipo: "reel" | "carrossel" | "foto"; curtidas: number; comentarios: number; views: number; legenda: string | null; link: string | null };
type Dados = { desde: string; conectado: boolean; posts: Post[]; leads: { contatos: number; vendas: number } };

const NOME = { reel: "Reel", carrossel: "Carrossel", foto: "Foto" } as const;
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dm = (d: Date) => `${d.getDate()} de ${MES[d.getMonth()]}`;
const F = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const pl = (x: number, a: string, b: string) => `${F(x)} ${x === 1 ? a : b}`;

export function NumerosView() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [ps, setPs] = useState(-1);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try {
      const r = await fetch("/api/ritmo/numeros");
      if (!r.ok) throw new Error();
      const d = (await r.json()) as Dados;
      setDados(d);
      setPs(d.posts.length - 1);
    } catch {
      setFalhou(true);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const calc = useMemo(() => {
    if (!dados) return null;
    const D = dados.posts.map((p) => ({ ...p, d: new Date(p.t), total: p.curtidas + p.comentarios }));
    const r = D.filter((x) => x.tipo === "reel"), c = D.filter((x) => x.tipo === "carrossel");
    const med = (a: typeof D) => (a.length ? a.reduce((s, x) => s + x.total, 0) / a.length : 0);
    const mx = Math.max(1, ...D.map((x) => x.total));
    const d0 = new Date(dados.desde);
    const seg = new Date(d0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7)); seg.setHours(0, 0, 0, 0);
    const W = Array.from({ length: 12 }, (_, i) => {
      const a = new Date(seg.getTime() + i * 7 * 86_400_000), b = new Date(a.getTime() + 7 * 86_400_000);
      return { a, l: D.filter((x) => x.d >= a && x.d < b) };
    });
    const ds = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((nome, i) => {
      const l = D.filter((x) => (x.d.getDay() + 6) % 7 === i);
      return { nome, q: l.length, m: med(l) };
    });
    const dx = Math.max(1, ...ds.map((x) => x.m));
    return { D, r, c, med, mx, W, ds, dx };
  }, [dados]);

  if (!dados || !calc) return <div className="grid min-h-[40vh] place-items-center">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>;
  if (!dados.conectado) return <div className="rt-cores"><div className="rt-cartao p-6"><b>Sem conta do Instagram escolhida.</b><p className="rt-suave" style={{ marginTop: 4 }}>Abra os Avisos da Obra Digital e escolha a conta: os números passam a valer na hora.</p></div></div>;

  const { D, r, c, med, mx, W, ds, dx } = calc;
  const p = ps >= 0 ? D[ps] : null;
  const views = r.reduce((s, x) => s + x.views, 0);

  return (
    <div className="tv rt-cores nu">
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Posts em 12 semanas</p><p className="nu-g">{D.length}</p><p className="rt-suave nu-s">{pl(r.length, "reel", "reels")}, {pl(c.length, "carrossel", "carrosséis")}{D.length - r.length - c.length ? `, ${pl(D.length - r.length - c.length, "foto", "fotos")}` : ""}</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Curtidas e comentários</p><p className="nu-g">{F(D.reduce((s, x) => s + x.total, 0))}</p><p className="rt-suave nu-s">{F(D.reduce((s, x) => s + x.curtidas, 0))} curtidas, {F(D.reduce((s, x) => s + x.comentarios, 0))} comentários</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Média por reel</p><p className="nu-g">{F(med(r))}</p><p className="rt-suave nu-s">{med(c) > 0 ? `${F(med(r) / med(c))} vezes o carrossel` : "curtidas mais comentários"}</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Visualizações de reels</p><p className="nu-g">{F(views)}</p><p className="rt-suave nu-s">{pl(dados.leads.contatos, "lead do Instagram", "leads do Instagram")}, {pl(dados.leads.vendas, "venda", "vendas")}</p></section>

      <section className="rt-cartao nu-c nu-c12">
        <div className="nu-lin"><h3>Cada post, do mais antigo ao mais novo</h3><div className="nu-ky"><span><i className="k-r" />Reel</span><span><i className="k-c" />Carrossel</span><span><i className="k-f" />Foto</span></div></div>
        <div className="nu-pst">{D.map((x, i) => <button key={i} type="button" data-on={i === ps || undefined} aria-label={`${NOME[x.tipo]} de ${dm(x.d)}: ${x.total}`} onClick={() => setPs(i)}><i className={`k-${x.tipo[0]}`} style={{ height: `${Math.max(3, (x.total / mx) * 100)}%` }} /></button>)}</div>
        {p && <p className="nu-det" aria-live="polite"><b>{NOME[p.tipo]} de {dm(p.d)}</b> <span className="rt-suave">{pl(p.curtidas, "curtida", "curtidas")}, {pl(p.comentarios, "comentário", "comentários")}{p.tipo === "reel" && p.views ? `, ${F(p.views)} views` : ""}</span>{p.link && <a href={p.link} target="_blank" rel="noopener noreferrer">Abrir post</a>}</p>}
      </section>

      <section className="rt-cartao nu-c">
        <h3>Semanas e meta</h3>
        <p className="tv-k rt-suave">Meta: 2 reels e 1 carrossel. As datas acesas bateram.</p>
        <div className="nu-sw">{W.map((w, i) => { const ok = w.l.filter((x) => x.tipo === "reel").length > 1 && w.l.some((x) => x.tipo === "carrossel"); return <div key={i} className={ok ? "ok" : ""}><div>{w.l.map((x, j) => <i key={j} className={`k-${x.tipo[0]}`} />)}</div>{w.a.getDate()}<br />{MES[w.a.getMonth()]}</div>; })}</div>
      </section>

      <section className="rt-cartao nu-c">
        <h3>Média por dia da semana</h3>
        <p className="tv-k rt-suave">Curtidas mais comentários por post. Dia com poucos posts é pista, não regra.</p>
        <div className="nu-hz">{ds.map((x) => <div key={x.nome}><span>{x.nome} <span className="rt-suave">({x.q})</span></span><i style={{ width: `${(x.m / dx) * 100}%` }} /><b>{F(x.m)}</b></div>)}</div>
      </section>
    </div>
  );
}
