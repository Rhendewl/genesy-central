"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Clock, Pause, Pencil, Play, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { AUTOMACOES_PRONTAS, MAX_PASSOS, atrasoLegivel, gatilhoAbreJanela, pendenciasDaAutomacao } from "@/lib/whatsapp-central/rules";
import { GATILHO_ROTULO, PERFIL_ROTULO, type WaGatilhoConfig, type WaGatilhoTipo, type WaPasso } from "@/lib/whatsapp-central/types";
import { numero, pct, waApi, type AutomacaoComMetricas, type Opcoes, type StatusDosModelos } from "./api";
import { Cartao, Compositor, Etiqueta, SeletorMultiplo, VERDE, Vazio, type Tom } from "./pecas";

const PERFIS = Object.entries(PERFIL_ROTULO).map(([id, nome]) => ({ id, nome }));
const SITUACAO: Record<string, { rotulo: string; tom: Tom; cor: string }> = {
  ativa: { rotulo: "Ativa", tom: "verde", cor: VERDE },
  pausada: { rotulo: "Pausada", tom: "ambar", cor: "#f59e0b" },
  rascunho: { rotulo: "Rascunho", tom: "neutro", cor: "#94a3b8" },
};
const MODELO: Record<string, { rotulo: string; tom: Tom }> = {
  aprovado: { rotulo: "Aprovado pela Meta", tom: "verde" },
  em_analise: { rotulo: "Em análise na Meta", tom: "ambar" },
  recusado: { rotulo: "Recusado pela Meta", tom: "vermelho" },
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
};
const DESCRICAO_GATILHO: Record<WaGatilhoTipo, string> = {
  lead_novo: "Quando um lead chega ao CRM",
  entrou_etapa: "Quando o lead entra numa etapa",
  tag_adicionada: "Quando o lead ganha uma etiqueta",
  mensagem_recebida: "Quando o lead escreve (com ou sem palavra-chave)",
  sem_resposta: "Quando o lead fica sem responder",
  fora_horario: "Quando o lead escreve fora do horário de envio",
};

interface Payload { automacoes: AutomacaoComMetricas[]; modelos: StatusDosModelos }

export function Automacoes() {
  const [dados, setDados] = useState<Payload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<AutomacaoComMetricas | null>(null);
  const [nova, setNova] = useState(false);
  const [excluir, setExcluir] = useState<AutomacaoComMetricas | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setDados(await waApi<Payload>("/automacoes"));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    if (!editando) void carregar();
  }, [carregar, editando]);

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

  const criar = (corpo: Record<string, unknown>) =>
    executar(async () => {
      const r = await waApi<{ automacao: AutomacaoComMetricas }>("/automacoes", "POST", corpo);
      setNova(false);
      setEditando({ ...r.automacao, metricas: { entraram: 0, concluiram: 0, responderam: 0, envios: 0, falhas: 0 } });
    });

  const alternar = (a: AutomacaoComMetricas) =>
    executar(async () => {
      await waApi(`/automacoes/${a.id}`, "PATCH", { status: a.status === "ativa" ? "pausada" : "ativa" });
      await carregar();
      toast.success(a.status === "ativa" ? "Automação pausada" : "Automação ativada");
    });

  if (editando) return <Editor automacao={editando} modelos={dados?.modelos ?? {}} onVoltar={() => setEditando(null)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted-foreground)]">Sequências de mensagens que começam sozinhas a partir de um gatilho.</p>
        <Botao variante="sucesso" tamanho="md" icone={<Plus size={15} />} onClick={() => setNova(true)}>Nova automação</Botao>
      </div>
      {!dados ? (
        erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-40 animate-pulse rounded-2xl" />
      ) : dados.automacoes.length === 0 ? (
        <Vazio titulo="Nenhuma automação ainda" texto="Comece por uma das automações prontas (material da isca digital, saudação de formulário, documentação pendente) e ajuste o texto." acao={<Botao variante="sucesso" tamanho="md" icone={<Zap size={15} />} onClick={() => setNova(true)}>Escolher uma automação pronta</Botao>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {dados.automacoes.map((a) => {
            const s = SITUACAO[a.status] ?? SITUACAO.rascunho;
            const m = a.metricas;
            const pendentes = a.passos.filter((p) => p.modelo_id && dados.modelos[p.modelo_id]?.status !== "aprovado").length;
            return (
              <Cartao key={a.id} cor={s.cor} brilho={a.status === "ativa" ? 0.26 : 0.1} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[var(--text-title)]">{a.nome || "Sem nome"}</h3>
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{GATILHO_ROTULO[a.gatilho_tipo]} · {a.passos.length} {a.passos.length === 1 ? "mensagem" : "mensagens"}</p>
                  </div>
                  <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>
                </div>
                {pendentes > 0 && <p className="mt-2 text-[11px]" style={{ color: "#fcd34d" }}>{pendentes} {pendentes === 1 ? "mensagem espera" : "mensagens esperam"} aprovação da Meta</p>}
                <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[var(--border)] pt-3">
                  {[
                    ["entraram", numero(m.entraram)],
                    ["responderam", pct(m.responderam, m.entraram)],
                    ["envios", numero(m.envios)],
                    ["falhas", numero(m.falhas)],
                  ].map(([rotulo, valor]) => (
                    <div key={rotulo}>
                      <p className="text-lg font-semibold tabular-nums text-[var(--text-title)]">{valor}</p>
                      <p className="text-[11px] text-[var(--muted-foreground)]">{rotulo}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Botao icone={<Pencil size={13} />} onClick={() => setEditando(a)}>Editar</Botao>
                  <Botao variante={a.status === "ativa" ? "vidro" : "sucesso"} icone={a.status === "ativa" ? <Pause size={13} /> : <Play size={13} />} disabled={ocupado} onClick={() => void alternar(a)}>
                    {a.status === "ativa" ? "Pausar" : "Ativar"}
                  </Botao>
                  <Botao variante="fantasma" tamanho="icone" className="ml-auto" aria-label={`Excluir ${a.nome}`} icone={<Trash2 size={14} />} onClick={() => setExcluir(a)} />
                </div>
              </Cartao>
            );
          })}
        </div>
      )}

      <AdminModal open={nova} title="Nova automação" subtitle="Comece por uma pronta ou em branco. Ela é criada em rascunho." onClose={() => setNova(false)}>
        <div className="space-y-2">
          {AUTOMACOES_PRONTAS.map((p) => (
            <button key={p.chave} type="button" disabled={ocupado} onClick={() => void criar({ pronta: p.chave })} className="lc-form-control flex w-full items-start gap-3 rounded-xl p-3 text-left transition hover:brightness-110 disabled:opacity-50">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${VERDE} 16%, transparent)`, color: "#4ade80" }}><Zap size={14} /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--text-title)]">{p.nome}</span>
                <span className="mt-0.5 block text-xs leading-5 text-[var(--muted-foreground)]">{p.descricao}</span>
                <span className="mt-1 block text-[11px] text-[var(--muted-foreground)]">{GATILHO_ROTULO[p.gatilho_tipo]} · {p.passos.length} {p.passos.length === 1 ? "mensagem" : "mensagens"}</span>
              </span>
            </button>
          ))}
          <button type="button" disabled={ocupado} onClick={() => void criar({ nome: "Nova automação", gatilho_tipo: "lead_novo" })} className="w-full rounded-xl border border-dashed border-[var(--border)] p-3 text-sm font-semibold text-[var(--muted-foreground)] transition hover:text-[var(--text-title)] disabled:opacity-50">
            Começar em branco
          </button>
        </div>
      </AdminModal>

      <ConfirmActionModal
        open={Boolean(excluir)}
        title="Excluir a automação?"
        description={`"${excluir?.nome ?? ""}" para de rodar e quem estava no meio dela não recebe o restante. As mensagens já enviadas continuam nas conversas.`}
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={() => executar(async () => {
          if (!excluir) return;
          await waApi(`/automacoes/${excluir.id}`, "DELETE");
          setExcluir(null);
          await carregar();
          toast.success("Automação excluída");
        })}
      />
    </div>
  );
}

const UNIDADES = [
  { id: "min", rotulo: "minutos", fator: 1 },
  { id: "h", rotulo: "horas", fator: 60 },
  { id: "d", rotulo: "dias", fator: 1440 },
] as const;

function Atraso({ minutos, onChange, primeiro }: { minutos: number; onChange: (m: number) => void; primeiro: boolean }) {
  const unidade = minutos > 0 && minutos % 1440 === 0 ? UNIDADES[2] : minutos > 0 && minutos % 60 === 0 ? UNIDADES[1] : UNIDADES[0];
  const [u, setU] = useState<(typeof UNIDADES)[number]>(unidade);
  const valor = Math.round(minutos / u.fator);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
      <Clock size={13} />
      <span>{primeiro ? "Depois do gatilho, esperar" : "Depois da mensagem anterior, esperar"}</span>
      <input type="number" min={0} max={999} value={valor} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0) * u.fator)} aria-label="Tempo de espera" className={`${inputClass} h-8 w-20 text-xs`} />
      <select
        value={u.id}
        aria-label="Unidade"
        onChange={(e) => {
          const nova = UNIDADES.find((x) => x.id === e.target.value) ?? UNIDADES[0];
          setU(nova);
          onChange(valor * nova.fator);
        }}
        className={`${inputClass} h-8 text-xs`}
      >
        {UNIDADES.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
      </select>
      <span className="font-semibold text-[var(--text-title)]">({atrasoLegivel(minutos)})</span>
    </div>
  );
}

function Editor({ automacao, modelos, onVoltar }: { automacao: AutomacaoComMetricas; modelos: StatusDosModelos; onVoltar: () => void }) {
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [nome, setNome] = useState(automacao.nome);
  const [tipo, setTipo] = useState<WaGatilhoTipo>(automacao.gatilho_tipo);
  const [config, setConfig] = useState<WaGatilhoConfig>(automacao.gatilho_config ?? {});
  const [passos, setPassos] = useState<WaPasso[]>(automacao.passos);
  const [parar, setParar] = useState(automacao.parar_ao_responder);
  const [status, setStatus] = useState(automacao.status);
  const [palavras, setPalavras] = useState((automacao.gatilho_config?.palavras ?? []).join(", "));
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void waApi<Opcoes>("/opcoes").then(setOpcoes).catch((e) => toast.error(e instanceof Error ? e.message : "Erro ao carregar as opções"));
  }, []);

  const etapas = useMemo(() => (opcoes?.pipelines ?? []).flatMap((p) => p.etapas.map((e) => ({ id: e.id, nome: `${e.nome} · ${p.nome}` }))), [opcoes]);
  const tags = useMemo(() => (opcoes?.tags ?? []).map((t) => ({ id: t.id, nome: `${t.nome} · ${opcoes?.pipelines.find((p) => p.id === t.pipeline_id)?.nome ?? ""}` })), [opcoes]);
  const configFinal: WaGatilhoConfig = tipo === "mensagem_recebida" ? { palavras: palavras.split(",").map((p) => p.trim()).filter(Boolean) } : config;
  const pendencias = pendenciasDaAutomacao({ nome, gatilho_tipo: tipo, gatilho_config: configFinal, passos });
  const precisaModelo = !gatilhoAbreJanela(tipo);
  const mudarPasso = (i: number, parte: Partial<WaPasso>) => setPassos((ps) => ps.map((p, j) => (j === i ? { ...p, ...parte } : p)));
  const mover = (i: number, d: -1 | 1) => setPassos((ps) => {
    const copia = [...ps];
    const j = i + d;
    if (j < 0 || j >= copia.length) return ps;
    [copia[i], copia[j]] = [copia[j], copia[i]];
    return copia;
  });

  async function salvar(ativar?: boolean) {
    setOcupado(true);
    try {
      const r = await waApi<{ automacao: AutomacaoComMetricas }>(`/automacoes/${automacao.id}`, "PUT", { nome, gatilho_tipo: tipo, gatilho_config: configFinal, passos, parar_ao_responder: parar });
      setPassos(r.automacao.passos);
      if (ativar !== undefined) {
        const novo = ativar ? "ativa" : "pausada";
        await waApi(`/automacoes/${automacao.id}`, "PATCH", { status: novo });
        setStatus(novo);
      }
      toast.success(ativar === true ? "Automação salva e ativada" : ativar === false ? "Automação pausada" : "Automação salva");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onVoltar} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
          <ArrowLeft size={14} /> Voltar às automações
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta tom={(SITUACAO[status] ?? SITUACAO.rascunho).tom}>{(SITUACAO[status] ?? SITUACAO.rascunho).rotulo}</Etiqueta>
          <Botao tamanho="md" carregando={ocupado} onClick={() => void salvar()}>Salvar</Botao>
          {status === "ativa" ? (
            <Botao tamanho="md" icone={<Pause size={14} />} disabled={ocupado} onClick={() => void salvar(false)}>Pausar</Botao>
          ) : (
            <Botao variante="sucesso" tamanho="md" icone={<Play size={14} />} disabled={ocupado || pendencias.length > 0} title={pendencias[0]} onClick={() => void salvar(true)}>Salvar e ativar</Botao>
          )}
        </div>
      </div>
      {pendencias.length > 0 && status !== "ativa" && <p className="text-xs" style={{ color: "#fcd34d" }}>Para ativar: {pendencias.join(" · ")}</p>}

      <Cartao cor={VERDE} brilho={0.14} className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome"><input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className={`${inputClass} w-full`} /></Field>
          <Field label="Gatilho" hint={DESCRICAO_GATILHO[tipo]}>
            <select value={tipo} onChange={(e) => { setTipo(e.target.value as WaGatilhoTipo); setConfig({}); }} className={`${inputClass} w-full`}>
              {(Object.keys(GATILHO_ROTULO) as WaGatilhoTipo[]).map((g) => <option key={g} value={g}>{GATILHO_ROTULO[g]}</option>)}
            </select>
          </Field>
        </div>
        {!opcoes ? (
          <div className="h-12 animate-pulse rounded-xl bg-[var(--hover)]" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {tipo === "lead_novo" && (
              <>
                <SeletorMultiplo rotulo="Origem do lead" opcoes={opcoes.origens} valor={config.origens ?? []} onChange={(v) => setConfig((c) => ({ ...c, origens: v }))} />
                <SeletorMultiplo rotulo="Pipeline" opcoes={opcoes.pipelines.map((p) => ({ id: p.id, nome: p.nome }))} valor={config.pipeline_ids ?? []} onChange={(v) => setConfig((c) => ({ ...c, pipeline_ids: v }))} />
                <SeletorMultiplo rotulo="Perfil" opcoes={PERFIS} valor={config.perfis ?? []} onChange={(v) => setConfig((c) => ({ ...c, perfis: v }))} />
              </>
            )}
            {tipo === "entrou_etapa" && <SeletorMultiplo rotulo="Etapa" vazio="Escolha a etapa" opcoes={etapas} valor={config.stage_ids ?? []} onChange={(v) => setConfig({ stage_ids: v })} />}
            {tipo === "tag_adicionada" && <SeletorMultiplo rotulo="Etiqueta" vazio="Escolha a etiqueta" opcoes={tags} valor={config.tag_ids ?? []} onChange={(v) => setConfig({ tag_ids: v })} />}
            {tipo === "mensagem_recebida" && (
              <Field label="Palavras-chave" hint="Separadas por vírgula. Em branco: qualquer mensagem.">
                <input value={palavras} onChange={(e) => setPalavras(e.target.value)} placeholder="preço, tabela, visita" className={`${inputClass} w-full`} />
              </Field>
            )}
            {tipo === "sem_resposta" && (
              <>
                <Field label="Dias sem resposta"><input type="number" min={1} max={60} value={config.dias ?? 7} onChange={(e) => setConfig((c) => ({ ...c, dias: Math.min(60, Math.max(1, Number(e.target.value) || 1)) }))} className={`${inputClass} w-full`} /></Field>
                <SeletorMultiplo rotulo="Só nestas etapas" opcoes={etapas} valor={config.stage_ids ?? []} onChange={(v) => setConfig((c) => ({ ...c, stage_ids: v }))} />
              </>
            )}
            {tipo === "fora_horario" && <p className="text-xs leading-5 text-[var(--muted-foreground)] sm:col-span-2">Dispara quando alguém escreve fora do horário definido em Contatos e regras. Cada contato recebe uma vez.</p>}
          </div>
        )}
        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-title)]">
          <input type="checkbox" checked={parar} onChange={(e) => setParar(e.target.checked)} className="h-4 w-4 accent-emerald-500" />
          Parar a sequência quando o lead responder (e avisar os administradores)
        </label>
      </Cartao>

      {passos.map((passo, i) => {
        const modelo = passo.modelo_id ? modelos[passo.modelo_id] : null;
        const info = modelo ? MODELO[modelo.status] : null;
        return (
          <Cartao key={passo.id} brilho={0} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold" style={{ background: `color-mix(in srgb, ${VERDE} 18%, transparent)`, color: "#4ade80" }}>{i + 1}</span>
                <h3 className="text-sm font-semibold text-[var(--text-title)]">Mensagem {i + 1}</h3>
                {precisaModelo && (info ? <Etiqueta tom={info.tom}>{info.rotulo}</Etiqueta> : <Etiqueta>Vai para aprovação ao salvar</Etiqueta>)}
                {!precisaModelo && <Etiqueta tom="verde">Texto livre, sem aprovação</Etiqueta>}
              </div>
              <div className="flex gap-1">
                <Botao variante="fantasma" tamanho="icone" aria-label="Subir mensagem" icone={<ArrowUp size={14} />} disabled={i === 0} onClick={() => mover(i, -1)} />
                <Botao variante="fantasma" tamanho="icone" aria-label="Descer mensagem" icone={<ArrowDown size={14} />} disabled={i === passos.length - 1} onClick={() => mover(i, 1)} />
                <Botao variante="fantasma" tamanho="icone" aria-label="Remover mensagem" icone={<Trash2 size={14} />} disabled={passos.length === 1} onClick={() => setPassos((ps) => ps.filter((_, j) => j !== i))} />
              </div>
            </div>
            <Atraso minutos={passo.atraso_minutos} primeiro={i === 0} onChange={(m) => mudarPasso(i, { atraso_minutos: m })} />
            <Compositor corpo={passo.corpo} midia={passo} linhas={3} onCorpo={(v) => mudarPasso(i, { corpo: v })} onMidia={(m) => mudarPasso(i, m)} />
            {modelo?.status === "recusado" && modelo.motivo_recusa && <p className="text-xs" style={{ color: "#fca5a5" }}>Motivo da recusa: {modelo.motivo_recusa}</p>}
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <input type="checkbox" checked={passo.respeitar_horario} onChange={(e) => mudarPasso(i, { respeitar_horario: e.target.checked })} className="h-4 w-4 accent-emerald-500" />
              Só enviar dentro do horário de envio
            </label>
          </Cartao>
        );
      })}
      {passos.length < MAX_PASSOS && (
        <button type="button" onClick={() => setPassos((ps) => [...ps, { id: `p${Date.now().toString(36)}`, corpo: "", atraso_minutos: 1440, respeitar_horario: true, modelo_id: null, midia_tipo: null, midia_url: null, midia_nome: null }])} className="flex w-full items-center justify-center gap-2 rounded-[22px] border border-dashed border-[var(--border)] p-4 text-sm font-semibold text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
          <Plus size={15} /> Adicionar mensagem
        </button>
      )}
      {precisaModelo && <p className="text-xs leading-5 text-[var(--muted-foreground)]">Como estas mensagens podem sair sem o lead ter escrito antes, cada texto é enviado para aprovação da Meta ao salvar. Mudar o texto pede nova aprovação. Quem já está no meio da automação segue com as mensagens da hora em que entrou.</p>}
    </div>
  );
}
