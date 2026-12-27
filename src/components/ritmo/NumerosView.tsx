"use client";

// A aba Números: o que os últimos 84 dias de conteúdo renderam, comparado com os 84 anteriores, do post ao lead.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Loader2 } from "lucide-react";
import type { Pauta } from "@/lib/ritmo/regras";
import "./torre/torre.css";

type Post = { t: string; tipo: "reel" | "carrossel" | "foto"; curtidas: number; comentarios: number; views: number; legenda: string | null; link: string | null };
type Leads = { contatos: number; vendas: number };
type Dados = { desde: string; antes?: string; conectado: boolean; posts: Post[]; leads: Leads & { antes?: Leads } };
type P = Post & { d: Date; total: number; pauta: Pauta | null };

const NOME = { reel: "Reel", carrossel: "Carrossel", foto: "Foto" } as const;
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const FUSO = { timeZone: "America/Fortaleza" } as const;
const dm = (d: Date) => `${d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric" })} de ${MES[Number(d.toLocaleDateString("en-US", { ...FUSO, month: "numeric" })) - 1]}`;
const F = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const K = (x: number) => (x >= 10_000 ? `${F(Math.round(x / 100) / 10)} mil` : F(x));
const pl = (x: number, a: string, b: string) => `${F(x)} ${x === 1 ? a : b}`;
const diaSem = (d: Date) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d.toLocaleDateString("en-US", { ...FUSO, weekday: "short" }));
const horaDe = (d: Date) => Number(d.toLocaleTimeString("en-US", { ...FUSO, hour: "2-digit", hour12: false }).slice(0, 2)) % 24;
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const FAIXAS: Array<[string, number, number]> = [["Manhã (6–12h)", 6, 12], ["Almoço (12–15h)", 12, 15], ["Tarde (15–19h)", 15, 19], ["Noite (19–24h)", 19, 24]];

function Delta({ a, b, inverso }: { a: number; b: number; inverso?: boolean }) {
  if (!b) return <span className="nu-dl mudo">sem base anterior</span>;
  const v = (a - b) / b, bom = inverso ? v <= 0 : v >= 0;
  if (Math.abs(v) < 0.005) return <span className="nu-dl mudo">igual ao período anterior</span>;
  return <span className={`nu-dl ${bom ? "ok" : "mal"}`}>{v > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{F(Math.abs(v) * 100)}% vs. 84 dias antes</span>;
}
function Faisca({ v }: { v: number[] }) {
  const mx = Math.max(1, ...v), w = 72, h = 22, n = v.length;
  const pts = v.map((x, i) => `${(i / Math.max(1, n - 1)) * w},${h - (x / mx) * (h - 2) - 1}`).join(" ");
  return <svg className="nu-fx" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

export function NumerosView({ pautas }: { pautas: Pauta[] }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [ps, setPs] = useState(-1);
  const [metrica, setMetrica] = useState<"total" | "views">("total");

  const carregar = useCallback(async () => {
    setFalhou(false);
    try {
      const r = await fetch("/api/ritmo/numeros");
      if (!r.ok) throw new Error();
      const d = (await r.json()) as Dados;
      setDados(d);
    } catch { setFalhou(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const calc = useMemo(() => {
    if (!dados) return null;
    const desde = new Date(dados.desde), agora = new Date();
    const porLink = new Map(pautas.filter((p) => p.ig_permalink).map((p) => [p.ig_permalink as string, p]));
    const T: P[] = dados.posts.map((p) => ({ ...p, d: new Date(p.t), total: p.curtidas + p.comentarios, pauta: p.link ? porLink.get(p.link) ?? null : null }));
    const D = T.filter((x) => x.d >= desde), A = T.filter((x) => x.d < desde);
    const r = D.filter((x) => x.tipo === "reel"), c = D.filter((x) => x.tipo === "carrossel");
    const rA = A.filter((x) => x.tipo === "reel"), cA = A.filter((x) => x.tipo === "carrossel");
    const soma = (a: P[], k: "total" | "views" | "curtidas" | "comentarios") => a.reduce((s, x) => s + x[k], 0);
    const med = (a: P[], k: "total" | "views" = "total") => (a.length ? soma(a, k) / a.length : 0);
    // 12 semanas terminando na semana em curso (segunda a domingo, Fortaleza)
    const f = new Date(agora.toLocaleString("en-US", FUSO));
    const segLocal = new Date(f.getFullYear(), f.getMonth(), f.getDate() - ((f.getDay() + 6) % 7));
    const dif = agora.getTime() - f.getTime();
    const seg0 = new Date(segLocal.getTime() + dif - 11 * 7 * 86_400_000);
    const W = Array.from({ length: 12 }, (_, i) => { const a = new Date(seg0.getTime() + i * 7 * 86_400_000), b = new Date(a.getTime() + 7 * 86_400_000); return { a, l: T.filter((x) => x.d >= a && x.d < b), atual: i === 11 }; });
    const ds = DIAS.map((nome, i) => { const l = D.filter((x) => diaSem(x.d) === i); return { nome, q: l.length, m: med(l) }; });
    const fx = FAIXAS.map(([nome, a, b]) => { const l = D.filter((x) => { const h = horaDe(x.d); return h >= a && h < b; }); return { nome, q: l.length, m: med(l) }; });
    const top = [...D].sort((a, b) => b[metrica] - a[metrica]).slice(0, 3);
    const comPauta = D.filter((x) => x.pauta), semPauta = D.filter((x) => !x.pauta && x.tipo !== "foto");
    const mx = Math.max(1, ...D.map((x) => x[metrica]));
    return { D, A, r, c, rA, cA, soma, med, W, ds, fx, top, comPauta, semPauta, mx };
  }, [dados, pautas, metrica]);

  useEffect(() => { if (calc && ps < 0) setPs(calc.D.length - 1); }, [calc, ps]);

  if (!dados || !calc) return <div className="grid min-h-[40vh] place-items-center">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>;
  if (!dados.conectado) return <div className="rt-cores"><div className="rt-cartao p-6"><b>Sem conta do Instagram escolhida.</b><p className="rt-suave" style={{ marginTop: 4 }}>Abra os Avisos da Obra Digital e escolha a conta: os números passam a valer na hora.</p></div></div>;

  const { D, A, r, c, rA, cA, soma, med, W, ds, fx, top, comPauta, semPauta, mx } = calc;
  const p = ps >= 0 ? D[ps] : null;
  const views = soma(r, "views"), viewsA = soma(rA, "views");
  const inter = soma(D, "total"), interA = soma(A, "total");
  const leads = dados.leads, leadsA = dados.leads.antes;
  const semanal = (k: "total" | "views" | "n") => W.map((w) => (k === "n" ? w.l.length : soma(w.l, k)));
  const melhores = [...ds].filter((x) => x.q >= 2).sort((a, b) => b.m - a.m).slice(0, 2).map((x) => x.nome);
  const proxima = pautas.filter((q) => (q.status === "pronta" || q.status === "gravada") && q.publicar_em).sort((a, b) => (a.publicar_em ?? "").localeCompare(b.publicar_em ?? ""))[0];
  const diaProx = proxima?.publicar_em ? DIAS[diaSem(new Date(proxima.publicar_em))] : null;
  const funil = [
    { n: "Posts", v: D.length, s: `${r.length} reels · ${c.length} carrosséis` },
    { n: "Views", v: views, s: "só reels contam views" },
    { n: "Interações", v: inter, s: `${F(soma(D, "curtidas"))} curtidas` },
    { n: "Comentários", v: soma(D, "comentarios"), s: `${F(D.length ? soma(D, "comentarios") / D.length : 0)} por post` },
    { n: "Leads", v: leads.contatos, s: "do Instagram, no CRM" },
    { n: "Vendas", v: leads.vendas, s: leads.contatos ? `${F((leads.vendas / leads.contatos) * 100)}% dos leads` : "—" },
  ];
  const Y = [1, 0.75, 0.5, 0.25];

  return (
    <div className="tv rt-cores nu">
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Posts em 84 dias</p><p className="nu-g">{D.length}<Faisca v={semanal("n")} /></p><Delta a={D.length} b={A.length} /><p className="rt-suave nu-s">{pl(r.length, "reel", "reels")}, {pl(c.length, "carrossel", "carrosséis")}{D.length - r.length - c.length ? `, ${pl(D.length - r.length - c.length, "foto", "fotos")}` : ""}</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Curtidas e comentários</p><p className="nu-g">{K(inter)}<Faisca v={semanal("total")} /></p><Delta a={inter} b={interA} /><p className="rt-suave nu-s">{F(med(D))} por post · antes {F(med(A))}</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Média por reel</p><p className="nu-g">{F(med(r))}</p><Delta a={med(r)} b={med(rA)} /><p className="rt-suave nu-s">{med(c) > 0 ? `${F(med(r) / med(c))}× o carrossel (${F(med(c))})` : "curtidas mais comentários"}{cA.length ? ` · antes ${F(med(cA))}` : ""}</p></section>
      <section className="rt-cartao nu-c nu-c3"><p className="tv-k rt-suave">Views de reels</p><p className="nu-g">{K(views)}<Faisca v={semanal("views")} /></p><Delta a={views} b={viewsA} /><p className="rt-suave nu-s">{r.length ? `${K(views / r.length)} por reel` : "—"}</p></section>

      <section className="rt-cartao nu-c nu-c12 nu-funil-c">
        <div className="nu-lin"><h3>Do post ao lead</h3><p className="tv-k rt-suave">84 dias. Leads são os contatos do CRM com origem no Instagram.</p></div>
        <div className="nu-funil">{funil.map((e, i) => <div key={e.n} className="nu-etapa"><b>{K(e.v)}</b><span>{e.n}</span><small>{e.s}</small>{i < funil.length - 1 && <i aria-hidden />}</div>)}</div>
        <div className="nu-leads">
          <div><b>{leads.contatos}</b><span>{leads.contatos === 1 ? "lead do Instagram" : "leads do Instagram"}</span><Delta a={leads.contatos} b={leadsA?.contatos ?? 0} /></div>
          <div><b>{leads.vendas}</b><span>{leads.vendas === 1 ? "venda" : "vendas"}</span><Delta a={leads.vendas} b={leadsA?.vendas ?? 0} /></div>
          <div><b>{D.length && leads.contatos ? F(D.length / leads.contatos) : "—"}</b><span>posts por lead</span><small className="rt-suave">{leads.contatos ? "quanto menor, melhor" : "nenhum lead no período"}</small></div>
        </div>
      </section>

      <section className="rt-cartao nu-c nu-c12">
        <div className="nu-lin">
          <h3>Cada post, do mais antigo ao mais novo</h3>
          <div className="nu-ky">
            <span className="nu-tg" role="group" aria-label="Métrica"><button type="button" aria-pressed={metrica === "total"} onClick={() => setMetrica("total")}>Interações</button><button type="button" aria-pressed={metrica === "views"} onClick={() => setMetrica("views")}>Views</button></span>
            <span><i className="k-r" />Reel</span><span><i className="k-c" />Carrossel</span><span><i className="k-f" />Foto</span>
          </div>
        </div>
        <div className="nu-grf">
          <div className="nu-eixo" aria-hidden>{Y.map((y) => <span key={y} style={{ bottom: `${y * 100}%` }}>{K(Math.round(mx * y))}</span>)}</div>
          <div className="nu-pst">{Y.map((y) => <i key={y} className="nu-grade" style={{ bottom: `${y * 100}%` }} aria-hidden />)}{D.map((x, i) => <button key={i} type="button" data-on={i === ps || undefined} data-top={top.includes(x) || undefined} aria-label={`${NOME[x.tipo]} de ${dm(x.d)}: ${x[metrica]}`} onClick={() => setPs(i)}><i className={`k-${x.tipo[0]}`} style={{ height: `${Math.max(3, (x[metrica] / mx) * 100)}%` }} /></button>)}</div>
        </div>
        {p && <p className="nu-det" aria-live="polite"><b>{NOME[p.tipo]} de {dm(p.d)}</b>{p.pauta && <span className="rt-tag">pauta da Obra Digital</span>}<span className="rt-suave">{pl(p.curtidas, "curtida", "curtidas")}, {pl(p.comentarios, "comentário", "comentários")}{p.tipo === "reel" && p.views ? `, ${F(p.views)} views` : ""}</span>{p.legenda && <span className="rt-suave nu-leg">“{p.legenda.split("\n")[0].slice(0, 80)}”</span>}{p.link && <a href={p.link} target="_blank" rel="noopener noreferrer">Abrir post</a>}</p>}
        <div className="nu-top">
          <p className="tv-k rt-suave">Os 3 que mais renderam em {metrica === "total" ? "interações" : "views"}</p>
          {top.map((x, i) => <button key={i} type="button" className="nu-top-i" onClick={() => setPs(D.indexOf(x))}><i className={`sm-ic ${x.tipo === "foto" ? "" : x.tipo}`}>{i + 1}</i><span><b>{(x.pauta?.titulo ?? x.legenda ?? `${NOME[x.tipo]} de ${dm(x.d)}`).split("\n")[0].slice(0, 70)}</b><small>{NOME[x.tipo]} · {dm(x.d)} · {F(x.total)} interações{x.views ? ` · ${K(x.views)} views` : ""}{x.pauta ? " · pauta" : ""}</small></span></button>)}
        </div>
      </section>

      <section className="rt-cartao nu-c">
        <h3>Semanas e meta</h3>
        <p className="tv-k rt-suave">Meta: 2 reels e 1 carrossel. As datas acesas bateram; a última é a semana em curso.</p>
        <div className="nu-sw">{W.map((w, i) => { const re = w.l.filter((x) => x.tipo === "reel").length, ca = w.l.filter((x) => x.tipo === "carrossel").length, ok = re > 1 && ca > 0; return <div key={i} className={`${ok ? "ok" : ""}${w.atual ? " atual" : ""}`} title={`${pl(re, "reel", "reels")} e ${pl(ca, "carrossel", "carrosséis")}`}><div>{w.l.map((x, j) => <i key={j} className={`k-${x.tipo[0]}`} />)}</div>{w.a.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric" })}<br />{MES[Number(w.a.toLocaleDateString("en-US", { ...FUSO, month: "numeric" })) - 1]}</div>; })}</div>
        <p className="rt-suave nu-s" style={{ marginTop: 10 }}>{W.filter((w) => w.l.filter((x) => x.tipo === "reel").length > 1 && w.l.some((x) => x.tipo === "carrossel")).length} de 12 semanas na meta · proporção do período: {r.length} reels para {c.length} carrosséis{c.length && r.length / c.length > 2.5 ? " — reel demais em relação a carrossel" : ""}.</p>
      </section>

      <section className="rt-cartao nu-c">
        <h3>Quando rende mais</h3>
        <p className="tv-k rt-suave">Curtidas mais comentários por post. Dia com poucos posts é pista, não regra.</p>
        <div className="nu-hz">{ds.map((x) => { const dx = Math.max(1, ...ds.map((y) => y.m)); return <div key={x.nome}><span>{x.nome.slice(0, 3)} <span className="rt-suave">({x.q})</span></span><i style={{ width: `${(x.m / dx) * 100}%` }} /><b>{F(x.m)}</b></div>; })}</div>
        <div className="nu-hz nu-hz2">{fx.map((x) => { const dx = Math.max(1, ...fx.map((y) => y.m)); return <div key={x.nome}><span>{x.nome} <span className="rt-suave">({x.q})</span></span><i style={{ width: `${(x.m / dx) * 100}%` }} /><b>{F(x.m)}</b></div>; })}</div>
        {melhores.length > 0 && <p className="nu-dica">{melhores.length === 2 ? `Seus melhores dias: ${melhores[0]} e ${melhores[1]}.` : `Seu melhor dia: ${melhores[0]}.`}{diaProx ? ` A próxima da fila está marcada para ${diaProx}${melhores.includes(diaProx) ? " — bom dia." : "."}` : ""}</p>}
      </section>

      <section className="rt-cartao nu-c nu-c12 nu-vs">
        <h3>Pautas da Obra Digital × posts avulsos</h3>
        <p className="tv-k rt-suave">Média de curtidas mais comentários por post, nos 84 dias. Um post vira pauta quando foi publicado a partir de uma carta da fila.</p>
        <div className="nu-vs-g">
          <div><b>{comPauta.length ? F(med(comPauta)) : "—"}</b><span>{pl(comPauta.length, "post com pauta", "posts com pauta")}</span><i style={{ width: `${comPauta.length ? Math.min(100, (med(comPauta) / Math.max(1, med(comPauta), med(semPauta))) * 100) : 0}%` }} /></div>
          <div><b>{semPauta.length ? F(med(semPauta)) : "—"}</b><span>{pl(semPauta.length, "post avulso", "posts avulsos")}</span><i className="cinza" style={{ width: `${semPauta.length ? Math.min(100, (med(semPauta) / Math.max(1, med(comPauta), med(semPauta))) * 100) : 0}%` }} /></div>
        </div>
        {comPauta.length < 3 && <p className="rt-suave nu-s">Ainda são poucas pautas publicadas pra comparar. A partir de 3, a leitura começa a valer.</p>}
      </section>
    </div>
  );
}
