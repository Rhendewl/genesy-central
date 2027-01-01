"use client";

import { Barra, Cartao, Titulo } from "@/components/inicio/base";
import { DIAS, FAIXAS, PESSOAL, melhorHorario, nomeDoHorario, type Achado, type Assunto, type Celula, type Filtro, type LinhaDoPlacar, type Medida } from "@/lib/marketing/competitor-insights";
import { Avatar, nomeCurto } from "./Avatar";
import { n0, n1, n2, plural } from "./formato";
import { Opcoes } from "./Opcoes";

export type PerfilDoPlacar = { id: string; username: string; name: string | null; avatar_url?: string | null };

export function CartaoDoAchado({ achado, posts, onVer }: { achado: Achado | null; posts: number; onVer: (f: Filtro) => void }) {
  if (!achado) return (
    <Cartao ordem={0} rotulo="O achado do período" className="cc-achado cc-n1 ini-luz-azul">
      <Titulo>O achado do período</Titulo>
      <p className="cc-frase">{posts ? "Nada se destacou com clareza neste período" : "Ainda não há posts neste período"}</p>
      <p className="cc-suave">{posts ? "Um achado precisa de pelo menos 5 posts de cada lado e 20% de diferença. Aumente o período para comparar mais posts." : "Aumente o período ou aguarde a próxima coleta."}</p>
    </Cartao>
  );
  const maior = Math.max(achado.com.valor, achado.sem.valor);
  return (
    <Cartao ordem={0} rotulo="O achado do período" className="cc-achado cc-n1 ini-luz-azul">
      <div className="cc-entre"><Titulo>O achado do período</Titulo><span className="cc-suave">{plural(achado.quantos, "post", "posts")}</span></div>
      <p className="cc-frase">{achado.titulo}</p>
      <div className="cc-duas">
        {[{ ...achado.com, fundo: "var(--ini-azul)" }, { ...achado.sem, fundo: "var(--cc-neutro)" }].map((l, i) => (
          <div key={l.rotulo}><p className="cc-entre"><span>{l.rotulo}</span><b>{n1(l.valor)}×</b></p><Barra fracao={l.valor / maior} fundo={l.fundo} altura={18} trilho atraso={0.25 + i * 0.1} /></div>
        ))}
      </div>
      <p className="cc-suave">{achado.nota}</p>
      <button type="button" className="cc-botao" onClick={() => onVer(achado.filtro)}>Ver esses posts</button>
    </Cartao>
  );
}

const MEDIDAS: Record<Medida, { nome: string; frase: string; valor: (v: number) => string; vazio: string }> = {
  comentarios: { nome: "Comentários", frase: "comentários por post", valor: n1, vazio: "sem posts" },
  interacoes: { nome: "Interações", frase: "curtidas e comentários por post", valor: n1, vazio: "ocultas" },
  engajamento: { nome: "Engajamento", frase: "de interações sobre os seguidores", valor: (v) => `${n2(v)}%`, vazio: "sem dado" },
  frequencia: { nome: "Frequência", frase: "posts por semana", valor: n1, vazio: "—" },
  crescimento: { nome: "Seguidores", frase: "de seguidores no período", valor: (v) => `${v > 0 ? "+" : ""}${n1(v)}%`, vazio: "sem histórico" },
};

export function Placar({ linhas, perfis, voce, perfil, medida, onMedida, onPerfil }: { linhas: LinhaDoPlacar[]; perfis: Map<string, PerfilDoPlacar>; voce: string; perfil: string; medida: Medida; onMedida: (m: Medida) => void; onPerfil: (id: string) => void }) {
  const m = MEDIDAS[medida];
  const ordem = [...linhas].sort((a, b) => (b[medida] ?? -Infinity) - (a[medida] ?? -Infinity)), validas = ordem.filter((l) => l[medida] !== null);
  const maior = Math.max(0.0001, ...validas.map((l) => l[medida]!)), eu = validas.findIndex((l) => l.id === voce), lider = validas[0];
  const frase = eu === 0 && validas.length > 1 ? `Você lidera: ${m.valor(lider[medida]!)} ${m.frase}.`
    : eu > 0 ? `Você está em ${eu + 1}º de ${validas.length}: ${m.valor(validas[eu][medida]!)} contra ${m.valor(lider[medida]!)} de ${nomeCurto(perfis.get(lider.id)!)}, ${m.frase}.`
      : lider ? `${nomeCurto(perfis.get(lider.id)!)} lidera: ${m.valor(lider[medida]!)} ${m.frase}.` : "Sem dados desta medida no período.";
  return (
    <Cartao ordem={1} rotulo="Placar" className="cc-placar cc-n0">
      <div className="cc-entre cc-quebra"><Titulo>{linhas.some((l) => l.id === voce) ? "Você e eles" : "Placar"}</Titulo><Opcoes rotulo="Medida do placar" valor={medida} opcoes={(Object.keys(MEDIDAS) as Medida[]).map((k) => [k, MEDIDAS[k].nome])} onMudar={onMedida} /></div>
      <p className="cc-suave">{frase}</p>
      <ol className="cc-linhas">
        {ordem.map((l, i) => {
          const p = perfis.get(l.id)!, seu = l.id === voce, v = l[medida];
          return (
            <li key={l.id}>
              <button type="button" disabled={seu} aria-pressed={perfil === l.id} data-seu={seu || undefined} onClick={() => onPerfil(l.id)}>
                <Avatar perfil={p} tamanho={30} /><span className="cc-nome">{seu ? "Você" : nomeCurto(p)}</span>
                <span className="cc-trilho"><Barra fracao={v === null ? 0 : Math.max(0, v) / maior} fundo={seu ? "var(--cc-voce)" : perfil && perfil !== l.id ? "var(--cc-neutro)" : "var(--ini-azul)"} altura={11} trilho atraso={0.2 + i * 0.04} /></span>
                <b className={v === null ? "cc-suave" : undefined}>{v === null ? m.vazio : m.valor(v)}</b>
              </button>
            </li>
          );
        })}
      </ol>
    </Cartao>
  );
}

export function Assuntos({ assuntos, seus, onVer }: { assuntos: Assunto[]; seus: Map<string, number> | null; onVer: (f: Filtro) => void }) {
  const topo = assuntos.find((a) => a.nome !== PESSOAL) ?? assuntos[0], maior = assuntos[0]?.vezes || 1, meus = topo ? seus?.get(topo.nome) ?? 0 : 0;
  return (
    <Cartao ordem={2} rotulo="Assuntos que mais rendem" className="cc-meio cc-n1">
      <div className="cc-entre"><Titulo>Assuntos que mais rendem</Titulo>{seus && topo && <span className="cc-suave max-sm:hidden">seus posts</span>}</div>
      {!topo ? <p className="cc-suave">Um assunto aparece aqui com 3 posts ou mais no período.</p> : <>
        <p className="cc-suave">{topo.nome} rende {n1(topo.vezes)}× o normal, em {plural(topo.posts, "post", "posts")} de {plural(topo.perfis, "perfil", "perfis")}.{seus && (meus ? ` Você falou disso ${plural(meus, "vez", "vezes")}.` : " Você não falou disso no período.")}</p>
        <div>{assuntos.map((a, i) => (
          <button key={a.nome} type="button" className="cc-assunto" data-seus={seus ? "" : undefined} aria-label={`Ver posts sobre ${a.nome}: ${n1(a.vezes)} vezes o normal`} onClick={() => onVer({ tipo: "assunto", assunto: a.nome })}>
            <span>{a.nome}</span><Barra fracao={a.vezes / maior} fundo={a.vezes >= 1 ? "var(--ini-azul)" : "var(--cc-neutro)"} altura={11} trilho atraso={0.3 + i * 0.05} /><b>{n1(a.vezes)}×</b>
            {seus && <span className="cc-suave max-sm:hidden">{seus.get(a.nome) ? plural(seus.get(a.nome)!, "post", "posts") : "nenhum"}</span>}
          </button>
        ))}</div>
      </>}
    </Cartao>
  );
}

export function Horarios({ grade, ativo, onVer }: { grade: Celula[][]; ativo: Filtro | null; onVer: (f: Filtro) => void }) {
  const melhor = melhorHorario(grade);
  return (
    <Cartao ordem={3} rotulo="Quando o público deles responde" className="cc-meio cc-n1">
      <Titulo>Quando o público deles responde</Titulo>
      <p className="cc-suave">{!melhor ? "Nenhum horário tem 5 posts ainda. Aumente o período para comparar." : melhor.vezes! > 1 ? `${nomeDoHorario(melhor.dia, melhor.faixa)} rende ${n1(melhor.vezes!)}× o normal, com ${melhor.posts} posts na conta.` : "Nenhum horário com 5 posts ou mais passou do normal neste período."}</p>
      <div className="cc-grade">
        <span /> {DIAS.map((d) => <span key={d} className="cc-suave">{d}</span>)}
        {grade.map((linha, f) => [<span key={`f${f}`} className="cc-suave cc-faixa">{FAIXAS[f]}</span>, ...linha.map((c) => {
          const vale = c.posts >= 3 && c.vezes !== null, forca = vale ? Math.min(1, Math.max(0.1, (c.vezes! - 0.3) / 1.3)) : 0;
          const rotulo = `${nomeDoHorario(c.dia, c.faixa)}: ${c.posts ? `${c.vezes === null ? "sem base" : `${n1(c.vezes)}× o normal`}, ${plural(c.posts, "post", "posts")}` : "sem posts"}`;
          return <button key={`${c.dia}-${f}`} type="button" disabled={!c.posts} title={rotulo} aria-label={rotulo} aria-pressed={ativo?.tipo === "horario" && ativo.dia === c.dia && ativo.faixa === c.faixa} style={vale ? { background: `rgba(var(--cc-calor), ${(0.1 + forca * 0.75).toFixed(2)})` } : undefined} onClick={() => onVer({ tipo: "horario", dia: c.dia, faixa: c.faixa })}>{vale ? n1(c.vezes!) : c.posts ? "·" : ""}</button>;
        })])}
      </div>
      <p className="cc-suave">1,0 é o normal de cada perfil. Ponto: menos de 3 posts.</p>
    </Cartao>
  );
}

/** Seguidores em cada coleta do período, no perfil selecionado. */
export function LinhaDeSeguidores({ pontos }: { pontos: Array<{ followers_count: number | null; collected_at: string }> }) {
  const v = [...pontos].reverse().flatMap((p) => (p.followers_count === null ? [] : [p.followers_count]));
  if (v.length < 3) return null;
  const min = Math.min(...v), max = Math.max(...v), vao = max - min || 1;
  return <svg className="cc-mini" viewBox="0 0 110 30" role="img" aria-label={`Seguidores: de ${n0(v[0])} para ${n0(v[v.length - 1])}`}><polyline points={v.map((x, i) => `${(i / (v.length - 1)) * 106 + 2},${27 - ((x - min) / vao) * 24}`).join(" ")} fill="none" stroke="#27a3ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
