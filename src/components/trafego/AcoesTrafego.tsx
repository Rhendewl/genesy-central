"use client";

// Tráfego — mexer na conta de anúncios sem sair da plataforma: a chave que pausa
// e ativa, e a edição de orçamento. Toda mudança passa por uma confirmação que
// mostra o antes e o depois, porque vale dinheiro e muitas contas são de clientes.

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Loader2, Pause, Pencil, Play, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { NOME_DO_NIVEL, ORCAMENTO_MAXIMO, acaoDeStatus, situacao, variacao, type NivelAcao, type TipoOrcamento } from "@/lib/trafego-acoes";

export interface AlvoDeAcao {
  nivel: NivelAcao;
  id: string;
  nome: string;
  /** Status guardado: o da Meta (ACTIVE, PAUSED…) ou o traduzido das campanhas (ativa, pausada…). */
  status: string | null | undefined;
  /** Orçamento próprio do item. Null quando ele é definido em outro nível. */
  orcamento: { valor: number; tipo: TipoOrcamento } | null;
}

const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v % 1 === 0 ? 0 : 2 }).format(v);
const ARTIGO: Record<NivelAcao, string> = { campanha: "a campanha", conjunto: "o conjunto", anuncio: "o anúncio" };

type Pedido = { tipo: "status"; alvo: AlvoDeAcao; acao: "pausar" | "ativar" } | { tipo: "orcamento"; alvo: AlvoDeAcao };

/** Guarda o pedido aberto, fala com a API e devolve o modal pronto para a tela. */
export function useAcoesTrafego(contaId: string, onFeito: () => void | Promise<void>) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const executar = useCallback(async (alvo: AlvoDeAcao, corpo: { acao: "pausar" | "ativar" | "orcamento"; valor?: number; tipo?: TipoOrcamento }, sucesso: string) => {
    setOcupado(alvo.id);
    try {
      const res = await fetch("/api/trafego/acoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platformAccountId: contaId, nivel: alvo.nivel, id: alvo.id, ...corpo }) });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Não foi possível concluir");
      toast.success(sucesso);
      setPedido(null);
      await onFeito();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(null);
    }
  }, [contaId, onFeito]);

  const pedirStatus = useCallback((alvo: AlvoDeAcao) => {
    const acao = acaoDeStatus(alvo.status);
    if (acao) setPedido({ tipo: "status", alvo, acao });
  }, []);
  const pedirOrcamento = useCallback((alvo: AlvoDeAcao) => { if (alvo.orcamento) setPedido({ tipo: "orcamento", alvo }); }, []);

  const modal = pedido ? (
    <ModalDeAcao
      pedido={pedido}
      ocupado={ocupado === pedido.alvo.id}
      onCancelar={() => { if (!ocupado) setPedido(null); }}
      onStatus={(acao) => void executar(pedido.alvo, { acao }, acao === "pausar" ? `Pausado na Meta: ${pedido.alvo.nome}` : `Ativado na Meta: ${pedido.alvo.nome}`)}
      onOrcamento={(valor, tipo) => void executar(pedido.alvo, { acao: "orcamento", valor, tipo }, `Orçamento atualizado na Meta: ${moeda(valor)}${tipo === "dia" ? " por dia" : " no total"}`)}
    />
  ) : null;

  return { pedirStatus, pedirOrcamento, modal, ocupado };
}

/** A chave de ligado e pausado. Some quando o item está encerrado. */
export function ChaveStatus({ alvo, onPedir, ocupado, comRotulo = false }: { alvo: AlvoDeAcao; onPedir: (alvo: AlvoDeAcao) => void; ocupado?: boolean; comRotulo?: boolean }) {
  const s = situacao(alvo.status);
  if (s === "encerrado") return comRotulo ? null : <span className="inline-block w-9" aria-hidden="true" />;
  const ligado = s === "ligado";
  const rotulo = `${ligado ? "Pausar" : "Ativar"} ${ARTIGO[alvo.nivel]} ${alvo.nome}`;
  // O visual vem do estilo global dos interruptores da plataforma: o botão é o
  // trilho e o filho direto é o botão interno. O rótulo fica fora dele.
  const pedir = (e: React.MouseEvent) => { e.stopPropagation(); if (!ocupado) onPedir(alvo); };
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-label={rotulo}
        title={ligado ? "Ligado na Meta. Clique para pausar." : "Pausado na Meta. Clique para ativar."}
        disabled={ocupado}
        onClick={pedir}
        className="relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60"
      >
        {/* Mesmas medidas da chave das automações do CRM. */}
        <span className="absolute left-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full transition-transform" style={{ transform: ligado ? "translateX(16px)" : "translateX(0)" }}>
          {ocupado && <Loader2 size={10} className="animate-spin text-slate-400" />}
        </span>
      </button>
      {comRotulo && <span aria-hidden="true" onClick={pedir} className="cursor-pointer select-none text-xs font-medium text-[var(--text-title)]">{ligado ? "Pausar" : "Ativar"}</span>}
    </span>
  );
}

/** Lápis ao lado do orçamento. Só aparece quando o item tem orçamento próprio e não está encerrado. */
export function BotaoOrcamento({ alvo, onPedir, comRotulo = false }: { alvo: AlvoDeAcao; onPedir: (alvo: AlvoDeAcao) => void; comRotulo?: boolean }) {
  if (!alvo.orcamento || situacao(alvo.status) === "encerrado") return null;
  return (
    <button
      type="button"
      aria-label={`Editar o orçamento d${ARTIGO[alvo.nivel]} ${alvo.nome}`}
      title="Editar orçamento"
      onClick={(e) => { e.stopPropagation(); onPedir(alvo); }}
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-lg text-[var(--icon)] transition-colors hover:bg-[#4a8fd4]/12 hover:text-[#4a8fd4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4a8fd4]", comRotulo ? "px-2.5 py-1.5 text-xs font-medium" : "h-7 w-7 justify-center")}
    >
      <Pencil size={comRotulo ? 13 : 12} />{comRotulo && "Editar orçamento"}
    </button>
  );
}

function ModalDeAcao({ pedido, ocupado, onCancelar, onStatus, onOrcamento }: {
  pedido: Pedido; ocupado: boolean; onCancelar: () => void;
  onStatus: (acao: "pausar" | "ativar") => void;
  onOrcamento: (valor: number, tipo: TipoOrcamento) => void;
}) {
  const { alvo } = pedido;
  const atual = alvo.orcamento;
  const [texto, setTexto] = useState(() => (atual ? String(atual.valor).replace(".", ",") : ""));
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape") onCancelar(); };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onCancelar]);

  const novo = Number(texto.replace(/\./g, "").replace(",", "."));
  const valido = Number.isFinite(novo) && novo > 0 && novo <= ORCAMENTO_MAXIMO;
  const mudou = valido && atual != null && Math.abs(novo - atual.valor) >= 0.005;
  const delta = atual && valido ? variacao(atual.valor, novo) : null;
  const pausar = pedido.tipo === "status" && pedido.acao === "pausar";
  const cor = pedido.tipo === "orcamento" ? "#4a8fd4" : pausar ? "#d9a13b" : "#3fbf7f";
  const Icone = pedido.tipo === "orcamento" ? Pencil : pausar ? Pause : Play;
  const titulo = pedido.tipo === "orcamento" ? "Editar orçamento" : `${pausar ? "Pausar" : "Ativar"} ${ARTIGO[alvo.nivel]}?`;

  return (
    <div className="lc-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) onCancelar(); }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="lc-modal-panel w-full max-w-sm overflow-hidden rounded-2xl text-[var(--text-title)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div className="flex min-w-0 gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${cor} 14%, transparent)`, color: cor, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${cor} 30%, transparent)` }}><Icone size={16} /></span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">{titulo}</h2>
              <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-[var(--muted-foreground)]" title={alvo.nome}><span className="capitalize">{NOME_DO_NIVEL[alvo.nivel]}</span>: {alvo.nome}</p>
            </div>
          </div>
          <button type="button" onClick={onCancelar} disabled={ocupado} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:opacity-40"><X size={15} /></button>
        </div>

        {pedido.tipo === "status" ? (
          <p className="px-5 py-4 text-[13px] leading-6 text-[var(--muted-foreground)]">
            {pausar
              ? alvo.nivel === "anuncio" ? "O anúncio para de aparecer agora. Os outros anúncios do conjunto continuam rodando." : alvo.nivel === "conjunto" ? "O conjunto e todos os anúncios dele param de veicular e de gastar agora." : "A campanha inteira, com todos os conjuntos e anúncios, para de veicular e de gastar agora."
              : `${alvo.nivel === "anuncio" ? "O anúncio volta" : alvo.nivel === "conjunto" ? "O conjunto volta" : "A campanha volta"} a veicular e a gastar${atual ? `: ${moeda(atual.valor)}${atual.tipo === "dia" ? " por dia" : " no total"}` : " o orçamento configurado"}. Se algo acima estiver pausado, só roda quando aquilo também for ativado.`}
            <span className="mt-2 block text-xs">A mudança vale na Meta na hora e fica registrada.</span>
          </p>
        ) : atual && (
          <div className="space-y-3 px-5 py-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Novo orçamento {atual.tipo === "dia" ? "por dia" : "total"}</span>
              <span className="flex items-center gap-2 rounded-xl px-3" style={{ boxShadow: "inset 0 0 0 1px var(--border)", background: "var(--hover)" }}>
                <span className="text-sm text-[var(--muted-foreground)]">R$</span>
                <input autoFocus inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ""))} onKeyDown={(e) => { if (e.key === "Enter" && mudou && !ocupado) onOrcamento(novo, atual.tipo); }} aria-label="Novo orçamento em reais" className="h-11 w-full bg-transparent text-base font-semibold tabular-nums outline-none" />
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-[var(--muted-foreground)]">{moeda(atual.valor)}</span>
              <ArrowRight size={13} className="text-[var(--muted-foreground)]" />
              <span className="font-semibold">{valido ? moeda(novo) : "—"}</span>
              {mudou && delta != null && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${delta > 0 ? "#3fbf7f" : "#d9a13b"} 16%, transparent)`, color: delta > 0 ? "#3fbf7f" : "#d9a13b" }}>{delta > 0 ? "+" : ""}{delta}%</span>}
            </div>
            {!valido && texto !== "" && <p className="text-xs" style={{ color: "#e0584f" }}>{novo > ORCAMENTO_MAXIMO ? `Acima de ${moeda(ORCAMENTO_MAXIMO)}: confira se não sobrou um zero.` : "Informe um valor maior que zero."}</p>}
            {mudou && delta != null && Math.abs(delta) > 20 && <p className="text-xs leading-5 text-[var(--muted-foreground)]">Mudança acima de 20%: a Meta costuma colocar o conjunto de volta na fase de aprendizado, e o custo pode oscilar por alguns dias.</p>}
            {mudou && delta != null && delta >= 100 && <p className="text-xs font-medium leading-5" style={{ color: "#d9a13b" }}>Você está pelo menos dobrando o orçamento. Confira o valor antes de confirmar.</p>}
            <p className="text-xs text-[var(--muted-foreground)]">{atual.tipo === "dia" ? "Vale a partir de agora, todos os dias." : "É o total da campanha inteira, não por dia."} A mudança fica registrada.</p>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <button type="button" onClick={onCancelar} disabled={ocupado} className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:bg-[var(--hover)] disabled:opacity-40">Cancelar</button>
          <button
            type="button"
            disabled={ocupado || (pedido.tipo === "orcamento" && !mudou)}
            onClick={() => (pedido.tipo === "status" ? onStatus(pedido.acao) : atual && mudou ? onOrcamento(novo, atual.tipo) : undefined)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-40"
            style={{ background: cor }}
          >
            {ocupado ? <Loader2 size={13} className="animate-spin" /> : <Icone size={13} />}
            {pedido.tipo === "orcamento" ? "Salvar na Meta" : pausar ? "Pausar agora" : "Ativar agora"}
          </button>
        </div>
      </div>
    </div>
  );
}
