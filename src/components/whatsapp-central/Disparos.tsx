"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRightLeft, Ban, BellPlus, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { filtrosVazios } from "@/lib/whatsapp-central/rules";
import { PERFIL_ROTULO, WA_FILTROS_VAZIOS, type WaConfig, type WaDisparoAcoes, type WaFiltros, type WaMidia, type WaModelo } from "@/lib/whatsapp-central/types";
import { dataHora, numero, pct, reais, waApi, type DisparoComFunil, type Opcoes, type WaPublicoResumo } from "./api";
import { Cartao, Compositor, Etiqueta, PreviaWhatsapp, SeletorMultiplo, VERDE, Vazio, type Tom } from "./pecas";

const SEM_MIDIA: WaMidia = { midia_tipo: null, midia_url: null, midia_nome: null };
const SITUACAO: Record<string, { rotulo: string; tom: Tom }> = {
  agendado: { rotulo: "Agendado", tom: "azul" },
  enviando: { rotulo: "Enviando", tom: "verde" },
  concluido: { rotulo: "Concluído", tom: "neutro" },
  cancelado: { rotulo: "Cancelado", tom: "vermelho" },
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
  pausado: { rotulo: "Pausado", tom: "ambar" },
};
const PERFIS = Object.entries(PERFIL_ROTULO).map(([id, nome]) => ({ id, nome }));

export function Disparos() {
  const [lista, setLista] = useState<DisparoComFunil[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [cancelar, setCancelar] = useState<DisparoComFunil | null>(null);
  const [excluir, setExcluir] = useState<DisparoComFunil | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nomeDaEtapa, setNomeDaEtapa] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    void waApi<Opcoes>("/opcoes").then((o) => setNomeDaEtapa(new Map(o.pipelines.flatMap((p) => p.etapas.map((e) => [e.id, e.nome] as const))))).catch(() => undefined);
  }, []);

  const carregar = useCallback(async () => {
    try {
      setLista((await waApi<{ disparos: DisparoComFunil[] }>("/disparos")).disparos);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    if (novo) return;
    void carregar();
    const t = setInterval(() => void carregar(), 20000);
    return () => clearInterval(t);
  }, [carregar, novo]);

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  if (novo) return <NovoDisparo onVoltar={() => setNovo(false)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted-foreground)]">Envio para um público filtrado do CRM, agora ou agendado.</p>
        <Botao variante="sucesso" tamanho="md" icone={<Plus size={15} />} onClick={() => setNovo(true)}>Novo disparo</Botao>
      </div>
      {!lista ? (
        erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-40 animate-pulse rounded-2xl" />
      ) : lista.length === 0 ? (
        <Vazio titulo="Nenhum disparo ainda" texto="Escolha quem recebe pelos filtros do CRM (pipeline, etapa, etiqueta, perfil, origem), escreva a mensagem e envie agora ou agende." acao={<Botao variante="sucesso" tamanho="md" icone={<Send size={15} />} onClick={() => setNovo(true)}>Criar o primeiro disparo</Botao>} />
      ) : (
        <div className="space-y-3">
          {lista.map((d) => {
            const s = SITUACAO[d.status] ?? SITUACAO.rascunho;
            const emAndamento = d.status === "agendado" || d.status === "enviando";
            const f = d.funil;
            return (
              <Cartao key={d.id} cor={emAndamento ? VERDE : "#94a3b8"} brilho={emAndamento ? 0.22 : 0.1} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-[var(--text-title)]">{d.nome}</h3>
                      <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>
                      {f.aguardando_aprovacao > 0 && <Etiqueta tom="ambar">{numero(f.aguardando_aprovacao)} esperando aprovação da Meta</Etiqueta>}
                    </div>
                    <p className="mt-1 line-clamp-2 max-w-2xl text-xs leading-5 text-[var(--muted-foreground)]">{d.corpo || d.midia_nome || "Sem texto"}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{d.status === "agendado" ? "Começa" : "Início"}: {dataHora(d.agendado_para)} · {numero(d.ritmo_por_minuto)} por minuto</p>
                    {(d.acoes?.mover_para_stage_id || d.acoes?.lembrete) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {d.acoes.mover_para_stage_id && <Etiqueta tom="azul"><ArrowRightLeft size={11} /> Move para {nomeDaEtapa.get(d.acoes.mover_para_stage_id) ?? "outra etapa"}</Etiqueta>}
                        {d.acoes.lembrete && <Etiqueta tom="azul"><BellPlus size={11} /> Lembrete: {d.acoes.lembrete.titulo} · {dataHora(d.acoes.lembrete.quando)}</Etiqueta>}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {emAndamento ? (
                      <Botao variante="perigo" icone={<Ban size={13} />} onClick={() => setCancelar(d)}>Cancelar</Botao>
                    ) : (
                      <Botao variante="fantasma" tamanho="icone" aria-label={`Excluir ${d.nome}`} icone={<Trash2 size={14} />} onClick={() => setExcluir(d)} />
                    )}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-6">
                  {[
                    ["Destinatários", numero(f.total)],
                    ["Na fila", numero(f.na_fila + f.aguardando_aprovacao)],
                    ["Enviadas", numero(f.enviadas)],
                    ["Responderam", `${numero(f.respondidas)} · ${pct(f.respondidas, f.enviadas)}`],
                    ["Puladas", numero(f.puladas)],
                    ["Falhas", numero(f.falhas)],
                  ].map(([rotulo, valor]) => (
                    <div key={rotulo}>
                      <p className="text-base font-semibold tabular-nums text-[var(--text-title)]">{valor}</p>
                      <p className="text-[11px] text-[var(--muted-foreground)]">{rotulo}</p>
                    </div>
                  ))}
                </div>
              </Cartao>
            );
          })}
        </div>
      )}
      <ConfirmActionModal
        open={Boolean(cancelar)}
        title="Cancelar o disparo?"
        description={`As mensagens de "${cancelar?.nome ?? ""}" que ainda não saíram serão canceladas. O que já foi enviado não volta.`}
        confirmLabel="Cancelar disparo"
        loading={ocupado}
        onCancel={() => setCancelar(null)}
        onConfirm={() => executar(async () => {
          if (!cancelar) return;
          await waApi(`/disparos/${cancelar.id}`, "PATCH", { acao: "cancelar" });
          setCancelar(null);
          await carregar();
          toast.success("Disparo cancelado");
        })}
      />
      <ConfirmActionModal
        open={Boolean(excluir)}
        title="Excluir o disparo?"
        description="O disparo some da lista. As mensagens já enviadas continuam nas conversas."
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={() => executar(async () => {
          if (!excluir) return;
          await waApi(`/disparos/${excluir.id}`, "DELETE");
          setExcluir(null);
          await carregar();
          toast.success("Disparo excluído");
        })}
      />
    </div>
  );
}

function Passo({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <Cartao brilho={0} className="space-y-4 p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" style={{ background: `color-mix(in srgb, ${VERDE} 18%, transparent)`, color: "#4ade80" }}>{n}</span>
        <h2 className="text-sm font-semibold text-[var(--text-title)]">{titulo}</h2>
      </div>
      {children}
    </Cartao>
  );
}

function amanhaLocal() {
  const d = new Date(Date.now() + 86_400_000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
}

function NovoDisparo({ onVoltar }: { onVoltar: () => void }) {
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [modelos, setModelos] = useState<WaModelo[]>([]);
  const [filtros, setFiltros] = useState<WaFiltros>(WA_FILTROS_VAZIOS);
  const [resumo, setResumo] = useState<WaPublicoResumo | null>(null);
  const [contando, setContando] = useState(false);
  const [nome, setNome] = useState("");
  const [modo, setModo] = useState<"livre" | "modelo">("livre");
  const [corpo, setCorpo] = useState("");
  const [midia, setMidia] = useState<WaMidia>(SEM_MIDIA);
  const [modeloId, setModeloId] = useState("");
  const [quando, setQuando] = useState<"agora" | "agendar">("agora");
  const [dia, setDia] = useState(amanhaLocal);
  const [hora, setHora] = useState("09:30");
  const [ritmo, setRitmo] = useState(20);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [config, setConfig] = useState<WaConfig | null>(null);
  // Depois do envio: o que muda no CRM para cada lead que recebeu.
  const [mover, setMover] = useState(false);
  const [etapaDestino, setEtapaDestino] = useState("");
  const [lembrar, setLembrar] = useState(false);
  const [lembreteTitulo, setLembreteTitulo] = useState("");
  const [lembreteDia, setLembreteDia] = useState(amanhaLocal);
  const [lembreteHora, setLembreteHora] = useState("10:00");

  useEffect(() => {
    void waApi<{ config: WaConfig }>("/config").then((j) => setConfig(j.config)).catch(() => undefined);
    void waApi<Opcoes>("/opcoes").then(setOpcoes).catch((e) => toast.error(e instanceof Error ? e.message : "Erro ao carregar os filtros"));
    void waApi<{ modelos: WaModelo[] }>("/modelos").then((j) => setModelos(j.modelos.filter((m) => !m.resposta_rapida && m.status !== "recusado" && m.origem === "manual"))).catch(() => undefined);
  }, []);

  // Conta o público sempre que o filtro muda (com uma pequena espera para não contar a cada clique).
  useEffect(() => {
    if (filtrosVazios(filtros)) {
      setResumo(null);
      return;
    }
    setContando(true);
    const t = setTimeout(() => {
      waApi<{ resumo: WaPublicoResumo | null }>("/publico", "POST", { filtros })
        .then((j) => setResumo(j.resumo))
        .catch((e) => toast.error(e instanceof Error ? e.message : "Erro ao contar o público"))
        .finally(() => setContando(false));
    }, 450);
    return () => clearTimeout(t);
  }, [filtros]);

  const etapas = useMemo(() => (opcoes?.pipelines ?? []).filter((p) => !filtros.pipeline_ids.length || filtros.pipeline_ids.includes(p.id)).flatMap((p) => p.etapas.map((e) => ({ id: e.id, nome: opcoes && opcoes.pipelines.length > 1 ? `${e.nome} · ${p.nome}` : e.nome }))), [opcoes, filtros.pipeline_ids]);
  const tags = useMemo(() => (opcoes?.tags ?? []).filter((t) => !filtros.pipeline_ids.length || filtros.pipeline_ids.includes(t.pipeline_id ?? "")), [opcoes, filtros.pipeline_ids]);
  // Destinos possíveis: etapas dos pipelines filtrados, menos as de venda e de perda.
  const destinos = useMemo(() => (opcoes?.pipelines ?? []).filter((p) => !filtros.pipeline_ids.length || filtros.pipeline_ids.includes(p.id)).map((p) => ({ ...p, etapas: p.etapas.filter((e) => !e.final) })).filter((p) => p.etapas.length), [opcoes, filtros.pipeline_ids]);
  const nomeDestino = destinos.flatMap((p) => p.etapas).find((e) => e.id === etapaDestino)?.nome ?? "";
  const lembreteQuando = new Date(`${lembreteDia}T${lembreteHora}:00-03:00`);
  const inicioDoDisparo = quando === "agendar" ? new Date(`${dia}T${hora}:00-03:00`) : new Date();
  const problemaDasAcoes = mover && !nomeDestino ? "Escolha a etapa de destino" : lembrar && !lembreteTitulo.trim() ? "Escreva o título do lembrete" : lembrar && !(lembreteQuando.getTime() > inicioDoDisparo.getTime()) ? "O lembrete precisa ser para depois do início do disparo" : null;
  const acoes: WaDisparoAcoes = {
    mover_para_stage_id: mover && nomeDestino ? etapaDestino : null,
    lembrete: lembrar && lembreteTitulo.trim() && Number.isFinite(lembreteQuando.getTime()) ? { titulo: lembreteTitulo.trim(), quando: lembreteQuando.toISOString() } : null,
  };
  const modelo = modelos.find((m) => m.id === modeloId) ?? null;
  const previaCorpo = modo === "modelo" ? modelo?.corpo ?? "" : corpo;
  const previaMidia = modo === "modelo" && modelo ? { midia_tipo: modelo.midia_tipo, midia_url: modelo.midia_url, midia_nome: modelo.midia_nome } : midia;
  const temMensagem = modo === "modelo" ? Boolean(modelo) : Boolean(corpo.trim() || midia.midia_url);
  const pronto = Boolean(resumo?.destinatarios) && temMensagem && !contando && !problemaDasAcoes;
  const mudar = (chave: keyof WaFiltros) => (valor: string[]) => setFiltros((f) => ({ ...f, [chave]: valor }));
  const minutos = resumo ? Math.max(1, Math.ceil(resumo.destinatarios / Math.max(1, ritmo))) : 0;
  // Fora da janela a mensagem sai como modelo (marketing ou utilidade); dentro dela, como atendimento.
  const precoModelo = modo === "modelo" && modelo?.categoria === "utilidade" ? config?.preco_utilidade : config?.preco_marketing;
  const custo = !resumo || !config || config.modo !== "ativo" ? null : precoModelo == null ? "sem_preco" : resumo.fora_da_janela * precoModelo + resumo.dentro_da_janela * (config.preco_servico ?? 0);

  async function criar() {
    setOcupado(true);
    try {
      const r = await waApi<{ disparo: { total: number }; modelo_em_analise: boolean }>("/disparos", "POST", {
        nome, filtros, modo, corpo, ...midia, modelo_id: modeloId, quando, ritmo_por_minuto: ritmo, acoes,
        agendado_para: quando === "agendar" ? new Date(`${dia}T${hora}:00-03:00`).toISOString() : null,
      });
      toast.success(r.modelo_em_analise ? `Disparo criado para ${numero(r.disparo.total)} leads. O texto foi para aprovação.` : `Disparo criado para ${numero(r.disparo.total)} leads`);
      onVoltar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar o disparo");
    } finally {
      setOcupado(false);
      setConfirmar(false);
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onVoltar} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
        <ArrowLeft size={14} /> Voltar aos disparos
      </button>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Passo n={1} titulo="Quem recebe">
            {!opcoes ? (
              <div className="h-24 animate-pulse rounded-xl bg-[var(--hover)]" />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <SeletorMultiplo rotulo="Pipeline" opcoes={opcoes.pipelines.map((p) => ({ id: p.id, nome: p.nome }))} valor={filtros.pipeline_ids} onChange={(v) => setFiltros((f) => ({ ...f, pipeline_ids: v, stage_ids: [], tags: [] }))} />
                <SeletorMultiplo rotulo="Etapa" opcoes={etapas} valor={filtros.stage_ids} onChange={mudar("stage_ids")} />
                <SeletorMultiplo rotulo="Perfil" opcoes={PERFIS} valor={filtros.perfis} onChange={mudar("perfis")} />
                <SeletorMultiplo rotulo="Etiquetas" opcoes={tags} valor={filtros.tags} onChange={mudar("tags")} />
                <SeletorMultiplo rotulo="Origem" opcoes={opcoes.origens} valor={filtros.origens} onChange={mudar("origens")} />
                <SeletorMultiplo rotulo="Campanha" opcoes={opcoes.campanhas} valor={filtros.campanhas} onChange={mudar("campanhas")} />
                <SeletorMultiplo rotulo="Responsável" opcoes={opcoes.responsaveis} valor={filtros.responsaveis} onChange={mudar("responsaveis")} />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
              {!resumo ? (
                <span className="text-xs text-[var(--muted-foreground)]">{contando ? "Contando…" : "Escolha ao menos um filtro para ver quantos leads recebem."}</span>
              ) : (
                <>
                  <span className="text-xl font-bold tabular-nums" style={{ color: "#4ade80" }}>{numero(resumo.destinatarios)} {resumo.destinatarios === 1 ? "lead" : "leads"}</span>
                  <span className="text-xs text-[var(--muted-foreground)]">de {numero(resumo.leads)} no filtro{contando ? " · atualizando…" : ""}</span>
                  {resumo.pediram_para_parar > 0 && <Etiqueta>{numero(resumo.pediram_para_parar)} pediram para parar</Etiqueta>}
                  {resumo.sem_whatsapp > 0 && <Etiqueta>{numero(resumo.sem_whatsapp)} sem WhatsApp válido</Etiqueta>}
                  {resumo.repetidos > 0 && <Etiqueta>{numero(resumo.repetidos)} números repetidos</Etiqueta>}
                </>
              )}
            </div>
          </Passo>

          <Passo n={2} titulo="O que enviar">
            <div className="flex flex-wrap gap-2">
              <Botao variante={modo === "livre" ? "sucesso" : "vidro"} onClick={() => setModo("livre")}>Escrever mensagem</Botao>
              <Botao variante={modo === "modelo" ? "sucesso" : "vidro"} onClick={() => setModo("modelo")}>Usar modelo salvo</Botao>
            </div>
            {modo === "livre" ? (
              <>
                <Compositor corpo={corpo} midia={midia} onCorpo={setCorpo} onMidia={setMidia} />
                {resumo && resumo.fora_da_janela > 0 && (
                  <p className="rounded-xl px-3 py-2.5 text-xs leading-5" style={{ background: "rgba(120,53,15,.35)", color: "#fcd34d" }}>
                    {numero(resumo.fora_da_janela)} de {numero(resumo.destinatarios)} leads estão fora da janela de 24h. Para eles, este texto vai para aprovação da Meta antes de sair.
                    {resumo.dentro_da_janela > 0 ? ` Os ${numero(resumo.dentro_da_janela)} que escreveram nas últimas 24h recebem sem aprovação.` : ""}
                  </p>
                )}
              </>
            ) : modelos.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)]">Nenhum modelo salvo ainda. Crie um na aba Modelos ou escreva a mensagem.</p>
            ) : (
              <Field label="Modelo" hint={modelo && modelo.status !== "aprovado" ? "Este modelo ainda não foi aprovado: as mensagens esperam na fila até a aprovação." : "Modelo aprovado sai para todos sem esperar."}>
                <select value={modeloId} onChange={(e) => setModeloId(e.target.value)} className={`${inputClass} w-full`}>
                  <option value="">Escolha um modelo</option>
                  {modelos.map((m) => (
                    <option key={m.id} value={m.id}>{m.nome} ({m.status === "aprovado" ? "aprovado" : m.status === "em_analise" ? "em análise" : "rascunho"})</option>
                  ))}
                </select>
              </Field>
            )}
          </Passo>

          <Passo n={3} titulo="Quando">
            <div className="flex flex-wrap gap-2">
              <Botao variante={quando === "agora" ? "sucesso" : "vidro"} onClick={() => setQuando("agora")}>Enviar agora</Botao>
              <Botao variante={quando === "agendar" ? "sucesso" : "vidro"} onClick={() => setQuando("agendar")}>Agendar</Botao>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {quando === "agendar" && (
                <>
                  <Field label="Dia"><input type="date" value={dia} onChange={(e) => setDia(e.target.value)} className={`${inputClass} w-full`} /></Field>
                  <Field label="Hora"><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={`${inputClass} w-full`} /></Field>
                </>
              )}
              <Field label="Ritmo (mensagens por minuto)"><input type="number" min={1} max={600} value={ritmo} onChange={(e) => setRitmo(Math.min(600, Math.max(1, Number(e.target.value) || 1)))} className={`${inputClass} w-full`} /></Field>
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">O disparo respeita o horário de envio e o limite por contato definidos em Contatos e regras. Fora do horário, espera a próxima abertura.</p>
          </Passo>

          <Passo n={4} titulo="Depois que a mensagem sair">
            <p className="text-xs leading-5 text-[var(--muted-foreground)]">Opcional. Vale para cada lead no momento em que a mensagem dele sai. Quem não recebe (pulado, falha, pediu para parar) fica como está.</p>
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-[var(--text-title)]">
                <input type="checkbox" checked={mover} onChange={(e) => setMover(e.target.checked)} className="h-4 w-4 accent-[#22c55e]" />
                <ArrowRightLeft size={14} className="text-[var(--muted-foreground)]" /> Mover o lead de etapa
              </label>
              {mover && (
                <Field label="Etapa de destino" hint={filtros.stage_ids.length ? "Só é movido quem ainda estiver na etapa filtrada quando a mensagem sair." : "Automações do CRM ligadas a essa etapa também rodam."}>
                  <select value={etapaDestino} onChange={(e) => setEtapaDestino(e.target.value)} className={`${inputClass} w-full`}>
                    <option value="">Escolha a etapa</option>
                    {destinos.map((p) => (
                      <optgroup key={p.id} label={p.nome}>
                        {p.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </Field>
              )}
              <label className="flex cursor-pointer items-center gap-2.5 border-t border-[var(--border)] pt-3 text-[13px] font-medium text-[var(--text-title)]">
                <input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} className="h-4 w-4 accent-[#22c55e]" />
                <BellPlus size={14} className="text-[var(--muted-foreground)]" /> Criar um lembrete
              </label>
              {lembrar && (
                <>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px_110px]">
                    <Field label="Lembrete"><input value={lembreteTitulo} onChange={(e) => setLembreteTitulo(e.target.value)} placeholder="Ex.: Fazer follow 02" maxLength={160} className={`${inputClass} w-full`} /></Field>
                    <Field label="Dia"><input type="date" value={lembreteDia} onChange={(e) => setLembreteDia(e.target.value)} className={`${inputClass} w-full`} /></Field>
                    <Field label="Hora"><input type="time" value={lembreteHora} onChange={(e) => setLembreteHora(e.target.value)} className={`${inputClass} w-full`} /></Field>
                  </div>
                  <p className="text-xs leading-5 text-[var(--muted-foreground)]">O lembrete fica no cartão de cada lead no CRM, para você. No horário chega um aviso só na plataforma, não um por lead, e nada é criado no Google Agenda.</p>
                </>
              )}
              {problemaDasAcoes && <p className="text-xs font-medium" style={{ color: "#fbbf24" }}>{problemaDasAcoes}.</p>}
            </div>
          </Passo>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4">
          <Cartao brilho={0} className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[var(--text-title)]">Prévia</h2>
            <PreviaWhatsapp corpo={previaCorpo} midia={previaMidia} />
            <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">As variáveis são trocadas pelos dados de cada lead.</p>
          </Cartao>
          <Cartao cor={VERDE} className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[var(--text-title)]">Resumo</h2>
            <Field label="Nome do disparo"><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Corretores de João Pessoa" className={`${inputClass} w-full`} maxLength={120} /></Field>
            <div className="mt-3 space-y-0 text-[13px]">
              <div className="flex justify-between border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">Destinatários</span><span className="tabular-nums">{resumo ? numero(resumo.destinatarios) : "–"}</span></div>
              <div className="flex justify-between border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">Duração estimada</span><span>{resumo ? `cerca de ${minutos} min` : "–"}</span></div>
              {acoes.mover_para_stage_id && <div className="flex justify-between gap-3 border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">Move para</span><span className="truncate text-right">{nomeDestino}</span></div>}
              {acoes.lembrete && <div className="flex justify-between gap-3 border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">Lembrete</span><span className="text-right">{lembreteDia.split("-").reverse().join("/")} às {lembreteHora}</span></div>}
              <div className="flex justify-between border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">Custo</span><span className="text-right text-[var(--muted-foreground)]">{custo == null ? "Simulação: sem custo" : custo === "sem_preco" ? "Informe os preços em Contatos e regras" : `cerca de ${reais(custo)}`}</span></div>
            </div>
            <Botao variante="sucesso" tamanho="md" className="mt-3 w-full" icone={<Send size={15} />} disabled={!pronto} onClick={() => setConfirmar(true)}>
              {quando === "agendar" ? "Agendar disparo" : resumo ? `Enviar para ${numero(resumo.destinatarios)} ${resumo.destinatarios === 1 ? "lead" : "leads"}` : "Enviar"}
            </Botao>
          </Cartao>
        </aside>
      </div>
      <ConfirmActionModal
        open={confirmar}
        title={quando === "agendar" ? "Agendar este disparo?" : "Enviar este disparo agora?"}
        description={`${numero(resumo?.destinatarios ?? 0)} ${resumo?.destinatarios === 1 ? "lead entra" : "leads entram"} na fila${quando === "agendar" ? `, a partir de ${dia.split("-").reverse().join("/")} às ${hora}` : " agora"}.${acoes.mover_para_stage_id ? ` Quem receber vai para a etapa "${nomeDestino}".` : ""}${acoes.lembrete ? ` Lembrete "${acoes.lembrete.titulo}" em ${lembreteDia.split("-").reverse().join("/")} às ${lembreteHora}.` : ""} Dá para cancelar o que ainda não saiu.`}
        confirmLabel={quando === "agendar" ? "Agendar" : "Enviar"}
        loading={ocupado}
        onCancel={() => setConfirmar(false)}
        onConfirm={() => void criar()}
      />
    </div>
  );
}
