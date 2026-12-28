"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Eye, ImageOff, Loader2, ScanText, Sparkles, Trophy, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Segmented } from "@/components/ui/FormControls";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GANCHO_POR_ID, GATILHOS, montarPromptGanchos, type CriativoResumo, type ObjetivoCriativo, type ResumoCriativos, type ResumoObjetivo } from "@/lib/inteligencia/criativos";
import { COR_PILAR, Card, ComoLer, Fonte, Icone, Selo, Titulo, Vazio, brl, gradiente, num } from "./ui";

const FORMATO: Record<string, string> = { imagem: "Estático", video: "Vídeo", carrossel: "Carrossel" };

/** Leitura em andamento nesta aba do navegador (sobrevive à troca de aba do módulo). */
let leituraRodando = false;
let leituraFeita = false;

export function PainelCriativos({ resumo, onAtualizar }: { resumo: ResumoCriativos; onAtualizar: () => Promise<void> | void }) {
  const [objetivo, setObjetivo] = useState<ObjetivoCriativo>(resumo.formulario.vencedores.length || !resumo.conversa.vencedores.length ? "formulario" : "conversa");
  const [lendo, setLendo] = useState(leituraRodando);
  const [erroLeitura, setErroLeitura] = useState("");
  const [avisoIa, setAvisoIa] = useState("");
  const [aberto, setAberto] = useState<CriativoResumo | null>(null);
  const atualizar = useRef(onAtualizar);
  atualizar.current = onAtualizar;
  const r = objetivo === "formulario" ? resumo.formulario : resumo.conversa;
  const unidade = objetivo === "formulario" ? "leads" : "conversas";
  const progresso = resumo.total ? Math.round((resumo.lidos / resumo.total) * 100) : 0;

  const ler = async () => {
    if (leituraRodando) return;
    leituraRodando = true;
    setLendo(true);
    setErroLeitura("");
    try {
      for (let lote = 0; lote < 10; lote += 1) {
        const resposta = await fetch("/api/marketing/inteligencia/criativos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dias: resumo.dias, limite: 6 }) });
        const json = await resposta.json().catch(() => ({}));
        if (!resposta.ok) throw new Error(json.error || "Não foi possível ler os criativos");
        setAvisoIa(json.ia?.estado === "pausada" ? (/credit balance|billing/i.test(json.ia.motivo ?? "") ? "A conta da IA está sem créditos: os criativos estão sendo lidos sem IA (OCR e regras). Com crédito de volta, a IA refaz essas leituras sozinha." : "A IA está indisponível no momento: os criativos estão sendo lidos sem IA (OCR e regras).") : "");
        if (json.lidos > 0) await atualizar.current();
        if (!json.lidos || !json.pendentes) {
          if (json.falhas?.length && !json.lidos) throw new Error(`A IA não conseguiu ler ${json.falhas.length} criativo(s)${json.falhas[0]?.motivo ? `: ${json.falhas[0].motivo}` : ""}. Tente de novo em alguns minutos.`);
          break;
        }
      }
    } catch (e) {
      setErroLeitura(e instanceof Error ? e.message : "Não foi possível ler os criativos");
    } finally {
      leituraRodando = false;
      leituraFeita = true;
      setLendo(false);
    }
  };

  // Módulo vivo: ao abrir, lê sozinho os criativos novos que ainda não foram lidos.
  useEffect(() => {
    if (resumo.pendentes > 0 && !leituraRodando && !leituraFeita) void ler();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Barra maior = resultado mais barato (o vencedor tem a barra cheia).
  const minCusto = Math.min(...r.porGancho.map((g) => g.custo ?? Infinity));
  const [todos, setTodos] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <Card destaque={COR_PILAR.como} aria-label="Leitura dos criativos">
        <Titulo
          icone={<Icone cor={COR_PILAR.como}><ScanText size={15} /></Icone>}
          titulo="Leitura dos criativos"
          sub={`A plataforma lê o texto da arte e a copy de cada anúncio com gasto nos últimos ${resumo.dias} dias, encontra a frase que prende e classifica o gancho. Depois cruza com o custo por resultado. Usa a IA quando ela está disponível e, sem ela, o OCR com regras.`}
          direita={<Segmented size="sm" aria-label="Objetivo das campanhas" value={objetivo} onChange={setObjetivo} options={[{ value: "formulario", label: "Leads de formulário" }, { value: "conversa", label: "Conversas no direct" }]} />}
        />
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
            <div className="flex justify-between text-xs" style={{ color: "var(--text-subtitle)" }}>
              <span>{lendo ? "Lendo criativos…" : resumo.pendentes ? `${resumo.pendentes} criativo${resumo.pendentes === 1 ? "" : "s"} ainda sem leitura` : "Todos os criativos do período foram lidos"}</span>
              <span className="tabular-nums">{resumo.lidos} de {resumo.total}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
              <motion.div className="h-full rounded-full" style={{ background: gradiente(COR_PILAR.como) }} animate={{ width: `${progresso}%` }} transition={{ duration: 0.6 }} />
            </div>
          </div>
          <button type="button" onClick={() => void ler()} disabled={lendo || !resumo.pendentes} className="lc-btn inline-flex h-9 items-center gap-2 px-4 text-xs">
            {lendo ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {lendo ? "Lendo" : resumo.pendentes ? "Ler pendentes" : "Tudo lido"}
          </button>
        </div>
        {resumo.lidos > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {resumo.lidos - resumo.lidosLocal > 0 && <Selo cor="#a78bfa">{resumo.lidos - resumo.lidosLocal} lido{resumo.lidos - resumo.lidosLocal === 1 ? "" : "s"} pela IA</Selo>}
            {resumo.lidosLocal > 0 && <Selo>{resumo.lidosLocal} lido{resumo.lidosLocal === 1 ? "" : "s"} sem IA (OCR e regras)</Selo>}
          </div>
        )}
        {avisoIa && <p className="text-xs leading-relaxed" style={{ color: "var(--text-subtitle)" }}>{avisoIa}</p>}
        {erroLeitura && <p className="text-xs text-amber-400">{erroLeitura}</p>}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card aria-label="Ganchos que mais trazem resultado">
          <Titulo icone={<Icone cor={COR_PILAR.como}><Trophy size={15} /></Icone>} titulo={`Ganchos que mais trazem ${unidade}`}
            sub={`Custo por ${objetivo === "formulario" ? "lead" : "conversa"} de cada tipo de gancho. Barra maior = mais barato.${r.custoMedio != null ? ` Média: ${brl(r.custoMedio)}.` : ""}`} />
          {r.porGancho.length ? (
            <ol className="flex flex-col gap-3">
              {r.porGancho.map((g, i) => (
                <li key={g.id} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-bold" style={i === 0 && !g.poucosDados ? { background: g.cor, color: "#000" } : { background: "var(--hover)", color: "var(--muted-foreground)" }}>{i + 1}</span>
                      <span className="truncate font-medium" style={{ color: "var(--text-title)" }}>{g.rotulo}</span>
                      {g.poucosDados && <span className="shrink-0 text-[10px]" style={{ color: "var(--muted-foreground)" }}>poucos dados</span>}
                    </span>
                    <span className="shrink-0 tabular-nums" style={{ color: "var(--text-title)" }}><b>{brl(g.custo)}</b> <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>· {num(g.resultados)} {unidade}</span></span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
                    <motion.div className="h-full rounded-full" style={{ background: gradiente(g.cor), opacity: g.poucosDados ? 0.55 : 1 }} initial={{ width: 0 }} animate={{ width: `${g.custo ? Math.max(4, (minCusto / g.custo) * 100) : 4}%` }} transition={{ duration: 0.7, delay: i * 0.05 }} />
                  </div>
                  {g.exemplo && <span className="truncate text-[11px] italic" style={{ color: "var(--text-body)" }}>&ldquo;{g.exemplo}&rdquo;</span>}
                </li>
              ))}
            </ol>
          ) : (
            <Vazio titulo="Ainda sem ganchos lidos" texto={resumo.total ? "Assim que os criativos forem lidos, o ranking aparece aqui." : `Nenhum anúncio com gasto nos últimos ${resumo.dias} dias nas contas conectadas.`} />
          )}
          <ComoLer>Um gancho só sai de &ldquo;poucos dados&rdquo; com 30 {unidade} ou mais. Abaixo disso, trate como pista e não como regra.</ComoLer>
          {r.gatilhos.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--text-subtitle)" }}>Gatilhos presentes nos vencedores</span>
              <div className="flex flex-wrap gap-1.5">
                {r.gatilhos.slice(0, 8).map((g) => (
                  <span key={g.id} className="rounded-full border px-2.5 py-1 text-[11px]" style={{ borderColor: g.vencedores ? "color-mix(in srgb, #f59e0b 45%, transparent)" : "var(--border)", color: g.vencedores ? "var(--text-title)" : "var(--muted-foreground)", background: g.vencedores ? "color-mix(in srgb, #f59e0b 10%, transparent)" : undefined }}>
                    {g.rotulo} <b className="tabular-nums">{g.vencedores}</b>/{g.total}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>

        <PromptIa r={r} dias={resumo.dias} unidade={unidade} />
      </div>

      <Card aria-label="Criativos vencedores">
        <Titulo icone={<Icone cor={COR_PILAR.como}><Sparkles size={15} /></Icone>} titulo="Criativos vencedores" sub={`Os que trouxeram ${unidade} mais baratos, com pelo menos 5 resultados. Toque para ver a leitura completa.`} />
        {r.vencedores.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {r.vencedores.slice(0, todos ? 8 : 4).map((c, i) => <CartaoCriativo key={c.id} c={c} posicao={i + 1} unidade={unidade} onAbrir={() => setAberto(c)} />)}
          </div>
        ) : <Fonte>Nenhum anúncio com 5 ou mais {unidade} no período.</Fonte>}
        {r.vencedores.length > 4 && (
          <button type="button" onClick={() => setTodos((v) => !v)} className="self-center rounded-xl border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--text-title)" }}>
            {todos ? "Mostrar só os 4 primeiros" : `Ver os ${r.vencedores.length} vencedores`}
          </button>
        )}
        {r.piores.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl border border-dashed p-3" style={{ borderColor: "color-mix(in srgb, #ef4444 40%, transparent)" }}>
            <span className="text-xs font-semibold" style={{ color: "#f87171" }}>Gastaram e não entregaram</span>
            <div className="flex flex-col gap-1">
              {r.piores.map((c) => (
                <button key={c.id} type="button" onClick={() => setAberto(c)} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--hover)]">
                  <span className="min-w-0 truncate" style={{ color: "var(--text-subtitle)" }}>{c.leitura?.frase_gancho ? `“${c.leitura.frase_gancho}”` : c.nome}</span>
                  <span className="shrink-0 tabular-nums" style={{ color: "var(--muted-foreground)" }}>{brl(c.gasto, 0)} gastos · {c.custo ? `${brl(c.custo)} cada` : `nenhum ${unidade === "leads" ? "lead" : "resultado"}`}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <DetalheCriativo c={aberto} unidade={unidade} onFechar={() => setAberto(null)} />
    </div>
  );
}

function Miniatura({ c, className }: { c: CriativoResumo; className: string }) {
  const [falhou, setFalhou] = useState(false);
  if (!c.thumbnail || falhou) return <div className={`${className} grid place-items-center`} style={{ background: "var(--hover)", color: "var(--muted-foreground)" }}><ImageOff size={18} /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={c.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFalhou(true)} className={`${className} object-cover`} />;
}

function CartaoCriativo({ c, posicao, unidade, onAbrir }: { c: CriativoResumo; posicao: number; unidade: string; onAbrir: () => void }) {
  const g = c.leitura ? GANCHO_POR_ID.get(c.leitura.gancho) : null;
  return (
    <motion.button type="button" onClick={onAbrir} whileHover={{ y: -3 }} transition={{ duration: 0.2 }}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border text-left"
      style={{ borderColor: posicao === 1 ? "color-mix(in srgb, #f59e0b 55%, var(--glass-border))" : "var(--glass-border)", background: "var(--glass-bg-soft)", boxShadow: posicao === 1 ? "0 16px 34px -22px #f59e0b" : undefined }}>
      <div className="relative">
        <Miniatura c={c} className="aspect-square w-full" />
        <span className="absolute left-2 top-2 grid h-7 min-w-7 place-items-center rounded-lg px-1.5 text-xs font-bold" style={posicao === 1 ? { background: "#f59e0b", color: "#000" } : { background: "rgba(0,0,0,.6)", color: "#fff" }}>{posicao}º</span>
        <span className="absolute right-2 top-2 rounded-lg px-2 py-1 text-[10px] font-medium text-white" style={{ background: "rgba(0,0,0,.6)" }}>{FORMATO[c.formato ?? ""] ?? "Anúncio"}</span>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5" style={{ background: "linear-gradient(0deg, rgba(0,0,0,.85), transparent)" }}>
          <span className="text-lg font-bold tabular-nums text-white">{brl(c.custo)}</span>
          <span className="text-[11px] text-white/80">{num(c.resultados)} {unidade}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        {g ? (
          <span className="flex items-center gap-1.5">
            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: g.cor, background: `color-mix(in srgb, ${g.cor} 14%, transparent)` }}>{g.rotulo}</span>
            {c.leitura?.metodo === "local" && <span className="text-[10px]" style={{ color: "var(--muted-foreground)" }} title="Lido sem IA: OCR da arte e regras">OCR</span>}
          </span>
        ) : <span className="text-[10px]" style={{ color: "var(--muted-foreground)" }}>Ainda sem leitura</span>}
        <span className="line-clamp-3 text-[13px] font-medium leading-snug" style={{ color: "var(--text-title)" }}>{c.leitura?.frase_gancho ?? c.copy.titulo ?? c.nome}</span>
        <span className="mt-auto truncate text-[11px]" style={{ color: "var(--muted-foreground)" }}>{c.conta ?? c.campanha ?? ""}</span>
      </div>
    </motion.button>
  );
}

function DetalheCriativo({ c, unidade, onFechar }: { c: CriativoResumo | null; unidade: string; onFechar: () => void }) {
  const l = c?.leitura;
  const g = l ? GANCHO_POR_ID.get(l.gancho) : null;
  const of = l?.oferta;
  const oferta = of ? [of.preco && `Preço: ${of.preco}`, of.entrada && `Entrada: ${of.entrada}`, of.parcelas && `Parcelas: ${of.parcelas}`, of.condicao].filter(Boolean) as string[] : [];
  return (
    <Dialog open={Boolean(c)} onOpenChange={(open) => { if (!open) onFechar(); }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        {c && (
          <>
            <DialogHeader>
              <DialogTitle>{l?.frase_gancho ?? c.nome}</DialogTitle>
              <DialogDescription>{[c.conta, c.campanha].filter(Boolean).join(" · ")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
              <div className="flex flex-col gap-2">
                <Miniatura c={c} className="aspect-[4/5] w-full rounded-xl" />
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  {[[brl(c.custo), `por ${unidade === "leads" ? "lead" : "conversa"}`], [num(c.resultados), unidade], [brl(c.gasto, 0), "investidos"], [c.ctr != null ? `${c.ctr.toLocaleString("pt-BR")}%` : "—", "CTR"]].map(([v, r]) => (
                    <div key={r} className="rounded-lg border p-2" style={{ borderColor: "var(--border)" }}><dd className="font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{v}</dd><dt style={{ color: "var(--muted-foreground)" }}>{r}</dt></div>
                  ))}
                </dl>
                {c.permalink && <a href={c.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs underline-offset-2 hover:underline" style={{ color: "var(--text-subtitle)" }}><ExternalLink size={12} /> Ver no Instagram</a>}
              </div>
              <div className="flex min-w-0 flex-col gap-3 text-[13px]">
                {l ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {g && <Selo cor={g.cor}>{g.rotulo}</Selo>}
                      {l.gancho_secundario && <Selo>{GANCHO_POR_ID.get(l.gancho_secundario)?.rotulo}</Selo>}
                      {l.gatilhos.map((x) => <Selo key={x}>{GATILHOS[x] ?? x}</Selo>)}
                    </div>
                    {l.tese && <div className="rounded-xl border p-3" style={{ borderColor: "color-mix(in srgb, #f59e0b 45%, transparent)", background: "color-mix(in srgb, #f59e0b 8%, transparent)" }}><p className="mb-1 text-[11px] font-semibold uppercase tracking-[.08em] text-amber-400">Por que prende</p><p style={{ color: "var(--text-title)" }}>{l.tese}</p></div>}
                    <Linha r="Ângulo" v={l.angulo} />
                    <Linha r="Promessa" v={l.promessa} />
                    <Linha r="Para quem fala" v={l.publico} />
                    <Linha r="Oferta" v={oferta.join(" · ") || null} />
                    <Linha r="Chamada" v={l.cta} />
                    <Linha r="Texto na arte" v={l.texto_imagem} />
                    <Linha r="Visual" v={l.visual} />
                    {!l.imagem_lida && <Fonte>A arte não estava disponível na leitura: só a copy foi analisada.</Fonte>}
                    <Fonte>{l.metodo === "local" ? "Lido sem IA: texto da arte por OCR e gancho por regras. A tese é a padrão do gancho; com a IA disponível, esta leitura é refeita sozinha." : "Lido pela IA."}</Fonte>
                  </>
                ) : <Fonte>Este criativo ainda não foi lido pela IA.</Fonte>}
                <Linha r="Título do anúncio" v={c.copy.titulo} />
                <Linha r="Texto do anúncio" v={c.copy.texto} />
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Linha({ r, v }: { r: string; v: string | null | undefined }) {
  if (!v) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{r}</span>
      <span className="whitespace-pre-line leading-relaxed" style={{ color: "var(--text-title)" }}>{v}</span>
    </div>
  );
}

function PromptIa({ r, dias, unidade }: { r: ResumoObjetivo; dias: number; unidade: string }) {
  const [empreendimento, setEmpreendimento] = useState("");
  const [quantidade, setQuantidade] = useState<"6" | "10" | "15">("10");
  const [copiado, setCopiado] = useState(false);
  const [ver, setVer] = useState(false);
  const prompt = useMemo(() => montarPromptGanchos(r, { dias, empreendimento: empreendimento.trim() || undefined, quantidade: Number(quantidade) }), [r, dias, empreendimento, quantidade]);
  const lidosVencedores = r.vencedores.filter((c) => c.leitura).length;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiado(true);
      toast.success("Prompt copiado. Cole na IA de sua preferência.");
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      setVer(true);
      toast.error("Não foi possível copiar. Selecione o texto abaixo e copie.");
    }
  };

  return (
    <Card destaque="#a78bfa" aria-label="Prompt para criar copies">
      <Titulo icone={<Icone cor="#a78bfa"><Wand2 size={15} /></Icone>} titulo="Prompt para criar copies novas"
        sub="Leva para a IA os criativos vencedores destrinchados, o contraste com os que falharam e um método para pensar e escrever copies na mesma lógica." />
      <ul className="flex flex-col gap-1.5 text-xs" style={{ color: "var(--text-subtitle)" }}>
        {[
          `${r.vencedores.length} criativo${r.vencedores.length === 1 ? "" : "s"} vencedor${r.vencedores.length === 1 ? "" : "es"} (${lidosVencedores} com leitura completa), com ${unidade} e custo`,
          `${r.piores.length} criativo${r.piores.length === 1 ? "" : "s"} que não entregou, para contraste`,
          "A tese por trás dos ganchos, os padrões a repetir e os erros a evitar",
          "Copies novas no formato cápsula, headline, sub, preço e CTA, sem inventar dados",
        ].map((t) => <li key={t} className="flex gap-2"><Check size={13} className="mt-0.5 shrink-0 text-violet-400" />{t}</li>)}
      </ul>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="flex flex-col gap-1 text-[11px]" style={{ color: "var(--muted-foreground)" }}>
          Empreendimento das copies novas (opcional)
          <input value={empreendimento} onChange={(e) => setEmpreendimento(e.target.value)} placeholder="Ex.: studios no Cabo Branco, entrega 2028, a partir de R$ 399 mil" className="h-9 rounded-xl border bg-[var(--input)] px-3 text-xs outline-none focus:border-[var(--accent-blue)]" style={{ borderColor: "var(--border)", color: "var(--text-title)" }} />
        </label>
        <div className="flex flex-col gap-1 text-[11px]" style={{ color: "var(--muted-foreground)" }}>
          Quantas copies
          <Segmented size="sm" aria-label="Quantidade de copies" value={quantidade} onChange={setQuantidade} options={[{ value: "6", label: "6" }, { value: "10", label: "10" }, { value: "15", label: "15" }]} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void copiar()} disabled={!r.vencedores.length} className="lc-btn inline-flex h-10 items-center gap-2 px-4 text-xs">
          {copiado ? <Check size={14} /> : <Copy size={14} />}{copiado ? "Copiado" : "Copiar prompt"}
        </button>
        <button type="button" onClick={() => setVer((v) => !v)} className="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-medium transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--text-title)" }}>
          <Eye size={14} />{ver ? "Esconder" : "Ver o prompt"}
        </button>
        <span className="self-center text-[11px] tabular-nums" style={{ color: "var(--muted-foreground)" }}>{prompt.length.toLocaleString("pt-BR")} caracteres</span>
      </div>
      {!r.vencedores.length && <Fonte>O prompt fica disponível quando houver pelo menos um criativo vencedor no período.</Fonte>}
      {r.vencedores.length > 0 && lidosVencedores < r.vencedores.length && (
        <p className="rounded-xl border px-3 py-2 text-xs leading-relaxed" style={{ borderColor: "color-mix(in srgb, #f59e0b 45%, transparent)", background: "color-mix(in srgb, #f59e0b 8%, transparent)", color: "var(--text-subtitle)" }}>
          {lidosVencedores === 0 ? "Nenhum vencedor foi lido ainda" : `${r.vencedores.length - lidosVencedores} dos ${r.vencedores.length} vencedores ainda sem leitura`}: o prompt sai sem o gancho e o texto da arte desses criativos. Rode a leitura antes de copiar.
        </p>
      )}
      <AnimatePresence>
        {ver && (
          <motion.pre initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl border p-3 text-[11px] leading-relaxed" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--background) 50%, transparent)", color: "var(--text-subtitle)" }}>
            {prompt}
          </motion.pre>
        )}
      </AnimatePresence>
    </Card>
  );
}
