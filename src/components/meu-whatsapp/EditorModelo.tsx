"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, RotateCcw, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { Switch } from "@/components/ui/Switch";
import { MAX_BLOCO, aplicarNome, blocosPadrao, citaEmpreendimento, gerarBlocos, lerDados, reais, type DadosModelo, type Modelo } from "@/lib/whatsapp-corretor/rules";
import { mwApi, type Formulario } from "./api";

const TIPOS = ["studio", "flat", "apartamento de 1 quarto", "apartamento de 2 quartos", "apartamento de 3 quartos", "casa", "cobertura", "lote", "sala comercial"];

interface Rascunho {
  nome: string;
  formularios: string[];
  ativo: boolean;
  empreendimento: string;
  apresentacao: string;
  tipo: string;
  cidade: string;
  bairro: string;
  situacao: "lancamento" | "pronto";
  metragem: string;
  entrada: string;
  parcela: string;
  valor: string;
  diferencial: string;
  bloco1: string;
  bloco2: string;
  /** O corretor mexeu no texto: o formulário para de reescrever os blocos. */
  editado: boolean;
}

const num = (n: number | null | undefined) => (n ? String(n).replace(".", ",") : "");

function inicial(modelo: Modelo | null, padrao: boolean, apresentacao: string): Rascunho {
  const d = (modelo?.dados ?? {}) as Partial<DadosModelo>;
  const base = {
    nome: modelo?.nome ?? (padrao ? "Modelo padrão" : ""),
    formularios: modelo?.formularios ?? [],
    ativo: modelo?.ativo ?? true,
    empreendimento: d.empreendimento ?? modelo?.nome ?? "",
    apresentacao: d.apresentacao || apresentacao,
    tipo: d.tipo ?? "",
    cidade: d.cidade ?? "João Pessoa",
    bairro: d.bairro ?? "",
    situacao: d.situacao === "pronto" ? "pronto" as const : "lancamento" as const,
    metragem: num(d.metragem),
    entrada: num(d.entrada),
    parcela: num(d.parcela),
    valor: num(d.valor),
    diferencial: d.diferencial ?? "",
  };
  if (modelo) return { ...base, bloco1: modelo.bloco1, bloco2: modelo.bloco2, editado: true };
  const blocos = padrao ? blocosPadrao(base.apresentacao) : gerarBlocos(lerDados(base));
  return { ...base, ...blocos, editado: false };
}

function Bolha({ texto }: { texto: string }) {
  return (
    <div className="wa-bolha-saida ml-auto max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-tr-md px-3 py-2 text-[13px] leading-5">
      {texto || <span className="opacity-50">(vazio)</span>}
    </div>
  );
}

export function EditorModelo({ aberto, modelo, padrao, apresentacao, formularios, corretor, onFechar, onSalvo }: {
  aberto: boolean;
  modelo: Modelo | null;
  padrao: boolean;
  apresentacao: string;
  formularios: Formulario[];
  corretor: string | null;
  onFechar: () => void;
  onSalvo: (m: Modelo) => void;
}) {
  const [r, setR] = useState<Rascunho>(() => inicial(modelo, padrao, apresentacao));
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (aberto) setR(inicial(modelo, padrao, apresentacao)); }, [aberto, modelo, padrao, apresentacao]);

  const dados = useMemo(() => lerDados(r as unknown as Record<string, unknown>), [r]);
  const ehPadrao = padrao || modelo?.padrao === true;

  /** Muda um campo do formulário e, se o texto não foi mexido à mão, refaz os blocos. */
  function mudar(p: Partial<Rascunho>) {
    setR((atual) => {
      const novo = { ...atual, ...p };
      if (novo.editado) return novo;
      const blocos = ehPadrao ? blocosPadrao(novo.apresentacao) : gerarBlocos(lerDados(novo as unknown as Record<string, unknown>));
      return { ...novo, ...blocos };
    });
  }

  function refazer() {
    const blocos = ehPadrao ? blocosPadrao(r.apresentacao) : gerarBlocos(dados);
    setR((a) => ({ ...a, ...blocos, editado: false }));
  }

  const citaNome = !ehPadrao && citaEmpreendimento(`${r.bloco1}\n${r.bloco2}`, r.empreendimento || r.nome);
  const formsVistos = useMemo(() => {
    const vistos = new Set(formularios.map((f) => f.chave));
    const extras: Formulario[] = r.formularios.filter((c) => !vistos.has(c)).map((c) => ({ chave: c, nome: c.replace(/^(id|nome):/, ""), origem: "Outro", leads: 0, ultimo: "" }));
    return [...formularios, ...extras];
  }, [formularios, r.formularios]);
  const [busca, setBusca] = useState("");
  useEffect(() => { if (aberto) setBusca(""); }, [aberto]);
  // Os marcados ficam no topo (só na abertura, para a lista não pular enquanto marca).
  const ordemInicial = useMemo(() => new Set(modelo?.formularios ?? []), [modelo]);
  const formsFiltrados = useMemo(() => {
    const termo = busca.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const lista = termo ? formsVistos.filter((f) => f.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(termo)) : formsVistos;
    return [...lista].sort((a, b) => Number(ordemInicial.has(b.chave)) - Number(ordemInicial.has(a.chave)));
  }, [busca, formsVistos, ordemInicial]);

  async function salvar() {
    setSalvando(true);
    try {
      const corpo = {
        corretor,
        nome: ehPadrao ? "Modelo padrão" : r.empreendimento || r.nome,
        padrao: ehPadrao,
        formularios: r.formularios,
        ativo: r.ativo,
        dados: { ...dados },
        bloco1: r.bloco1,
        bloco2: r.bloco2,
      };
      const res = modelo
        ? await mwApi<{ modelo: Modelo }>(`/modelos/${modelo.id}`, "PUT", corpo)
        : await mwApi<{ modelo: Modelo }>("/modelos", "POST", corpo);
      toast.success("Modelo salvo");
      onSalvo(res.modelo);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  const exemplo = (t: string) => aplicarNome(t, "Maria Souza");
  const lancamento = r.situacao === "lancamento";
  const valorDica = (v: string) => { const n = lerDados({ entrada: v }).entrada; return n ? `Vai aparecer como ${reais(n)}` : undefined; };

  return (
    <AdminModal
      open={aberto}
      onClose={onFechar}
      width="max-w-4xl"
      title={ehPadrao ? "Modelo padrão" : modelo ? "Editar modelo" : "Novo modelo"}
      subtitle={ehPadrao ? "Vai para o lead de formulário que não tem modelo próprio." : "Preencha o formulário e a mensagem se monta sozinha. O nome do empreendimento nunca vai na mensagem."}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Switch checked={r.ativo} label="Modelo ativo" onChange={(v) => setR((a) => ({ ...a, ativo: v }))} />
            Modelo ativo
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Botao className="w-full justify-center sm:w-auto" onClick={onFechar}>Cancelar</Botao>
            <Botao variante="primario" className="w-full justify-center sm:w-auto" icone={<Save size={14} />} carregando={salvando} disabled={citaNome} onClick={salvar}>Salvar modelo</Botao>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {!ehPadrao && (
            <>
              <Field label="Empreendimento" hint="Só para você achar o modelo. Não aparece para o lead.">
                <input value={r.empreendimento} maxLength={120} onChange={(e) => mudar({ empreendimento: e.target.value })} placeholder="Ex.: Origami" className={`${inputClass} w-full`} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tipo de imóvel">
                  <input list="mw-tipos" value={r.tipo} maxLength={60} onChange={(e) => mudar({ tipo: e.target.value })} placeholder="Ex.: studio" className={`${inputClass} w-full`} />
                  <datalist id="mw-tipos">{TIPOS.map((t) => <option key={t} value={t} />)}</datalist>
                </Field>
                <Field label="Situação">
                  <div className="lc-capsula inline-flex w-full gap-1 rounded-full p-1">
                    {(["lancamento", "pronto"] as const).map((s) => (
                      <button key={s} type="button" onClick={() => mudar({ situacao: s })} data-ativa={r.situacao === s || undefined}
                        className={`h-8 flex-1 rounded-full text-xs font-semibold ${r.situacao === s ? "lc-selecao text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>
                        {s === "lancamento" ? "Lançamento" : "Pronto"}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Cidade">
                  <input value={r.cidade} maxLength={60} onChange={(e) => mudar({ cidade: e.target.value })} className={`${inputClass} w-full`} />
                </Field>
                <Field label="Bairro (opcional)" hint="Do jeito que você fala: no Altiplano, em Tambaú">
                  <input value={r.bairro} maxLength={60} onChange={(e) => mudar({ bairro: e.target.value })} placeholder="Ex.: no Altiplano" className={`${inputClass} w-full`} />
                </Field>
                <Field label="Metragem a partir de (m²)">
                  <input inputMode="decimal" value={r.metragem} onChange={(e) => mudar({ metragem: e.target.value })} placeholder="Ex.: 32" className={`${inputClass} w-full`} />
                </Field>
                {lancamento ? (
                  <>
                    <Field label="Entrada (R$)" hint={valorDica(r.entrada)}>
                      <input inputMode="decimal" value={r.entrada} onChange={(e) => mudar({ entrada: e.target.value })} placeholder="Ex.: 15 mil" className={`${inputClass} w-full`} />
                    </Field>
                    <Field label="Parcela (R$)" hint={valorDica(r.parcela)}>
                      <input inputMode="decimal" value={r.parcela} onChange={(e) => mudar({ parcela: e.target.value })} placeholder="Ex.: 1.290" className={`${inputClass} w-full`} />
                    </Field>
                  </>
                ) : (
                  <Field label="Valor do imóvel (R$)" hint={valorDica(r.valor)}>
                    <input inputMode="decimal" value={r.valor} onChange={(e) => mudar({ valor: e.target.value })} placeholder="Ex.: 450 mil" className={`${inputClass} w-full`} />
                  </Field>
                )}
              </div>
              <Field label="Principal diferencial" hint="Complete a frase: O destaque é…">
                <input value={r.diferencial} maxLength={120} onChange={(e) => mudar({ diferencial: e.target.value })} placeholder="Ex.: ficar a 5 minutos da praia" className={`${inputClass} w-full`} />
              </Field>
            </>
          )}
          <Field label="Como você se apresenta" hint="Ex.: o Diogo, corretor de imóveis · a Simone, corretora de imóveis">
            <input value={r.apresentacao} maxLength={80} onChange={(e) => mudar({ apresentacao: e.target.value })} className={`${inputClass} w-full`} />
          </Field>

          {!ehPadrao && (
            <Field label="Formulários deste imóvel" hint="O lead que vier destes formulários recebe esta mensagem.">
              {formsVistos.length ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={`Buscar entre ${formsVistos.length} formulários`} className={`${inputClass} w-full !pl-9`} />
                  </div>
                  <div className="max-h-64 space-y-1 overflow-y-auto rounded-2xl p-1.5" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    {formsFiltrados.map((f) => {
                      const marcado = r.formularios.includes(f.chave);
                      return (
                        <button key={f.chave} type="button" aria-pressed={marcado}
                          onClick={() => setR((a) => ({ ...a, formularios: marcado ? a.formularios.filter((c) => c !== f.chave) : [...a.formularios, f.chave] }))}
                          className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors ${marcado ? "lc-selecao" : "hover:bg-[color-mix(in_srgb,var(--text-title)_6%,transparent)]"}`}>
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${marcado ? "border-emerald-400 bg-emerald-400 text-black" : "border-[var(--glass-border)]"}`}>{marcado && <Check size={13} strokeWidth={3} />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[var(--text-title)]">{f.nome}</span>
                            <span className="block text-[11px] text-[var(--muted-foreground)]">{f.origem === "Outro" ? "Outra origem" : `Formulário ${f.origem}`}{f.leads > 0 ? ` · ${f.leads} leads em 180 dias` : ""}</span>
                          </span>
                        </button>
                      );
                    })}
                    {!formsFiltrados.length && <p className="px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">Nenhum formulário com esse nome.</p>}
                  </div>
                  {r.formularios.length > 0 && <p className="text-[11px] text-[var(--muted-foreground)]">{r.formularios.length} marcado{r.formularios.length > 1 ? "s" : ""}</p>}
                </div>
              ) : (
                <p className="text-xs text-[var(--muted-foreground)]">Nenhum formulário na conta ainda. Crie um formulário na Genesy ou cadastre os do Meta em CRM › Formulários Meta.</p>
              )}
            </Field>
          )}

          <div className="space-y-3 rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-title)]">Mensagem</p>
              {r.editado && <Botao icone={<RotateCcw size={13} />} onClick={refazer}>Refazer pelo formulário</Botao>}
            </div>
            <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{"{primeiro_nome}"} vira o nome do lead. Sem nome no cadastro, a saudação fica só &quot;Oi!&quot;.</p>
            <Field label={`Bloco 1 · saudação (${r.bloco1.length}/${MAX_BLOCO})`}>
              <textarea value={r.bloco1} maxLength={MAX_BLOCO} rows={4} onChange={(e) => setR((a) => ({ ...a, bloco1: e.target.value, editado: true }))} className={`${textareaClass} min-h-[96px] w-full`} />
            </Field>
            <Field label={`Bloco 2 · o imóvel (${r.bloco2.length}/${MAX_BLOCO})`}>
              <textarea value={r.bloco2} maxLength={MAX_BLOCO} rows={4} onChange={(e) => setR((a) => ({ ...a, bloco2: e.target.value, editado: true }))} className={`${textareaClass} min-h-[96px] w-full`} />
            </Field>
            {citaNome && <p className="text-xs font-semibold text-red-400">A mensagem cita o nome do empreendimento. Tire o nome e descreva o imóvel.</p>}
          </div>
        </div>

        <div className="lg:sticky lg:top-0 lg:self-start">
          <p className="mb-2 text-xs font-semibold text-[var(--muted-foreground)]">Como o lead vê (exemplo: Maria Souza)</p>
          <div className="wa-chat space-y-2 rounded-2xl p-3">
            <Bolha texto={exemplo(r.bloco1)} />
            <Bolha texto={exemplo(r.bloco2)} />
          </div>
        </div>
      </div>
    </AdminModal>
  );
}
