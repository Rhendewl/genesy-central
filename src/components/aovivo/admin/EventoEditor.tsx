"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, BarChart3, Copy, ExternalLink, LayoutTemplate, ListVideo, MonitorPlay, Plug, Trash2, UploadCloud, Users } from "lucide-react";
import { toast } from "sonner";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { SELOS_PRONTOS, formatarTempo, lerTempo, rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoUrlPublica } from "@/lib/aovivo/host";
import { listaPalavras } from "@/lib/aovivo/moderacao";
import type { AoVivoEvento, AoVivoLembretes } from "@/lib/aovivo/types";
import { aoVivoApi, type EventoCompleto } from "./api";
import { LeadOriginSelector } from "@/components/crm/LeadOriginSelector";
import { InscritosTab } from "./InscritosTab";
import { ResultadosTab } from "./ResultadosTab";
import { RoteiroTab } from "./RoteiroTab";
import { BannerUpload, ListaBeneficios } from "./CamposPagina";
import { SessoesEditor } from "./SessoesEditor";
import { Bloco, IndicadorSalvo, LinhaOpcao, PreviaVideo, Segmentos } from "./ui";

type Aba = "inscricao" | "transmissao" | "integracoes" | "roteiro" | "inscritos" | "resultados";

const ABAS: { key: Aba; label: string; icon: typeof ListVideo }[] = [
  { key: "inscricao", label: "Página de inscrição", icon: LayoutTemplate },
  { key: "transmissao", label: "Transmissão", icon: MonitorPlay },
  { key: "integracoes", label: "Integrações", icon: Plug },
  { key: "roteiro", label: "Roteiro", icon: ListVideo },
  { key: "inscritos", label: "Inscritos", icon: Users },
  { key: "resultados", label: "Resultados", icon: BarChart3 },
];

const campo = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";

function Rotulo({ children, dica }: { children: React.ReactNode; dica?: string }) {
  return (
    <span className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
      {children}
      {dica && <span className="ml-1 font-normal opacity-70">· {dica}</span>}
    </span>
  );
}

export function EventoEditor({ id }: { id: string }) {
  const router = useRouter();
  const [dados, setDados] = useState<EventoCompleto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("inscricao");
  const [ev, setEv] = useState<AoVivoEvento | null>(null);
  const [salvo, setSalvo] = useState<"parado" | "salvando" | "salvo" | "erro">("parado");
  const [duracaoTexto, setDuracaoTexto] = useState("");
  const [seloLivre, setSeloLivre] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const [aplicandoOrigem, setAplicandoOrigem] = useState(false);
  const pendente = useRef<Record<string, unknown>>({});

  const carregar = useCallback(async () => {
    try {
      const json = await aoVivoApi<EventoCompleto>(`/${id}`);
      setDados(json);
      setEv((atual) => atual ?? json.evento);
      setDuracaoTexto((atual) => atual || (json.evento.video_duracao_seg ? formatarTempo(json.evento.video_duracao_seg) : ""));
      setSeloLivre((atual) => atual || (Boolean(json.evento.selo) && !SELOS_PRONTOS.includes(json.evento.selo)));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [id]);

  useEffect(() => {
    void carregar();
    const inicial = new URLSearchParams(window.location.search).get("aba");
    if (inicial && ABAS.some((a) => a.key === inicial)) setAba(inicial as Aba);
  }, [carregar]);

  function trocarAba(nova: Aba) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "inscricao") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(null, "", url);
  }

  const [sujo, setSujo] = useState(false);

  /** Manda para o ar o que foi mudado no rascunho. */
  const publicar = useCallback(async () => {
    const corpo = pendente.current;
    if (!Object.keys(corpo).length) return;
    setSalvo("salvando");
    try {
      const json = await aoVivoApi<{ evento: AoVivoEvento }>(`/${id}`, "PATCH", corpo);
      pendente.current = {};
      setSujo(false);
      setDados((d) => (d ? { ...d, evento: json.evento } : d));
      setSalvo("salvo");
      toast.success("Alterações publicadas");
    } catch (e) {
      setSalvo("erro");
      toast.error(e instanceof Error ? e.message : "Não foi possível publicar");
    }
  }, [id]);

  /** Põe a origem publicada do evento nos leads que já vieram dele. */
  const aplicarOrigem = useCallback(async () => {
    setAplicandoOrigem(true);
    try {
      const r = await aoVivoApi<{ atualizados: number }>(`/${id}/inscritos`, "POST", { acao: "aplicar_origem" });
      toast.success(r.atualizados === 1 ? "Origem aplicada a 1 lead" : `Origem aplicada a ${r.atualizados} leads`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível aplicar");
    } finally {
      setAplicandoOrigem(false);
    }
  }, [id]);

  /** Muda só na tela; vai para o ar no botão "Publicar alterações". */
  const mudar = useCallback((parcial: Partial<AoVivoEvento>) => {
    setEv((r) => (r ? { ...r, ...parcial } : r));
    pendente.current = { ...pendente.current, ...parcial };
    setSujo(true);
    setSalvo("parado");
  }, []);

  /** Publicado / Rascunho vale na hora, sem esperar o botão. */
  const alternarPublicado = useCallback(
    async (valor: boolean) => {
      setEv((r) => (r ? { ...r, publicado: valor } : r));
      try {
        const json = await aoVivoApi<{ evento: AoVivoEvento }>(`/${id}`, "PATCH", { publicado: valor });
        setDados((d) => (d ? { ...d, evento: json.evento } : d));
        toast.success(valor ? "Página publicada" : "Página fora do ar");
      } catch (e) {
        setEv((r) => (r ? { ...r, publicado: !valor } : r));
        toast.error(e instanceof Error ? e.message : "Não foi possível mudar");
      }
    },
    [id],
  );

  function descartar() {
    if (!dados) return;
    pendente.current = {};
    setSujo(false);
    setEv(dados.evento);
    setDuracaoTexto(dados.evento.video_duracao_seg ? formatarTempo(dados.evento.video_duracao_seg) : "");
  }

  // Aviso ao sair da página com alterações não publicadas.
  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  if (!dados || !ev) {
    return (
      <div className="dashboard-geral-bg">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
          {erro ? <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div> : <div className="lc-card h-72 animate-pulse rounded-2xl" />}
        </div>
      </div>
    );
  }

  const urlPublica = aoVivoUrlPublica(dados.evento.slug);
  const proxima = dados.sessoes.find((s) => Date.parse(s.fim) > Date.now());
  const pipeline = dados.pipelines.find((p) => p.crm_stages.some((s) => s.id === ev.crm_stage_id)) ?? null;
  const urlVenda = dados.evento.webhook_chave ? aoVivoUrlPublica(`api/assista/venda/${dados.evento.webhook_chave}`) : null;
  const lembretes = ev.lembretes;
  const mudarLembrete = (parcial: Partial<AoVivoLembretes>) => mudar({ lembretes: { ...lembretes, ...parcial } });

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 pt-4 sm:px-6 sm:pt-6">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Link href="/ao-vivo" className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
              <ArrowLeft size={13} /> Ao Vivo
            </Link>
            <input
              aria-label="Nome da aula"
              value={ev.titulo}
              onChange={(e) => mudar({ titulo: e.target.value })}
              className="w-full bg-transparent text-xl font-bold tracking-tight text-[var(--text-title)] outline-none sm:text-2xl"
              style={{ letterSpacing: "-0.02em" }}
            />
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
              <span>{proxima ? (Date.parse(proxima.inicio) <= Date.now() ? "No ar agora" : `Próxima: ${rotuloSessao(proxima.inicio)}`) : "Nenhuma transmissão marcada"}</span>
              {sujo ? <span className="font-medium text-amber-400">Alterações não publicadas</span> : <IndicadorSalvo estado={salvo} />}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void alternarPublicado(!ev.publicado)}
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
              style={{
                borderColor: ev.publicado ? "rgba(52,211,153,.35)" : "var(--border)",
                color: ev.publicado ? "#34d399" : "var(--muted-foreground)",
                background: ev.publicado ? "rgba(52,211,153,.08)" : "transparent",
              }}
              title={ev.publicado ? "Clique para tirar do ar" : "Clique para publicar"}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: ev.publicado ? "#34d399" : "var(--muted-foreground)" }} />
              {ev.publicado ? "Publicado" : "Rascunho"}
            </button>
            <button
              type="button"
              disabled={!sujo || salvo === "salvando"}
              onClick={() => void publicar()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-title)] px-3.5 py-1.5 text-xs font-semibold text-[var(--background)] transition hover:opacity-90 disabled:opacity-35"
            >
              <UploadCloud size={13} /> {salvo === "salvando" ? "Publicando…" : "Publicar alterações"}
            </button>
            <button
              type="button"
              className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              onClick={() => {
                void navigator.clipboard.writeText(urlPublica);
                toast.success("Link de inscrição copiado");
              }}
            >
              <Copy size={13} /> Copiar link
            </button>
            <a href={`/assista/${dados.evento.slug}`} target="_blank" rel="noreferrer" className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
              <ExternalLink size={13} /> Ver página
            </a>
          </div>
        </div>

        {/* Abas */}
        <div className="flex gap-1 overflow-x-auto">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => trocarAba(key)}
              className="relative flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition"
              style={{ color: aba === key ? "var(--text-title)" : "var(--muted-foreground)" }}
            >
              {aba === key && <motion.span layoutId="aovivo-aba" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-xl" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <Icon size={15} className="relative" />
              <span className="relative">{label}</span>
              {key === "roteiro" && <span className="relative rounded-full bg-[var(--card)] px-1.5 text-[11px] tabular-nums">{dados.roteiro.length}</span>}
              {key === "inscritos" && <span className="relative rounded-full bg-[var(--card)] px-1.5 text-[11px] tabular-nums">{dados.resultados.inscritos}</span>}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={aba} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {aba === "inscricao" && (
              <div className="grid gap-6 lg:grid-cols-2">
                <Bloco titulo="Endereço e apresentação" descricao="Como a página aparece e quem apresenta.">
                  <div className="space-y-4">
                    <div>
                      <Rotulo dica="opcional">Banner</Rotulo>
                      <BannerUpload eventoId={id} valor={ev.banner_url} onChange={(url) => mudar({ banner_url: url })} />
                    </div>
                    <label className="block">
                      <Rotulo>Endereço</Rotulo>
                      <div className="flex items-center rounded-xl border border-[var(--border)] pl-3 focus-within:border-[var(--text-title)]">
                        <span className="shrink-0 text-xs text-[var(--muted-foreground)]">aovivo.genesycompany.com/</span>
                        <input className="h-10 w-full bg-transparent px-1 text-sm text-[var(--text-title)] outline-none" value={ev.slug} onChange={(e) => mudar({ slug: e.target.value.toLowerCase() })} />
                      </div>
                    </label>
                    <label className="block">
                      <Rotulo>Apresentador</Rotulo>
                      <input className={campo} value={ev.apresentador_nome} onChange={(e) => mudar({ apresentador_nome: e.target.value })} />
                    </label>
                  </div>
                </Bloco>

                <Bloco titulo="Conteúdo" descricao="O texto e os benefícios que aparecem antes da inscrição.">
                  <div className="space-y-4">
                    <label className="block">
                      <Rotulo dica="aparece na inscrição">Descrição</Rotulo>
                      <textarea className="lc-form-control min-h-[96px] w-full rounded-xl px-3 py-2.5 text-sm leading-6" value={ev.descricao} onChange={(e) => mudar({ descricao: e.target.value })} />
                    </label>
                    <div>
                      <Rotulo dica="até 10, aparecem com um check">O que a pessoa vai aprender / ganhar</Rotulo>
                      <ListaBeneficios valor={ev.beneficios} onChange={(b) => mudar({ beneficios: b })} />
                    </div>
                  </div>
                </Bloco>
              </div>
            )}

            {aba === "transmissao" && (
              <div className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  <SessoesEditor eventoId={id} sessoes={dados.sessoes} duracaoSeg={ev.video_duracao_seg} onMudou={() => void carregar()} />

                  <Bloco titulo="Vídeo" descricao="Link direto do MP4 ou da playlist HLS (.m3u8), como os do Bunny Stream ou Panda Video. YouTube não serve.">
                    <div className="space-y-4">
                      <input aria-label="Link do vídeo" className={campo} value={ev.video_url} onChange={(e) => mudar({ video_url: e.target.value.trim() })} placeholder="https://…/video.m3u8" />
                      <PreviaVideo
                        url={ev.video_url}
                        onDuracao={(s) => {
                          if (s !== ev.video_duracao_seg) {
                            setDuracaoTexto(formatarTempo(s));
                            mudar({ video_duracao_seg: s });
                          }
                        }}
                      />
                      <label className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
                        Duração
                        <input
                          className="lc-form-control h-8 w-28 rounded-lg px-2 text-sm"
                          value={duracaoTexto}
                          placeholder="1:12:30"
                          onChange={(e) => {
                            setDuracaoTexto(e.target.value);
                            const s = lerTempo(e.target.value);
                            if (s !== null) mudar({ video_duracao_seg: s });
                          }}
                        />
                        <span className="opacity-70">preenchida sozinha quando o vídeo carrega</span>
                      </label>
                    </div>
                  </Bloco>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Bloco titulo="Sala">
                    <div className="space-y-5">
                      <div>
                        <Rotulo>Selo ao lado do título</Rotulo>
                        <div className="flex flex-wrap gap-1.5">
                          {[...SELOS_PRONTOS, ""].map((s) => {
                            const ativo = !seloLivre && ev.selo === s;
                            return (
                              <button
                                key={s || "nenhum"}
                                type="button"
                                onClick={() => {
                                  setSeloLivre(false);
                                  mudar({ selo: s });
                                }}
                                className="rounded-full border px-3 py-1 text-xs transition"
                                style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", color: ativo ? "var(--text-title)" : "var(--muted-foreground)", background: ativo ? "var(--hover)" : "transparent" }}
                              >
                                {s || "Sem selo"}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => setSeloLivre(true)}
                            className="rounded-full border px-3 py-1 text-xs transition"
                            style={{ borderColor: seloLivre ? "var(--text-title)" : "var(--border)", color: seloLivre ? "var(--text-title)" : "var(--muted-foreground)" }}
                          >
                            Outro…
                          </button>
                        </div>
                        {seloLivre && <input autoFocus aria-label="Texto do selo" maxLength={24} className={`${campo} mt-2`} value={ev.selo} onChange={(e) => mudar({ selo: e.target.value })} placeholder="Ex.: Aula 2" />}
                        <div className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2.5">
                          <span className="truncate text-sm font-semibold text-slate-900">{ev.titulo || "Título da aula"}</span>
                          {ev.selo && <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">● {ev.selo}</span>}
                        </div>
                      </div>
                      <div>
                        <Rotulo dica="a pessoa pode trocar">Tema da página</Rotulo>
                        <Segmentos
                          valor={ev.tema_padrao}
                          opcoes={[
                            { valor: "claro", rotulo: "Claro" },
                            { valor: "escuro", rotulo: "Escuro" },
                          ]}
                          onChange={(v) => mudar({ tema_padrao: v })}
                        />
                      </div>
                    </div>
                  </Bloco>

                  <Bloco titulo="Moderação do chat" descricao="Entende disfarces como f4ke, v1ad0 e f a k e.">
                    <div className="space-y-4">
                      <label className="block">
                        <Rotulo dica="separadas por vírgula">Palavras bloqueadas no chat</Rotulo>
                        <textarea
                          className="lc-form-control min-h-[110px] w-full rounded-xl px-3 py-2.5 text-sm leading-6"
                          value={ev.palavras_bloqueadas}
                          onChange={(e) => mudar({ palavras_bloqueadas: e.target.value })}
                          placeholder="golpe, pirâmide, reembolso, não funciona"
                        />
                        <span className="mt-1.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">
                          {listaPalavras(ev.palavras_bloqueadas).length} palavras. A mensagem com alguma delas aparece só para quem enviou; no painel ela fica marcada como oculta.
                        </span>
                      </label>
                    </div>
                  </Bloco>
                </div>
              </div>
            )}

            {aba === "integracoes" && (
              <div className="grid gap-6 lg:grid-cols-2">
                <Bloco titulo="CRM, pixel e vendas" descricao="Para onde vão os inscritos e as compras.">
                  <div className="space-y-5">
                    <div>
                      <Rotulo dica="cada inscrição vira um lead">Enviar inscritos ao CRM</Rotulo>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          aria-label="Pipeline do CRM"
                          className={campo}
                          value={pipeline?.id ?? ""}
                          onChange={(e) => {
                            const p = dados.pipelines.find((x) => x.id === e.target.value);
                            const primeira = p?.crm_stages.filter((s) => s.is_active).sort((a, b) => a.order_index - b.order_index)[0];
                            mudar({ crm_stage_id: primeira?.id ?? null });
                          }}
                        >
                          <option value="">Não enviar</option>
                          {dados.pipelines.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        {pipeline && (
                          <select aria-label="Etapa do CRM" className={campo} value={ev.crm_stage_id ?? ""} onChange={(e) => mudar({ crm_stage_id: e.target.value || null })}>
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
                      <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">As perguntas feitas na sala entram como nota no lead.</p>
                    </div>

                    <div className="border-t border-[var(--border)] pt-4">
                      <Rotulo dica="só desta transmissão, para filtrar no CRM">Origem dos leads</Rotulo>
                      <LeadOriginSelector value={ev.crm_origin_id} onChange={(originId) => mudar({ crm_origin_id: originId })} placeholder="Ao Vivo (sem origem própria)" />
                      <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">
                        Crie uma origem com o nome desta transmissão (ex.: “Live 10/12”). Os novos inscritos entram no CRM com ela.
                      </p>
                      {dados.evento.crm_origin_id && dados.evento.crm_origin_id === ev.crm_origin_id && (
                        <button type="button" disabled={aplicandoOrigem} onClick={() => void aplicarOrigem()} className="mt-2 text-[11px] font-medium text-[var(--text-title)] underline-offset-4 hover:underline disabled:opacity-50">
                          {aplicandoOrigem ? "Aplicando…" : "Aplicar também aos leads que já vieram deste evento"}
                        </button>
                      )}
                    </div>

                    <label className="block border-t border-[var(--border)] pt-4">
                      <Rotulo dica="Lead na inscrição, ViewContent na sala, InitiateCheckout no botão da oferta">Pixel do Meta</Rotulo>
                      <input className={campo} inputMode="numeric" value={ev.meta_pixel_id ?? ""} onChange={(e) => mudar({ meta_pixel_id: e.target.value })} placeholder="ID do pixel" />
                    </label>

                    {urlVenda && (
                      <div className="border-t border-[var(--border)] pt-4">
                        <Rotulo dica="cole no webhook do seu checkout">Vendas</Rotulo>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(urlVenda);
                            toast.success("Endereço do webhook copiado");
                          }}
                          className="flex w-full items-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-3 py-2.5 text-left text-xs text-[var(--muted-foreground)] transition hover:bg-[var(--hover)]"
                        >
                          <Copy size={13} className="shrink-0" />
                          <span className="truncate">{urlVenda}</span>
                        </button>
                        <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">Hotmart, Kiwify, Eduzz e outros: a compra aprovada é ligada à inscrição pelo e-mail ou WhatsApp.</p>
                      </div>
                    )}
                  </div>
                </Bloco>

                <Bloco titulo="WhatsApp" descricao="Lembretes automáticos para quem se inscreveu.">
                  <div className="-mx-3">
                    <LinhaOpcao
                      titulo="Lembretes no WhatsApp"
                      descricao={dados.whatsapp_configurado ? "Enviados pelo número da nutrição do site, com o link pessoal." : "O WhatsApp da plataforma (AstraCalls) não está configurado."}
                      ligado={lembretes.ativo}
                      desativado={!dados.whatsapp_configurado}
                      onChange={(v) => mudarLembrete({ ativo: v })}
                    />
                    {lembretes.ativo && (
                      <div className="ml-3 mt-1 border-l border-[var(--border)] pl-2">
                        <LinhaOpcao titulo="Confirmação da inscrição" ligado={lembretes.confirmacao} onChange={(v) => mudarLembrete({ confirmacao: v })} />
                        <LinhaOpcao titulo="Um dia antes" descricao="Só para quem se inscreveu com antecedência" ligado={lembretes.dia} onChange={(v) => mudarLembrete({ dia: v })} />
                        <LinhaOpcao titulo="Uma hora antes" ligado={lembretes.hora} onChange={(v) => mudarLembrete({ hora: v })} />
                        <LinhaOpcao titulo="Quando começar" descricao="Só para quem ainda não entrou" ligado={lembretes.inicio} onChange={(v) => mudarLembrete({ inicio: v })} />
                      </div>
                    )}
                  </div>
                </Bloco>
              </div>
            )}

            {(aba === "inscricao" || aba === "transmissao" || aba === "integracoes") && (
              <div className="mt-8 flex justify-end">
                <button type="button" onClick={() => setExcluir(true)} className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-red-400">
                    <Trash2 size={13} /> Excluir evento
                  </button>
              </div>
            )}

            {aba === "roteiro" && <RoteiroTab evento={ev} roteiro={dados.roteiro} equipe={dados.equipe} equipeExtra={dados.equipe_extra ?? []} onMudou={carregar} />}
            {aba === "inscritos" && <InscritosTab eventoId={id} tituloEvento={ev.titulo} sessoes={dados.sessoes} />}
            {aba === "resultados" && <ResultadosTab dados={dados} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {sujo && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--background)] py-2 pl-4 pr-2 shadow-2xl"
          >
            <span className="text-sm text-[var(--text-title)]">Alterações não publicadas</span>
            <button type="button" onClick={descartar} className="rounded-xl px-3 py-2 text-xs text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
              Descartar
            </button>
            <button
              type="button"
              disabled={salvo === "salvando"}
              onClick={() => void publicar()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-title)] px-4 py-2 text-xs font-semibold text-[var(--background)] transition hover:opacity-90 disabled:opacity-50"
            >
              <UploadCloud size={14} /> {salvo === "salvando" ? "Publicando…" : "Publicar alterações"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmActionModal
        open={excluir}
        title="Excluir evento?"
        description="Apaga o evento, o roteiro, as transmissões, inscrições e mensagens. Os leads que já foram para o CRM continuam lá. Não dá para desfazer."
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
