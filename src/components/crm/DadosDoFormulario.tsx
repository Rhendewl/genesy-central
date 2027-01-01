"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, FileText, Globe } from "lucide-react";
import { deslocamento } from "@/lib/appointments/fusos";

interface Agendamento {
  id: string; starts_at: string; ends_at: string; status: string; agenda: string;
  fuso_agenda: string; fuso_pessoa: string | null; pais: string | null; pais_codigo: string | null;
}

type Bloco =
  | { tipo: "titulo"; texto: string }
  | { tipo: "par"; pergunta: string; resposta: string }
  | { tipo: "texto"; texto: string }
  | { tipo: "reuniao"; texto: string };

const ROTULOS: Record<string, string> = {
  email: "E-mail", "e-mail": "E-mail", "phone number": "Telefone", phone: "Telefone", "whatsapp number": "WhatsApp",
  "full name": "Nome", "first name": "Nome", "last name": "Sobrenome", city: "Cidade",
};

/** "Qual O Seu Objetivo Com Esse ImóVel?" → "Qual o seu objetivo com esse imóvel?" */
function rotulo(bruto: string): string {
  const t = bruto.trim();
  const conhecido = ROTULOS[t.toLowerCase()];
  if (conhecido) return conhecido;
  const palavras = t.split(/\s+/);
  const quebrado = /[a-zà-ú][A-ZÀ-Ú]/.test(t) || (palavras.length > 3 && palavras.filter((p) => /^[A-ZÀ-Ú]/.test(p)).length > palavras.length * .6);
  if (!quebrado) return t;
  const minus = t.toLocaleLowerCase("pt-BR");
  return minus.charAt(0).toLocaleUpperCase("pt-BR") + minus.slice(1);
}

/** "✅_sim,_é_o_que_busco!" → "✅ sim, é o que busco!" (valores de opção da Meta). */
function resposta(bruta: string): string {
  let v = bruta.trim();
  if (!v.includes("_") || v.includes(" ") || /@|^https?:/i.test(v)) return v; // e-mail, link, telefone e texto livre ficam como vieram
  v = v.replace(/_/g, " ");
  return v.charAt(0).toLocaleUpperCase("pt-BR") + v.slice(1);
}

function separar(texto: string): Bloco[] {
  const blocos: Bloco[] = [];
  for (const linhaBruta of texto.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha) continue;
    if (/^reunião agendada para/i.test(linha)) { blocos.push({ tipo: "reuniao", texto: linha }); continue; }
    if (/^formulário instantâneo meta$/i.test(linha)) { blocos.push({ tipo: "titulo", texto: "Formulário da Meta" }); continue; }
    if (/^respostas do formulário$/i.test(linha)) { blocos.push({ tipo: "titulo", texto: "Respostas" }); continue; }
    const m = linha.match(/^([^:]{1,220}?)\s*:\s*(.+)$/);
    if (m && !/^https?$/i.test(m[1])) blocos.push({ tipo: "par", pergunta: rotulo(m[1]), resposta: resposta(m[2]) });
    else blocos.push({ tipo: "texto", texto: linha });
  }
  return blocos;
}

const BR = (tz: string) => (/^America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Belem|Maceio|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Noronha)$/.test(tz) ? tz : "America/Sao_Paulo");
const cidade = (tz: string) => (tz.split("/").pop() ?? tz).replace(/_/g, " ");
function quando(iso: string, tz: string) {
  const d = new Date(iso);
  const dia = d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "long", timeZone: tz }).replace(".", "");
  return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), hora: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }) };
}

function CartaoReuniao({ a }: { a: Agendamento }) {
  const tzBr = BR(a.fuso_agenda);
  const br = quando(a.starts_at, tzBr), fimBr = quando(a.ends_at, tzBr);
  const pessoa = a.fuso_pessoa && a.fuso_pessoa !== tzBr ? a.fuso_pessoa : null;
  const data = new Date(a.starts_at);
  const dif = pessoa ? (deslocamento(pessoa, data).minutos - deslocamento(tzBr, data).minutos) / 60 : 0;
  const lp = pessoa && dif !== 0 ? quando(a.starts_at, pessoa) : null;
  const cancelado = a.status === "cancelled";
  const difTxt = dif === 0 ? "" : `${Math.abs(dif) % 1 ? Math.abs(dif).toFixed(1).replace(".", ",") : Math.abs(dif)}h ${dif > 0 ? "à frente do" : "atrás do"} Brasil`;
  return (
    <div className={`rounded-xl border p-3 ${cancelado ? "border-[var(--border)] opacity-60" : "border-sky-500/30 bg-sky-500/[.07]"}`}>
      <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--muted-foreground)]">
        <CalendarClock size={14} className="text-sky-500" /><span className="truncate">{a.agenda}</span>{cancelado && <span className="ml-auto">Cancelada</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="text-lg font-semibold tabular-nums text-[var(--text-title)]">{br.hora}–{fimBr.hora}</span>
        <span className="text-sm font-medium text-[var(--text-title)]">{br.dia}</span>
      </div>
      <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">Horário de Brasília</p>
      {lp && (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-[var(--input)] px-2.5 py-2 text-xs">
          <Globe size={14} className="mt-px shrink-0 text-[var(--muted-foreground)]" />
          <span className="text-[var(--muted-foreground)]">
            Para a pessoa, {a.pais ? `em ${a.pais}` : `no fuso de ${cidade(pessoa!)}`}: <b className="text-[var(--text-title)] tabular-nums">{lp.hora}</b>{lp.dia !== br.dia ? ` de ${lp.dia.toLowerCase()}` : ""} · {difTxt}
          </span>
        </div>
      )}
    </div>
  );
}

/** "Dados de formulário e agendamento" legível: reunião no horário do Brasil e da pessoa, e pergunta/resposta separadas. */
export function DadosDoFormulario({ leadId, texto }: { leadId: string | null | undefined; texto: string }) {
  const blocos = useMemo(() => separar(texto), [texto]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  useEffect(() => {
    if (!leadId) return;
    let vivo = true;
    fetch(`/api/crm/leads/${leadId}/agendamentos`).then((r) => r.json()).then((d: { agendamentos?: Agendamento[] }) => { if (vivo) setAgendamentos(d.agendamentos ?? []); }).catch(() => {});
    return () => { vivo = false; };
  }, [leadId]);

  const mostraLinhaReuniao = agendamentos.length === 0;
  return (
    <div className="space-y-2">
      {agendamentos.map((a) => <CartaoReuniao key={a.id} a={a} />)}
      <div className="max-h-[22rem] space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--input)] p-2.5">
        {blocos.map((b, i) => {
          if (b.tipo === "reuniao") return mostraLinhaReuniao ? <p key={i} className="rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-[var(--text-title)]">{b.texto}</p> : null;
          if (b.tipo === "titulo") return <p key={i} className="flex items-center gap-1.5 px-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-[.12em] text-[var(--muted-foreground)] first:pt-0"><FileText size={12} />{b.texto}</p>;
          if (b.tipo === "texto") return <p key={i} className="px-0.5 text-xs text-[var(--muted-foreground)]">{b.texto}</p>;
          return (
            <div key={i} className="rounded-lg bg-[var(--card,transparent)] px-2.5 py-2 shadow-[inset_0_0_0_1px_var(--border)]">
              <p className="text-[11px] leading-snug text-[var(--muted-foreground)]">{b.pergunta}</p>
              <p className="mt-0.5 break-words text-[13px] font-medium leading-snug text-[var(--text-title)]">{b.resposta}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
