"use client";

import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Bloco } from "@/components/aovivo/admin/ui";
import { mascaraWhatsapp, type LpLead } from "@/lib/lp/types";
import { conversao, lpApi, type PaginaCompleta } from "./api";
import { Botao, Brilho, Contorno } from "./ui";

const STATUS: Record<LpLead["webhook_status"], { rotulo: string; cor: string }> = {
  enviado: { rotulo: "Enviado ao CRM", cor: "#34d399" },
  pendente: { rotulo: "Na fila", cor: "#fbbf24" },
  falhou: { rotulo: "Falhou", cor: "#f87171" },
  sem_webhook: { rotulo: "Sem webhook", cor: "var(--muted-foreground)" },
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function baixarCsv(nome: string, leads: LpLead[]) {
  const celula = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [
    ["Data", "Nome", "WhatsApp", "E-mail", "Respostas", "Origem", "Campanha", "Anúncio", "Envio ao CRM"],
    ...leads.map((l) => [
      new Date(l.created_at).toLocaleString("pt-BR"),
      l.nome,
      l.whatsapp,
      l.email ?? "",
      l.respostas.map((r) => `${r.pergunta} ${r.resposta}`).join(" | "),
      l.origem.utm_source ?? "",
      l.origem.utm_campaign ?? "",
      l.origem.utm_content ?? "",
      STATUS[l.webhook_status].rotulo,
    ]),
  ];
  const blob = new Blob(["﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `leads-${nome}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function LeadsTab({ dados, onMudou }: { dados: PaginaCompleta; onMudou: () => void }) {
  const [reenviando, setReenviando] = useState<string | null>(null);
  const { leads, pagina } = dados;

  async function reenviar(lead: LpLead) {
    setReenviando(lead.id);
    try {
      const r = await lpApi<{ ok: boolean; erro: string | null }>(`/leads/${lead.id}/reenviar`, "POST", {});
      if (r.ok) toast.success("Lead enviado ao CRM");
      else toast.error(r.erro ?? "O envio falhou de novo");
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível reenviar");
    } finally {
      setReenviando(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { rotulo: "Visitas", valor: dados.total_visitas.toLocaleString("pt-BR"), cor: "#38bdf8" },
          { rotulo: "Leads", valor: dados.total_leads.toLocaleString("pt-BR"), cor: "#f59e0b" },
          { rotulo: "Conversão", valor: conversao(dados.total_visitas, dados.total_leads), cor: "#34d399" },
        ].map((t) => (
          <div key={t.rotulo} className="glass-folder-card relative overflow-hidden rounded-[22px] border p-5">
            <Contorno cor={t.cor} />
            <Brilho cor={t.cor} className="-right-8 -top-10 h-28 w-28" opacidade={0.32} />
            <p className="relative text-xs text-[var(--muted-foreground)]">{t.rotulo}</p>
            <p className="relative mt-1 text-[28px] font-bold leading-none tracking-tight tabular-nums text-[var(--text-title)]">{t.valor}</p>
          </div>
        ))}
      </div>

      <Bloco
        titulo="Cadastros"
        descricao={dados.total_leads > leads.length ? `Mostrando os ${leads.length} mais recentes de ${dados.total_leads}.` : undefined}
        acao={
          leads.length > 0 ? (
            <Botao icone={<Download size={13} />} onClick={() => baixarCsv(pagina.slug, leads)}>
              Baixar planilha
            </Botao>
          ) : undefined
        }
      >
        {leads.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">{pagina.publicado ? "Nenhum cadastro ainda. Os leads aparecem aqui assim que chegam." : "Publique a página para começar a receber cadastros."}</p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="text-xs text-[var(--muted-foreground)]">
                  {["Quando", "Nome", "WhatsApp", "Respostas", "Origem", "Envio ao CRM"].map((h) => (
                    <th key={h} className="px-2 pb-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => {
                  const s = STATUS[l.webhook_status];
                  const origem = [l.origem.utm_source, l.origem.utm_campaign].filter(Boolean).join(" / ");
                  return (
                    <tr key={l.id} className="border-t border-[var(--border)] align-top">
                      <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-[var(--muted-foreground)]">{dataHora(l.created_at)}</td>
                      <td className="px-2 py-2.5 text-[var(--text-title)]">
                        {l.nome}
                        {l.email && <span className="block text-xs text-[var(--muted-foreground)]">{l.email}</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <a href={`https://wa.me/${l.whatsapp}`} target="_blank" rel="noreferrer" className="text-[var(--text-title)] underline decoration-[var(--border)] underline-offset-4">
                          {mascaraWhatsapp(l.whatsapp)}
                        </a>
                      </td>
                      <td className="px-2 py-2.5 text-xs leading-5 text-[var(--muted-foreground)]">{l.respostas.length ? l.respostas.map((r) => r.resposta).join(", ") : "–"}</td>
                      <td className="max-w-[200px] truncate px-2 py-2.5 text-xs text-[var(--muted-foreground)]" title={origem}>
                        {origem || "Direto"}
                      </td>
                      <td className="px-2 py-2.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: s.cor }} title={l.webhook_erro ?? undefined}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.cor }} />
                          {s.rotulo}
                        </span>
                        {l.webhook_status === "falhou" && l.webhook_erro && <span className="block max-w-[220px] truncate text-[11px] text-[var(--muted-foreground)]">{l.webhook_erro}</span>}
                        {(l.webhook_status === "falhou" || l.webhook_status === "pendente") && pagina.webhook_url && (
                          <button type="button" disabled={reenviando === l.id} onClick={() => void reenviar(l)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--text-title)] underline underline-offset-2 disabled:opacity-50">
                            <RefreshCw size={11} className={reenviando === l.id ? "animate-spin" : ""} /> Reenviar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </div>
  );
}
