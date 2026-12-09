"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { alinhamento, DADOS_VAZIOS, DIAG_VAZIO, fmtNum, lerNumeroBR } from "@/lib/apresentacoes/calc";
import {
  comoFala,
  resumirColeta,
  sugerirMapa,
  type AcCliente,
  type AcColeta,
  type AcMapa,
  type AcPergunta,
} from "@/lib/apresentacoes/analise-comercial";
import type { ApDados, ApDiag, ApModelo } from "@/lib/apresentacoes/types";
import { apApi, enviarImagem } from "./api";

const input = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";
const MANUAL = "manual";

type Numeros = Pick<ApDiag, "alCorretores" | "alQualidade" | "alR5" | "alR30" | "alR2h" | "alRmais" | "alMsg" | "alLig">;

const CAMPOS: { k: keyof Numeros; rotulo: string; grupo: string }[] = [
  { k: "alCorretores", rotulo: "Responderam", grupo: "Time" },
  { k: "alQualidade", rotulo: "Nota dos leads (0 a 10)", grupo: "Time" },
  { k: "alR5", rotulo: "Até 5 min", grupo: "Tempo até o primeiro contato" },
  { k: "alR30", rotulo: "Até 30 min", grupo: "Tempo até o primeiro contato" },
  { k: "alR2h", rotulo: "Até 2 horas", grupo: "Tempo até o primeiro contato" },
  { k: "alRmais", rotulo: "Mais de 2 horas", grupo: "Tempo até o primeiro contato" },
  { k: "alMsg", rotulo: "Por mensagem", grupo: "Primeiro contato" },
  { k: "alLig", rotulo: "Por ligação", grupo: "Primeiro contato" },
];

const TIPO_CLIENTE: Record<string, string> = { imobiliaria: "Imobiliária", construtora: "Construtora", corretor: "Corretor" };

function dataCurta(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export interface AlinhamentoSalvar {
  dados: ApDados;
  diag: ApDiag;
  /** Falas escolhidas (ald.f1 a ald.f3). Vazio = mantém as do slide. */
  textos: Record<string, string>;
}

/**
 * Criação e dados do alinhamento comercial: escolhe o cliente e a coleta da
 * Análise Comercial, mostra os números lidos das respostas (editáveis) e as
 * falas para o slide "O que o time respondeu".
 */
export function AlinhamentoModal({
  open,
  modo,
  modelos,
  dados,
  diag,
  onClose,
  onSalvar,
}: {
  open: boolean;
  modo: "novo" | "editar";
  /** Modelos de alinhamento (só na criação). */
  modelos?: ApModelo[];
  dados?: ApDados;
  diag?: ApDiag;
  onClose: () => void;
  onSalvar: (r: AlinhamentoSalvar) => Promise<void>;
}) {
  const [d, setD] = useState<ApDados>(DADOS_VAZIOS);
  const [num, setNum] = useState<Numeros>(DIAG_VAZIO);
  const [clientes, setClientes] = useState<AcCliente[] | null>(null);
  const [clienteSel, setClienteSel] = useState<string>(MANUAL);
  const [coletas, setColetas] = useState<AcColeta[] | null>(null);
  const [coletaId, setColetaId] = useState<string>("");
  const [mapaManual, setMapaManual] = useState<{ coleta: string; mapa: AcMapa } | null>(null);
  const [falas, setFalas] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [enviandoLogo, setEnviandoLogo] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const aplicado = useRef<string>("");

  // Abrir: dados atuais (ou vazios) e lista de clientes com Análise Comercial.
  useEffect(() => {
    if (!open) return;
    const base = dados ?? { ...DADOS_VAZIOS, modeloId: modelos?.[0]?.id ?? null };
    setD(base);
    setNum(diag ? { ...diag } : { ...DIAG_VAZIO });
    setFalas([]);
    setColetas(null);
    setColetaId(base.coletaId ?? "");
    aplicado.current = modo === "editar" ? `${base.coletaId ?? ""}` : "";
    setClienteSel(base.clienteId ?? MANUAL);
    setClientes(null);
    apApi<{ clientes: AcCliente[] }>("/analise-comercial")
      .then((r) => {
        setClientes(r.clientes);
        // Novo: já começa pelo cliente com a coleta mais recente.
        if (!dados && r.clientes[0]) setClienteSel(r.clientes[0].id);
      })
      .catch((e) => {
        setClientes([]);
        toast.error(e instanceof Error ? e.message : "Não foi possível carregar a Análise Comercial");
      });
  }, [open, dados, diag, modelos, modo]);

  // Cliente escolhido: coletas com perguntas e respostas.
  useEffect(() => {
    if (!open || clienteSel === MANUAL) {
      setColetas(null);
      return;
    }
    let vivo = true;
    setCarregando(true);
    apApi<{ cliente: { id: string; nome: string; tipo: string }; coletas: AcColeta[] }>(`/analise-comercial?client_id=${clienteSel}`)
      .then((r) => {
        if (!vivo) return;
        setColetas(r.coletas);
        setD((atual) => ({
          ...atual,
          clienteId: r.cliente.id,
          cliente: atual.clienteId === r.cliente.id && atual.cliente ? atual.cliente : r.cliente.nome,
          tipo: TIPO_CLIENTE[r.cliente.tipo] ?? atual.tipo,
        }));
        setColetaId((atual) => (r.coletas.some((c) => c.id === atual) ? atual : (r.coletas.find((c) => c.respostas.length)?.id ?? r.coletas[0]?.id ?? "")));
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Não foi possível carregar as coletas"))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [open, clienteSel]);

  const coleta = coletas?.find((c) => c.id === coletaId) ?? null;

  // Perguntas de cada número: sugeridas pela coleta, ou as trocadas na tela.
  const mapa = useMemo<AcMapa>(
    () => (coleta ? (mapaManual?.coleta === coleta.id ? mapaManual.mapa : sugerirMapa(coleta.perguntas)) : { qualidade: null, tempo: null, contato: null }),
    [coleta, mapaManual],
  );
  const setMapa = (f: (m: AcMapa) => AcMapa) => coleta && setMapaManual({ coleta: coleta.id, mapa: f(mapa) });

  const resumo = useMemo(() => (coleta ? resumirColeta(coleta.perguntas, coleta.respostas, mapa) : null), [coleta, mapa]);

  // Números lidos da coleta (na edição, só quando a coleta ou as perguntas mudam).
  useEffect(() => {
    if (!resumo || !coleta) return;
    const chave = `${coleta.id}|${mapa.qualidade}|${mapa.tempo}|${mapa.contato}`;
    if (aplicado.current === coleta.id) {
      // Edição reaberta na mesma coleta: mantém os números já ajustados.
      aplicado.current = chave;
      return;
    }
    if (aplicado.current === chave) return;
    aplicado.current = chave;
    setNum({ ...resumo.diag });
  }, [resumo, coleta, mapa]);

  if (!open) return null;

  const al = alinhamento({ ...DIAG_VAZIO, ...num });
  const setCampo = (k: keyof Numeros, texto: string) => {
    const v = lerNumeroBR(texto);
    setNum((atual) => ({ ...atual, [k]: v === null ? null : k === "alQualidade" ? Math.min(10, Math.max(0, v)) : Math.max(0, Math.round(v)) }));
  };
  const alternarFala = (t: string) =>
    setFalas((atual) => (atual.includes(t) ? atual.filter((x) => x !== t) : atual.length >= 3 ? (toast.info("Escolha até 3 falas."), atual) : [...atual, t]));

  async function enviarLogo(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Envie uma imagem (PNG, SVG, JPG ou WebP).");
    setEnviandoLogo(true);
    try {
      const url = await enviarImagem(file, file.name);
      setD((atual) => ({ ...atual, logo: url }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o logo");
    } finally {
      setEnviandoLogo(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!d.cliente.trim()) return toast.error("Informe o nome do cliente.");
    setSalvando(true);
    try {
      const textos: Record<string, string> = {};
      falas.forEach((t, i) => (textos[`ald.f${i + 1}`] = comoFala(t)));
      await onSalvar({
        dados: { ...d, cliente: d.cliente.trim(), clienteId: clienteSel === MANUAL ? null : clienteSel, coletaId: clienteSel === MANUAL ? null : coletaId || null, social: false },
        diag: { ...(diag ?? DIAG_VAZIO), ...num },
        textos,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  const perguntasPor = (filtro: (p: AcPergunta) => boolean) => coleta?.perguntas.filter(filtro) ?? [];
  const seletor = (k: keyof AcMapa, rotulo: string, lista: AcPergunta[]) => (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-[var(--muted-foreground)]">{rotulo}</span>
      <select className={input} value={mapa[k] ?? ""} onChange={(e) => setMapa((m) => ({ ...m, [k]: e.target.value || null }))}>
        <option value="">Não usar (preencher à mão)</option>
        {lista.map((p) => (
          <option key={p.id} value={p.id}>
            {p.titulo}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div
      data-ap-modal
      className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={salvar} className="lc-modal-panel flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{modo === "novo" ? "Novo alinhamento comercial" : "Dados do alinhamento comercial"}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              Os números vêm das respostas da Análise Comercial do cliente. Confira e ajuste antes de apresentar.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Cliente e coleta */}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Cliente na Análise Comercial</span>
              <select className={input} value={clienteSel} onChange={(e) => setClienteSel(e.target.value)} disabled={!clientes}>
                {!clientes && <option value={clienteSel}>Carregando…</option>}
                {clientes?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} · {c.respostas} {c.respostas === 1 ? "resposta" : "respostas"}
                    {c.ultima ? ` · ${dataCurta(c.ultima)}` : ""}
                  </option>
                ))}
                <option value={MANUAL}>Outro cliente (preencher à mão)</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Nome na apresentação</span>
              <input className={input} value={d.cliente} onChange={(e) => setD({ ...d, cliente: e.target.value })} placeholder="Ex.: Vivem Imobiliária" required />
            </label>
            {clienteSel !== MANUAL && (
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs font-semibold">Coleta</span>
                <select className={input} value={coletaId} onChange={(e) => setColetaId(e.target.value)} disabled={carregando || !coletas?.length}>
                  {carregando && <option>Carregando coletas…</option>}
                  {!carregando && !coletas?.length && <option value="">Nenhuma coleta deste cliente</option>}
                  {!carregando &&
                    coletas?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} · {dataCurta(c.inicio)} a {dataCurta(c.fim)} · {c.respostas.length} {c.respostas.length === 1 ? "resposta" : "respostas"}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Decisor na reunião</span>
              <input className={input} value={d.decisor} onChange={(e) => setD({ ...d, decisor: e.target.value })} placeholder="Ex.: Ana, gerente comercial" />
            </label>
            {modo === "novo" && modelos && modelos.length > 1 && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold">Modelo</span>
                <select className={input} value={d.modeloId ?? ""} onChange={(e) => setD({ ...d, modeloId: e.target.value })}>
                  {modelos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs font-semibold">Logo do cliente (opcional)</span>
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {d.logo && <img src={d.logo} alt="" className="h-10 max-w-[120px] rounded-lg bg-[var(--hover)] object-contain p-1" />}
                  <Button type="button" variant="outline" size="sm" icon={enviandoLogo ? <Loader2 className="animate-spin" /> : <ImagePlus />} onClick={() => fileRef.current?.click()}>
                    {d.logo ? "Trocar" : "Enviar logo"}
                  </Button>
                  {d.logo && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setD({ ...d, logo: null })}>
                      Remover
                    </Button>
                  )}
                </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void enviarLogo(e.target.files?.[0])} />
          </div>

          {/* Perguntas usadas */}
          {coleta && (
            <div className="rounded-2xl border border-[var(--border)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">Perguntas usadas</h3>
              <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">
                Reconhecidas pelo texto e pelas opções. Cada corretor conta uma vez (a resposta mais recente dele).
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {seletor("tempo", "Tempo até o primeiro contato", perguntasPor((p) => p.opcoes.length > 0))}
                {seletor("contato", "Mensagem ou ligação", perguntasPor((p) => p.opcoes.length > 0))}
                {seletor("qualidade", "Nota da qualidade dos leads", perguntasPor((p) => ["rating", "nps_scale", "number"].includes(p.tipo)))}
              </div>
            </div>
          )}

          {/* Números */}
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">Números do diagnóstico</h3>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                {al.tempo ? `${al.tempo.r5}% em até 5 min` : "Sem tempo de resposta"} · {al.contato ? `${al.contato.msg}% começa por mensagem` : "sem mensagem × ligação"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {CAMPOS.map((c, i) => (
                <label key={c.k} className="block">
                  {(i === 0 || CAMPOS[i - 1].grupo !== c.grupo) && <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-foreground)]">{c.grupo}</span>}
                  {i > 0 && CAMPOS[i - 1].grupo === c.grupo && <span className="mb-1 block text-[10px]">&nbsp;</span>}
                  <span className="mb-1 block text-xs font-semibold">{c.rotulo}</span>
                  <input
                    className={input}
                    inputMode={c.k === "alQualidade" ? "decimal" : "numeric"}
                    value={num[c.k] === null ? "" : fmtNum(num[c.k] as number, c.k === "alQualidade" ? 1 : 0)}
                    onChange={(e) => setCampo(c.k, e.target.value)}
                    placeholder="—"
                  />
                </label>
              ))}
            </div>
            {coleta && !coleta.respostas.length && <p className="mt-2 text-xs text-[var(--muted-foreground)]">Esta coleta ainda não tem respostas.</p>}
          </div>

          {/* Falas */}
          {resumo && resumo.falas.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">Falas para o slide “O que o time respondeu”</h3>
              <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                Escolha até 3 ({falas.length} de 3). {modo === "editar" ? "Sem escolha, as falas do slide continuam como estão." : "Sem escolha, ficam as falas de exemplo."}
              </p>
              <div className="mt-3 space-y-4">
                {resumo.falas.map((g) => (
                  <div key={g.pergunta}>
                    <p className="mb-1.5 text-xs font-semibold">{g.pergunta}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.textos.map((t) => {
                        const on = falas.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => alternarFala(t)}
                            className={`flex max-w-full items-start gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs leading-4 transition ${
                              on ? "border-[#22d07d] bg-[rgba(34,208,125,.1)] text-[var(--text-title)]" : "border-[var(--border)] text-[var(--muted-foreground)] hover:border-white/30"
                            }`}
                          >
                            {on && <Check size={13} className="mt-px shrink-0 text-[#22d07d]" />}
                            <span>{t}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvando || enviandoLogo}>
            {modo === "novo" ? "Criar e apresentar" : "Salvar"}
          </Button>
        </div>
      </form>
    </div>
  );
}
