"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, Copy, ExternalLink, ListVideo, Settings2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Field, StatusChip, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { formatarTempo, lerTempo, rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoUrlPublica } from "@/lib/aovivo/host";
import type { AoVivoAgenda, AoVivoEvento } from "@/lib/aovivo/types";
import { aoVivoApi, type EventoCompleto } from "./api";
import { RoteiroTab } from "./RoteiroTab";
import { SessoesTab } from "./SessoesTab";

type Aba = "geral" | "agenda" | "roteiro" | "sessoes";

const ABAS: { key: Aba; label: string; icon: typeof Settings2 }[] = [
  { key: "geral", label: "Geral", icon: Settings2 },
  { key: "agenda", label: "Agenda e acesso", icon: CalendarClock },
  { key: "roteiro", label: "Roteiro", icon: ListVideo },
  { key: "sessoes", label: "Sessões", icon: Users },
];

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function EventoEditor({ id }: { id: string }) {
  const router = useRouter();
  const [dados, setDados] = useState<EventoCompleto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("geral");
  const [rascunho, setRascunho] = useState<AoVivoEvento | null>(null);
  const [duracaoTexto, setDuracaoTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const json = await aoVivoApi<EventoCompleto>(`/${id}`);
      setDados(json);
      setRascunho((atual) => atual ?? json.evento);
      setDuracaoTexto((atual) => atual || (json.evento.video_duracao_seg ? formatarTempo(json.evento.video_duracao_seg) : ""));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [id]);

  useEffect(() => {
    void carregar();
    const inicial = new URLSearchParams(window.location.search).get("aba");
    if (inicial === "agenda" || inicial === "roteiro" || inicial === "sessoes") setAba(inicial);
  }, [carregar]);

  function trocarAba(nova: Aba) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "geral") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(null, "", url);
  }

  function mudar<K extends keyof AoVivoEvento>(campo: K, valor: AoVivoEvento[K]) {
    setRascunho((r) => (r ? { ...r, [campo]: valor } : r));
  }
  function mudarAgenda(parcial: Partial<AoVivoAgenda>) {
    setRascunho((r) => (r ? { ...r, agenda: { ...r.agenda, ...parcial } } : r));
  }

  async function salvar(extra?: Partial<AoVivoEvento>) {
    if (!rascunho) return;
    const duracao = duracaoTexto.trim() ? lerTempo(duracaoTexto) : 0;
    if (duracao === null) {
      toast.error("Duração inválida. Use o formato 1:12:30 ou 72:30.");
      return;
    }
    setSalvando(true);
    try {
      const corpo = {
        titulo: rascunho.titulo,
        slug: rascunho.slug,
        descricao: rascunho.descricao,
        apresentador_nome: rascunho.apresentador_nome,
        video_url: rascunho.video_url,
        video_duracao_seg: duracao,
        tema_padrao: rascunho.tema_padrao,
        selo: rascunho.selo,
        agenda: rascunho.agenda,
        tolerancia_min: rascunho.tolerancia_min,
        fechar_inscricao_min: rascunho.fechar_inscricao_min,
        crm_stage_id: rascunho.crm_stage_id,
        publicado: rascunho.publicado,
        ...extra,
      };
      const json = await aoVivoApi<{ evento: AoVivoEvento }>(`/${id}`, "PATCH", corpo);
      setRascunho(json.evento);
      toast.success("Salvo");
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  if (!dados || !rascunho) {
    return (
      <div className="dashboard-geral-bg">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
          {erro ? <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div> : <div className="lc-card h-72 animate-pulse" />}
        </div>
      </div>
    );
  }

  const urlPublica = aoVivoUrlPublica(dados.evento.slug);
  const pipeline = dados.pipelines.find((p) => p.crm_stages.some((s) => s.id === rascunho.crm_stage_id)) ?? null;

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title={dados.evento.titulo || "Evento"}
            subtitle={urlPublica.replace(/^https:\/\//, "")}
            actions={
              <>
                <Link href="/ao-vivo">
                  <Button variant="outline" size="sm" icon={<ArrowLeft />}>
                    Eventos
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Copy />}
                  onClick={() => {
                    void navigator.clipboard.writeText(urlPublica);
                    toast.success("Link de inscrição copiado");
                  }}
                >
                  Copiar link
                </Button>
                <a href={`/assista/${dados.evento.slug}`} target="_blank" rel="noreferrer" className="hidden sm:block">
                  <Button variant="outline" size="sm" icon={<ExternalLink />}>
                    Ver página
                  </Button>
                </a>
              </>
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <StatusChip publicado={dados.evento.publicado} />
          <span className="text-xs text-[var(--muted-foreground)]">
            {dados.evento.publicado
              ? dados.proximas[0]
                ? `Próxima sessão aberta: ${rotuloSessao(dados.proximas[0])}`
                : "Nenhuma sessão na agenda"
              : "Rascunho: a página de inscrição não abre até publicar"}
          </span>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => trocarAba(key)}
              className="-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm transition"
              style={{
                borderColor: aba === key ? "var(--text-title)" : "transparent",
                color: aba === key ? "var(--text-title)" : "var(--muted-foreground)",
              }}
            >
              <Icon size={15} />
              {label}
              {key === "roteiro" ? <span className="rounded-full bg-[var(--hover)] px-1.5 text-[11px] tabular-nums">{dados.roteiro.length}</span> : null}
            </button>
          ))}
        </div>

        {aba === "geral" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="lc-card space-y-5 p-5 sm:p-6">
              <Field label="Nome da aula">
                <input className={`${inputClass} w-full`} value={rascunho.titulo} onChange={(e) => mudar("titulo", e.target.value)} />
              </Field>
              <Field label="Endereço" hint="Só letras minúsculas, números e hífen.">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-sm text-[var(--muted-foreground)]">aovivo.genesycompany.com/</span>
                  <input className={`${inputClass} w-full`} value={rascunho.slug} onChange={(e) => mudar("slug", e.target.value.toLowerCase())} />
                </div>
              </Field>
              <Field label="Descrição na página de inscrição">
                <textarea className={`${textareaClass} w-full`} value={rascunho.descricao} onChange={(e) => mudar("descricao", e.target.value)} />
              </Field>
              <Field label="Nome do apresentador" hint="Aparece no vídeo e nas mensagens do roteiro enviadas como apresentador.">
                <input className={`${inputClass} w-full`} value={rascunho.apresentador_nome} onChange={(e) => mudar("apresentador_nome", e.target.value)} />
              </Field>
              <Field label="Link do vídeo" hint="Link direto do arquivo MP4 ou da playlist HLS (.m3u8), como os do Bunny Stream ou Panda Video. Links do YouTube não servem porque não deixam travar o avanço.">
                <input className={`${inputClass} w-full`} value={rascunho.video_url} onChange={(e) => mudar("video_url", e.target.value.trim())} placeholder="https://…/video.m3u8" />
              </Field>
              <Field label="Duração do vídeo" hint="Preenchida sozinha quando o vídeo carrega na prévia. A sessão termina quando o vídeo acaba.">
                <input className={`${inputClass} w-40`} value={duracaoTexto} onChange={(e) => setDuracaoTexto(e.target.value)} placeholder="1:12:30" />
              </Field>
            </div>

            <div className="space-y-6">
              <div className="lc-card space-y-3 p-5">
                <span className="block text-xs font-semibold text-[var(--text-title)]">Prévia do vídeo</span>
                <PreviaVideo
                  url={rascunho.video_url}
                  onDuracao={(s) => {
                    if (!duracaoTexto) setDuracaoTexto(formatarTempo(s));
                  }}
                />
              </div>
              <div className="lc-card space-y-4 p-5">
                <Field label="Tema padrão da página">
                  <select className={`${inputClass} w-full`} value={rascunho.tema_padrao} onChange={(e) => mudar("tema_padrao", e.target.value === "escuro" ? "escuro" : "claro")}>
                    <option value="claro">Claro (a pessoa pode trocar)</option>
                    <option value="escuro">Escuro (a pessoa pode trocar)</option>
                  </select>
                </Field>
                <Field label="Selo ao lado do título" hint="Ex.: Estreia. Deixe vazio para não mostrar.">
                  <input className={`${inputClass} w-full`} value={rascunho.selo} onChange={(e) => mudar("selo", e.target.value)} />
                </Field>
                <Field label="Inscritos vão para o CRM" hint="Cada inscrição vira um lead nesta etapa, com origem Ao Vivo.">
                  <div className="space-y-2">
                    <select
                      className={`${inputClass} w-full`}
                      value={pipeline?.id ?? ""}
                      onChange={(e) => {
                        const p = dados.pipelines.find((x) => x.id === e.target.value);
                        const primeira = p?.crm_stages.filter((s) => s.is_active).sort((a, b) => a.order_index - b.order_index)[0];
                        mudar("crm_stage_id", primeira?.id ?? null);
                      }}
                    >
                      <option value="">Não enviar ao CRM</option>
                      {dados.pipelines.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    {pipeline && (
                      <select className={`${inputClass} w-full`} value={rascunho.crm_stage_id ?? ""} onChange={(e) => mudar("crm_stage_id", e.target.value || null)}>
                        {pipeline.crm_stages
                          .filter((s) => s.is_active)
                          .sort((a, b) => a.order_index - b.order_index)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </Field>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                  <span className="text-sm text-[var(--text-title)]">Publicado</span>
                  <Switch checked={rascunho.publicado} onChange={(v) => mudar("publicado", v)} label="Publicado" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" loading={salvando} onClick={() => void salvar()}>
                  Salvar
                </Button>
                <Button variant="danger" icon={<Trash2 />} onClick={() => setExcluir(true)} aria-label="Excluir evento" />
              </div>
            </div>
          </div>
        )}

        {aba === "agenda" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="lc-card space-y-6 p-5 sm:p-6">
              <div className="flex gap-2">
                {(["fixos", "intervalo"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => mudarAgenda({ modo: m })}
                    className="rounded-lg border px-3 py-1.5 text-sm transition"
                    style={{
                      borderColor: rascunho.agenda.modo === m ? "var(--text-title)" : "var(--border)",
                      color: rascunho.agenda.modo === m ? "var(--text-title)" : "var(--muted-foreground)",
                    }}
                  >
                    {m === "fixos" ? "Horários fixos" : "A cada X minutos"}
                  </button>
                ))}
              </div>

              <Field label="Dias da semana">
                <div className="flex flex-wrap gap-2">
                  {DIAS.map((d, i) => {
                    const ativo = rascunho.agenda.dias.includes(i);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => mudarAgenda({ dias: ativo ? rascunho.agenda.dias.filter((x) => x !== i) : [...rascunho.agenda.dias, i].sort() })}
                        className="h-9 w-12 rounded-lg border text-sm transition"
                        style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", color: ativo ? "var(--text-title)" : "var(--muted-foreground)", background: ativo ? "var(--hover)" : "transparent" }}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </Field>

              {rascunho.agenda.modo === "fixos" ? (
                <Field label="Horários (Fortaleza)">
                  <div className="flex flex-wrap items-center gap-2">
                    {rascunho.agenda.horarios.map((h, i) => (
                      <div key={`${h}-${i}`} className="flex items-center gap-1">
                        <input
                          type="time"
                          className={`${inputClass} w-28`}
                          value={h}
                          onChange={(e) => mudarAgenda({ horarios: rascunho.agenda.horarios.map((x, j) => (j === i ? e.target.value : x)) })}
                        />
                        <button type="button" aria-label="Remover horário" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]" onClick={() => mudarAgenda({ horarios: rascunho.agenda.horarios.filter((_, j) => j !== i) })}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={() => mudarAgenda({ horarios: [...rascunho.agenda.horarios, "20:00"] })}>
                      + horário
                    </Button>
                  </div>
                </Field>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="A cada (minutos)">
                    <input type="number" min={15} className={`${inputClass} w-full`} value={rascunho.agenda.intervaloMin} onChange={(e) => mudarAgenda({ intervaloMin: Number(e.target.value) })} />
                  </Field>
                  <Field label="Primeira sessão">
                    <input type="time" className={`${inputClass} w-full`} value={rascunho.agenda.janelaInicio} onChange={(e) => mudarAgenda({ janelaInicio: e.target.value })} />
                  </Field>
                  <Field label="Última sessão até">
                    <input type="time" className={`${inputClass} w-full`} value={rascunho.agenda.janelaFim} onChange={(e) => mudarAgenda({ janelaFim: e.target.value })} />
                  </Field>
                </div>
              )}

              <div className="grid gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2">
                <Field label="Entrada permitida até (min após o início)" hint="Depois disso, a pessoa é convidada para a próxima sessão. Quem já entrou pode voltar se a conexão cair.">
                  <input type="number" min={0} className={`${inputClass} w-full`} value={rascunho.tolerancia_min} onChange={(e) => mudar("tolerancia_min", Number(e.target.value))} />
                </Field>
                <Field label="Fechar inscrição (min antes)">
                  <input type="number" min={0} className={`${inputClass} w-full`} value={rascunho.fechar_inscricao_min} onChange={(e) => mudar("fechar_inscricao_min", Number(e.target.value))} />
                </Field>
              </div>
            </div>
            <div className="space-y-4">
              <div className="lc-card space-y-2 p-5">
                <span className="block text-xs font-semibold text-[var(--text-title)]">Próximas sessões abertas</span>
                {dados.proximas.length ? (
                  dados.proximas.map((p) => (
                    <p key={p} className="text-sm text-[var(--text-title)]">
                      {rotuloSessao(p)}
                    </p>
                  ))
                ) : (
                  <p className="text-xs text-[var(--muted-foreground)]">Nenhuma. Confira dias e horários.</p>
                )}
                <p className="pt-1 text-[11px] text-[var(--muted-foreground)]">Atualiza depois de salvar.</p>
              </div>
              <Button fullWidth loading={salvando} onClick={() => void salvar()}>
                Salvar agenda
              </Button>
            </div>
          </div>
        )}

        {aba === "roteiro" && <RoteiroTab evento={dados.evento} roteiro={dados.roteiro} equipe={dados.equipe} onMudou={carregar} />}
        {aba === "sessoes" && <SessoesTab sessoes={dados.sessoes} proximas={dados.proximas} />}
      </div>

      <ConfirmActionModal
        open={excluir}
        title="Excluir evento?"
        description="Apaga o evento, o roteiro, as sessões, inscrições e mensagens. Os leads que já foram para o CRM continuam lá. Não dá para desfazer."
        confirmLabel="Excluir"
        onCancel={() => setExcluir(false)}
        onConfirm={async () => {
          try {
            await aoVivoApi(`/${id}`, "DELETE");
            router.push("/ao-vivo");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
          }
        }}
      />
    </div>
  );
}

/** Prévia simples (com controles) para conferir o link e ler a duração. */
export function PreviaVideo({
  url,
  onDuracao,
  onTempo,
  videoRef,
}: {
  url: string;
  onDuracao?: (s: number) => void;
  onTempo?: (s: number) => void;
  videoRef?: React.RefObject<HTMLVideoElement>;
}) {
  const interno = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? interno;
  const [falhou, setFalhou] = useState(false);
  const ehHls = /\.m3u8(\?|$)/i.test(url);

  useEffect(() => {
    setFalhou(false);
    const el = ref.current;
    if (!el || !url || !ehHls || el.canPlayType("application/vnd.apple.mpegurl")) return;
    let destruir: (() => void) | null = null;
    let cancelado = false;
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelado || !Hls.isSupported()) return;
      const hls = new Hls();
      hls.loadSource(url);
      hls.attachMedia(el);
      destruir = () => hls.destroy();
    });
    return () => {
      cancelado = true;
      destruir?.();
    };
  }, [url, ehHls, ref]);

  if (!url) return <div className="flex aspect-video items-center justify-center rounded-xl bg-[var(--hover)] text-xs text-[var(--muted-foreground)]">Cole o link do vídeo</div>;
  return (
    <div className="space-y-2">
      <video
        ref={ref}
        key={url}
        src={ehHls ? undefined : url}
        controls
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-xl bg-black"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) onDuracao?.(Math.round(d));
        }}
        onTimeUpdate={(e) => onTempo?.(e.currentTarget.currentTime)}
        onError={() => setFalhou(true)}
      />
      {falhou && <p className="text-[11px] text-amber-500">Não consegui abrir esse link. Confira se é o link direto do arquivo ou da playlist .m3u8.</p>}
    </div>
  );
}
