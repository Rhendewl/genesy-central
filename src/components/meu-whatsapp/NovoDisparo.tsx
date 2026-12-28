"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Search, Send, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { DateInput, DateTimeInput } from "@/components/ui/DateInput";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { Compositor, Etiqueta, PreviaWhatsapp, SeletorMultiplo, VERDE } from "@/components/whatsapp-central/pecas";
import type { OpcoesPublico } from "@/lib/whatsapp-central/opcoes-server";
import { WA_FILTROS_VAZIOS, type WaFiltros, type WaMidia } from "@/lib/whatsapp-central/types";
import { LIMITE_DIA, MAX_VARIACOES, MODOS, MODO_ROTULO, RITMOS, type Anexo, type Disparo, type Modo, type Ritmo, type Selecao } from "@/lib/whatsapp-corretor/disparos-rules";
import { enviarArquivoCorretor, mwApi } from "./api";

const PERFIS = [{ id: "corretor", nome: "Corretor" }, { id: "imobiliaria", nome: "Imobiliária" }, { id: "construtora", nome: "Construtora" }, { id: "outro", nome: "Outro" }];
const SEM_MIDIA: WaMidia = { midia_tipo: null, midia_url: null, midia_nome: null };
const VARIAVEIS = ["{primeiro_nome}", "{nome}"] as const;
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
const HORAS = Array.from({ length: 25 }, (_, h) => ({ id: String(h), label: `${String(h).padStart(2, "0")}h` }));

interface PublicoResumo { total: number; leads: number; sem_whatsapp: number; repetidos: number; recentes: number; amostra: { nome: string; telefone: string }[] }
interface LeadBusca { id: string; name: string | null; contact: string | null; created_at: string }

function Passo({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-black" style={{ background: VERDE }}>{n}</span>
        <p className="text-sm font-semibold text-[var(--text-title)]">{titulo}</p>
      </div>
      {children}
    </section>
  );
}

export function NovoDisparo({ aberto, corretor, opcoes, onFechar, onCriado }: {
  aberto: boolean;
  corretor: string | null;
  opcoes: OpcoesPublico | null;
  onFechar: () => void;
  onCriado: (d: Disparo) => void;
}) {
  const [nome, setNome] = useState("");
  const [modo, setModo] = useState<Modo>("etiquetas");
  const [filtros, setFiltros] = useState<WaFiltros>(WA_FILTROS_VAZIOS);
  const [de, setDe] = useState(hoje());
  const [ate, setAte] = useState(hoje());
  const [dias, setDias] = useState("30");
  const [pularRecentes, setPularRecentes] = useState(true);
  const [manuais, setManuais] = useState<LeadBusca[]>([]);
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState<LeadBusca[]>([]);
  const [variacoes, setVariacoes] = useState<string[]>([""]);
  const [ativa, setAtiva] = useState(0);
  const [midia, setMidia] = useState<WaMidia>(SEM_MIDIA);
  const [ritmo, setRitmo] = useState<Ritmo>("normal");
  const [janela, setJanela] = useState<[number, number]>([8, 20]);
  const [quando, setQuando] = useState<"agora" | "agendar">("agora");
  const [agendado, setAgendado] = useState("");
  const [publico, setPublico] = useState<PublicoResumo | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [contando, setContando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [criando, setCriando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setNome(""); setModo("etiquetas"); setFiltros(WA_FILTROS_VAZIOS); setManuais([]); setBusca(""); setAchados([]);
    setVariacoes([""]); setAtiva(0); setMidia(SEM_MIDIA); setRitmo("normal"); setJanela([8, 20]); setQuando("agora"); setAgendado("");
    setPublico(null); setMotivo(null); setConfirmar(false); setPularRecentes(true);
  }, [aberto]);

  const selecao: Selecao = useMemo(() => ({
    modo, filtros, de: modo === "periodo" ? de : null, ate: modo === "periodo" ? ate : null,
    dias: modo === "parados" ? Number(dias) || null : null, lead_ids: manuais.map((l) => l.id), pular_recentes: pularRecentes,
  }), [modo, filtros, de, ate, dias, manuais, pularRecentes]);

  // Conta quem recebe sempre que a escolha muda.
  useEffect(() => {
    if (!aberto) return;
    setContando(true);
    const t = setTimeout(() => {
      mwApi<{ publico: PublicoResumo | null; motivo?: string }>("/disparos/publico", "POST", { selecao, corretor })
        .then((j) => { setPublico(j.publico); setMotivo(j.motivo ?? null); })
        .catch((e) => toast.error(e instanceof Error ? e.message : "Erro ao contar"))
        .finally(() => setContando(false));
    }, 500);
    return () => clearTimeout(t);
  }, [aberto, selecao, corretor]);

  // Busca de leads para a escolha manual.
  useEffect(() => {
    if (!aberto || modo !== "manual") return;
    const t = setTimeout(() => {
      mwApi<{ leads: LeadBusca[] }>(`/disparos/leads?q=${encodeURIComponent(busca)}${corretor ? `&corretor=${corretor}` : ""}`).then((j) => setAchados(j.leads)).catch(() => undefined);
    }, 300);
    return () => clearTimeout(t);
  }, [aberto, modo, busca, corretor]);

  const etapas = useMemo(() => (opcoes?.pipelines ?? []).filter((p) => !filtros.pipeline_ids.length || filtros.pipeline_ids.includes(p.id)).flatMap((p) => p.etapas.map((e) => ({ id: e.id, nome: (opcoes?.pipelines.length ?? 0) > 1 ? `${p.nome} › ${e.nome}` : e.nome }))), [opcoes, filtros.pipeline_ids]);
  const tags = useMemo(() => (opcoes?.tags ?? []).filter((t) => !filtros.pipeline_ids.length || filtros.pipeline_ids.includes(t.pipeline_id)), [opcoes, filtros.pipeline_ids]);
  const mudar = (chave: keyof WaFiltros) => (valor: string[]) => setFiltros((f) => ({ ...f, [chave]: valor }));
  const textos = variacoes.map((v) => v.trim()).filter(Boolean);
  const anexo: Anexo | null = midia.midia_url ? { tipo: midia.midia_tipo === "documento" || midia.midia_tipo === "video" ? midia.midia_tipo : "imagem", url: midia.midia_url, nome: midia.midia_nome ?? "arquivo" } : null;
  const pronto = Boolean(publico?.total) && (textos.length > 0 || anexo) && nome.trim() && !contando && (quando === "agora" || agendado);
  const total = publico?.total ?? 0;
  const horasEstimadas = total ? Math.ceil((total * ((RITMOS[ritmo].min + RITMOS[ritmo].max) / 2)) / 3600 * 10) / 10 : 0;
  const diasEstimados = Math.ceil(total / LIMITE_DIA);

  async function criar() {
    setCriando(true);
    try {
      const r = await mwApi<{ disparo: Disparo }>("/disparos", "POST", {
        corretor, nome, selecao, variacoes: textos, anexo, ritmo, janela_inicio: janela[0], janela_fim: janela[1],
        agendado_para: quando === "agendar" && agendado ? new Date(`${agendado}:00-03:00`).toISOString() : null,
      });
      toast.success(`Disparo criado para ${r.disparo.total} leads`);
      onCriado(r.disparo);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar");
    } finally {
      setCriando(false);
      setConfirmar(false);
    }
  }

  return (
    <AdminModal
      open={aberto}
      onClose={onFechar}
      width="max-w-5xl"
      title="Novo disparo"
      subtitle="Sai pelo seu WhatsApp, uma mensagem de cada vez, em ritmo de gente."
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[var(--muted-foreground)]">
            {contando ? "Contando…" : publico ? `${total} ${total === 1 ? "lead recebe" : "leads recebem"}${total ? ` · cerca de ${horasEstimadas < 1 ? `${Math.max(1, Math.round(horasEstimadas * 60))} min` : `${horasEstimadas} h`}${diasEstimados > 1 ? `, em ${diasEstimados} dias` : ""}` : ""}` : motivo ?? ""}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Botao className="w-full justify-center sm:w-auto" onClick={onFechar}>Cancelar</Botao>
            {!confirmar ? (
              <Botao variante="primario" className="w-full justify-center sm:w-auto" icone={<Send size={14} />} disabled={!pronto} onClick={() => setConfirmar(true)}>{quando === "agora" ? "Começar a enviar" : "Agendar disparo"}</Botao>
            ) : (
              <Botao variante="sucesso" className="w-full justify-center sm:w-auto" icone={<Check size={14} />} carregando={criando} onClick={criar}>Confirmar: {total} {total === 1 ? "lead" : "leads"}</Botao>
            )}
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Field label="Nome do disparo" hint="Só para você identificar na lista.">
            <input value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Convite para o plantão de sábado" className={`${inputClass} w-full`} />
          </Field>

          <Passo n={1} titulo="Quem recebe">
            <div className="grid gap-1.5 sm:grid-cols-3">
              {MODOS.map((m) => (
                <button key={m} type="button" onClick={() => { setModo(m); setFiltros(WA_FILTROS_VAZIOS); }} aria-pressed={modo === m}
                  className={`rounded-2xl px-3 py-2.5 text-left transition ${modo === m ? "lc-selecao" : "hover:bg-[color-mix(in_srgb,var(--text-title)_6%,transparent)]"}`}
                  style={modo === m ? undefined : { background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                  <span className="block text-sm font-semibold text-[var(--text-title)]">{MODO_ROTULO[m].rotulo}</span>
                  <span className="block text-[11px] leading-4 text-[var(--muted-foreground)]">{MODO_ROTULO[m].descricao}</span>
                </button>
              ))}
            </div>

            {!opcoes ? (
              <div className="h-20 animate-pulse rounded-2xl" style={{ background: "color-mix(in srgb, var(--text-title) 6%, transparent)" }} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {modo === "etiquetas" && <SeletorMultiplo rotulo="Etiquetas" opcoes={tags} valor={filtros.tags} onChange={mudar("tags")} vazio="Escolher" />}
                {modo === "etapas" && (
                  <>
                    {opcoes.pipelines.length > 1 && <SeletorMultiplo rotulo="Pipeline" opcoes={opcoes.pipelines.map((p) => ({ id: p.id, nome: p.nome }))} valor={filtros.pipeline_ids} onChange={(v) => setFiltros((f) => ({ ...f, pipeline_ids: v, stage_ids: [] }))} />}
                    <SeletorMultiplo rotulo="Etapas" opcoes={etapas} valor={filtros.stage_ids} onChange={mudar("stage_ids")} vazio="Escolher" />
                  </>
                )}
                {modo === "origem" && (
                  <>
                    <SeletorMultiplo rotulo="Origem ou formulário" opcoes={opcoes.origens} valor={filtros.origens} onChange={mudar("origens")} vazio="Escolher" />
                    <SeletorMultiplo rotulo="Campanha" opcoes={opcoes.campanhas} valor={filtros.campanhas} onChange={mudar("campanhas")} vazio="Escolher" />
                  </>
                )}
                {modo === "periodo" && (
                  <>
                    <Field label="Cadastrados de"><DateInput value={de} onChange={(e) => setDe(e.target.value)} className={`${inputClass} w-full`} /></Field>
                    <Field label="até"><DateInput value={ate} onChange={(e) => setAte(e.target.value)} className={`${inputClass} w-full`} /></Field>
                  </>
                )}
                {modo === "parados" && (
                  <Field label="Sem nenhuma movimentação há mais de" hint="Conta a última vez que o lead mudou no CRM (etapa, nota, etiqueta…).">
                    <SearchPicker aria-label="Dias parado" value={dias} onChange={setDias} items={["7", "15", "30", "45", "60", "90", "180"].map((d) => ({ id: d, label: `${d} dias` }))} />
                  </Field>
                )}
                {(modo === "periodo" || modo === "parados") && (
                  <>
                    {opcoes.pipelines.length > 1 && <SeletorMultiplo rotulo="Só do pipeline (opcional)" opcoes={opcoes.pipelines.map((p) => ({ id: p.id, nome: p.nome }))} valor={filtros.pipeline_ids} onChange={(v) => setFiltros((f) => ({ ...f, pipeline_ids: v, stage_ids: [] }))} />}
                    <SeletorMultiplo rotulo="Só das etapas (opcional)" opcoes={etapas} valor={filtros.stage_ids} onChange={mudar("stage_ids")} />
                  </>
                )}
                {modo !== "manual" && modo !== "etapas" && <SeletorMultiplo rotulo="Perfil (opcional)" opcoes={PERFIS} valor={filtros.perfis} onChange={mudar("perfis")} />}
                {opcoes.responsaveis.length > 0 && modo !== "manual" && <SeletorMultiplo rotulo="Responsável (opcional)" opcoes={opcoes.responsaveis} valor={filtros.responsaveis} onChange={mudar("responsaveis")} />}
              </div>
            )}

            {modo === "manual" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar lead por nome ou telefone" className={`${inputClass} w-full !pl-9`} />
                  </div>
                  <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl p-1.5" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    {achados.filter((l) => !manuais.some((m) => m.id === l.id)).map((l) => (
                      <button key={l.id} type="button" onClick={() => setManuais((m) => [...m, l])} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[color-mix(in_srgb,var(--text-title)_6%,transparent)]">
                        <Plus size={13} className="shrink-0 text-[var(--muted-foreground)]" />
                        <span className="min-w-0 flex-1 truncate text-[var(--text-title)]">{l.name || "Sem nome"}</span>
                        <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">{l.contact}</span>
                      </button>
                    ))}
                    {!achados.length && <p className="px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">Nenhum lead encontrado.</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--muted-foreground)]">Marcados ({manuais.length})</p>
                  <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl p-1.5" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    {manuais.map((l) => (
                      <div key={l.id} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm lc-selecao">
                        <span className="min-w-0 flex-1 truncate text-[var(--text-title)]">{l.name || "Sem nome"}</span>
                        <button type="button" aria-label="Remover" onClick={() => setManuais((m) => m.filter((x) => x.id !== l.id))} className="text-[var(--muted-foreground)] hover:text-red-400"><Trash2 size={13} /></button>
                      </div>
                    ))}
                    {!manuais.length && <p className="px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">Busque ao lado e toque para marcar.</p>}
                  </div>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <input type="checkbox" checked={pularRecentes} onChange={(e) => setPularRecentes(e.target.checked)} />
              Pular quem já recebeu mensagem deste número nos últimos 3 dias
            </label>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--glass-border)] pt-3">
              {publico ? (
                <>
                  <span className="text-xl font-bold tabular-nums" style={{ color: VERDE }}><Users size={16} className="mr-1 inline" />{total} {total === 1 ? "lead" : "leads"}</span>
                  <span className="text-xs text-[var(--muted-foreground)]">de {publico.leads} na escolha{contando ? " · atualizando…" : ""}</span>
                  {publico.recentes > 0 && <Etiqueta tom="ambar">{publico.recentes} receberam há pouco</Etiqueta>}
                  {publico.sem_whatsapp > 0 && <Etiqueta>{publico.sem_whatsapp} sem número válido</Etiqueta>}
                  {publico.repetidos > 0 && <Etiqueta>{publico.repetidos} números repetidos</Etiqueta>}
                </>
              ) : (
                <span className="text-xs text-[var(--muted-foreground)]">{contando ? "Contando…" : motivo ?? "Complete a escolha para ver quantos leads recebem."}</span>
              )}
            </div>
          </Passo>

          <Passo n={2} titulo="Mensagem">
            <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">Escreva até {MAX_VARIACOES} versões do mesmo recado. Cada lead recebe uma, alternando. Isso evita que o WhatsApp veja o mesmo texto saindo em série.</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {variacoes.map((v, i) => (
                <button key={i} type="button" onClick={() => setAtiva(i)} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${ativa === i ? "lc-selecao text-[var(--text-title)]" : "lc-capsula text-[var(--muted-foreground)]"}`}>
                  Versão {i + 1}{v.trim() ? <Check size={12} style={{ color: VERDE }} /> : null}
                </button>
              ))}
              {variacoes.length < MAX_VARIACOES && <Botao tamanho="sm" icone={<Plus size={12} />} onClick={() => { setVariacoes((v) => [...v, ""]); setAtiva(variacoes.length); }}>Outra versão</Botao>}
              {variacoes.length > 1 && <Botao tamanho="sm" variante="fantasma" icone={<Trash2 size={12} />} onClick={() => { setVariacoes((v) => v.filter((_, i) => i !== ativa)); setAtiva(0); }}>Remover esta</Botao>}
            </div>
            <Compositor corpo={variacoes[ativa] ?? ""} midia={midia} onCorpo={(t) => setVariacoes((v) => v.map((x, i) => (i === ativa ? t : x)))} onMidia={setMidia} upload={(f) => enviarArquivoCorretor(f, corretor)} variaveis={VARIAVEIS} placeholder={`Versão ${ativa + 1} da mensagem`} />
            {anexo && <p className="text-[11px] text-[var(--muted-foreground)]">O anexo vai junto com o texto, numa mensagem só, para todos os leads.</p>}
          </Passo>

          <Passo n={3} titulo="Ritmo e horário">
            <div className="grid gap-1.5 sm:grid-cols-3">
              {(Object.keys(RITMOS) as Ritmo[]).map((r) => (
                <button key={r} type="button" onClick={() => setRitmo(r)} aria-pressed={ritmo === r}
                  className={`rounded-2xl px-3 py-2.5 text-left ${ritmo === r ? "lc-selecao" : ""}`} style={ritmo === r ? undefined : { background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                  <span className="block text-sm font-semibold text-[var(--text-title)]">{RITMOS[r].rotulo}</span>
                  <span className="block text-[11px] leading-4 text-[var(--muted-foreground)]">{RITMOS[r].descricao}</span>
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Só manda entre" hint="Fora desse horário a fila espera.">
                <div className="flex items-center gap-2">
                  <SearchPicker aria-label="Início" className="flex-1" value={String(janela[0])} onChange={(v) => setJanela([Number(v), janela[1]])} items={HORAS.slice(0, 24)} />
                  <span className="text-xs text-[var(--muted-foreground)]">e</span>
                  <SearchPicker aria-label="Fim" className="flex-1" value={String(janela[1])} onChange={(v) => setJanela([janela[0], Number(v)])} items={HORAS.slice(1)} />
                </div>
              </Field>
              <Field label="Quando começa">
                <div className="lc-capsula inline-flex w-full gap-1 rounded-full p-1">
                  {(["agora", "agendar"] as const).map((q) => (
                    <button key={q} type="button" onClick={() => setQuando(q)} className={`h-8 flex-1 rounded-full text-xs font-semibold ${quando === q ? "lc-selecao text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>{q === "agora" ? "Agora" : "Agendar"}</button>
                  ))}
                </div>
                {quando === "agendar" && <div className="mt-2"><DateTimeInput value={agendado} onChange={(e) => setAgendado(e.target.value)} className={`${inputClass} w-full`} /></div>}
              </Field>
            </div>
            <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">No máximo {LIMITE_DIA} mensagens por dia neste número; o resto continua no dia seguinte. É a conexão não oficial do WhatsApp: mandar para muita gente que não pediu pode bloquear o número.</p>
          </Passo>
        </div>

        <div className="space-y-3 lg:sticky lg:top-0 lg:self-start">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">Como o lead vê · versão {ativa + 1}{publico?.amostra[0]?.nome ? ` · ex.: ${publico.amostra[0].nome.split(" ")[0]}` : ""}</p>
          <PreviaWhatsapp corpo={variacoes[ativa] ?? ""} midia={midia} exemplo={{ nome: publico?.amostra[0]?.nome || "Marina", perfil: "" }} />
          {publico && publico.amostra.length > 0 && (
            <div className="rounded-2xl p-3 text-xs" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
              <p className="mb-1 font-semibold text-[var(--muted-foreground)]">Alguns de quem recebe</p>
              {publico.amostra.map((a) => <p key={a.telefone} className="truncate text-[var(--text-title)]">{a.nome || "Sem nome"} <span className="text-[var(--muted-foreground)]">· {a.telefone}</span></p>)}
            </div>
          )}
        </div>
      </div>
    </AdminModal>
  );
}
