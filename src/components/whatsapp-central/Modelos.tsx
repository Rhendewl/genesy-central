"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import type { WaMidia, WaModelo, WaModo } from "@/lib/whatsapp-central/types";
import { dataHora, waApi } from "./api";
import { Cartao, Compositor, Etiqueta, PreviaWhatsapp, Vazio, type Tom } from "./pecas";

const SEM_MIDIA: WaMidia = { midia_tipo: null, midia_url: null, midia_nome: null };
const STATUS: Record<string, { rotulo: string; tom: Tom; cor: string }> = {
  aprovado: { rotulo: "Aprovado", tom: "verde", cor: "#25d366" },
  em_analise: { rotulo: "Em análise", tom: "ambar", cor: "#f59e0b" },
  recusado: { rotulo: "Recusado", tom: "vermelho", cor: "#ef4444" },
  rascunho: { rotulo: "Rascunho", tom: "neutro", cor: "#94a3b8" },
};
const ORIGEM: Record<string, string> = { manual: "Criado aqui", disparo: "Texto de um disparo", automacao: "Mensagem de automação" };

interface Rascunho { id: string | null; nome: string; categoria: "marketing" | "utilidade"; corpo: string; midia: WaMidia; resposta_rapida: boolean; grupo: string }
const SEM_GRUPO = "Sem categoria";

export function Modelos() {
  const [modelos, setModelos] = useState<WaModelo[] | null>(null);
  const [modo, setModo] = useState<WaModo>("simulacao");
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"modelos" | "rapidas">("modelos");
  const [form, setForm] = useState<Rascunho | null>(null);
  const [excluir, setExcluir] = useState<WaModelo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ modelos: WaModelo[]; modo: WaModo }>("/modelos");
      setModelos(j.modelos);
      setModo(j.modo);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  const salvar = (enviar: boolean) =>
    executar(async () => {
      if (!form) return;
      const corpo = { nome: form.nome, categoria: form.categoria, corpo: form.corpo, ...form.midia, resposta_rapida: form.resposta_rapida, grupo: form.grupo, enviar };
      let r = form.id ? await waApi<{ modelo: WaModelo; aviso?: string | null }>(`/modelos/${form.id}`, "PUT", corpo) : await waApi<{ modelo: WaModelo; aviso?: string | null }>("/modelos", "POST", corpo);
      if (form.id && enviar && r.modelo.status === "rascunho") r = await waApi(`/modelos/${r.modelo.id}`, "PATCH", { acao: "enviar_analise" });
      setForm(null);
      if (r.aviso) {
        toast.error(`A Meta não aceitou: ${r.aviso}`);
        return;
      }
      toast.success(form.resposta_rapida ? "Resposta rápida salva" : enviar ? "Modelo enviado para análise" : "Modelo salvo em rascunho");
    });

  const acao = (m: WaModelo, a: string, ok: string) => executar(async () => {
    const r = await waApi<{ aviso?: string | null }>(`/modelos/${m.id}`, "PATCH", { acao: a });
    if (r.aviso) toast.error(`A Meta não aceitou: ${r.aviso}`);
    else toast.success(ok);
  });

  const visiveis = (modelos ?? []).filter((m) => (filtro === "rapidas" ? m.resposta_rapida : !m.resposta_rapida));
  const novo = (rapida: boolean, grupo = "") => setForm({ id: null, nome: "", categoria: "marketing", corpo: "", midia: SEM_MIDIA, resposta_rapida: rapida, grupo });
  const grupos = Array.from(new Set((modelos ?? []).filter((m) => m.resposta_rapida && m.grupo).map((m) => String(m.grupo)))).sort((a, b) => a.localeCompare(b, "pt-BR"));
  // Respostas rápidas aparecem por categoria; as sem categoria vão por último.
  const secoes = filtro === "rapidas" ? [...grupos, SEM_GRUPO].map((g) => ({ titulo: g, itens: visiveis.filter((m) => (m.grupo || SEM_GRUPO) === g) })).filter((x) => x.itens.length) : [{ titulo: "", itens: visiveis }];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Botao variante={filtro === "modelos" ? "sucesso" : "vidro"} onClick={() => setFiltro("modelos")}>Modelos</Botao>
          <Botao variante={filtro === "rapidas" ? "sucesso" : "vidro"} onClick={() => setFiltro("rapidas")}>Respostas rápidas</Botao>
        </div>
        <Botao variante="sucesso" tamanho="md" icone={<Plus size={15} />} onClick={() => novo(filtro === "rapidas")}>{filtro === "rapidas" ? "Nova resposta rápida" : "Novo modelo"}</Botao>
      </div>
      <p className="text-xs leading-5 text-[var(--muted-foreground)]">
        {filtro === "modelos"
          ? "Modelo é a mensagem que pode sair para quem não escreveu nas últimas 24h. A Meta aprova o texto exato; mudar o texto pede nova aprovação."
          : "Resposta rápida é um texto pronto para usar no chat, dentro da janela de 24h. Não passa por aprovação. No chat, digite / e o começo do título para puxar uma delas."}
        {modo === "simulacao" && filtro === "modelos" ? " No modo simulação não há Meta do outro lado: use os botões de aprovar e recusar para testar o caminho." : ""}
      </p>
      {!modelos ? (
        erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-40 animate-pulse rounded-2xl" />
      ) : visiveis.length === 0 ? (
        <Vazio titulo={filtro === "rapidas" ? "Nenhuma resposta rápida" : "Nenhum modelo ainda"} texto={filtro === "rapidas" ? "Guarde aqui os textos que você mais usa ao responder." : "Os textos livres de disparos e automações também aparecem aqui quando precisam de aprovação."} />
      ) : (
        <div className="space-y-6">
        {secoes.map((secao) => (
        <section key={secao.titulo || "modelos"} className="space-y-3">
          {secao.titulo && (
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-title)]">{secao.titulo}<Etiqueta>{secao.itens.length}</Etiqueta></h3>
              <Botao variante="fantasma" icone={<Plus size={13} />} onClick={() => novo(true, secao.titulo === SEM_GRUPO ? "" : secao.titulo)}>Nova nesta categoria</Botao>
            </div>
          )}
        <div className="grid gap-3 md:grid-cols-2">
          {secao.itens.map((m) => {
            const s = STATUS[m.status] ?? STATUS.rascunho;
            return (
              <Cartao key={m.id} cor={m.resposta_rapida ? "#38bdf8" : s.cor} brilho={0.14} className="flex flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[var(--text-title)]">{m.nome}</h3>
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{m.resposta_rapida ? "Resposta rápida" : `${m.categoria === "utilidade" ? "Utilidade" : "Marketing"} · ${ORIGEM[m.origem]}`} · {dataHora(m.updated_at)}</p>
                  </div>
                  {!m.resposta_rapida && <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>}
                </div>
                <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-5 text-[var(--muted-foreground)]">{m.corpo || "Sem texto"}</p>
                {m.midia_nome && <Etiqueta className="self-start">Anexo: {m.midia_nome}</Etiqueta>}
                {m.status === "recusado" && m.motivo_recusa && <p className="text-xs" style={{ color: "#fca5a5" }}>Motivo: {m.motivo_recusa}</p>}
                {m.status === "recusado" && m.origem === "manual" && <p className="text-[11px] text-[var(--muted-foreground)]">Edite o texto e envie de novo para análise.</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {m.origem !== "manual" && <span className="self-center text-[11px] leading-4 text-[var(--muted-foreground)]">Criado por {m.origem === "automacao" ? "uma automação" : "um disparo"}: o texto é editado lá.</span>}
                  {m.origem === "manual" && <Botao icone={<Pencil size={13} />} onClick={() => setForm({ id: m.id, nome: m.nome, categoria: m.categoria, corpo: m.corpo, midia: { midia_tipo: m.midia_tipo, midia_url: m.midia_url, midia_nome: m.midia_nome }, resposta_rapida: m.resposta_rapida, grupo: m.grupo ?? "" })}>Editar</Botao>}
                  {!m.resposta_rapida && (m.status === "rascunho" || (m.status === "recusado" && modo === "ativo")) && <Botao variante="sucesso" icone={<Send size={13} />} disabled={ocupado} onClick={() => void acao(m, "enviar_analise", "Enviado para análise")}>Enviar para análise</Botao>}
                  {!m.resposta_rapida && modo === "simulacao" && m.status === "em_analise" && (
                    <>
                      <Botao variante="sucesso" icone={<Check size={13} />} disabled={ocupado} onClick={() => void acao(m, "aprovar_simulacao", "Aprovado na simulação")}>Aprovar (simulação)</Botao>
                      <Botao icone={<X size={13} />} disabled={ocupado} onClick={() => void acao(m, "recusar_simulacao", "Recusado na simulação")}>Recusar (simulação)</Botao>
                    </>
                  )}
                  <Botao variante="fantasma" tamanho="icone" className="ml-auto" aria-label={`Excluir ${m.nome}`} icone={<Trash2 size={14} />} onClick={() => setExcluir(m)} />
                </div>
              </Cartao>
            );
          })}
        </div>
        </section>
        ))}
        </div>
      )}

      <AdminModal
        open={Boolean(form)}
        title={form?.resposta_rapida ? (form.id ? "Editar resposta rápida" : "Nova resposta rápida") : form?.id ? "Editar modelo" : "Novo modelo"}
        subtitle={form?.resposta_rapida ? "Texto pronto para as conversas" : "Mensagem que precisa da aprovação da Meta para sair fora da janela de 24h"}
        onClose={() => setForm(null)}
        width="max-w-3xl"
        footer={
          form?.resposta_rapida ? (
            <Botao variante="sucesso" tamanho="md" carregando={ocupado} onClick={() => void salvar(false)}>Salvar</Botao>
          ) : (
            <>
              <Botao tamanho="md" disabled={ocupado} onClick={() => void salvar(false)}>Salvar rascunho</Botao>
              <Botao variante="sucesso" tamanho="md" icone={<Send size={14} />} carregando={ocupado} onClick={() => void salvar(true)}>Salvar e enviar para análise</Botao>
            </>
          )
        }
      >
        {form && (
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-4">
              <Field label={form.resposta_rapida ? "Título" : "Nome"} hint={form.resposta_rapida ? "É o que você digita depois da barra no chat. Curto ajuda: /preço, /agenda." : undefined}><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} maxLength={120} placeholder={form.resposta_rapida ? "Ex.: Preço" : "Ex.: Convite para diagnóstico"} className={`${inputClass} w-full`} /></Field>
              {form.resposta_rapida && (
                <Field label="Categoria" hint="Agrupa as respostas no chat. Escolha uma que já existe ou escreva uma nova, como Objeções, Preço ou Agendamento.">
                  <input value={form.grupo} onChange={(e) => setForm({ ...form, grupo: e.target.value })} list="wa-grupos-de-resposta" maxLength={40} placeholder="Ex.: Objeções" className={`${inputClass} w-full`} />
                  <datalist id="wa-grupos-de-resposta">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
                </Field>
              )}
              {!form.resposta_rapida && (
                <Field label="Categoria" hint="Marketing: ofertas e convites. Utilidade: confirmações, lembretes e documentos de algo que o lead já pediu.">
                  <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as Rascunho["categoria"] })} className={`${inputClass} w-full`}>
                    <option value="marketing">Marketing</option>
                    <option value="utilidade">Utilidade</option>
                  </select>
                </Field>
              )}
              <Compositor corpo={form.corpo} midia={form.midia} onCorpo={(v) => setForm({ ...form, corpo: v })} onMidia={(m) => setForm({ ...form, midia: m })} />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--text-title)]">Prévia</p>
              <PreviaWhatsapp corpo={form.corpo} midia={form.midia} />
            </div>
          </div>
        )}
      </AdminModal>

      <ConfirmActionModal
        open={Boolean(excluir)}
        title="Excluir?"
        description={`"${excluir?.nome ?? ""}" deixa de existir. Disparos e automações que usam este texto ficam sem modelo.`}
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={() => executar(async () => {
          if (!excluir) return;
          await waApi(`/modelos/${excluir.id}`, "DELETE");
          setExcluir(null);
          toast.success("Excluído");
        })}
      />
    </div>
  );
}
