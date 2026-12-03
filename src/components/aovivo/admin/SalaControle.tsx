"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MessageCircle, Pin, Send } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/membros/admin/shared";
import { formatarTempo, rotuloSessao } from "@/lib/aovivo/agenda";
import type { ChatMensagem } from "@/lib/aovivo/types";
import { useEspectadoresSimulados } from "../ContadorSimulado";
import { aoVivoApi, situacaoSessao, type ControlePayload } from "./api";

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" });
}

export function SalaControle({ sessaoId }: { sessaoId: string }) {
  const [dados, setDados] = useState<ControlePayload | null>(null);
  const [mensagens, setMensagens] = useState<ChatMensagem[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [como, setComo] = useState<"apresentador" | "eu">("apresentador");
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const ultimoRef = useRef<number | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const simulados = useEspectadoresSimulados({
    cfg: dados?.audiencia ?? null,
    semente: sessaoId,
    inicioMs: dados ? Date.parse(dados.sessao.inicio) : 0,
    duracaoSeg: dados ? Math.round((Date.parse(dados.sessao.fim) - Date.parse(dados.sessao.inicio)) / 1000) : 0,
    offsetRef,
  });

  const atualizar = useCallback(async () => {
    try {
      const q = ultimoRef.current ? `?desde=${ultimoRef.current}` : "";
      const json = await aoVivoApi<ControlePayload>(`/sessoes/${sessaoId}${q}`);
      offsetRef.current = Date.parse(json.agora) - Date.now();
      setDados(json);
      setErro(null);
      if (json.mensagens.length) {
        setMensagens((atuais) => {
          const mapa = new Map(atuais.map((m) => [m.id, m]));
          for (const m of json.mensagens) mapa.set(m.id, m);
          return Array.from(mapa.values()).sort((a, b) => a.em.localeCompare(b.em)).slice(-400);
        });
        ultimoRef.current = Math.max(ultimoRef.current ?? 0, ...json.mensagens.map((m) => Date.parse(m.em)));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [sessaoId]);

  useEffect(() => {
    void atualizar();
    const id = window.setInterval(() => void atualizar(), 4000);
    return () => window.clearInterval(id);
  }, [atualizar]);

  useEffect(() => {
    const el = chatRef.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [mensagens.length]);

  async function enviar() {
    if (!texto.trim()) return;
    try {
      await aoVivoApi(`/sessoes/${sessaoId}`, "POST", { acao: "mensagem", texto, como });
      setTexto("");
      await atualizar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar");
    }
  }

  async function responder(id: string) {
    const resposta = respostas[id]?.trim();
    if (!resposta) return;
    try {
      await aoVivoApi(`/sessoes/${sessaoId}`, "POST", { acao: "responder", perguntaId: id, resposta });
      setRespostas((r) => ({ ...r, [id]: "" }));
      toast.success("Resposta publicada na aba Perguntas da sala");
      await atualizar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível responder");
    }
  }

  if (!dados) {
    return (
      <div className="dashboard-geral-bg">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
          {erro ? <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div> : <div className="lc-card h-72 animate-pulse" />}
        </div>
      </div>
    );
  }

  const agoraMs = Date.parse(dados.agora);
  const sit = situacaoSessao(dados.sessao.inicio, dados.sessao.fim, agoraMs);
  const decorrido = Math.max(0, Math.floor((agoraMs - Date.parse(dados.sessao.inicio)) / 1000));
  const duracao = dados.evento.video_duracao_seg || 1;
  const progresso = Math.min(100, (decorrido / duracao) * 100);
  const pendentes = dados.perguntas.filter((p) => !p.resposta).length;

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-7xl space-y-5 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Sala de controle"
            subtitle={`${dados.evento.titulo} · sessão de ${rotuloSessao(dados.sessao.inicio, agoraMs)}`}
            actions={
              <Link href={`/ao-vivo/${dados.evento.id}?aba=resultados`}>
                <Button variant="outline" size="sm" icon={<ArrowLeft />}>
                  Resultados
                </Button>
              </Link>
            }
          />
        </div>

        <div className="lc-card flex flex-wrap items-center gap-6 p-5">
          <div className="min-w-[260px] flex-1 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: sit.cor }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: sit.cor }} />
                {sit.rotulo}
              </span>
              <span className="tabular-nums text-[var(--muted-foreground)]">
                {sit.rotulo === "Agendada" ? "ainda não começou" : `${formatarTempo(Math.min(decorrido, duracao))} / ${formatarTempo(duracao)}`}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--hover)]">
              <div className="h-full rounded-full bg-[var(--text-title)]" style={{ width: `${sit.rotulo === "Agendada" ? 0 : progresso}%` }} />
            </div>
          </div>
          {[
            [dados.numeros.presentes, "na sala agora"],
            [dados.numeros.entraram, "entraram"],
            [dados.numeros.inscritos, "inscritos"],
          ].map(([v, l]) => (
            <div key={String(l)} className="min-w-[90px]">
              <p className="text-2xl font-bold tabular-nums text-[var(--text-title)]">{v}</p>
              <p className="text-xs text-[var(--muted-foreground)]">{l}</p>
            </div>
          ))}
          {simulados !== null && sit.rotulo === "No ar" && (
            <div className="min-w-[90px] border-l border-dashed border-[var(--border)] pl-6" title="Número da audiência simulada mostrado na sala. Não entra nos resultados.">
              <p className="text-2xl font-bold tabular-nums text-[var(--muted-foreground)]">{simulados.toLocaleString("pt-BR")}</p>
              <p className="text-xs text-[var(--muted-foreground)]">simulados · demonstração</p>
            </div>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="lc-card flex h-[640px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Chat da sessão</h2>
              <span className="text-[11px] text-[var(--muted-foreground)]">“Programada” só aparece aqui, não para o público</span>
            </div>
            {dados.fixado && (
              <div className="flex items-start gap-2 border-b border-[var(--border)] px-5 py-3 text-xs text-[var(--muted-foreground)]">
                <Pin size={14} className="mt-0.5 shrink-0 text-orange-400" />
                <span>
                  Fixado: <span className="text-[var(--text-title)]">{dados.fixado.texto}</span>
                </span>
              </div>
            )}
            <div ref={chatRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {mensagens.length === 0 && <p className="pt-10 text-center text-xs text-[var(--muted-foreground)]">Sem mensagens ainda.</p>}
              {mensagens.map((m) => (
                <div key={m.id} className="space-y-0.5">
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                    <b className="text-[var(--text-title)]">{m.autor}</b>
                    {m.selo && <span className="rounded bg-[var(--hover)] px-1 text-[10px] font-semibold uppercase">{m.selo}</span>}
                    {m.programada && <span className="rounded border border-[var(--border)] px-1 text-[10px] font-semibold uppercase">Programada</span>}
                    {m.oculta && <span className="rounded bg-red-500/15 px-1 text-[10px] font-semibold uppercase text-red-400">Oculta · palavra bloqueada</span>}
                    {hora(m.em)}
                  </p>
                  <p className="break-words text-sm text-[var(--text-title)]">{m.texto}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-[var(--border)] px-5 py-3">
              <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                Responder como
                <select className="lc-form-control h-7 rounded-lg px-2 text-xs" value={como} onChange={(e) => setComo(e.target.value === "eu" ? "eu" : "apresentador")}>
                  <option value="apresentador">{dados.evento.apresentador_nome || "Apresentador"} (selo Apresentador)</option>
                  <option value="eu">Eu (selo Equipe)</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="Mensagem para a sala"
                  className={`${inputClass} min-w-0 flex-1`}
                  value={texto}
                  maxLength={500}
                  disabled={sit.rotulo !== "No ar"}
                  placeholder={sit.rotulo === "No ar" ? "Escreva para a sala…" : "O chat só recebe mensagens com a sessão no ar"}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void enviar();
                  }}
                />
                <Button icon={<Send />} disabled={sit.rotulo !== "No ar" || !texto.trim()} onClick={() => void enviar()}>
                  Enviar
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="lc-card flex max-h-[460px] flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
                <h2 className="text-sm font-semibold text-[var(--text-title)]">Perguntas</h2>
                <span className="text-xs text-[var(--muted-foreground)]">{pendentes} sem resposta</span>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                {dados.perguntas.length === 0 && <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">Nenhuma pergunta ainda.</p>}
                {dados.perguntas.map((p) => (
                  <div key={p.id} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
                    <p className="text-xs text-[var(--muted-foreground)]">
                      <b className="text-[var(--text-title)]">{p.autor}</b> · {hora(p.em)}
                    </p>
                    <p className="text-sm text-[var(--text-title)]">{p.texto}</p>
                    {p.resposta ? (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Respondida por {p.respondida_por}: <span className="text-[var(--text-title)]">{p.resposta}</span>
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          aria-label="Resposta"
                          className={`${inputClass} h-8 min-w-0 flex-1 text-xs`}
                          placeholder="Resposta pública"
                          value={respostas[p.id] ?? ""}
                          onChange={(e) => setRespostas((r) => ({ ...r, [p.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void responder(p.id);
                          }}
                        />
                        <Button size="sm" onClick={() => void responder(p.id)}>
                          Responder
                        </Button>
                      </div>
                    )}
                    {p.whatsapp && (
                      <a
                        href={`https://wa.me/${p.whatsapp.replace(/\D/g, "").replace(/^(?!55)/, "55")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]"
                      >
                        <MessageCircle size={13} /> Chamar no WhatsApp
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="lc-card space-y-2 p-5">
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Próximas ações do roteiro</h2>
              {dados.proximas.length === 0 && <p className="text-xs text-[var(--muted-foreground)]">Nenhuma pela frente.</p>}
              {dados.proximas.map((r) => (
                <div key={r.id} className="flex gap-3 border-t border-[var(--border)] pt-2 text-xs">
                  <span className="w-14 shrink-0 font-semibold tabular-nums text-[var(--text-title)]">{formatarTempo(r.segundo)}</span>
                  <span className="text-[var(--muted-foreground)]">
                    {r.tipo === "fixar" ? "Fixar: " : r.tipo === "desafixar" ? "Desafixar" : `${r.autor_nome}: `}
                    <span className="text-[var(--text-title)]">{r.texto}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
