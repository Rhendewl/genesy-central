"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, Loader2, RefreshCw, Sparkles, SquarePen, X } from "lucide-react";
import { useGlobalStore } from "@/store";
import "./gideon.css";
import { toast } from "sonner";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { useGideonSinais, type GideonModulo, type GideonSeveridade, type GideonSinal } from "@/hooks/useGideonSinais";
import { GideonOrb } from "./GideonOrb";
import { LenteDeVidro } from "@/components/layout/LenteDeVidro";
import { GideonEtapasReview } from "./GideonEtapasReview";
import { GideonChat } from "./GideonChat";
import { useGideonChat } from "@/hooks/useGideonChat";
import { useCelular } from "@/hooks/useCelular";
import { useGideonDockStore } from "@/store/gideon-dock";
import { chaveConvite, useGideonContextoStore } from "@/store/gideon-contexto";

// ─────────────────────────────────────────────────────────────────────────────
// GideonLauncher
//
// Botão flutuante no canto inferior direito, só para administradores. Mostra
// quantos alertas novos existem e abre um painel com os sinais da operação.
// No celular o painel vira uma folha que sobe da base da tela.
// ─────────────────────────────────────────────────────────────────────────────

const MODULO_LABEL: Record<GideonModulo, string> = {
  crm: "CRM",
  trafego: "Tráfego",
  financeiro: "Financeiro",
  atribuicao: "Atribuição",
};

const SEVERIDADE: Record<GideonSeveridade, { label: string; color: string }> = {
  alta: { label: "Urgente", color: "#ef4444" },
  media: { label: "Atenção", color: "#f59e0b" },
  baixa: { label: "Observação", color: "#94a3b8" },
};

/** Se o link é de um pipeline do CRM, avisa o quadro já aberto para trocar de pipeline. */
function avisarPipeline(url: string | null) {
  const id = url?.startsWith("/crm?") ? new URLSearchParams(url.slice(5)).get("pipeline") : null;
  if (id) window.setTimeout(() => window.dispatchEvent(new CustomEvent("crm:abrir-pipeline", { detail: id })), 50);
}

function prazoLegivel(iso: string) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  if (iso === hoje) return "hoje";
  if (iso < hoje) return "vencido";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

function tempoDesde(iso: string, now: number) {
  const min = Math.max(1, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

export function GideonLauncher() {
  const { member, isOwner, isLoading } = useCurrentMember();
  const isAdmin = !isLoading && (isOwner === true || member?.role === "admin");
  if (!isAdmin) return null;
  return <GideonLauncherInner />;
}

// Convite "Posso ler esses dados": aparece toda vez que a pessoa entra numa tela com dados.
// Só deixa de aparecer naquela tela, até o dia seguinte, se ela fechar no X.
function chaveDispensa(chave: string) {
  const dia = new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  return `gideon:convite-dispensado:${dia}:${chave}`;
}
function conviteDispensado(chave: string) {
  try { return !!window.localStorage.getItem(chaveDispensa(chave)); } catch { return false; }
}
function dispensarConvite(chave: string) {
  try { window.localStorage.setItem(chaveDispensa(chave), "1"); } catch { /* sem armazenamento: só fecha */ }
}

function GideonLauncherInner() {
  const { sinais, naoVistos, hoje, loading, running, error, markSeen, dismiss, runNow } = useGideonSinais(true);
  const chat = useGideonChat();
  const { member } = useCurrentMember();
  const primeiroNome = (member?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const contexto = useGideonContextoStore(s => s.contexto);
  const [convite, setConvite] = useState(false);
  const [open, setOpen] = useState(false);
  const [novidade, setNovidade] = useState(false);
  const tema = useGlobalStore(st => st.theme);
  const escuro = tema !== "light";
  const [aba, setAba] = useState<"chat" | "notificacoes">("chat");
  const [revisarEtapas, setRevisarEtapas] = useState(false);
  const [filtro, setFiltro] = useState<GideonModulo | "todos">("todos");
  const [novos, setNovos] = useState<Set<string>>(new Set());
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => setMounted(true), []);

  // Resposta nova do Gideon com o painel fechado: o orbe pulsa até você abrir.
  const totalMensagens = chat.mensagens.length;
  const ultimaDoGideon = chat.mensagens[totalMensagens - 1]?.role === "assistant";
  const vistoAte = useRef(0);
  useEffect(() => {
    if (open) { vistoAte.current = totalMensagens; setNovidade(false); return; }
    if (ultimaDoGideon && totalMensagens > vistoAte.current) setNovidade(true);
  }, [open, totalMensagens, ultimaDoGideon]);

  // Convite "Posso ler esses dados para você": aparece ao entrar numa tela com dados
  // (ou trocar de site/conta/pipeline) e some sozinho depois de alguns segundos.
  const chaveAtual = contexto ? chaveConvite(contexto) : null;
  useEffect(() => {
    setConvite(false);
    if (!chaveAtual || open || conviteDispensado(chaveAtual)) return;
    const mostrar = window.setTimeout(() => setConvite(true), 1200);
    const esconder = window.setTimeout(() => setConvite(false), 16_000);
    return () => { window.clearTimeout(mostrar); window.clearTimeout(esconder); };
  }, [chaveAtual, open]);

  // Link de notificação push (…?gideon=<id>) abre o painel direto.
  useEffect(() => {
    if (!searchParams.get("gideon")) return;
    setOpen(true);
    setAba("notificacoes");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("gideon");
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }, [searchParams, router, pathname]);

  // Ao abrir as notificações: guarda quais eram novas (para destacar) e zera o contador.
  useEffect(() => {
    if (!open || aba !== "notificacoes") return;
    const abertos = sinais.filter(s => s.status === "aberto").map(s => s.id);
    if (abertos.length === 0) return;
    setNovos(prev => new Set(Array.from(prev).concat(abertos)));
    void markSeen();
  }, [open, aba, sinais, markSeen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const modulos = useMemo(() => {
    const presentes = new Set(sinais.map(s => s.module));
    return (Object.keys(MODULO_LABEL) as GideonModulo[]).filter(m => presentes.has(m));
  }, [sinais]);
  const visiveis = filtro === "todos" ? sinais : sinais.filter(s => s.module === filtro);
  const urgentes = sinais.filter(s => s.severity === "alta").length;

  async function handleDismiss(sinal: GideonSinal) {
    try {
      await dismiss(sinal.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível descartar o alerta");
    }
  }

  async function handleRun() {
    try {
      await runNow();
      toast.success("Alertas atualizados");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível atualizar");
    }
  }

  // No celular o orbe fica no dock: aqui só vão o estado dele e a ação de abrir.
  const celular = useCelular();
  const definirNoDock = useGideonDockStore(s => s.definir);
  const alternar = useCallback(() => {
    setOpen(v => !v);
    if (convite) { setAba("chat"); setConvite(false); }
  }, [convite]);
  const aceso = !open && (novidade || naoVistos > 0 || convite);
  useEffect(() => {
    definirNoDock({ avisos: naoVistos, urgente: urgentes > 0, aceso, pensando: chat.enviando, alternar });
  }, [definirNoDock, naoVistos, urgentes, aceso, chat.enviando, alternar]);
  useEffect(() => () => definirNoDock(null), [definirNoDock]);

  if (!mounted || celular === null) return null;
  const now = Date.now();

  const balaoConvite = (
    <AnimatePresence>
      {convite && !open && contexto && (
        <motion.span
          key="gideon-convite"
          initial={{ opacity: 0, x: 8, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 8, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className={`${celular ? "dk-convite fixed inset-x-0 z-[93] mx-auto rounded-2xl" : "absolute bottom-2 right-[78px] rounded-2xl rounded-br-md"} flex w-max max-w-[260px] items-center gap-2 py-2.5 pl-3 pr-2 text-left text-[13px] font-medium leading-snug`}
          onClick={celular ? alternar : undefined}
          role={celular ? "button" : undefined}
          style={{
            background: escuro ? "rgba(0,0,0,0.72)" : "rgba(255,255,255,0.97)",
            color: escuro ? "#ffffff" : "var(--text-title)",
            boxShadow: escuro ? "0 10px 30px rgba(0,0,0,0.45), 0 0 24px rgba(37,187,255,0.22)" : "0 10px 30px rgba(0,0,0,0.18)",
            backdropFilter: "blur(16px)",
          }}
        >
          <span className="gideon-borda" style={{ ["--gideon-borda" as string]: "linear-gradient(135deg, rgba(37,187,255,0.75), rgba(255,255,255,0.25) 50%, rgba(107,175,255,0.6))" }} />
          <Sparkles size={15} className="flex-none" style={{ color: "#25bbff" }} />
          <span>Posso ler esses dados para você{primeiroNome ? `, ${primeiroNome}` : ""}.</span>
          <span
            role="button"
            tabIndex={0}
            aria-label="Dispensar"
            onClick={e => { e.stopPropagation(); setConvite(false); if (chaveAtual) dispensarConvite(chaveAtual); }}
            onKeyDown={e => { if (e.key === "Enter") { e.stopPropagation(); setConvite(false); if (chaveAtual) dispensarConvite(chaveAtual); } }}
            className="flex h-5 w-5 flex-none items-center justify-center rounded-full"
            style={{ color: "var(--muted-foreground)" }}
          >
            <X size={12} />
          </span>
        </motion.span>
      )}
    </AnimatePresence>
  );

  return createPortal(
    <>
      {celular && balaoConvite}
      {!celular && <motion.button
        type="button"
        onClick={alternar}
        aria-label={naoVistos > 0 ? `Gideon: ${naoVistos} notificações novas` : "Abrir Gideon"}
        aria-expanded={open}
        whileHover="hover"
        whileTap="tap"
        className="fixed z-[95] rounded-full"
        style={{
          right: "calc(env(safe-area-inset-right, 0px) + clamp(20px, 2.5vw, 32px))",
          bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(20px, 2.5vw, 32px))",
          background: "transparent",
          padding: 0,
          border: 0,
        }}
      >
        {/* Só o orbe cresce no hover; o convite ao lado fica parado. */}
        <motion.span
          className="relative block rounded-full"
          variants={{ hover: { scale: 1.12 }, tap: { scale: 0.95 } }}
          transition={{ type: "spring", stiffness: 380, damping: 22 }}
        >
          {aceso && <span className="gideon-pulso" aria-hidden="true" />}
          <LenteDeVidro tamanho={67} />
          <span className="gideon-vidro relative block rounded-full">
            <GideonOrb variante="botao" size={67} pensando={chat.enviando} style={{ display: "block" }} />
          </span>
        </motion.span>
        {balaoConvite}
        {naoVistos > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white"
            style={{ background: urgentes > 0 ? SEVERIDADE.alta.color : SEVERIDADE.media.color, border: "2px solid var(--bg-modal, #111)" }}
          >
            {naoVistos > 9 ? "9+" : naoVistos}
          </span>
        )}
      </motion.button>}

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="gideon-backdrop"
              className="fixed inset-0 z-[96] sm:hidden"
              style={{ background: "rgba(0,0,0,0.35)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              key="gideon-panel"
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-label="Gideon"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 36 }}
              className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] z-[97] mx-auto flex h-[min(82dvh,720px)] max-w-[480px] flex-col overflow-hidden rounded-3xl outline-none sm:inset-x-auto sm:bottom-[120px] sm:right-8 sm:mx-0 sm:h-[min(660px,calc(100dvh-152px))] sm:w-[420px]"
              style={{
                background: escuro ? "linear-gradient(155deg, rgba(42,42,44,0.70) 0%, rgba(20,20,21,0.73) 45%, rgba(4,4,4,0.75) 100%)" : "var(--bg-modal)",
                backdropFilter: "blur(32px) saturate(170%)",
                WebkitBackdropFilter: "blur(28px) saturate(170%)",
                boxShadow: escuro ? "0 24px 64px rgba(0,0,0,0.55)" : "0 24px 64px var(--shadow-modal)",
              }}
            >
              <span className="gideon-borda" aria-hidden="true" />
              <div className="flex items-center gap-3 px-5 pb-3 pt-4">
                <GideonOrb variante="cabecalho" size={32} pensando={chat.enviando} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold" style={{ color: "var(--text-title)" }}>Gideon</p>
                  <p className="truncate text-xs" style={{ color: "var(--muted-foreground)" }}>
                    {aba === "chat" ? "Assistente de decisões" : sinais.length === 0 ? "Nenhum alerta agora" : `${sinais.length} ${sinais.length === 1 ? "alerta" : "alertas"}${urgentes ? ` · ${urgentes} ${urgentes === 1 ? "urgente" : "urgentes"}` : ""}`}
                  </p>
                </div>
                {aba === "chat" && chat.mensagens.length > 0 && (
                  <button
                    type="button"
                    onClick={chat.limpar}
                    aria-label="Nova conversa"
                    title="Nova conversa"
                    className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover)]"
                    style={{ color: "var(--muted-foreground)" }}
                  >
                    <SquarePen size={16} />
                  </button>
                )}
                {aba === "notificacoes" && <button
                  type="button"
                  onClick={() => void handleRun()}
                  disabled={running}
                  aria-label="Atualizar alertas"
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover)] disabled:opacity-60"
                  style={{ color: "var(--muted-foreground)" }}
                >
                  {running ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                </button>}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar"
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover)]"
                  style={{ color: "var(--muted-foreground)" }}
                >
                  <X size={16} />
                </button>
              </div>

              <div role="tablist" aria-label="Áreas do Gideon" className="mx-5 mb-3 grid grid-cols-2 gap-1 rounded-xl p-1" style={{ background: "var(--hover)" }}>
                {([["chat", "Chat"], ["notificacoes", "Notificações"]] as const).map(([id, label]) => {
                  const ativo = aba === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={ativo}
                      onClick={() => setAba(id)}
                      className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{ background: ativo ? "var(--bg-modal)" : "transparent", color: ativo ? "var(--text-title)" : "var(--muted-foreground)", boxShadow: ativo ? "0 1px 3px rgba(0,0,0,0.25)" : "none" }}
                    >
                      {label}
                      {id === "notificacoes" && naoVistos > 0 && (
                        <span className="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white" style={{ background: urgentes > 0 ? SEVERIDADE.alta.color : SEVERIDADE.media.color }}>
                          {naoVistos > 9 ? "9+" : naoVistos}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {aba === "chat" ? (
                <GideonChat
                  mensagens={chat.mensagens}
                  enviando={chat.enviando}
                  hoje={hoje}
                  onEnviar={(t) => void chat.enviar(t)}
                  onConfirmar={(id, prop) => void chat.confirmar(id, prop)}
                  onCancelar={chat.cancelar}
                  onVerNotificacoes={() => setAba("notificacoes")}
                  contexto={contexto}
                  onLerDados={(c, atualizar) => void chat.lerDados(c, atualizar)}
                />
              ) : (
              <>
              {modulos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto px-5 pb-3" role="tablist" aria-label="Filtrar por módulo">
                  {(["todos", ...modulos] as const).map(m => {
                    const active = filtro === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFiltro(m)}
                        className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                        style={{
                          background: active ? "var(--hover)" : "transparent",
                          border: `1px solid ${active ? "var(--text-title)" : "var(--glass-border)"}`,
                          color: active ? "var(--text-title)" : "var(--muted-foreground)",
                        }}
                      >
                        {m === "todos" ? "Todos" : MODULO_LABEL[m]}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
                {loading && sinais.length === 0 ? (
                  <div className="flex items-center justify-center py-12" style={{ color: "var(--muted-foreground)" }}>
                    <Loader2 size={18} className="animate-spin" />
                  </div>
                ) : error && sinais.length === 0 ? (
                  <p className="px-2 py-10 text-center text-sm" style={{ color: "var(--muted-foreground)" }}>{error}</p>
                ) : visiveis.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "var(--hover)", color: "var(--text-title)" }}>
                      <Check size={18} />
                    </span>
                    <p className="text-sm font-medium" style={{ color: "var(--text-title)" }}>Tudo certo por aqui</p>
                    <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                      Eu reviso CRM, tráfego e financeiro a cada hora e aviso quando algo precisar de você.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2">
                    <AnimatePresence initial={false}>
                      {visiveis.map(sinal => (
                        <motion.li
                          key={sinal.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
                          className="rounded-2xl p-3"
                          style={{ background: "var(--hover)", border: "1px solid var(--glass-border)" }}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                              style={{ background: SEVERIDADE[sinal.severity].color }}
                              aria-label={SEVERIDADE[sinal.severity].label}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>
                                {MODULO_LABEL[sinal.module]} · {SEVERIDADE[sinal.severity].label}
                                {novos.has(sinal.id) && <span style={{ color: "var(--text-title)" }}> · novo</span>}
                              </p>
                              <p className="mt-0.5 text-sm font-semibold leading-snug" style={{ color: "var(--text-title)" }}>{sinal.title}</p>
                              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{sinal.detail}</p>
                              {sinal.tarefa && (
                                <p className="mt-1.5 text-[11px]" style={{ color: "var(--text-title)" }}>
                                  Tarefa {sinal.tarefa.status}{sinal.tarefa.responsavel ? ` · ${sinal.tarefa.responsavel}` : ""}{sinal.tarefa.due_date ? ` · prazo ${prazoLegivel(sinal.tarefa.due_date)}` : ""}
                                </p>
                              )}
                              <div className="mt-2 flex items-center gap-1">
                                <span className="mr-auto text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                                  {tempoDesde(sinal.first_seen_at, now)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDismiss(sinal)}
                                  className="rounded-full px-2.5 py-1 text-xs transition-colors hover:bg-[var(--hover)]"
                                  style={{ color: "var(--muted-foreground)" }}
                                >
                                  Descartar
                                </button>
                                {sinal.action_url === "gideon:etapas" ? (
                                  <button
                                    type="button"
                                    onClick={() => setRevisarEtapas(true)}
                                    className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--hover)]"
                                    style={{ color: "var(--text-title)" }}
                                  >
                                    Revisar etapas <ArrowUpRight size={12} />
                                  </button>
                                ) : sinal.action_url && (
                                  <Link
                                    href={sinal.action_url}
                                    onClick={() => { setOpen(false); avisarPipeline(sinal.action_url); }}
                                    className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--hover)]"
                                    style={{ color: "var(--text-title)" }}
                                  >
                                    Abrir <ArrowUpRight size={12} />
                                  </Link>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                )}
              </div>
              </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <GideonEtapasReview open={revisarEtapas} onClose={() => setRevisarEtapas(false)} onSaved={() => void runNow().catch(() => undefined)} />
    </>,
    document.body,
  );
}
