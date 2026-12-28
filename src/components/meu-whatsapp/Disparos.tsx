"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Eye, Pause, Play, Plus, QrCode, Send, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import type { OpcoesPublico } from "@/lib/whatsapp-central/opcoes-server";
import { Cartao, Etiqueta, VERDE, Vazio, type Tom } from "@/components/whatsapp-central/pecas";
import { Formatado } from "@/components/whatsapp-central/EditorPostagem";
import { RITMOS, descreverSelecao, type Disparo, type Item } from "@/lib/whatsapp-corretor/disparos-rules";
import { mwApi, quando, type Conexao } from "./api";
import { NovoDisparo } from "./NovoDisparo";

const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  agendado: { rotulo: "Agendado", tom: "azul" },
  enviando: { rotulo: "Enviando", tom: "verde" },
  pausado: { rotulo: "Pausado", tom: "ambar" },
  concluido: { rotulo: "Concluído", tom: "neutro" },
  cancelado: { rotulo: "Cancelado", tom: "neutro" },
};
const ITEM: Record<string, { rotulo: string; tom: Tom }> = {
  fila: { rotulo: "Na fila", tom: "azul" }, enviado: { rotulo: "Enviado", tom: "verde" }, falhou: { rotulo: "Falhou", tom: "vermelho" }, pulado: { rotulo: "Pulado", tom: "neutro" },
};

export function Disparos({ corretor }: { corretor: string | null }) {
  const [dados, setDados] = useState<{ disparos: Disparo[]; opcoes: OpcoesPublico; conexao: Conexao; alvo: { proprio: boolean; nome: string } } | null>(null);
  const [novo, setNovo] = useState(false);
  const [detalhe, setDetalhe] = useState<{ disparo: Disparo; itens: Item[] } | null>(null);
  const [cancelar, setCancelar] = useState<Disparo | null>(null);
  const [apagar, setApagar] = useState<Disparo | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const q = corretor ? `?corretor=${corretor}` : "";
  const carregar = useCallback(async () => {
    try {
      setDados(await mwApi(`/disparos${q}`));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar");
    }
  }, [q]);
  useEffect(() => { void carregar(); }, [carregar]);

  // Enquanto algo está saindo, atualiza sozinho.
  useEffect(() => {
    if (!dados?.disparos.some((d) => d.status === "enviando" || d.status === "agendado")) return;
    const t = setInterval(() => void carregar(), 15_000);
    return () => clearInterval(t);
  }, [dados, carregar]);

  async function acao(d: Disparo, acao: "pausar" | "retomar" | "cancelar") {
    setOcupado(d.id);
    try {
      const r = await mwApi<{ disparo: Disparo }>(`/disparos/${d.id}`, "PATCH", { acao, corretor });
      setDados((x) => (x ? { ...x, disparos: x.disparos.map((y) => (y.id === d.id ? r.disparo : y)) } : x));
      toast.success(acao === "pausar" ? "Disparo pausado" : acao === "retomar" ? "Disparo retomado" : "Disparo cancelado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível");
    } finally {
      setOcupado(null);
    }
  }

  async function remover(d: Disparo) {
    try {
      await mwApi(`/disparos/${d.id}${q}`, "DELETE");
      setDados((x) => (x ? { ...x, disparos: x.disparos.filter((y) => y.id !== d.id) } : x));
      toast.success("Disparo apagado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível apagar");
    }
  }

  async function abrirDetalhe(d: Disparo) {
    try {
      setDetalhe(await mwApi(`/disparos/${d.id}${q}`));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir");
    }
  }

  if (!dados) return <Cartao brilho={0} className="p-6 text-sm text-[var(--muted-foreground)]">Carregando…</Cartao>;
  const { disparos, conexao, opcoes } = dados;
  const desconectado = conexao.estado !== "conectado";
  const nomes = {
    tags: new Map(opcoes.tags.map((t) => [t.id, t.nome])),
    etapas: new Map(opcoes.pipelines.flatMap((p) => p.etapas.map((e) => [e.id, e.nome] as [string, string]))),
  };

  return (
    <div className="space-y-5">
      <Cartao cor={VERDE} brilho={0.14} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text-title)]">Disparos pelo {dados.alvo.proprio ? "seu" : `WhatsApp de ${dados.alvo.nome.split(" ")[0]}`}{dados.alvo.proprio ? " WhatsApp" : ""}</p>
          <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">Uma mensagem para vários leads do CRM, saindo uma de cada vez, em ritmo de gente, com até 3 versões do texto.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {desconectado && <Botao className="w-full justify-center sm:w-auto" variante="sucesso" href="/meu-whatsapp" icone={<QrCode size={13} />}>Conectar o WhatsApp</Botao>}
          <Botao className="w-full justify-center sm:w-auto" variante="primario" icone={<Plus size={14} />} disabled={desconectado} onClick={() => setNovo(true)}>Novo disparo</Botao>
        </div>
      </Cartao>

      {!disparos.length ? (
        <Vazio titulo="Nenhum disparo ainda" texto={desconectado ? "Conecte o WhatsApp na aba Resposta automática para começar." : "Escolha os leads (por etiqueta, etapa, origem, período, parados ou a dedo), escreva até 3 versões da mensagem e deixe sair no ritmo certo."} acao={!desconectado ? <Botao variante="primario" icone={<Plus size={14} />} onClick={() => setNovo(true)}>Criar disparo</Botao> : undefined} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {disparos.map((d) => {
            const s = STATUS[d.status] ?? STATUS.concluido;
            const feitos = d.enviados + d.falhas + d.pulados;
            const pct = d.total ? Math.round((feitos / d.total) * 100) : 0;
            const ativo = d.status === "enviando" || d.status === "agendado";
            return (
              <Cartao key={d.id} cor={ativo ? VERDE : "#94a3b8"} brilho={ativo ? 0.16 : 0.08} className="space-y-4 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text-title)]">{d.nome}</p>
                      <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>
                    </div>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">{descreverSelecao(d.selecao, nomes)} · {RITMOS[d.ritmo].rotulo} · {d.janela_inicio}h às {d.janela_fim}h</p>
                  </div>
                </div>
                {d.variacoes[0] && (
                  <div className="rounded-2xl p-3 text-[13px] leading-5 text-[var(--text-title)]" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    <p className="line-clamp-3 whitespace-pre-wrap break-words"><Formatado texto={d.variacoes[0]} /></p>
                    {(d.variacoes.length > 1 || d.anexo) && <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{d.variacoes.length > 1 ? `${d.variacoes.length} versões` : ""}{d.variacoes.length > 1 && d.anexo ? " · " : ""}{d.anexo ? `com ${d.anexo.tipo === "imagem" ? "foto" : d.anexo.tipo === "video" ? "vídeo" : "arquivo"}` : ""}</p>}
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-title)]"><strong>{d.enviados}</strong> de {d.total} enviados</span>
                    <span className="text-[var(--muted-foreground)]">{d.falhas ? `${d.falhas} falhas · ` : ""}{d.pulados ? `${d.pulados} pulados · ` : ""}{pct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)" }}>
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: VERDE }} />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                  <CalendarClock size={13} />
                  {d.status === "agendado" ? <>Começa {quando(d.agendado_para)}</> : d.iniciado_em ? <>Começou {quando(d.iniciado_em)}{d.concluido_em ? ` · terminou ${quando(d.concluido_em)}` : ""}</> : "—"}
                </div>
                {d.ultimo_erro && <p className="text-xs font-semibold text-amber-400">{d.ultimo_erro}</p>}
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Botao className="w-full justify-center sm:w-auto" icone={<Eye size={13} />} onClick={() => void abrirDetalhe(d)}>Ver leads</Botao>
                  {ativo && <Botao className="w-full justify-center sm:w-auto" icone={<Pause size={13} />} disabled={ocupado === d.id} onClick={() => void acao(d, "pausar")}>Pausar</Botao>}
                  {d.status === "pausado" && <Botao className="w-full justify-center sm:w-auto" variante="sucesso" icone={<Play size={13} />} disabled={ocupado === d.id || desconectado} onClick={() => void acao(d, "retomar")}>Retomar</Botao>}
                  {(ativo || d.status === "pausado") && <Botao className="w-full justify-center sm:w-auto" variante="perigo" icone={<XCircle size={13} />} onClick={() => setCancelar(d)}>Cancelar</Botao>}
                  {(d.status === "concluido" || d.status === "cancelado") && <Botao className="w-full justify-center sm:w-auto" variante="perigo" icone={<Trash2 size={13} />} onClick={() => setApagar(d)}>Apagar</Botao>}
                </div>
              </Cartao>
            );
          })}
        </div>
      )}

      <NovoDisparo aberto={novo} corretor={corretor} opcoes={opcoes} onFechar={() => setNovo(false)} onCriado={(d) => { setNovo(false); setDados((x) => (x ? { ...x, disparos: [d, ...x.disparos] } : x)); }} />

      <AdminModal open={Boolean(detalhe)} onClose={() => setDetalhe(null)} width="max-w-2xl" title={detalhe?.disparo.nome ?? ""} subtitle={detalhe ? `${detalhe.disparo.enviados} de ${detalhe.disparo.total} enviados` : ""}>
        {detalhe && (
          <div className="divide-y divide-[var(--glass-border)]">
            {detalhe.itens.map((i) => {
              const s = ITEM[i.status] ?? ITEM.fila;
              return (
                <div key={i.id} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-3">
                  <span className="min-w-0 flex-1 truncate text-[var(--text-title)]">{i.nome || "Sem nome"} <span className="text-xs text-[var(--muted-foreground)]">· {i.telefone}</span></span>
                  {i.motivo && i.status !== "enviado" && <span className="text-[11px] text-[var(--muted-foreground)] sm:max-w-[40%] sm:truncate">{i.motivo}</span>}
                  <span className="flex items-center gap-2 text-[11px] text-[var(--muted-foreground)]">{i.status === "enviado" ? quando(i.enviado_em, false) : ""}<Etiqueta>{`v${i.variacao + 1}`}</Etiqueta><Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta></span>
                </div>
              );
            })}
          </div>
        )}
      </AdminModal>

      <ConfirmActionModal open={Boolean(cancelar)} title="Cancelar disparo?" description={cancelar ? `Quem ainda não recebeu "${cancelar.nome}" não vai receber. Quem já recebeu, recebeu.` : ""} confirmLabel="Cancelar disparo" onCancel={() => setCancelar(null)} onConfirm={() => { const d = cancelar; setCancelar(null); if (d) void acao(d, "cancelar"); }} />
      <ConfirmActionModal open={Boolean(apagar)} title="Apagar disparo?" description="Some da lista junto com o histórico de quem recebeu." confirmLabel="Apagar" onCancel={() => setApagar(null)} onConfirm={() => { const d = apagar; setApagar(null); if (d) void remover(d); }} />
    </div>
  );
}
