"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarPlus,
  Captions,
  CircleHelp,
  Copy,
  Eye,
  Lock,
  LogOut,
  Maximize,
  MessageSquare,
  MicOff,
  Minimize,
  Moon,
  Pin,
  Send,
  Sun,
  Users,
  VideoOff,
} from "lucide-react";
import type { EventoPublico } from "@/lib/aovivo/publico";
import type { ChatMensagem, EstadoAcesso, Fixado } from "@/lib/aovivo/types";
import { iniciarPixel, rastrear } from "./pixel";
import { PlayerSincronizado } from "./PlayerSincronizado";
import { useTema } from "./useTema";

interface Props {
  token: string;
  base: string;
  evento: EventoPublico;
  inicio: string;
  fim: string;
  rotulo: string;
  estadoInicial: EstadoAcesso;
  agora: string;
  nome: string;
  jaEntrou: boolean;
  oferta: Fixado | null;
}

type Aba = "chat" | "perguntas" | "pessoas";
type Estado = EstadoAcesso | "saiu";

interface Pergunta {
  id: string;
  autor: string;
  texto: string;
  resposta: string | null;
  respondida_por: string | null;
  minha: boolean;
}

function primeiraMaiuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function horaCurta(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" });
}

/** Clique no botão da oferta: conta no painel e avisa o pixel. Não atrasa a abertura do link. */
function registrarClique(token: string) {
  rastrear("InitiateCheckout");
  void fetch(`/api/assista/sala/${token}/clique`, { method: "POST", keepalive: true }).catch(() => undefined);
}

export function SalaAoVivo(props: Props) {
  const { token, base, evento, inicio, fim, rotulo, nome } = props;
  const { tema, alternar } = useTema(evento.tema_padrao);
  const [estado, setEstado] = useState<Estado>(props.estadoInicial);
  const [jaEntrou, setJaEntrou] = useState(props.jaEntrou);
  const offsetRef = useRef(Date.parse(props.agora) - Date.now());
  const inicioMs = Date.parse(inicio);
  const fimMs = Date.parse(fim);

  // Na espera: troca para a sala quando chega a hora.
  const [agoraMs, setAgoraMs] = useState(() => Date.now() + offsetRef.current);
  useEffect(() => {
    if (estado !== "espera") return;
    const id = window.setInterval(() => {
      const t = Date.now() + offsetRef.current;
      setAgoraMs(t);
      if (t >= inicioMs) setEstado("sala");
    }, 1000);
    return () => window.clearInterval(id);
  }, [estado, inicioMs]);

  const encerrar = useCallback(() => setEstado("encerrada"), []);
  useEffect(() => iniciarPixel(evento.meta_pixel_id), [evento.meta_pixel_id]);

  return (
    <div className="av-root" data-tema={tema}>
      {estado === "sala" ? (
        <Sala
          token={token}
          evento={evento}
          inicioMs={inicioMs}
          offsetRef={offsetRef}
          tema={tema}
          alternarTema={alternar}
          onEstado={(e) => {
            if (e === "sala") setJaEntrou(true);
            else setEstado(e);
          }}
          onFim={encerrar}
          onSair={() => setEstado("saiu")}
        />
      ) : (
        <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-6 px-5 py-10">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              {evento.apresentador_nome && <p className="text-sm" style={{ color: "var(--av-muted)" }}>com {evento.apresentador_nome}</p>}
              <h1 className="text-2xl font-bold leading-tight" style={{ letterSpacing: "-0.02em" }}>{evento.titulo}</h1>
            </div>
            <button type="button" onClick={alternar} aria-label="Alternar tema claro e escuro" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border" style={{ borderColor: "var(--av-border)" }}>
              {tema === "claro" ? <Moon size={18} /> : <Sun size={18} />}
            </button>
          </div>
          {estado === "espera" && <Espera nome={nome} rotulo={rotulo} inicioMs={inicioMs} fimMs={fimMs} agoraMs={agoraMs} evento={evento} />}
          {estado === "saiu" && (
            <Aviso titulo="Você saiu da sala" texto="A transmissão continua. Se quiser, volte para o ponto em que ela está agora.">
              <button type="button" className="av-btn w-full" onClick={() => setEstado(Date.now() + offsetRef.current >= fimMs ? "encerrada" : "sala")}>
                Voltar para a sala
              </button>
            </Aviso>
          )}
          {estado === "encerrada" && (
            <Aviso titulo="Esta transmissão não está no ar" texto={jaEntrou ? "A transmissão terminou e este link não abre mais." : `A sessão de ${rotulo} já terminou.`}>
              {jaEntrou && props.oferta ? (
                <div className="flex flex-col gap-3 rounded-xl border p-4" style={{ borderColor: "var(--av-border)", background: "var(--av-surface)" }}>
                  <p className="text-[15px]">{props.oferta.texto}</p>
                  {props.oferta.botaoUrl && (
                    <a href={props.oferta.botaoUrl} target="_blank" rel="noopener noreferrer" className="av-btn w-full" onClick={() => registrarClique(token)}>
                      {props.oferta.botaoTexto || "Quero garantir minha vaga"}
                    </a>
                  )}
                </div>
              ) : !jaEntrou ? (
                <ProximaSessao token={token} base={base} />
              ) : null}
            </Aviso>
          )}
        </div>
      )}
    </div>
  );
}

function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border p-6" style={{ borderColor: "var(--av-border)" }}>
      <VideoOff size={26} style={{ color: "var(--av-muted)" }} aria-hidden="true" />
      <h2 className="text-xl font-semibold">{titulo}</h2>
      <p className="text-[15px] leading-relaxed" style={{ color: "var(--av-muted)" }}>{texto}</p>
      {children}
    </div>
  );
}

function ProximaSessao({ token, base }: { token: string; base: string }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function entrar() {
    setEnviando(true);
    setErro(null);
    const res = await fetch(`/api/assista/sala/${token}/proxima`, { method: "POST" });
    const json = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
    if (res.ok && json.token) {
      window.location.href = `${base}/s/${json.token}`;
      return;
    }
    setErro(json.error ?? "Não foi possível reservar a vaga.");
    setEnviando(false);
  }
  return (
    <>
      <button type="button" className="av-btn w-full" onClick={entrar} disabled={enviando}>
        {enviando ? "Reservando…" : "Entrar na próxima sessão"}
      </button>
      {erro && <p className="text-sm" style={{ color: "var(--av-muted)" }}>{erro}</p>}
    </>
  );
}

function Espera({ nome, rotulo, inicioMs, fimMs, agoraMs, evento }: { nome: string; rotulo: string; inicioMs: number; fimMs: number; agoraMs: number; evento: EventoPublico }) {
  const falta = Math.max(0, Math.floor((inicioMs - agoraMs) / 1000));
  const dias = Math.floor(falta / 86400);
  const horas = Math.floor((falta % 86400) / 3600);
  const min = Math.floor((falta % 3600) / 60);
  const seg = falta % 60;
  const blocos = dias > 0 ? [[dias, "dias"], [horas, "horas"], [min, "min"]] : [[horas, "horas"], [min, "min"], [seg, "seg"]];
  const [copiado, setCopiado] = useState(false);
  const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const agenda = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(evento.titulo)}&dates=${fmt(inicioMs)}/${fmt(fimMs)}&details=${encodeURIComponent(`Link da sessão: ${typeof window !== "undefined" ? window.location.href : ""}`)}`;
  return (
    <div className="flex flex-col gap-5 rounded-2xl border p-6" style={{ borderColor: "var(--av-border)" }}>
      <p className="text-lg font-semibold">Olá, {nome.split(" ")[0]}. Sua sessão começa em</p>
      <div className="grid grid-cols-3 gap-2.5">
        {blocos.map(([v, l]) => (
          <div key={String(l)} className="flex flex-col items-center gap-0.5 rounded-xl py-4" style={{ background: "var(--av-surface)" }}>
            <span className="text-3xl font-bold tabular-nums">{String(v).padStart(2, "0")}</span>
            <span className="text-xs" style={{ color: "var(--av-muted)" }}>{l}</span>
          </div>
        ))}
      </div>
      <p className="text-[15px] leading-relaxed" style={{ color: "var(--av-muted)" }}>
        {primeiraMaiuscula(rotulo)}. A sala abre sozinha nesta página. Este link é só seu e vale para esta sessão.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a href={agenda} target="_blank" rel="noopener noreferrer" className="av-btn-ghost flex-1">
          <CalendarPlus size={17} /> Adicionar à agenda
        </a>
        <button
          type="button"
          className="av-btn-ghost flex-1"
          onClick={() => {
            void navigator.clipboard?.writeText(window.location.href).then(() => {
              setCopiado(true);
              window.setTimeout(() => setCopiado(false), 2000);
            });
          }}
        >
          <Copy size={17} /> {copiado ? "Link copiado" : "Copiar meu link"}
        </button>
      </div>
    </div>
  );
}

// ── Sala ─────────────────────────────────────────────────────────────────────

function Sala({
  token,
  evento,
  inicioMs,
  offsetRef,
  tema,
  alternarTema,
  onEstado,
  onFim,
  onSair,
}: {
  token: string;
  evento: EventoPublico;
  inicioMs: number;
  offsetRef: React.MutableRefObject<number>;
  tema: "claro" | "escuro";
  alternarTema: () => void;
  onEstado: (e: EstadoAcesso) => void;
  onFim: () => void;
  onSair: () => void;
}) {
  const [aba, setAba] = useState<Aba>("chat");
  const [painelAberto, setPainelAberto] = useState(true);
  const [mudo, setMudo] = useState(true);
  const [telaCheia, setTelaCheia] = useState(false);
  const [mensagens, setMensagens] = useState<ChatMensagem[]>([]);
  const [fixado, setFixado] = useState<Fixado | null>(null);
  const [presentes, setPresentes] = useState(0);
  const [pessoas, setPessoas] = useState<string[]>([]);
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const ultimoRef = useRef<number | null>(null);
  const salaRef = useRef<HTMLDivElement>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const abaRef = useRef(aba);
  abaRef.current = aba;
  const estadoRef = useRef(onEstado);
  estadoRef.current = onEstado;

  const juntar = useCallback((novas: ChatMensagem[]) => {
    if (!novas.length) return;
    setMensagens((atuais) => {
      const mapa = new Map(atuais.map((m) => [m.id, m]));
      for (const m of novas) mapa.set(m.id, m);
      return Array.from(mapa.values()).sort((a, b) => a.em.localeCompare(b.em)).slice(-300);
    });
    const maior = Math.max(...novas.map((m) => Date.parse(m.em)));
    ultimoRef.current = Math.max(ultimoRef.current ?? 0, maior);
  }, []);

  const atualizar = useCallback(async () => {
    const params = new URLSearchParams();
    if (ultimoRef.current) params.set("desde", String(ultimoRef.current));
    if (abaRef.current === "pessoas") params.set("pessoas", "1");
    try {
      const res = await fetch(`/api/assista/sala/${token}?${params}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.agora) offsetRef.current = Date.parse(json.agora) - Date.now();
      if (json.estado !== "sala") {
        estadoRef.current(json.estado);
        return;
      }
      estadoRef.current("sala");
      juntar(json.mensagens ?? []);
      setFixado(json.fixado ?? null);
      setPresentes(json.presentes ?? 0);
      if (Array.isArray(json.pessoas)) setPessoas(json.pessoas);
      if (Array.isArray(json.perguntas)) setPerguntas(json.perguntas);
    } catch {
      // sem conexão: tenta de novo no próximo ciclo
    }
  }, [token, juntar, offsetRef]);

  useEffect(() => {
    void atualizar();
    const id = window.setInterval(() => void atualizar(), 4000);
    return () => window.clearInterval(id);
  }, [atualizar]);

  useEffect(() => {
    if (aba === "pessoas") void atualizar();
  }, [aba, atualizar]);

  const alternarTelaCheia = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void salaRef.current?.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const aoMudar = () => setTelaCheia(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);

  const abrirAba = useCallback((nova: Aba) => {
    setAba((atual) => {
      if (atual === nova) setPainelAberto((aberto) => !aberto);
      else setPainelAberto(true);
      return nova;
    });
  }, []);

  // Entrou na sala: conta para o pixel uma vez.
  useEffect(() => {
    rastrear("ViewContent", { content_name: evento.titulo });
  }, [evento.titulo]);

  // Aviso curto quando a pessoa tenta um recurso bloqueado.
  useEffect(() => {
    if (!aviso) return;
    const id = window.setTimeout(() => setAviso(null), 2600);
    return () => window.clearTimeout(id);
  }, [aviso]);
  const bloqueado = () => setAviso("Recurso limitado pelo dono da sala");
  // Número de quem está assistindo: sempre o real; o dono pode esconder ou só mostrar a partir de um mínimo.
  const mostrarContador = evento.contador.mostrar && presentes >= evento.contador.minimo;

  // Atalhos: F tela cheia, C chat.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "f") alternarTelaCheia();
      else if (k === "c") abrirAba("chat");
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [alternarTelaCheia, abrirAba]);

  const ferramentas: { id: string; label: string; icone: React.ReactNode; ativo?: boolean; trancado?: boolean; acao: () => void }[] = [
    { id: "mic", label: "Microfone", icone: <MicOff size={20} />, trancado: true, acao: bloqueado },
    { id: "cam", label: "Câmera", icone: <VideoOff size={20} />, trancado: true, acao: bloqueado },
    { id: "cc", label: "Legendas", icone: <Captions size={20} />, trancado: true, acao: bloqueado },
    { id: "chat", label: "Chat", icone: <MessageSquare size={20} />, ativo: painelAberto && aba === "chat", acao: () => abrirAba("chat") },
    { id: "perguntas", label: "Perguntas", icone: <CircleHelp size={20} />, ativo: painelAberto && aba === "perguntas", acao: () => abrirAba("perguntas") },
    { id: "pessoas", label: "Pessoas", icone: <Users size={20} />, ativo: painelAberto && aba === "pessoas", acao: () => abrirAba("pessoas") },
    { id: "tela", label: telaCheia ? "Sair da tela cheia" : "Tela cheia", icone: telaCheia ? <Minimize size={20} /> : <Maximize size={20} />, acao: alternarTelaCheia },
  ];

  return (
    <div ref={salaRef} className="relative flex h-dvh flex-col" style={{ background: "var(--av-bg)" }}>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4" style={{ borderColor: "var(--av-border)" }}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-sm font-semibold sm:text-[15px]">{evento.titulo}</span>
          {evento.selo && (
            <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">● {evento.selo}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {mostrarContador && (
            <span className="flex items-center gap-1.5 text-[13px]" style={{ color: "var(--av-muted)" }}>
              <Eye size={16} aria-hidden="true" /> {presentes} assistindo
            </span>
          )}
          <button type="button" onClick={alternarTema} aria-label="Alternar tema claro e escuro" className="flex h-9 w-9 items-center justify-center rounded-[10px] border" style={{ borderColor: "var(--av-border)" }}>
            {tema === "claro" ? <Moon size={17} /> : <Sun size={17} />}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
          <div className="aspect-video max-h-full w-full">
            <PlayerSincronizado
              src={evento.video_url}
              inicioMs={inicioMs}
              duracaoSeg={evento.video_duracao_seg}
              offsetMs={Math.round(offsetRef.current / 1000) * 1000}
              mudo={mudo}
              onPedirSom={() => setMudo(false)}
              onFim={onFim}
            />
          </div>
          {evento.apresentador_nome && (
            <span className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/60 px-2 py-1 text-xs text-white">{evento.apresentador_nome}</span>
          )}
        </div>

        {painelAberto && (
          <aside className="flex h-[46dvh] min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-xl border lg:h-auto lg:w-[360px]" style={{ borderColor: "var(--av-border)", background: "var(--av-surface)" }}>
            <div className="flex shrink-0 border-b" style={{ borderColor: "var(--av-border)" }}>
              {(["chat", "perguntas", "pessoas"] as Aba[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAba(a)}
                  className="h-11 flex-1 border-b-2 text-sm font-semibold"
                  style={{ borderColor: aba === a ? "var(--av-accent)" : "transparent", color: aba === a ? "var(--av-text)" : "var(--av-muted)" }}
                >
                  {a === "chat" ? "Chat" : a === "perguntas" ? "Perguntas" : mostrarContador ? `Pessoas (${presentes})` : "Pessoas"}
                </button>
              ))}
            </div>
            {aba === "chat" && <PainelChat token={token} mensagens={mensagens} fixado={fixado} onEnviada={(m) => juntar([m])} onClique={() => registrarClique(token)} />}
            {aba === "perguntas" && <PainelPerguntas token={token} perguntas={perguntas} onEnviada={() => void atualizar()} />}
            {aba === "pessoas" && <PainelPessoas pessoas={pessoas} apresentador={evento.apresentador_nome} />}
          </aside>
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-2 border-t px-3 py-1.5" style={{ borderColor: "var(--av-border)" }}>
        <span className="hidden text-xs lg:block" style={{ color: "var(--av-muted)" }}>Atalhos: F tela cheia · C chat</span>
        <nav className="flex flex-1 justify-center gap-1 overflow-x-auto lg:flex-none" aria-label="Controles da sala">
          {ferramentas.map((f) => (
            <button
              key={f.id}
              type="button"
              className="av-tool relative"
              data-ativo={f.ativo ? "true" : "false"}
              onClick={f.acao}
              aria-pressed={f.trancado ? undefined : f.ativo}
              aria-label={f.trancado ? `${f.label} (bloqueado)` : undefined}
              style={f.trancado ? { color: "var(--av-muted)" } : undefined}
            >
              {f.icone}
              {f.trancado && (
                <span className="absolute right-3 top-1.5 flex h-4 w-4 items-center justify-center rounded-full" style={{ background: "var(--av-surface)" }}>
                  <Lock size={10} aria-hidden="true" />
                </span>
              )}
              <span className="whitespace-nowrap">{f.label}</span>
            </button>
          ))}
        </nav>
        <button type="button" onClick={onSair} className="flex h-10 items-center gap-1.5 rounded-[10px] bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700">
          <LogOut size={16} /> Sair
        </button>
      </footer>
      {aviso && (
        <div role="status" className="pointer-events-none absolute bottom-20 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900/90 px-4 py-2.5 text-sm text-white shadow-lg">
          <Lock size={14} aria-hidden="true" /> {aviso}
        </div>
      )}
    </div>
  );
}

function useRolagemNoFim(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const noFim = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && noFim.current) el.scrollTop = el.scrollHeight;
  }, [dep]);
  const aoRolar = () => {
    const el = ref.current;
    if (el) noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  return { ref, aoRolar };
}

function PainelChat({
  token,
  mensagens,
  fixado,
  onEnviada,
  onClique,
}: {
  token: string;
  mensagens: ChatMensagem[];
  fixado: Fixado | null;
  onEnviada: (m: ChatMensagem) => void;
  onClique: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { ref, aoRolar } = useRolagemNoFim(mensagens.length);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    setAviso(null);
    const res = await fetch(`/api/assista/sala/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: "chat", texto: t }) });
    const json = (await res.json().catch(() => ({}))) as { mensagem?: ChatMensagem; error?: string };
    if (res.ok && json.mensagem) {
      onEnviada(json.mensagem);
      setTexto("");
    } else setAviso(json.error ?? "Não foi possível enviar");
    setEnviando(false);
  }

  return (
    <>
      {fixado && (
        <div className="flex shrink-0 flex-col gap-2 border-b px-4 py-3" style={{ borderColor: "var(--av-border)" }}>
          <span className="flex items-center gap-1.5 text-xs" style={{ color: "var(--av-muted)" }}>
            <Pin size={13} aria-hidden="true" /> Fixado por {fixado.autor}
          </span>
          <p className="text-sm">{fixado.texto}</p>
          {fixado.botaoUrl && (
            <a href={fixado.botaoUrl} target="_blank" rel="noopener noreferrer" className="av-btn h-10 text-sm" onClick={onClique}>
              {fixado.botaoTexto || "Saiba mais"}
            </a>
          )}
        </div>
      )}
      <div ref={ref} onScroll={aoRolar} className="av-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
        {mensagens.length === 0 && <p className="m-auto text-center text-sm" style={{ color: "var(--av-muted)" }}>As mensagens da sessão aparecem aqui.</p>}
        {mensagens.map((m) => (
          <div key={m.id} className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-xs" style={{ color: "var(--av-muted)" }}>
              <b style={{ color: "var(--av-text)" }}>{m.minha ? `${m.autor} (você)` : m.autor}</b>
              {m.selo && <span className="rounded bg-[var(--av-accent)] px-1 py-px text-[10px] font-bold uppercase text-white">{m.selo}</span>}
              <span>{horaCurta(m.em)}</span>
            </span>
            <span className="break-words text-sm">{m.texto}</span>
          </div>
        ))}
      </div>
      <form onSubmit={enviar} className="flex shrink-0 flex-col gap-1 border-t px-3 py-3" style={{ borderColor: "var(--av-border)" }}>
        <div className="flex gap-2">
          <input aria-label="Mensagem para o chat" className="av-input h-11 min-w-0 flex-1 text-sm" placeholder="Escreva uma mensagem…" value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} />
          <button type="submit" className="av-btn h-11 px-3.5" aria-label="Enviar" disabled={enviando || !texto.trim()}>
            <Send size={17} />
          </button>
        </div>
        {aviso && <span className="text-xs" style={{ color: "var(--av-muted)" }}>{aviso}</span>}
      </form>
    </>
  );
}

function PainelPerguntas({ token, perguntas, onEnviada }: { token: string; perguntas: Pergunta[]; onEnviada: () => void }) {
  const [texto, setTexto] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const ordenadas = useMemo(() => [...perguntas].reverse(), [perguntas]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    const res = await fetch(`/api/assista/sala/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: "pergunta", texto: t }) });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) {
      setTexto("");
      setStatus("Pergunta enviada para a equipe.");
      onEnviada();
    } else setStatus(json.error ?? "Não foi possível enviar");
    setEnviando(false);
  }

  return (
    <div className="av-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <form onSubmit={enviar} className="flex flex-col gap-2">
        <p className="text-[13px]" style={{ color: "var(--av-muted)" }}>Sua pergunta vai direto para a equipe. As respondidas aparecem aqui para todos.</p>
        <textarea
          aria-label="Sua pergunta"
          className="av-input h-24 resize-none py-2.5 text-sm"
          placeholder="Digite sua pergunta…"
          value={texto}
          maxLength={300}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button type="submit" className="av-btn text-sm" disabled={enviando || !texto.trim()}>
          Enviar pergunta
        </button>
        {status && <span className="text-xs" style={{ color: "var(--av-muted)" }}>{status}</span>}
      </form>
      {ordenadas.map((p) => (
        <div key={p.id} className="flex flex-col gap-1 border-t pt-3" style={{ borderColor: "var(--av-border)" }}>
          <span className="text-xs" style={{ color: "var(--av-muted)" }}>
            {p.resposta ? "Respondida" : "Enviada"} · {p.minha ? "você" : p.autor}
          </span>
          <b className="text-sm">{p.texto}</b>
          {p.resposta && (
            <span className="text-sm">
              {p.resposta} {p.respondida_por ? <span style={{ color: "var(--av-muted)" }}>— {p.respondida_por}</span> : null}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function PainelPessoas({ pessoas, apresentador }: { pessoas: string[]; apresentador: string }) {
  const lista = apresentador ? [`${apresentador}|Apresentador`, ...pessoas.map((p) => `${p}|`)] : pessoas.map((p) => `${p}|`);
  return (
    <div className="av-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4">
      {lista.map((item, i) => {
        const [n, papel] = item.split("|");
        const iniciais = n
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => x[0])
          .join("")
          .toUpperCase();
        return (
          <div key={`${n}-${i}`} className="flex items-center gap-2.5 text-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: `hsl(${(n.length * 47 + i * 13) % 360} 45% 42%)` }}>
              {iniciais}
            </span>
            <span className="truncate">{n}</span>
            {papel && <span className="text-xs" style={{ color: "var(--av-muted)" }}>{papel}</span>}
          </div>
        );
      })}
    </div>
  );
}
