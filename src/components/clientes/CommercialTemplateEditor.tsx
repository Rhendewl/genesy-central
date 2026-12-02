"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AlignLeft, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleDot, Copy, Eye, GitBranch, Hash, ListChecks, Plus, Star, Trash2, Type, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { FormField, Segmented, ToggleRow } from "@/components/ui/FormControls";
import { validateCommercialLogicRules } from "@/lib/clientes/commercial-question-logic";
import { cn } from "@/lib/utils";
import type { FormStep, FormStepType, LogicRule, QuestionWeight } from "@/types";
import type { CommercialTemplate } from "@/types/commercial-intelligence";

// ─────────────────────────────────────────────────────────────────────────────
// Editor de template da Análise Comercial
//
// À esquerda, o roteiro de perguntas (clicar abre a pergunta). À direita, a
// pergunta aberta: tipo em cartões, alternativas com nota em estrelas, peso
// em botões, lógica condicional e uma prévia de como o corretor vai ver.
// ─────────────────────────────────────────────────────────────────────────────

type Choice = NonNullable<FormStep["choices"]>[number];

export const QUESTION_TYPES: Array<{ type: FormStepType; label: string; hint: string; icon: ReactNode }> = [
  { type: "rating", label: "Nota", hint: "Escala de 0 a 10 ou estrelas", icon: <Star size={16} /> },
  { type: "single_choice", label: "Escolha única", hint: "Uma alternativa", icon: <CircleDot size={16} /> },
  { type: "multiple_choice", label: "Múltipla escolha", hint: "Várias alternativas", icon: <ListChecks size={16} /> },
  { type: "short_text", label: "Texto curto", hint: "Resposta em uma linha", icon: <Type size={16} /> },
  { type: "long_text", label: "Texto longo", hint: "Relato com detalhes", icon: <AlignLeft size={16} /> },
  { type: "number", label: "Número", hint: "Quantidade ou valor", icon: <Hash size={16} /> },
];

const WEIGHTS: Array<{ value: QuestionWeight; label: string; hint: string }> = [
  { value: "ignore", label: "Não pontua", hint: "Fica fora da nota" },
  { value: "low", label: "Baixo", hint: "Conta pouco na nota" },
  { value: "medium", label: "Médio", hint: "Peso padrão" },
  { value: "high", label: "Alto", hint: "Conta mais na nota" },
  { value: "critical", label: "Crítico", hint: "Decide a nota" },
];

export function questionTypeLabel(type: FormStepType) { return QUESTION_TYPES.find((item) => item.type === type)?.label ?? type; }
export function questionTypeIcon(type: FormStepType, size = 14) {
  const Icon = { rating: Star, single_choice: CircleDot, multiple_choice: ListChecks, short_text: Type, long_text: AlignLeft, number: Hash }[type as "rating"] ?? Type;
  return <Icon size={size} />;
}

export function newQuestion(type: FormStepType = "rating"): FormStep {
  return { id: crypto.randomUUID(), type, title: "", required: true, weight: type === "short_text" || type === "long_text" || type === "number" ? "ignore" : "medium", ...changeQuestionType({ id: "", type, title: "", required: true }, type) };
}
function changeQuestionType(question: FormStep, type: FormStepType): Partial<FormStep> {
  const isChoice = type === "single_choice" || type === "multiple_choice";
  return {
    type,
    choices: isChoice ? (question.choices?.length ? question.choices : [{ id: crypto.randomUUID(), label: "", value: "" }, { id: crypto.randomUUID(), label: "", value: "" }]) : undefined,
    maxRating: type === "rating" ? question.maxRating ?? 10 : undefined,
  };
}

export function CommercialTemplateEditor({ template, copyFrom, onCancel, onSaved }: { template: CommercialTemplate | null; copyFrom?: CommercialTemplate | null; onCancel: () => void; onSaved: () => Promise<void> }) {
  const source = template ?? copyFrom ?? null;
  const [name, setName] = useState(template?.name ?? (copyFrom ? `Cópia de ${copyFrom.name}` : ""));
  const [description, setDescription] = useState(source?.description ?? "");
  const [questions, setQuestions] = useState<FormStep[]>(() => source?.questions.map((question) => ({ ...question, choices: question.choices?.map((choice) => ({ ...choice })) })) ?? [newQuestion()]);
  const [logicRules, setLogicRules] = useState<LogicRule[]>(source?.logic_rules ?? []);
  const [selectedId, setSelectedId] = useState(questions[0]?.id ?? "");
  const [addingOpen, setAddingOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedIndex = Math.max(0, questions.findIndex((question) => question.id === selectedId));
  const selected = questions[selectedIndex];

  function patchQuestion(index: number, patch: Partial<FormStep>) { setQuestions((rows) => rows.map((row, i) => i === index ? { ...row, ...patch } as FormStep : row)); }
  function move(index: number, direction: -1 | 1) { const target = index + direction; if (target < 0 || target >= questions.length) return; setQuestions((rows) => { const next = [...rows]; [next[index], next[target]] = [next[target], next[index]]; return next; }); }
  function addQuestion(type: FormStepType) {
    const question = newQuestion(type);
    setQuestions((rows) => { const next = [...rows]; next.splice(selectedIndex + 1, 0, question); return next; });
    setSelectedId(question.id);
    setAddingOpen(false);
  }
  function duplicateQuestion(index: number) {
    const original = questions[index];
    const copy: FormStep = { ...original, id: crypto.randomUUID(), title: original.title ? `${original.title} (cópia)` : "", choices: original.choices?.map((choice) => ({ ...choice, id: crypto.randomUUID() })) };
    setQuestions((rows) => { const next = [...rows]; next.splice(index + 1, 0, copy); return next; });
    setSelectedId(copy.id);
  }
  function removeQuestion(index: number) {
    if (questions.length === 1) return;
    const removedId = questions[index].id;
    setQuestions((rows) => rows.filter((_, questionIndex) => questionIndex !== index));
    setLogicRules((rules) => rules.filter((rule) => rule.condition.step !== removedId && rule.action.target !== removedId));
    setSelectedId(questions[index + 1]?.id ?? questions[index - 1]?.id ?? "");
  }
  function updateChoices(index: number, choices: Choice[]) {
    const previous = questions[index].choices ?? [];
    const replacements = new Map(previous.map((choice) => [choice.id, { before: choice.value, after: choices.find((item) => item.id === choice.id)?.value }]));
    patchQuestion(index, { choices });
    setLogicRules((rules) => rules.flatMap((rule) => {
      if (rule.condition.step !== questions[index].id) return [rule];
      const changed = Array.from(replacements.values()).find((replacement) => replacement.before === rule.condition.value);
      if (!changed) return [rule];
      return changed.after !== undefined ? [{ ...rule, condition: { ...rule.condition, value: changed.after } }] : [];
    }));
  }

  async function save() {
    if (!name.trim()) return toast.error("Dê um nome ao template");
    const untitled = questions.findIndex((question) => !question.title.trim());
    if (untitled >= 0) { setSelectedId(questions[untitled].id); return toast.error(`Escreva o texto da pergunta ${untitled + 1}`); }
    const emptyChoices = questions.findIndex((question) => (question.type === "single_choice" || question.type === "multiple_choice") && (question.choices ?? []).filter((choice) => choice.label.trim()).length < 2);
    if (emptyChoices >= 0) { setSelectedId(questions[emptyChoices].id); return toast.error(`A pergunta ${emptyChoices + 1} precisa de pelo menos duas alternativas`); }
    const cleaned = questions.map((question) => question.choices ? { ...question, choices: question.choices.filter((choice) => choice.label.trim()) } : question);
    const logicErrors = validateCommercialLogicRules(cleaned, logicRules);
    if (logicErrors.length) return toast.error(logicErrors[0]);
    setSaving(true);
    const response = await fetch("/api/clientes/commercial-intelligence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save_template", template_id: template?.id, name, description, questions: cleaned, logic_rules: logicRules }) });
    const json = await response.json();
    setSaving(false);
    if (!response.ok) return toast.error(json.error);
    toast.success(template ? "Template atualizado" : "Template criado");
    await onSaved();
  }

  const scored = questions.filter((question) => (question.weight ?? "medium") !== "ignore").length;

  return <div className="space-y-4">
    <section className="rounded-2xl border p-4 sm:p-5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <button type="button" onClick={onCancel} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 self-start rounded-xl px-2 text-xs text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]"><ArrowLeft size={15} />Templates</button>
        <div className="min-w-0 flex-1 space-y-1">
          <input aria-label="Nome do template" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome do template (ex.: Qualidade dos leads)" className="w-full rounded-lg bg-transparent px-2 py-1 text-lg font-semibold text-[var(--text-title)] outline-none transition placeholder:text-[var(--text-placeholder)] hover:bg-[var(--hover)] focus:bg-[var(--hover)]" />
          <input aria-label="Descrição do template" value={description ?? ""} onChange={(event) => setDescription(event.target.value)} placeholder="Para que serve esta rodada? (opcional)" className="w-full rounded-lg bg-transparent px-2 py-1 text-xs text-[var(--text-body)] outline-none transition placeholder:text-[var(--text-placeholder)] hover:bg-[var(--hover)] focus:bg-[var(--hover)]" />
          <div className="flex flex-wrap gap-1.5 px-2 pt-1 text-[10px] text-[var(--muted-foreground)]"><Badge>{questions.length} pergunta{questions.length === 1 ? "" : "s"}</Badge><Badge>{scored} na nota</Badge>{logicRules.length > 0 && <Badge><GitBranch size={10} />{logicRules.length} regra{logicRules.length === 1 ? "" : "s"}</Badge>}</div>
        </div>
        <div className="flex shrink-0 gap-2"><Button variant="outline" onClick={onCancel}>Cancelar</Button><Button onClick={() => void save()} loading={saving} icon={<Check />} signature>Salvar template</Button></div>
      </div>
    </section>

    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="h-fit rounded-2xl border p-2 lg:sticky lg:top-4" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
        <p className="px-2 pb-2 pt-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--muted-foreground)]">Roteiro</p>
        <ol className="space-y-1">{questions.map((question, index) => {
          const active = question.id === selected?.id;
          const hasLogic = logicRules.some((rule) => rule.condition.step === question.id);
          return <li key={question.id}>
            <button type="button" onClick={() => setSelectedId(question.id)} aria-current={active} className={cn("flex min-h-14 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors", active ? "bg-[var(--choice-active-bg)] ring-1 ring-[var(--choice-active-border)]" : "hover:bg-[var(--hover)]")}>
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", active ? "bg-[var(--choice-active-bg)] text-[var(--text-title)]" : "bg-[var(--hover)] text-[var(--muted-foreground)]")}>{questionTypeIcon(question.type)}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-xs", question.title ? "font-medium text-[var(--text-title)]" : "italic text-[var(--text-placeholder)]")}>{index + 1}. {question.title || "Sem texto"}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">{questionTypeLabel(question.type)}{question.required && <span>· obrigatória</span>}{hasLogic && <GitBranch size={10} className="text-[var(--text-title)]" />}</span>
              </span>
            </button>
          </li>;
        })}</ol>
        <div className="mt-2 border-t pt-2" style={{ borderColor: "var(--border)" }}>
          {addingOpen ? <div className="space-y-1">
            <div className="flex items-center justify-between px-2 py-1"><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--muted-foreground)]">Tipo da nova pergunta</p><button type="button" aria-label="Fechar" onClick={() => setAddingOpen(false)} className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--hover)]"><X size={13} /></button></div>
            {QUESTION_TYPES.map((item) => <button key={item.type} type="button" onClick={() => addQuestion(item.type)} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left transition hover:bg-[var(--hover)]"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--choice-active-bg)] text-[var(--text-title)]">{item.icon}</span><span><span className="block text-xs font-medium text-[var(--text-title)]">{item.label}</span><span className="block text-[10px] text-[var(--muted-foreground)]">{item.hint}</span></span></button>)}
          </div> : <button type="button" onClick={() => setAddingOpen(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed text-xs font-medium text-[var(--text-title)] transition hover:bg-[var(--hover)]" style={{ borderColor: "var(--glass-border)" }}><Plus size={14} />Adicionar pergunta</button>}
        </div>
      </aside>

      {selected && <div className="min-w-0 space-y-4">
        <section className="rounded-2xl border p-4 sm:p-5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--text-title)]">Pergunta {selectedIndex + 1} de {questions.length}</p>
            <div className="flex gap-1">
              <ToolButton label="Mover para cima" disabled={selectedIndex === 0} onClick={() => move(selectedIndex, -1)}><ArrowUp size={14} /></ToolButton>
              <ToolButton label="Mover para baixo" disabled={selectedIndex === questions.length - 1} onClick={() => move(selectedIndex, 1)}><ArrowDown size={14} /></ToolButton>
              <ToolButton label="Duplicar pergunta" onClick={() => duplicateQuestion(selectedIndex)}><Copy size={14} /></ToolButton>
              <ToolButton label="Excluir pergunta" danger disabled={questions.length === 1} onClick={() => removeQuestion(selectedIndex)}><Trash2 size={14} /></ToolButton>
            </div>
          </div>
          <textarea aria-label="Texto da pergunta" rows={2} value={selected.title} onChange={(event) => patchQuestion(selectedIndex, { title: event.target.value })} placeholder="Escreva a pergunta que o corretor vai ler" className="lc-form-control w-full resize-none rounded-xl px-3.5 py-3 text-base font-medium leading-6" />
          <input aria-label="Texto de apoio" value={selected.description ?? ""} onChange={(event) => patchQuestion(selectedIndex, { description: event.target.value || undefined })} placeholder="Texto de apoio abaixo da pergunta (opcional)" className="lc-form-control mt-2 min-h-10 w-full rounded-xl px-3.5 text-xs" />

          <p className="mb-2 mt-5 text-xs font-medium text-[var(--text-title)]">Tipo de resposta</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{QUESTION_TYPES.map((item) => {
            const active = item.type === selected.type;
            return <button key={item.type} type="button" aria-pressed={active} onClick={() => { if (active) return; patchQuestion(selectedIndex, changeQuestionType(selected, item.type)); setLogicRules((rules) => rules.filter((rule) => rule.condition.step !== selected.id)); }} className={cn("flex min-h-[60px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors", active ? "border-[var(--choice-active-border)] bg-[var(--choice-active-bg)]" : "border-[var(--border)] hover:bg-[var(--hover)]")}>
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", active ? "bg-[var(--choice-active-bg)] text-[var(--text-title)]" : "bg-[var(--hover)] text-[var(--muted-foreground)]")}>{item.icon}</span>
              <span className="min-w-0"><span className={cn("block truncate text-xs font-medium", active ? "text-[var(--text-title)]" : "text-[var(--text-title)]")}>{item.label}</span><span className="block truncate text-[10px] text-[var(--muted-foreground)]">{item.hint}</span></span>
            </button>;
          })}</div>

          {selected.type === "rating" && <FormField label="Escala" className="mt-4"><Segmented aria-label="Escala da nota" value={selected.maxRating === 5 ? 5 : 10} onChange={(maxRating) => { patchQuestion(selectedIndex, { maxRating }); setLogicRules((rules) => rules.filter((rule) => rule.condition.step !== selected.id)); }} options={[{ value: 10, label: "0 a 10" }, { value: 5, label: "1 a 5 estrelas" }]} /></FormField>}
          {(selected.type === "single_choice" || selected.type === "multiple_choice") && <ChoiceEditor key={selected.id} choices={selected.choices ?? []} onChange={(choices) => updateChoices(selectedIndex, choices)} />}

          <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-[1fr_auto] sm:items-end" style={{ borderColor: "var(--border)" }}>
            <FormField label="Peso na nota do empreendimento" hint={WEIGHTS.find((item) => item.value === (selected.weight ?? "medium"))?.hint}><Segmented size="sm" aria-label="Peso na nota" value={selected.weight ?? "medium"} onChange={(weight) => patchQuestion(selectedIndex, { weight })} options={WEIGHTS.map(({ value, label }) => ({ value, label }))} /></FormField>
            <ToggleRow className="sm:w-56" checked={selected.required} onChange={(required) => patchQuestion(selectedIndex, { required })} title="Obrigatória" description={selected.required ? "O corretor precisa responder" : "Pode pular"} />
          </div>
        </section>

        <LogicEditor question={selected} questionIndex={selectedIndex} questions={questions} rules={logicRules.filter((rule) => rule.condition.step === selected.id)} onChange={(nextRules) => setLogicRules((rules) => [...rules.filter((rule) => rule.condition.step !== selected.id), ...nextRules])} />

        <section className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--glass-border)" }}>
          <p className="flex items-center gap-1.5 border-b px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--muted-foreground)]" style={{ borderColor: "var(--border)", background: "var(--glass-bg-soft)" }}><Eye size={12} />Como o corretor vê</p>
          <div className="bg-[#050607] p-5 text-white sm:p-7"><QuestionPreview question={selected} /></div>
        </section>
      </div>}
    </div>
  </div>;
}

function Badge({ children }: { children: ReactNode }) { return <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: "var(--hover)" }}>{children}</span>; }

function ToolButton({ label, disabled, danger, onClick, children }: { label: string; disabled?: boolean; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={cn("grid h-9 w-9 place-items-center rounded-lg border transition disabled:opacity-30", danger ? "text-rose-400 hover:bg-rose-500/10" : "text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]")} style={{ borderColor: "var(--border)" }}>{children}</button>;
}

function ChoiceEditor({ choices, onChange }: { choices: Choice[]; onChange: (choices: Choice[]) => void }) {
  const [focusId, setFocusId] = useState<string | null>(null);
  function add(afterIndex = choices.length - 1) {
    const choice: Choice = { id: crypto.randomUUID(), label: "", value: "" };
    const next = [...choices]; next.splice(afterIndex + 1, 0, choice);
    onChange(next); setFocusId(choice.id);
  }
  return <div className="mt-4">
    <div className="mb-2 flex items-end justify-between gap-3"><p className="text-xs font-medium text-[var(--text-title)]">Alternativas</p><p className="text-[10px] text-[var(--muted-foreground)]">Estrelas = qualidade da resposta na nota</p></div>
    <div className="space-y-2">{choices.map((choice, index) => <div key={choice.id} className="flex items-center gap-2 rounded-xl border p-1.5 pl-3" style={{ borderColor: "var(--border)", background: "var(--glass-bg)" }}>
      <span className="w-4 shrink-0 text-center text-[11px] font-semibold text-[var(--muted-foreground)]">{String.fromCharCode(65 + (index % 26))}</span>
      <input
        aria-label={`Alternativa ${index + 1}`}
        ref={(element) => { if (element && focusId === choice.id) { element.focus(); setFocusId(null); } }}
        value={choice.label}
        onChange={(event) => onChange(choices.map((item, i) => i === index ? { ...item, label: event.target.value, value: event.target.value } : item))}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(index); } }}
        placeholder="Escreva a alternativa"
        className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-title)] outline-none placeholder:text-[var(--text-placeholder)]"
      />
      <StarScore value={choice.score} onChange={(score) => onChange(choices.map((item, i) => i === index ? { ...item, score } : item))} />
      <button type="button" aria-label={`Remover alternativa ${index + 1}`} disabled={choices.length <= 1} onClick={() => onChange(choices.filter((_, i) => i !== index))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted-foreground)] transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-30"><X size={14} /></button>
    </div>)}</div>
    <button type="button" onClick={() => add()} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[var(--text-title)] transition hover:bg-[var(--hover)]"><Plus size={13} />Adicionar alternativa<span className="text-[10px] font-normal text-[var(--muted-foreground)]">· ou Enter</span></button>
  </div>;
}

function StarScore({ value, onChange }: { value?: Choice["score"]; onChange: (value: Choice["score"]) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return <div className="flex shrink-0 items-center" onMouseLeave={() => setHover(null)} role="radiogroup" aria-label="Nota da alternativa">
    {[1, 2, 3, 4, 5].map((score) => <button key={score} type="button" role="radio" aria-checked={value === score} title={value === score ? "Clique de novo para tirar a nota" : `${score} estrela${score > 1 ? "s" : ""}`} onMouseEnter={() => setHover(score)} onClick={() => onChange(value === score ? undefined : score as Choice["score"])} className="grid h-8 w-6 place-items-center sm:w-7"><Star size={15} style={{ color: score <= shown ? "#f59e0b" : "var(--muted-foreground)", fill: score <= shown ? "#f59e0b" : "transparent", opacity: score <= shown ? 1 : 0.45 }} /></button>)}
  </div>;
}

function LogicEditor({ question, questionIndex, questions, rules, onChange }: { question: FormStep; questionIndex: number; questions: FormStep[]; rules: LogicRule[]; onChange: (rules: LogicRule[]) => void }) {
  const choices = useMemo(() => question.type === "rating"
    ? Array.from({ length: question.maxRating === 5 ? 5 : 11 }, (_, index) => question.maxRating === 5 ? index + 1 : index).map((value) => ({ id: String(value), label: question.maxRating === 5 ? `${value} estrela${value > 1 ? "s" : ""}` : `Nota ${value}`, value: value as string | number }))
    : (question.type === "single_choice" || question.type === "multiple_choice")
      ? (question.choices ?? []).filter((choice) => choice.value.trim()).map((choice) => ({ id: choice.value, label: choice.label, value: choice.value as string | number }))
      : [], [question]);
  const targets = questions.slice(questionIndex + 1);
  const supportsLogic = question.type === "rating" || question.type === "single_choice" || question.type === "multiple_choice";
  if (!supportsLogic) return null;
  const operator = question.type === "multiple_choice" ? "contains" as const : "equals" as const;
  const canAdd = choices.length > 0 && targets.length > 0;
  function addRule() { onChange([...rules, { id: crypto.randomUUID(), condition: { step: question.id, operator, value: choices[0].value }, action: { type: "jump", target: targets[0].id } }]); }
  const targetItems = targets.map((target) => ({ id: target.id, label: `${questions.findIndex((item) => item.id === target.id) + 1}. ${target.title || "Sem texto"}`, icon: questionTypeIcon(target.type) }));
  const choiceItems = choices.map((choice) => ({ id: choice.id, label: choice.label }));
  return <section className="rounded-2xl border p-4 sm:p-5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-title)]"><GitBranch size={14} className="text-[var(--text-title)]" />Lógica condicional</p><p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{canAdd ? "Pule para outra pergunta conforme a resposta. Sem regra, segue para a próxima." : targets.length ? "Escreva as alternativas para criar regras." : "Esta é a última pergunta: não há para onde pular."}</p></div>
      {canAdd && <Button type="button" size="sm" variant="outline" onClick={addRule} icon={<Plus />}>Adicionar regra</Button>}
    </div>
    {rules.length > 0 && <div className="mt-3 space-y-2">{rules.map((rule) => <div key={rule.id} className="grid items-center gap-2 rounded-xl border p-2 sm:grid-cols-[auto_1fr_auto_1fr_auto]" style={{ borderColor: "var(--border)", background: "var(--glass-bg)" }}>
      <span className="px-1 text-[11px] font-medium text-[var(--muted-foreground)]">Se responder</span>
      <SearchPicker aria-label="Se a resposta for" items={choiceItems} value={String(rule.condition.value ?? "")} onChange={(value) => onChange(rules.map((item) => item.id === rule.id ? { ...item, condition: { ...item.condition, operator, value: question.type === "rating" ? Number(value) : value } } : item))} searchThreshold={12} />
      <span className="flex items-center gap-1 px-1 text-[11px] font-medium text-[var(--muted-foreground)]"><ArrowRight size={13} className="text-[var(--text-title)]" />ir para</span>
      <SearchPicker aria-label="Direcionar para" items={targetItems} value={rule.action.target ?? ""} onChange={(target) => onChange(rules.map((item) => item.id === rule.id ? { ...item, action: { type: "jump", target } } : item))} searchThreshold={8} />
      <button type="button" aria-label="Remover regra" onClick={() => onChange(rules.filter((item) => item.id !== rule.id))} className="grid h-10 w-10 place-items-center justify-self-end rounded-lg text-rose-400 hover:bg-rose-500/10"><Trash2 size={14} /></button>
    </div>)}</div>}
  </section>;
}

function QuestionPreview({ question }: { question: FormStep }) {
  const scoreColor = (score: number) => score <= 6 ? "#ef4444" : score <= 8 ? "#f59e0b" : "#22c55e";
  return <div className="mx-auto max-w-xl">
    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.22em] text-[#aeb7bd]">Campanha · Empreendimento</p>
    <h3 className="text-xl font-semibold leading-tight text-[#f2f3f4] sm:text-2xl">{question.title || <span className="text-[#596168]">Sua pergunta aparece aqui</span>}{question.required && <span className="ml-1 text-[#aeb7bd]">*</span>}</h3>
    {question.description && <p className="mt-2 text-sm leading-6 text-[#8d969c]">{question.description}</p>}
    <div className="mt-5" aria-hidden="true">
      {question.type === "rating" && question.maxRating !== 5 && <><div className="flex gap-1">{Array.from({ length: 11 }, (_, value) => <span key={value} className="grid aspect-square min-w-0 flex-1 place-items-center rounded-lg border text-[11px] font-bold" style={{ borderColor: `${scoreColor(value)}55`, color: "#aeb7bd", background: "rgba(255,255,255,.045)" }}>{value}</span>)}</div><div className="mt-3 h-1 rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400" /></>}
      {question.type === "rating" && question.maxRating === 5 && <div className="flex gap-2">{[1, 2, 3, 4, 5].map((value) => <Star key={value} size={30} className="text-[#687279]" />)}</div>}
      {(question.type === "single_choice" || question.type === "multiple_choice") && <div className="grid gap-2">{(question.choices ?? []).filter((choice) => choice.label.trim()).map((choice) => <span key={choice.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.025] px-4 py-3 text-sm text-[#c3c9cd]"><span className={cn("h-4 w-4 shrink-0 border border-[#687279]", question.type === "multiple_choice" ? "rounded" : "rounded-full")} />{choice.label}</span>)}{!(question.choices ?? []).some((choice) => choice.label.trim()) && <span className="text-xs text-[#596168]">Escreva as alternativas para vê-las aqui.</span>}</div>}
      {(question.type === "short_text" || question.type === "long_text") && <div className={cn("rounded-xl border border-white/10 bg-[#101214] px-4 py-3 text-sm text-[#596168]", question.type === "long_text" ? "h-28" : "h-12")}>{question.type === "long_text" ? "Conte com detalhes o que você percebeu..." : "Digite sua resposta..."}</div>}
      {question.type === "number" && <div className="h-12 rounded-xl border border-white/10 bg-[#101214] px-4 py-3 text-sm text-[#596168]">0</div>}
    </div>
  </div>;
}
