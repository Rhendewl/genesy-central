"use client";

// Produtos que a IA vende além do serviço mensal (ex.: uma consultoria avulsa).
// Cada um tem a própria linha de conversa e, se quiser, a própria agenda.
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, ChevronDown, Package, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { normalizarProduto, type WaIaProduto } from "@/lib/whatsapp-central/produtos";
import { waApi, type Opcoes } from "./api";
import { Cartao, Etiqueta } from "./pecas";

export type ProdutoDaTela = WaIaProduto & { pendencias: string[] };
interface AgendaOpcao { id: string; nome: string; google_email: string; erro: string | null }
interface Payload { produtos: ProdutoDaTela[]; agendas: AgendaOpcao[]; pronto: boolean }

const DIAS = [["1", "Seg"], ["2", "Ter"], ["3", "Qua"], ["4", "Qui"], ["5", "Sex"], ["6", "Sáb"], ["0", "Dom"]] as const;
const areaClass = `${inputClass} w-full !h-auto min-h-[84px] resize-y py-2.5 leading-5`;

export function ProdutosDaIa({ nomeDaIa, onMudou }: { nomeDaIa: string; onMudou?: (produtos: ProdutoDaTela[]) => void }) {
  const [dados, setDados] = useState<Payload | null>(null);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<WaIaProduto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [remover, setRemover] = useState<ProdutoDaTela | null>(null);

  const carregar = useCallback(async () => {
    const d = await waApi<Payload>("/ia/produtos").catch(() => ({ produtos: [], agendas: [], pronto: false }));
    setDados(d);
    onMudou?.(d.produtos);
    return d;
  }, [onMudou]);
  useEffect(() => {
    void carregar();
    void waApi<Opcoes>("/opcoes").then(setOpcoes).catch(() => undefined);
  }, [carregar]);

  function abrir(p: ProdutoDaTela | null) {
    if (p && aberto === p.id) {
      setAberto(null);
      setRascunho(null);
      return;
    }
    setAberto(p ? p.id : "novo");
    setRascunho(p ? normalizarProduto(p, p.id) : normalizarProduto({ nome: "", horarios: { "1": [9, 18], "2": [9, 18], "3": [9, 18], "4": [9, 18], "5": [9, 18] } }));
  }

  async function salvar() {
    if (!rascunho) return;
    setOcupado(true);
    try {
      await waApi("/ia/produtos", aberto === "novo" ? "POST" : "PUT", rascunho);
      toast.success("Produto salvo. Vale a partir da próxima resposta dela.");
      setAberto(null);
      setRascunho(null);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setOcupado(false);
    }
  }

  const mudar = <K extends keyof WaIaProduto>(chave: K, valor: WaIaProduto[K]) => setRascunho((r) => (r ? { ...r, [chave]: valor } : r));
  const mudarDia = (dia: string, par: [number, number] | null) => setRascunho((r) => (r ? { ...r, horarios: { ...r.horarios, [dia]: par } } : r));

  if (!dados) return <div className="lc-card h-24 animate-pulse rounded-2xl" />;
  const etapas = (opcoes?.pipelines ?? []).map((p) => ({ ...p, etapas: p.etapas.filter((e) => !e.final) }));

  const editor = rascunho && (
    <div className="space-y-4 border-t border-[var(--border)] pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome do produto"><input value={rascunho.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={80} placeholder="Ex.: Consultoria Raio-X" className={`${inputClass} w-full`} /></Field>
        <Field label="Preço e formas de pagamento" hint="É o que ela diz quando chega a hora do valor."><input value={rascunho.preco} onChange={(e) => mudar("preco", e.target.value)} maxLength={300} placeholder="Ex.: R$ 200, no Pix ou no cartão em até 6 vezes" className={`${inputClass} w-full`} /></Field>
      </div>
      <Field label="O que é"><textarea value={rascunho.o_que_e} onChange={(e) => mudar("o_que_e", e.target.value)} maxLength={1500} className={areaClass} /></Field>
      <Field label="O que a pessoa recebe"><textarea value={rascunho.entrega} onChange={(e) => mudar("entrega", e.target.value)} maxLength={1500} className={areaClass} /></Field>
      <Field label="Para quem"><textarea value={rascunho.para_quem} onChange={(e) => mudar("para_quem", e.target.value)} maxLength={600} className={`${areaClass} !min-h-[56px]`} /></Field>
      <Field label="Como conduzir" hint="Argumentos de valor, respostas às objeções mais comuns e o tom da oferta."><textarea value={rascunho.conducao} onChange={(e) => mudar("conducao", e.target.value)} maxLength={3000} className={`${areaClass} !min-h-[140px]`} /></Field>
      <Field label="O que ela nunca diz nesta linha"><textarea value={rascunho.nao_dizer} onChange={(e) => mudar("nao_dizer", e.target.value)} maxLength={1000} className={`${areaClass} !min-h-[56px]`} /></Field>
      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[var(--text-title)]">
        <input type="checkbox" checked={rascunho.oferecer_a_nao_qualificado} onChange={(e) => mudar("oferecer_a_nao_qualificado", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#22c55e]" />
        <span><span className="font-medium">Oferecer também a quem não chega ao serviço mensal</span><span className="block text-xs text-[var(--muted-foreground)]">Em vez de encerrar com quem não tem a verba mínima ou não aceita a faixa do serviço, ela oferece este produto.</span></span>
      </label>

      <div className="space-y-3 rounded-2xl p-3.5" style={{ boxShadow: "inset 2px 0 0 #38bdf8, inset 0 0 0 1px var(--border)" }}>
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[var(--text-title)]">
          <input type="checkbox" checked={rascunho.agenda_ativa} onChange={(e) => mudar("agenda_ativa", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#22c55e]" />
          <span><span className="flex items-center gap-1.5 font-medium"><CalendarClock size={14} style={{ color: "#38bdf8" }} /> {nomeDaIa} marca o horário sozinha</span><span className="block text-xs text-[var(--muted-foreground)]">Desligado, ela avisa que a equipe vai combinar o horário e passa a conversa para uma pessoa.</span></span>
        </label>
        {rascunho.agenda_ativa && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Na agenda de">
                <select value={rascunho.agenda_id ?? ""} onChange={(e) => mudar("agenda_id", e.target.value || null)} className={`${inputClass} w-full`}>
                  <option value="">As marcadas na aba Agenda</option>
                  {dados.agendas.map((a) => <option key={a.id} value={a.id}>{a.nome || a.google_email}</option>)}
                </select>
              </Field>
              <Field label="Duração (minutos)"><input type="number" min={15} max={240} step={15} value={rascunho.reuniao_minutos} onChange={(e) => mudar("reuniao_minutos", Number(e.target.value) || 60)} className={`${inputClass} w-full`} /></Field>
              <Field label="Antecedência (horas)" hint="24 ou mais: nunca no mesmo dia."><input type="number" min={0} max={336} value={rascunho.antecedencia_horas} onChange={(e) => mudar("antecedencia_horas", Number(e.target.value) || 0)} className={`${inputClass} w-full`} /></Field>
            </div>
            {dados.agendas.length === 0 && <p className="text-xs" style={{ color: "#fbbf24" }}>Nenhuma agenda conectada ainda. Conecte a sua na aba Agenda antes de salvar com esta opção.</p>}
            <div className="grid gap-1.5 sm:grid-cols-2">
              {DIAS.map(([dia, nome]) => {
                const par = rascunho.horarios[dia];
                return (
                  <div key={dia} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5" style={{ background: par ? "var(--hover)" : "transparent", boxShadow: "inset 0 0 0 1px var(--border)" }}>
                    <label className="flex w-16 cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-title)]"><input type="checkbox" checked={Boolean(par)} onChange={(e) => mudarDia(dia, e.target.checked ? [9, 18] : null)} className="h-4 w-4 accent-[#22c55e]" /> {nome}</label>
                    {par ? (
                      <span className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                        <input type="number" aria-label={`${nome}: início`} min={0} max={23} value={par[0]} onChange={(e) => mudarDia(dia, [Number(e.target.value) || 0, par[1]])} className={`${inputClass} !h-8 w-14 text-center`} />h às
                        <input type="number" aria-label={`${nome}: fim`} min={1} max={24} value={par[1]} onChange={(e) => mudarDia(dia, [par[0], Number(e.target.value) || 0])} className={`${inputClass} !h-8 w-14 text-center`} />h
                      </span>
                    ) : <span className="text-xs text-[var(--muted-foreground)]">Não marca</span>}
                  </div>
                );
              })}
            </div>
            <Field label="Etapa do CRM depois de marcar" hint="Opcional.">
              <select value={rascunho.stage_agendado_id ?? ""} onChange={(e) => mudar("stage_agendado_id", e.target.value || null)} className={`${inputClass} w-full sm:max-w-sm`}>
                <option value="">Não mover</option>
                {etapas.map((p) => <optgroup key={p.id} label={p.nome}>{p.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</optgroup>)}
              </select>
            </Field>
          </>
        )}
        <Field label="Mensagem de pagamento" hint="A plataforma envia este texto, exatamente como está, logo depois de marcar o horário. Coloque aqui a chave Pix e o link do cartão. Sem texto, ela não fala de pagamento depois de marcar e você combina na conversa.">
          <textarea value={rascunho.mensagem_pagamento} onChange={(e) => mudar("mensagem_pagamento", e.target.value)} maxLength={800} placeholder={"Ex.: Pra garantir seu horário, o pagamento é de R$ 200.\nPix: (sua chave)\nCartão em até 6x: (seu link)"} className={areaClass} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-title)]"><input type="checkbox" checked={rascunho.ativo} onChange={(e) => mudar("ativo", e.target.checked)} className="h-4 w-4 accent-[#22c55e]" /> Produto ativo</label>
        <div className="flex gap-2">
          <Botao variante="fantasma" disabled={ocupado} onClick={() => { setAberto(null); setRascunho(null); }}>Cancelar</Botao>
          <Botao variante="sucesso" tamanho="md" icone={<Save size={14} />} carregando={ocupado} onClick={() => void salvar()}>Salvar produto</Botao>
        </div>
      </div>
    </div>
  );

  return (
    <Cartao brilho={0} className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-title)]"><Package size={15} /> Produtos que ela vende</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--muted-foreground)]">Além do serviço mensal. Cada produto tem a própria linha de conversa: quem responde a um disparo com esse objetivo é atendido por ela, sem a qualificação de verba do serviço.</p>
        </div>
        {dados.pronto && aberto !== "novo" && <Botao icone={<Plus size={13} />} onClick={() => abrir(null)}>Novo produto</Botao>}
      </div>
      {!dados.pronto && <p className="text-xs" style={{ color: "#fbbf24" }}>Falta uma atualização do banco de dados para os produtos funcionarem.</p>}
      {dados.pronto && dados.produtos.length === 0 && aberto !== "novo" && <p className="rounded-2xl px-4 py-5 text-center text-xs leading-5 text-[var(--muted-foreground)]" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>Nenhum produto cadastrado. Hoje ela vende só o serviço mensal.</p>}
      {aberto === "novo" && editor}
      <ul className="space-y-2">
        {dados.produtos.map((p) => (
          <li key={p.id} className="rounded-2xl p-3.5" style={{ boxShadow: `inset 0 0 0 1px ${aberto === p.id ? "color-mix(in srgb, #22c55e 45%, transparent)" : "var(--border)"}` }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => abrir(p)} aria-expanded={aberto === p.id} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <ChevronDown size={14} className={`shrink-0 text-[var(--muted-foreground)] transition-transform ${aberto === p.id ? "rotate-180" : ""}`} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-[var(--text-title)]">{p.nome}</span>
                  <span className="block truncate text-xs text-[var(--muted-foreground)]">{p.preco || "Sem preço"}</span>
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-1.5">
                {!p.ativo ? <Etiqueta>Desligado</Etiqueta> : p.pendencias.length ? <Etiqueta tom="ambar">Incompleto</Etiqueta> : <Etiqueta tom="verde">Ativo</Etiqueta>}
                {p.agenda_ativa && <Etiqueta tom="azul">Marca sozinha</Etiqueta>}
                {p.oferecer_a_nao_qualificado && <Etiqueta tom="azul">Alternativa ao serviço</Etiqueta>}
                <Botao variante="fantasma" tamanho="icone" aria-label={`Remover ${p.nome}`} icone={<Trash2 size={14} />} onClick={() => setRemover(p)} />
              </div>
            </div>
            {p.pendencias.length > 0 && aberto !== p.id && <p className="mt-2 text-xs" style={{ color: "#fbbf24" }}>{p.pendencias.join(" · ")}</p>}
            {aberto === p.id && <div className="mt-3">{editor}</div>}
          </li>
        ))}
      </ul>
      <ConfirmActionModal
        open={Boolean(remover)}
        title="Remover este produto?"
        description={`${nomeDaIa} deixa de oferecer ${remover?.nome ?? ""}. Conversas e disparos que apontavam para ele voltam para a linha do serviço mensal.`}
        confirmLabel="Remover"
        loading={ocupado}
        onCancel={() => setRemover(null)}
        onConfirm={async () => {
          if (!remover) return;
          setOcupado(true);
          try {
            await waApi(`/ia/produtos?id=${remover.id}`, "DELETE");
            setRemover(null);
            if (aberto === remover.id) { setAberto(null); setRascunho(null); }
            await carregar();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Não foi possível remover");
          } finally {
            setOcupado(false);
          }
        }}
      />
    </Cartao>
  );
}
