"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, History, Pause, Pencil, Play, Plus, QrCode, Repeat, Send, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Switch } from "@/components/ui/Switch";
import { descreverIntervalo, descreverQuando, type Rotina, type RotinaEnvio } from "@/lib/whatsapp-rotinas/rules";
import { waApi } from "./api";
import { EditorRotina, type GrupoDisponivel } from "./EditorRotina";
import { Formatado } from "./EditorPostagem";
import { Cartao, Etiqueta, VERDE, Vazio, type Tom } from "./pecas";

const FUSO = "America/Fortaleza";
const quando = (iso: string | null | undefined, comDia = true) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO, ...(comDia ? { weekday: "short", day: "2-digit", month: "2-digit" } : {}), hour: "2-digit", minute: "2-digit" }).replace(".", "") : "";

const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  enviada: { rotulo: "Enviada", tom: "verde" },
  parcial: { rotulo: "Parcial", tom: "ambar" },
  falhou: { rotulo: "Falhou", tom: "vermelho" },
  enviando: { rotulo: "Saindo agora", tom: "azul" },
  aguardando: { rotulo: "Aguardando o WhatsApp", tom: "ambar" },
  pulada: { rotulo: "Pulada", tom: "neutro" },
};

interface Sessao { estado: string; conectado: boolean; numero: string | null }

export function Rotinas() {
  const [rotinas, setRotinas] = useState<Rotina[] | null>(null);
  const [envios, setEnvios] = useState<RotinaEnvio[]>([]);
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [astra, setAstra] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [grupos, setGrupos] = useState<GrupoDisponivel[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [editor, setEditor] = useState<{ rotina: Rotina | null } | null>(null);
  const [excluir, setExcluir] = useState<Rotina | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [historicoDe, setHistoricoDe] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ rotinas: Rotina[]; envios: RotinaEnvio[]; sessao: Sessao | null; astracalls: boolean }>("/rotinas");
      setRotinas(j.rotinas);
      setEnvios(j.envios);
      setSessao(j.sessao);
      setAstra(j.astracalls);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
      setRotinas([]);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  // Enquanto alguma rotina está saindo, atualiza sozinho.
  useEffect(() => {
    if (!rotinas?.some((r) => r.ultimo_status === "enviando" || (r.ativa && r.proxima_em && new Date(r.proxima_em).getTime() <= Date.now()))) return;
    const t = setInterval(() => void carregar(), 10_000);
    return () => clearInterval(t);
  }, [rotinas, carregar]);

  async function abrirEditor(rotina: Rotina | null) {
    setEditor({ rotina });
    if (grupos.length) return;
    setCarregandoGrupos(true);
    try {
      const j = await waApi<{ grupos: GrupoDisponivel[] }>("/grupo/grupos");
      setGrupos(j.grupos);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível listar os grupos");
    } finally {
      setCarregandoGrupos(false);
    }
  }

  async function acao(r: Rotina, acao: "ativar" | "pausar" | "enviar_agora", ok: string) {
    setOcupado(r.id);
    try {
      const j = await waApi<{ rotina: Rotina }>(`/rotinas/${r.id}`, "PATCH", { acao });
      setRotinas((lista) => (lista ?? []).map((x) => (x.id === r.id ? j.rotina : x)));
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(null);
    }
  }

  async function remover(r: Rotina) {
    try {
      await waApi(`/rotinas/${r.id}`, "DELETE");
      setRotinas((lista) => (lista ?? []).filter((x) => x.id !== r.id));
      toast.success("Rotina apagada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível apagar");
    }
  }

  if (rotinas === null) return <Cartao brilho={0} className="p-6 text-sm text-[var(--muted-foreground)]">Carregando…</Cartao>;

  const desconectado = sessao ? !sessao.conectado : !astra;
  const enviosDe = (id: string) => envios.filter((e) => e.rotina_id === id);

  return (
    <div className="space-y-5">
      {erro && <Cartao cor="#f87171" className="p-4 text-sm text-red-400">{erro}</Cartao>}

      <Cartao cor={VERDE} brilho={0.14} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[var(--text-title)]">Rotinas de mensagem</p>
            {sessao && <Etiqueta tom={sessao.conectado ? "verde" : "vermelho"}>{sessao.conectado ? `Conectado${sessao.numero ? ` · +${sessao.numero}` : ""}` : "WhatsApp desconectado"}</Etiqueta>}
          </div>
          <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">Mensagens que saem sozinhas, de tempos em tempos, para os grupos que você escolher. Saem pelo mesmo número do grupo e do seu Meu WhatsApp.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {desconectado && <Botao className="w-full justify-center sm:w-auto" variante="sucesso" href="/meu-whatsapp" icone={<QrCode size={13} />}>Conectar em Meu WhatsApp</Botao>}
          <Botao className="w-full justify-center sm:w-auto" variante="primario" icone={<Plus size={14} />} onClick={() => void abrirEditor(null)}>Nova rotina</Botao>
        </div>
      </Cartao>

      {!rotinas.length ? (
        <Vazio titulo="Nenhuma rotina ainda" texto="Crie a primeira: escolha os grupos, o dia e a hora, escreva a mensagem e pronto. Ela sai sozinha toda vez." acao={<Botao variante="primario" icone={<Plus size={14} />} onClick={() => void abrirEditor(null)}>Criar rotina</Botao>} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rotinas.map((r) => {
            const ultimo = r.ultimo_status ? STATUS[r.ultimo_status] ?? STATUS.pulada : null;
            const historico = enviosDe(r.id);
            const aberto = historicoDe === r.id;
            const primeiro = r.blocos[0];
            return (
              <Cartao key={r.id} cor={r.ativa ? VERDE : "#94a3b8"} brilho={r.ativa ? 0.16 : 0.08} className="space-y-4 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text-title)]">{r.nome}</p>
                      {!r.ativa && <Etiqueta>Pausada</Etiqueta>}
                      {ultimo && r.ultimo_status !== "enviada" && <Etiqueta tom={ultimo.tom}>{ultimo.rotulo}</Etiqueta>}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"><Repeat size={12} /> {descreverQuando(r)}{r.destinos.length > 1 ? ` · ${descreverIntervalo(r.intervalo_seg)}` : ""}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"><UsersRound size={12} /> {r.destinos.length} grupo{r.destinos.length > 1 ? "s" : ""}: {r.destinos.slice(0, 3).map((d) => d.nome).join(", ")}{r.destinos.length > 3 ? ` e mais ${r.destinos.length - 3}` : ""}</p>
                  </div>
                  <Switch checked={r.ativa} label={r.ativa ? "Pausar rotina" : "Ligar rotina"} onChange={(v) => { if (ocupado !== r.id) void acao(r, v ? "ativar" : "pausar", v ? "Rotina ligada" : "Rotina pausada"); }} />
                </div>

                {primeiro && (
                  <div className="rounded-2xl p-3 text-[13px] leading-5 text-[var(--text-title)]" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    <p className="line-clamp-3 whitespace-pre-wrap break-words"><Formatado texto={primeiro.tipo === "imagem" && !primeiro.texto ? "📷 Imagem" : primeiro.texto} /></p>
                    {r.blocos.length > 1 && <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">+ {r.blocos.length - 1} bloco{r.blocos.length > 2 ? "s" : ""}</p>}
                  </div>
                )}

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="flex items-center gap-2 text-[var(--muted-foreground)]"><CalendarClock size={13} className="shrink-0" style={{ color: r.ativa ? VERDE : undefined }} /><span>{r.ativa && r.proxima_em ? <>Próxima: <strong className="text-[var(--text-title)]">{quando(r.proxima_em)}</strong></> : "Sem próximo envio (pausada)"}</span></div>
                  <div className="flex items-center gap-2 text-[var(--muted-foreground)]"><History size={13} className="shrink-0" /><span>{r.ultima_em ? <>Última: {quando(r.ultima_em)}</> : "Nunca saiu"}</span></div>
                </div>
                {r.ultimo_erro && <p className="text-xs font-semibold text-amber-400">{r.ultimo_erro}</p>}

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Botao className="w-full justify-center sm:w-auto" icone={<Pencil size={13} />} onClick={() => void abrirEditor(r)}>Editar</Botao>
                  <Botao className="w-full justify-center sm:w-auto" icone={<Send size={13} />} disabled={desconectado || ocupado === r.id} onClick={() => void acao(r, "enviar_agora", "Sai em até 1 minuto")}>Enviar agora</Botao>
                  <Botao className="w-full justify-center sm:w-auto" icone={r.ativa ? <Pause size={13} /> : <Play size={13} />} disabled={ocupado === r.id} onClick={() => void acao(r, r.ativa ? "pausar" : "ativar", r.ativa ? "Rotina pausada" : "Rotina ligada")}>{r.ativa ? "Pausar" : "Ligar"}</Botao>
                  <Botao className="w-full justify-center sm:w-auto" variante="perigo" icone={<Trash2 size={13} />} onClick={() => setExcluir(r)}>Apagar</Botao>
                </div>

                {historico.length > 0 && (
                  <div className="border-t border-[var(--glass-border)] pt-3">
                    <button type="button" className="text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--text-title)]" onClick={() => setHistoricoDe(aberto ? null : r.id)}>
                      {aberto ? "Esconder histórico" : `Ver histórico (${historico.length})`}
                    </button>
                    {aberto && (
                      <div className="mt-2 divide-y divide-[var(--glass-border)]">
                        {historico.map((e) => {
                          const s = STATUS[e.status] ?? STATUS.pulada;
                          const falhas = e.detalhes.filter((d) => !d.ok);
                          return (
                            <div key={e.id} className="py-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[var(--text-title)]">{quando(e.agendada_para)}</span>
                                <span className="flex items-center gap-2 text-[var(--muted-foreground)]">{e.enviados}/{e.total} grupos<Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta></span>
                              </div>
                              {falhas.length > 0 && <p className="mt-1 text-[11px] text-amber-400">{falhas.map((f) => `${f.nome}: ${f.erro ?? "falhou"}`).join(" · ")}</p>}
                              {e.erro && !falhas.length && <p className="mt-1 text-[11px] text-amber-400">{e.erro}</p>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </Cartao>
            );
          })}
        </div>
      )}

      <EditorRotina
        aberto={Boolean(editor)}
        rotina={editor?.rotina ?? null}
        grupos={grupos}
        carregandoGrupos={carregandoGrupos}
        onFechar={() => setEditor(null)}
        onSalvo={(r) => {
          setEditor(null);
          setRotinas((lista) => {
            const atual = lista ?? [];
            return atual.some((x) => x.id === r.id) ? atual.map((x) => (x.id === r.id ? r : x)) : [r, ...atual];
          });
        }}
      />
      <ConfirmActionModal
        open={Boolean(excluir)}
        title="Apagar rotina?"
        description={excluir ? `"${excluir.nome}" para de sair e o histórico dela some. Não dá para desfazer.` : ""}
        confirmLabel="Apagar"
        onCancel={() => setExcluir(null)}
        onConfirm={() => { const r = excluir; setExcluir(null); if (r) void remover(r); }}
      />
    </div>
  );
}
