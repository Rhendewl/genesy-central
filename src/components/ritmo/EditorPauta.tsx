"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { AdminModal, Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { DateTimeInput } from "@/components/ui/DateInput";
import { Segmented } from "@/components/ui/FormControls";
import { useModalOpen } from "@/hooks/useModalOpen";
import { TIPOS, type Pauta, type TipoPauta } from "@/lib/ritmo/regras";
import { doCampo, paraCampo, ritmoApi } from "./api";

/** Criar ou editar uma pauta. */
export function EditorPauta({ pauta, onFechar, onSalvou }: { pauta: Pauta | null; onFechar: () => void; onSalvou: (p: Pauta) => void }) {
  const [tipo, setTipo] = useState<TipoPauta>(pauta?.tipo ?? "reel");
  const [titulo, setTitulo] = useState(pauta?.titulo ?? "");
  const [aberturas, setAberturas] = useState<string[]>(() => Array.from({ length: Math.max(pauta?.tipo === "frase" ? 5 : 3, pauta?.aberturas.length ?? 0) }, (_, i) => pauta?.aberturas[i] ?? ""));
  const frase = tipo === "frase";
  // Frase pede pelo menos 5 opções; os outros formatos, 3 aberturas.
  const campos = frase ? Math.min(8, Math.max(5, aberturas.length)) : Math.max(3, Math.min(aberturas.length, 3));
  const listaCampos = Array.from({ length: campos }, (_, i) => aberturas[i] ?? "");
  const [roteiro, setRoteiro] = useState(pauta?.roteiro ?? "");
  const [quando, setQuando] = useState(paraCampo(pauta?.publicar_em ?? null));
  const [segundos, setSegundos] = useState(pauta?.segundos ? String(pauta.segundos) : "");
  const [fontes, setFontes] = useState((pauta?.fontes ?? []).map((f) => f.url).join("\n"));
  const [observacao, setObservacao] = useState(pauta?.observacao ?? "");
  const [legenda, setLegenda] = useState(pauta?.legenda ?? "");
  const [salvando, setSalvando] = useState(false);
  useModalOpen(true);

  async function salvar() {
    setSalvando(true);
    try {
      const nomes = new Map((pauta?.fontes ?? []).map((f) => [f.url, f.nome]));
      const cheias = listaCampos.filter((a) => a.trim());
      const corpo = {
        tipo, titulo, aberturas: cheias, abertura: Math.min(pauta?.abertura ?? 0, Math.max(0, cheias.length - 1)), roteiro, observacao, ...(frase ? {} : { legenda }),
        publicar_em: doCampo(quando), segundos: tipo === "reel" ? Number(segundos) || null : null,
        fontes: fontes.split("\n").map((u) => u.trim()).filter(Boolean).map((url) => ({ url, nome: nomes.get(url) ?? url })),
      };
      const r = await ritmoApi<{ pauta: Pauta }>(pauta ? `/pautas/${pauta.id}` : "/pautas", pauta ? "PATCH" : "POST", corpo);
      toast.success(pauta ? "Pauta salva" : "Pauta criada");
      onSalvou(r.pauta);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return createPortal(
    <AdminModal open onClose={onFechar} title={pauta ? "Editar pauta" : "Nova pauta"} width="max-w-xl"
      footer={<div className="rt-cores flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" className="rt-b" onClick={onFechar}>Cancelar</button><button type="button" className="rt-b p" disabled={salvando} onClick={salvar}>{salvando ? "Salvando" : "Salvar pauta"}</button></div>}>
      <div className="space-y-5">
        <Segmented aria-label="Tipo" columns={3} value={tipo} onChange={setTipo} options={(["reel", "carrossel", "frase"] as TipoPauta[]).map((t) => ({ value: t, label: TIPOS[t].nome }))} />
        <Field label="Título"><input value={titulo} maxLength={160} onChange={(e) => setTitulo(e.target.value)} className={`${inputClass} w-full`} placeholder="Como você vai lembrar dela" /></Field>
        <div className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">{frase ? "Frases do caderno" : "Aberturas"}</span>
          <div className="space-y-2">{listaCampos.map((a, i) => <input key={i} aria-label={`${frase ? "Frase" : "Abertura"} ${i + 1}`} value={a} maxLength={400} onChange={(e) => setAberturas(() => listaCampos.map((x, j) => (j === i ? e.target.value : x)))} className={`${inputClass} w-full`} placeholder={i === 0 ? (frase ? "A frase escrita no caderno" : "A primeira frase do vídeo") : "Outra opção (se quiser)"} />)}</div>
          {frase && campos < 8 && <button type="button" className="rt-b mt-2" onClick={() => setAberturas([...listaCampos, ""])}>Mais uma frase</button>}
        </div>
        <Field label={tipo === "reel" ? "Roteiro" : frase ? "Legenda" : "Texto"} hint={frase ? "O texto do post, abaixo da foto." : "Deixe uma linha em branco entre as falas."}><textarea value={roteiro} maxLength={8000} onChange={(e) => setRoteiro(e.target.value)} className={`${textareaClass} w-full`} style={{ minHeight: 200 }} /></Field>
        {!frase && <Field label="Legenda do post" hint="Com as hashtags no fim. Vai pronta pro Agendar no Instagram."><textarea value={legenda} maxLength={2200} onChange={(e) => setLegenda(e.target.value)} className={`${textareaClass} w-full`} style={{ minHeight: 120 }} /></Field>}
        <div className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">Quando postar</span>
          <DateTimeInput className={inputClass} value={quando} onChange={(e) => setQuando(e.target.value)} popupZIndex={100} placeholder="Escolher dia" />
        </div>
        {tipo === "reel" && <Field label="Duração em segundos"><input inputMode="numeric" value={segundos} onChange={(e) => setSegundos(e.target.value.replace(/\D/g, "").slice(0, 3))} className={`${inputClass} w-28`} placeholder="40" /></Field>}
        <Field label="Links das fontes" hint="Um por linha."><textarea value={fontes} onChange={(e) => setFontes(e.target.value)} className={`${textareaClass} w-full`} style={{ minHeight: 72 }} /></Field>
        <Field label="Conferir antes de gravar"><textarea value={observacao} maxLength={1000} onChange={(e) => setObservacao(e.target.value)} className={`${textareaClass} w-full`} style={{ minHeight: 72 }} /></Field>
      </div>
    </AdminModal>,
    document.body,
  );
}
