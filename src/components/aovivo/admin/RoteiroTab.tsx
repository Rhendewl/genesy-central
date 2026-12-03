"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Copy, CornerDownLeft, Link2, Pencil, Pin, PinOff, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { formatarTempo, lerTempo } from "@/lib/aovivo/agenda";
import type { AoVivoEvento, AoVivoRoteiroItem, RoteiroTipo } from "@/lib/aovivo/types";
import { aoVivoApi, type MembroEquipe, type MembroExtra } from "./api";
import { Avatar, Bloco, PreviaVideo, Segmentos } from "./ui";

interface Props {
  evento: AoVivoEvento;
  roteiro: AoVivoRoteiroItem[];
  equipe: MembroEquipe[];
  equipeExtra: MembroExtra[];
  onMudou: () => Promise<void> | void;
}

type Selo = "" | "Equipe" | "Apresentador";

const PREFIXO_EXTRA = "extra:";

export function RoteiroTab({ evento, roteiro, equipe, equipeExtra, onMudou }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const textoRef = useRef<HTMLTextAreaElement>(null);
  const buscaPorCodigo = useRef(false);
  const [tempo, setTempo] = useState(0);
  const [seguir, setSeguir] = useState(true);
  const [tempoTexto, setTempoTexto] = useState("00:00");
  const [modo, setModo] = useState<RoteiroTipo>("mensagem");
  const [autor, setAutor] = useState<string>("apresentador");
  const [selo, setSelo] = useState<Selo>("");
  const [texto, setTexto] = useState("");
  const [botaoTexto, setBotaoTexto] = useState("Quero garantir minha vaga");
  const [botaoUrl, setBotaoUrl] = useState("");
  const [editando, setEditando] = useState<AoVivoRoteiroItem | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [extras, setExtras] = useState<MembroExtra[]>(equipeExtra);
  const [novoNome, setNovoNome] = useState<string | null>(null);
  const [addNome, setAddNome] = useState(false);

  useEffect(() => setExtras(equipeExtra), [equipeExtra]);

  const duracao = Math.max(1, evento.video_duracao_seg);
  const nomeApresentador = evento.apresentador_nome || "Apresentador";
  const remetentes = useMemo(
    () => [
      { id: "apresentador", nome: nomeApresentador, avatar: null as string | null, extra: false },
      ...equipe.map((m) => ({ ...m, extra: false })),
      ...extras.map((m) => ({ id: PREFIXO_EXTRA + m.id, nome: m.nome, avatar: null as string | null, extra: true })),
    ],
    [equipe, extras, nomeApresentador],
  );
  const segundoAlvo = seguir ? Math.floor(tempo) : lerTempo(tempoTexto);
  const ultimoPassado = roteiro.reduce((acc, r, i) => (r.segundo <= tempo ? i : acc), -1);

  // Rola a lista junto com o vídeo.
  useEffect(() => {
    if (ultimoPassado < 0) return;
    const el = listaRef.current?.querySelector<HTMLElement>(`[data-idx="${ultimoPassado}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [ultimoPassado]);

  function irPara(seg: number) {
    const v = videoRef.current;
    buscaPorCodigo.current = true;
    window.setTimeout(() => (buscaPorCodigo.current = false), 600);
    if (v) v.currentTime = seg;
    setTempo(seg);
  }

  /** Arrastou a barra do vídeo: o minuto da ação passa a seguir o vídeo de novo. */
  function aoBuscar(seg: number) {
    if (buscaPorCodigo.current) return;
    setTempo(seg);
    setSeguir(true);
  }

  function limpar() {
    setEditando(null);
    setTexto("");
    setSeguir(true);
  }

  function editar(item: AoVivoRoteiroItem, duplicar = false) {
    setEditando(duplicar ? null : item);
    setModo(item.tipo);
    setAutor(
      item.autor_tipo === "membro" && item.autor_profile_id
        ? item.autor_profile_id
        : item.autor_tipo === "extra" && item.autor_extra_id
          ? PREFIXO_EXTRA + item.autor_extra_id
          : "apresentador",
    );
    setSelo(item.selo === "Equipe" || item.selo === "Apresentador" ? item.selo : "");
    setTexto(item.texto);
    setBotaoTexto(item.botao_texto ?? "Quero garantir minha vaga");
    setBotaoUrl(item.botao_url ?? "");
    setSeguir(false);
    setTempoTexto(formatarTempo(item.segundo));
    irPara(item.segundo);
    window.setTimeout(() => textoRef.current?.focus(), 50);
  }

  async function salvar() {
    if (segundoAlvo === null) {
      toast.error("Minuto inválido. Use 5:14 ou 1:02:03.");
      return;
    }
    if (modo !== "desafixar" && !texto.trim()) {
      textoRef.current?.focus();
      return;
    }
    setSalvando(true);
    try {
      const corpo = {
        segundo: segundoAlvo,
        tipo: modo,
        autor_tipo: autor === "apresentador" ? "apresentador" : autor.startsWith(PREFIXO_EXTRA) ? "extra" : "membro",
        autor_profile_id: autor === "apresentador" || autor.startsWith(PREFIXO_EXTRA) ? null : autor,
        autor_extra_id: autor.startsWith(PREFIXO_EXTRA) ? autor.slice(PREFIXO_EXTRA.length) : null,
        selo: selo || null,
        texto,
        botao_texto: botaoTexto,
        botao_url: botaoUrl,
      };
      if (editando) await aoVivoApi(`/${evento.id}/roteiro/${editando.id}`, "PATCH", corpo);
      else await aoVivoApi(`/${evento.id}/roteiro`, "POST", corpo);
      toast.success(editando ? "Alterado" : `Adicionado em ${formatarTempo(segundoAlvo)}`);
      limpar();
      await onMudou();
      textoRef.current?.focus();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function adicionarNome() {
    const nome = (novoNome ?? "").replace(/\s+/g, " ").trim();
    if (!nome) {
      setNovoNome(null);
      return;
    }
    setAddNome(true);
    try {
      const { membro } = await aoVivoApi<{ membro: MembroExtra }>("/equipe-extra", "POST", { nome });
      setExtras((atual) => (atual.some((m) => m.id === membro.id) ? atual : [...atual, membro].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))));
      setAutor(PREFIXO_EXTRA + membro.id);
      setNovoNome(null);
      window.setTimeout(() => textoRef.current?.focus(), 30);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível adicionar");
    } finally {
      setAddNome(false);
    }
  }

  async function removerNome(m: MembroExtra) {
    try {
      await aoVivoApi(`/equipe-extra/${m.id}`, "DELETE");
      setExtras((atual) => atual.filter((x) => x.id !== m.id));
      if (autor === PREFIXO_EXTRA + m.id) setAutor("apresentador");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover");
    }
  }

  async function excluir(item: AoVivoRoteiroItem) {
    try {
      await aoVivoApi(`/${evento.id}/roteiro/${item.id}`, "DELETE");
      if (editando?.id === item.id) limpar();
      await onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
      {/* Vídeo, linha do tempo e caixa de escrever */}
      <div className="space-y-4">
        <Bloco>
          <PreviaVideo url={evento.video_url} videoRef={videoRef} onTempo={setTempo} onBusca={aoBuscar} />
          <LinhaDoTempo
            duracao={duracao}
            tempo={tempo}
            roteiro={roteiro}
            selecionado={editando?.id ?? null}
            onIr={(s) => {
              irPara(s);
              setSeguir(true);
            }}
            onEscolher={(r) => editar(r)}
          />
        </Bloco>

        <Bloco>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmentos
                valor={modo}
                opcoes={[
                  { valor: "mensagem", rotulo: "Mensagem no chat" },
                  { valor: "fixar", rotulo: "Fixar oferta" },
                  { valor: "desafixar", rotulo: "Desafixar" },
                ]}
                onChange={setModo}
              />
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[var(--muted-foreground)]">em</span>
                <input
                  aria-label="Minuto do vídeo"
                  className="lc-form-control h-8 w-[84px] rounded-lg px-2 text-center text-sm font-semibold tabular-nums"
                  value={seguir ? formatarTempo(tempo) : tempoTexto}
                  onFocus={() => {
                    if (seguir) {
                      setTempoTexto(formatarTempo(tempo));
                      setSeguir(false);
                    }
                  }}
                  onChange={(e) => setTempoTexto(e.target.value)}
                />
                {!seguir && (
                  <button type="button" onClick={() => setSeguir(true)} title="Voltar a seguir o vídeo" aria-label="Seguir o tempo do vídeo" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
                    <RotateCcw size={14} />
                  </button>
                )}
              </div>
            </div>

            {modo !== "desafixar" && (
              <div className="space-y-3">
                <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
                  {remetentes.map((r) => {
                    const ativo = autor === r.id;
                    const extra = r.extra ? extras.find((m) => PREFIXO_EXTRA + m.id === r.id) : undefined;
                    return (
                      <div
                        key={r.id}
                        className="group flex shrink-0 items-center rounded-full border text-xs transition"
                        style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", background: ativo ? "var(--hover)" : "transparent", color: ativo ? "var(--text-title)" : "var(--muted-foreground)" }}
                      >
                        <button type="button" onClick={() => setAutor(r.id)} className={`flex items-center gap-2 py-1 pl-1 ${extra ? "pr-1.5" : "pr-3"}`}>
                          <Avatar nome={r.nome} foto={r.avatar} tamanho={22} />
                          {r.nome}
                        </button>
                        {extra && (
                          <button
                            type="button"
                            onClick={() => void removerNome(extra)}
                            aria-label={`Remover ${extra.nome}`}
                            title="Remover nome"
                            className="mr-1 rounded-full p-0.5 opacity-40 transition hover:bg-[var(--border)] hover:opacity-100 group-hover:opacity-80"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {novoNome === null ? (
                    <button
                      type="button"
                      onClick={() => setNovoNome("")}
                      className="flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-[var(--border)] px-3 py-1 text-xs text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)]"
                    >
                      <Plus size={13} /> Membro da equipe
                    </button>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void adicionarNome();
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-full border border-[var(--text-title)] py-0.5 pl-3 pr-0.5"
                    >
                      <input
                        autoFocus
                        aria-label="Nome do membro da equipe"
                        value={novoNome}
                        maxLength={60}
                        disabled={addNome}
                        onChange={(e) => setNovoNome(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && setNovoNome(null)}
                        onBlur={() => !addNome && !novoNome.trim() && setNovoNome(null)}
                        placeholder="Nome de quem da equipe"
                        className="w-40 bg-transparent text-xs text-[var(--text-title)] outline-none placeholder:text-[var(--muted-foreground)]"
                      />
                      <button type="submit" disabled={addNome} className="rounded-full bg-[var(--text-title)] px-2.5 py-1 text-[11px] font-semibold text-[var(--background,#000)] disabled:opacity-50">
                        Adicionar
                      </button>
                    </form>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                  Selo
                  <Segmentos
                    valor={selo}
                    opcoes={[
                      { valor: "", rotulo: "Nenhum" },
                      { valor: "Equipe", rotulo: "Equipe" },
                      { valor: "Apresentador", rotulo: "Apresentador" },
                    ]}
                    onChange={setSelo}
                  />
                </div>
              </div>
            )}

            {modo === "desafixar" ? (
              <p className="rounded-xl bg-[var(--hover)] px-3 py-3 text-sm text-[var(--muted-foreground)]">Tira a oferta do topo do chat neste minuto.</p>
            ) : (
              <div className="rounded-2xl border border-[var(--border)] p-2 focus-within:border-[var(--text-title)]">
                <textarea
                  ref={textoRef}
                  aria-label={modo === "fixar" ? "Texto fixado" : "Mensagem"}
                  rows={2}
                  maxLength={500}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && modo === "mensagem") {
                      e.preventDefault();
                      void salvar();
                    }
                  }}
                  placeholder={modo === "fixar" ? "Ex.: Condição especial só para esta sessão" : "Escreva e aperte Enter para colocar neste minuto"}
                  className="w-full resize-none bg-transparent px-2 py-1.5 text-sm text-[var(--text-title)] outline-none placeholder:text-[var(--muted-foreground)]"
                />
                {modo === "fixar" && (
                  <div className="grid gap-2 border-t border-[var(--border)] px-1 pt-2 sm:grid-cols-[1fr_1.4fr]">
                    <input aria-label="Texto do botão" className="lc-form-control h-9 rounded-lg px-2.5 text-sm" value={botaoTexto} onChange={(e) => setBotaoTexto(e.target.value)} placeholder="Texto do botão" />
                    <div className="relative">
                      <Link2 size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
                      <input aria-label="Link do checkout" className="lc-form-control h-9 w-full rounded-lg pl-8 pr-2.5 text-sm" value={botaoUrl} onChange={(e) => setBotaoUrl(e.target.value.trim())} placeholder="https://checkout…" />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--muted-foreground)]">{modo === "mensagem" ? "Shift + Enter quebra a linha" : ""}</span>
              <div className="flex items-center gap-2">
                {editando && (
                  <>
                    <button type="button" onClick={() => void excluir(editando)} className="rounded-lg p-2 text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-red-400" aria-label="Excluir ação">
                      <Trash2 size={15} />
                    </button>
                    <button type="button" onClick={limpar} className="lc-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs">
                      <X size={13} /> Cancelar
                    </button>
                  </>
                )}
                <button type="button" onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-title)] px-4 py-2 text-xs font-semibold text-[var(--background,#000)] transition hover:opacity-90 disabled:opacity-50">
                  <CornerDownLeft size={13} />
                  {editando ? "Salvar alteração" : `Colocar em ${segundoAlvo === null ? "--:--" : formatarTempo(segundoAlvo)}`}
                </button>
              </div>
            </div>
          </div>
        </Bloco>
      </div>

      {/* Prévia do chat */}
      <Bloco titulo="Como aparece no chat" descricao="Dê play no vídeo: as mensagens acendem no minuto em que entram. Clique numa para editar.">
        <div ref={listaRef} className="-mr-2 max-h-[640px] space-y-1 overflow-y-auto pr-2">
          {roteiro.length === 0 && <p className="py-10 text-center text-xs text-[var(--muted-foreground)]">Nada no roteiro ainda. Pause o vídeo onde quiser e escreva ao lado.</p>}
          <AnimatePresence initial={false}>
            {roteiro.map((r, i) => {
              const passou = r.segundo <= tempo;
              const ativo = editando?.id === r.id;
              return (
                <motion.div
                  key={r.id}
                  data-idx={i}
                  layout
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: passou || ativo ? 1 : 0.42, x: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="group relative flex gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-[var(--hover)]"
                  style={ativo ? { background: "var(--hover)", boxShadow: "inset 0 0 0 1px var(--text-title)" } : undefined}
                >
                  <button type="button" onClick={() => irPara(r.segundo)} className="h-fit shrink-0 rounded-md bg-[var(--hover)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-title)] hover:bg-[var(--border)]" title="Ir para este minuto">
                    {formatarTempo(r.segundo)}
                  </button>
                  <button type="button" onClick={() => editar(r)} className="min-w-0 flex-1 text-left">
                    {r.tipo === "desafixar" ? (
                      <span className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                        <PinOff size={13} /> Oferta sai do topo do chat
                      </span>
                    ) : r.tipo === "fixar" ? (
                      <span className="block rounded-xl border border-orange-400/40 bg-orange-400/5 p-2.5">
                        <span className="flex items-center gap-1.5 text-[11px] text-orange-300">
                          <Pin size={12} /> Fixado por {r.autor_nome}
                        </span>
                        <span className="mt-1 block text-sm text-[var(--text-title)]">{r.texto}</span>
                        {r.botao_url && <span className="mt-2 inline-block rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white">{r.botao_texto || "Saiba mais"}</span>}
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <Avatar nome={r.autor_nome} tamanho={24} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-xs">
                            <b className="text-[var(--text-title)]">{r.autor_nome}</b>
                            {r.selo && <span className="rounded bg-blue-600 px-1 text-[9px] font-bold uppercase text-white">{r.selo}</span>}
                          </span>
                          <span className="block whitespace-pre-line break-words text-sm text-[var(--text-title)]">{r.texto}</span>
                        </span>
                      </span>
                    )}
                  </button>
                  <div className="absolute right-1.5 top-1.5 hidden gap-0.5 rounded-lg bg-[var(--background)] p-0.5 shadow group-hover:flex">
                    <button type="button" onClick={() => editar(r)} aria-label="Editar" className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
                      <Pencil size={13} />
                    </button>
                    <button type="button" onClick={() => editar(r, true)} aria-label="Duplicar" className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
                      <Copy size={13} />
                    </button>
                    <button type="button" onClick={() => void excluir(r)} aria-label="Excluir" className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-red-400">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </Bloco>
    </div>
  );
}

function LinhaDoTempo({
  duracao,
  tempo,
  roteiro,
  selecionado,
  onIr,
  onEscolher,
}: {
  duracao: number;
  tempo: number;
  roteiro: AoVivoRoteiroItem[];
  selecionado: string | null;
  onIr: (s: number) => void;
  onEscolher: (r: AoVivoRoteiroItem) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const pos = (s: number) => `${Math.min(100, Math.max(0, (s / duracao) * 100))}%`;
  const segDoMouse = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return 0;
    return Math.round(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duracao);
  };
  return (
    <div className="mt-4 select-none">
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Linha do tempo do vídeo"
        aria-valuemin={0}
        aria-valuemax={duracao}
        aria-valuenow={Math.floor(tempo)}
        onClick={(e) => onIr(segDoMouse(e.clientX))}
        onMouseMove={(e) => setSobre(segDoMouse(e.clientX))}
        onMouseLeave={() => setSobre(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") onIr(Math.min(duracao, Math.floor(tempo) + 5));
          if (e.key === "ArrowLeft") onIr(Math.max(0, Math.floor(tempo) - 5));
        }}
        className="relative h-9 cursor-pointer"
      >
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[var(--hover)]" />
        <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[var(--text-title)] opacity-40" style={{ width: pos(tempo) }} />
        {roteiro.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEscolher(r);
            }}
            title={`${formatarTempo(r.segundo)} · ${r.tipo === "desafixar" ? "Desafixar" : r.texto}`}
            aria-label={`Ação em ${formatarTempo(r.segundo)}`}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:scale-125"
            style={{
              left: pos(r.segundo),
              width: selecionado === r.id ? 14 : 10,
              height: selecionado === r.id ? 14 : 10,
              background: r.tipo === "mensagem" ? "var(--text-title)" : "#fb923c",
              boxShadow: "0 0 0 2px var(--background)",
            }}
          />
        ))}
        <div className="pointer-events-none absolute top-0 h-full w-0.5 -translate-x-1/2 rounded bg-red-500" style={{ left: pos(tempo) }} />
        {sobre !== null && (
          <span className="pointer-events-none absolute -top-5 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] tabular-nums text-white" style={{ left: pos(sobre) }}>
            {formatarTempo(sobre)}
          </span>
        )}
      </div>
      <div className="flex justify-between text-[10px] tabular-nums text-[var(--muted-foreground)]">
        <span>{formatarTempo(tempo)}</span>
        <span>{formatarTempo(duracao)}</span>
      </div>
    </div>
  );
}
