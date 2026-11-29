// ─────────────────────────────────────────────────────────────────────────────
// Leitura de um site ou landing page (módulo Site / insights).
// calcularLeituraSite é pura; lerSite busca no banco e chama ela.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FORMATO_RESPOSTA, numero, ordenarSinais, pctTxt, r1, todasAsLinhas,
  type PacoteLeitura, type SinalLeitura,
} from "./tipos";

export interface SessaoSite {
  id: string;
  visitor_id: string | null;
  started_at: string;
  active_seconds: number | null;
  device: string | null;
  referrer: string | null;
  utm_source: string | null;
  click_source?: string | null;
}
export interface LeadSite { session_id: string | null; created_at: string }
export interface EventoSite { session_id: string | null; event_type: string; section: string | null; metadata: Record<string, unknown> | null }

export interface EntradaSite {
  nome: string;
  dias: number;
  /** ISO do início e fim do período atual e do anterior */
  de: string; ate: string; deAnt: string; ateAnt: string;
  sessoes: SessaoSite[];
  sessoesAnt: SessaoSite[];
  leads: LeadSite[];
  leadsAnt: LeadSite[];
  eventos: EventoSite[];
  pixelAtivo: boolean;
}

const ALIAS: Record<string, string> = { ig: "instagram", "instagram.com": "instagram", fb: "facebook", "facebook.com": "facebook", "m.facebook.com": "facebook", wa: "whatsapp", yt: "youtube", "google.com": "google" };

/** Mesma regra da tela de insights: UTM, depois clique de anúncio, depois o site de referência. */
export function origemDaSessao(s: Pick<SessaoSite, "utm_source" | "referrer" | "click_source">): string {
  if (s.utm_source) { const u = s.utm_source.trim().toLowerCase(); return ALIAS[u] ?? u; }
  if (s.click_source) return s.click_source;
  if (s.referrer) {
    try {
      const host = new URL(s.referrer).hostname.replace(/^(www|l|lm|m)\./, "");
      if (host.endsWith("genesycompany.com")) return "direto";
      if (/instagram/.test(host)) return "instagram";
      if (/facebook|fb\.com/.test(host)) return "facebook";
      if (/whatsapp|wa\.me/.test(host)) return "whatsapp";
      if (/google\./.test(host)) return "google";
      return host;
    } catch { return "direto"; }
  }
  return "direto";
}

const dispositivo = (d: string | null) => (d && d.trim() ? d.trim().toLowerCase() : "desconhecido");
const conv = (leads: number, acessos: number) => (acessos > 0 ? (leads / acessos) * 100 : null);

function porGrupo(sessoes: SessaoSite[], leads: LeadSite[], chave: (s: SessaoSite) => string) {
  const sessaoPorId = new Map(sessoes.map(s => [s.id, s]));
  const g = new Map<string, { acessos: number; leads: number }>();
  for (const s of sessoes) { const k = chave(s); const e = g.get(k) ?? { acessos: 0, leads: 0 }; e.acessos++; g.set(k, e); }
  for (const l of leads) {
    const s = l.session_id ? sessaoPorId.get(l.session_id) : undefined;
    const k = s ? chave(s) : "sem sessão";
    const e = g.get(k) ?? { acessos: 0, leads: 0 }; e.leads++; g.set(k, e);
  }
  return g;
}

export function calcularLeituraSite(e: EntradaSite): PacoteLeitura {
  const acessos = e.sessoes.length, acessosAnt = e.sessoesAnt.length;
  const leads = e.leads.length, leadsAnt = e.leadsAnt.length;
  const visitantes = new Set(e.sessoes.map(s => s.visitor_id || s.id)).size;
  const visitantesAnt = new Set(e.sessoesAnt.map(s => s.visitor_id || s.id)).size;
  const tempo = acessos ? Math.round(e.sessoes.reduce((a, s) => a + (s.active_seconds ?? 0), 0) / acessos) : null;
  const tempoAnt = acessosAnt ? Math.round(e.sessoesAnt.reduce((a, s) => a + (s.active_seconds ?? 0), 0) / acessosAnt) : null;
  const c = conv(leads, acessos), cAnt = conv(leadsAnt, acessosAnt);
  const whats = e.eventos.filter(ev => ev.event_type === "click" && (ev.metadata as { kind?: string } | null)?.kind === "whatsapp").length;

  // Funil do período
  const ficaram = e.sessoes.filter(s => (s.active_seconds ?? 0) >= 30).length;
  const noFormulario = new Set(e.eventos.filter(ev => ev.section === "cta" || (ev.event_type === "click" && ["formulario", "botao"].includes(String((ev.metadata as { kind?: string } | null)?.kind)))).map(ev => ev.session_id)).size;
  const funil = [
    { etapa: "Acessos", valor: acessos },
    { etapa: "Ficaram 30s ou mais", valor: ficaram },
    { etapa: "Chegaram ao formulário", valor: noFormulario },
    { etapa: "Viraram lead", valor: leads },
  ];

  // Recortes
  const dispAtual = porGrupo(e.sessoes, e.leads, s => dispositivo(s.device));
  const dispAnt = porGrupo(e.sessoesAnt, e.leadsAnt, s => dispositivo(s.device));
  const origAtual = porGrupo(e.sessoes, e.leads, s => origemDaSessao(s));
  const origAnt = porGrupo(e.sessoesAnt, e.leadsAnt, s => origemDaSessao(s));

  const sinais: SinalLeitura[] = [];
  const suficiente = acessos >= 20;

  if (suficiente) {
    // Conversão geral
    if (c != null && cAnt != null && acessosAnt >= 20) {
      const rel = cAnt > 0 ? (c - cAnt) / cAnt : null;
      if (rel != null && rel <= -0.2) sinais.push({ nivel: "atencao", peso: 3, texto: `Conversão caiu de ${pctTxt(cAnt)} para ${pctTxt(c)} (leads ÷ acessos).` });
      else if (rel != null && rel >= 0.2) sinais.push({ nivel: "positivo", peso: 2, texto: `Conversão subiu de ${pctTxt(cAnt)} para ${pctTxt(c)}.` });
    }
    // Dispositivo com a maior queda
    let pior: { nome: string; de: number; para: number; rel: number } | null = null;
    dispAtual.forEach((v, k) => {
      const a = dispAnt.get(k);
      if (!a || v.acessos < 15 || a.acessos < 15) return;
      const cv = conv(v.leads, v.acessos)!, ca = conv(a.leads, a.acessos)!;
      if (ca <= 0) return;
      const rel = (cv - ca) / ca;
      if (rel <= -0.3 && (!pior || rel < pior.rel)) pior = { nome: k, de: ca, para: cv, rel };
    });
    if (pior) { const p = pior as { nome: string; de: number; para: number }; sinais.push({ nivel: "atencao", peso: 3, texto: `No ${p.nome}, a conversão caiu de ${pctTxt(p.de)} para ${pctTxt(p.para)}.` }); }

    // Origem com volume e sem lead / melhor origem
    const origens = Array.from(origAtual.entries()).filter(([k]) => k !== "sem sessão");
    const semLead = origens.filter(([, v]) => v.acessos >= 25 && v.leads === 0).sort((a, b) => b[1].acessos - a[1].acessos)[0];
    if (semLead) sinais.push({ nivel: "atencao", peso: 2, texto: `${semLead[1].acessos} acessos vindos de ${semLead[0]} e nenhum lead.` });
    const melhor = origens.filter(([, v]) => v.acessos >= 15 && v.leads >= 2).sort((a, b) => b[1].leads / b[1].acessos - a[1].leads / a[1].acessos)[0];
    if (melhor && origens.length > 1) sinais.push({ nivel: "positivo", peso: 1, texto: `${melhor[0]} é a origem que mais converte: ${pctTxt(conv(melhor[1].leads, melhor[1].acessos)!)} (${melhor[1].leads} leads).` });

    // Maior perda do funil
    let perda: { de: string; para: string; pct: number } | null = null;
    for (let i = 1; i < funil.length; i++) {
      const antes = funil[i - 1].valor, depois = funil[i].valor;
      if (antes < 10) continue;
      const pct = ((antes - depois) / antes) * 100;
      if (!perda || pct > perda.pct) perda = { de: funil[i - 1].etapa, para: funil[i].etapa, pct };
    }
    if (perda && perda.pct >= 60) {
      sinais.push({ nivel: "atencao", peso: 2, texto: `${Math.round(perda.pct)}% se perdem entre "${perda.de}" e "${perda.para}".` });
    }

    // Tempo na página
    if (tempo != null && tempo < 15) sinais.push({ nivel: "atencao", peso: 2, texto: `Tempo médio na página de ${tempo}s: a maioria sai antes de ler.` });

    // Tendência dentro do período: últimos 3 dias contra o resto
    if (e.dias >= 7) {
      const corte = new Date(new Date(e.ate).getTime() - 3 * 86_400_000).toISOString();
      const sRec = e.sessoes.filter(s => s.started_at >= corte), sAntes = e.sessoes.filter(s => s.started_at < corte);
      const lRec = e.leads.filter(l => l.created_at >= corte).length, lAntes = e.leads.filter(l => l.created_at < corte).length;
      const cr = conv(lRec, sRec.length), ca = conv(lAntes, sAntes.length);
      if (cr != null && ca != null && ca > 0 && sRec.length >= 15 && sAntes.length >= 15) {
        const rel = (cr - ca) / ca;
        if (rel <= -0.4) sinais.push({ nivel: "atencao", peso: 3, texto: `Nos últimos 3 dias a conversão está em ${pctTxt(cr)}, contra ${pctTxt(ca)} nos dias anteriores.` });
        else if (rel >= 0.4) sinais.push({ nivel: "positivo", peso: 1, texto: `Nos últimos 3 dias a conversão melhorou: ${pctTxt(cr)} contra ${pctTxt(ca)} antes.` });
      }
    }

    // Volume de acessos
    if (acessosAnt >= 20) {
      const rel = (acessos - acessosAnt) / acessosAnt;
      if (Math.abs(rel) >= 0.3) sinais.push({ nivel: "info", peso: 1, texto: `Acessos ${rel > 0 ? "subiram" : "caíram"} ${Math.abs(Math.round(rel * 100))}% (${acessosAnt} → ${acessos}).` });
    }
  }

  // Pixel
  const falhas = e.eventos.filter(ev => ev.event_type === "pixel" && (ev.metadata as { status?: string } | null)?.status === "failed").length;
  if (falhas > 0) sinais.push({ nivel: "atencao", peso: 2, texto: `${falhas} eventos do Pixel falharam no envio pelo servidor: a Meta está recebendo menos conversões do que acontecem.` });
  if (!e.pixelAtivo) sinais.push({ nivel: "info", peso: 1, texto: "O Pixel da Meta não está ativo nesta página." });

  const tabela = (m: Map<string, { acessos: number; leads: number }>, ant: Map<string, { acessos: number; leads: number }>) =>
    Array.from(m.entries()).sort((a, b) => b[1].acessos - a[1].acessos).slice(0, 6).map(([k, v]) => ({
      nome: k, acessos: v.acessos, leads: v.leads, conversao_pct: v.acessos ? r1(conv(v.leads, v.acessos)!) : null,
      conversao_anterior_pct: ant.get(k)?.acessos ? r1(conv(ant.get(k)!.leads, ant.get(k)!.acessos)!) : null,
    }));

  return {
    tipo: "site",
    titulo: e.nome,
    periodo: { de: e.de.slice(0, 10), ate: e.ate.slice(0, 10), dias: e.dias, comparado_com: { de: e.deAnt.slice(0, 10), ate: e.ateAnt.slice(0, 10) } },
    dados_suficientes: suficiente,
    numeros: [
      numero("Acessos", acessos, acessosAnt, "int"),
      numero("Visitantes", visitantes, visitantesAnt, "int"),
      numero("Leads", leads, leadsAnt, "int"),
      numero("Conversão (leads ÷ acessos)", c == null ? null : r1(c), cAnt == null ? null : r1(cAnt), "pct"),
      numero("Tempo médio na página", tempo, tempoAnt, "seg"),
      numero("Cliques no WhatsApp", whats, null, "int"),
    ],
    sinais: ordenarSinais(sinais).slice(0, 8),
    recortes: { funil, por_dispositivo: tabela(dispAtual, dispAnt), por_origem: tabela(origAtual, origAnt) },
    formato_resposta: FORMATO_RESPOSTA,
  };
}

/** Busca os dados do site no período e devolve o pacote. */
export async function lerSite(db: SupabaseClient, ownerId: string, siteKey: string, dias: number, agora = new Date()): Promise<PacoteLeitura> {
  const DIA = 86_400_000;
  const ate = agora.toISOString();
  const de = new Date(agora.getTime() - dias * DIA).toISOString();
  const deAnt = new Date(agora.getTime() - 2 * dias * DIA).toISOString();

  const [{ data: site }, sessoes, sessoesAnt, leads, leadsAnt, eventos] = await Promise.all([
    db.from("site_analytics_settings").select("name,meta_pixel_enabled,meta_pixel_id").eq("user_id", ownerId).eq("site_key", siteKey).maybeSingle(),
    todasAsLinhas<SessaoSite>(d => d.from("site_analytics_sessions").select("id,visitor_id,started_at,active_seconds,device,referrer,utm_source,click_source").eq("user_id", ownerId).eq("site_key", siteKey).gte("started_at", de).order("started_at"), db),
    todasAsLinhas<SessaoSite>(d => d.from("site_analytics_sessions").select("id,visitor_id,started_at,active_seconds,device,referrer,utm_source,click_source").eq("user_id", ownerId).eq("site_key", siteKey).gte("started_at", deAnt).lt("started_at", de).order("started_at"), db),
    todasAsLinhas<LeadSite>(d => d.from("site_analytics_leads").select("session_id,created_at").eq("user_id", ownerId).eq("site_key", siteKey).gte("created_at", de).order("created_at"), db),
    todasAsLinhas<LeadSite>(d => d.from("site_analytics_leads").select("session_id,created_at").eq("user_id", ownerId).eq("site_key", siteKey).gte("created_at", deAnt).lt("created_at", de).order("created_at"), db),
    todasAsLinhas<EventoSite>(d => d.from("site_analytics_events").select("session_id,event_type,section,metadata").eq("user_id", ownerId).eq("site_key", siteKey).in("event_type", ["click", "section_view", "pixel"]).gte("created_at", de).order("created_at"), db),
  ]);

  return calcularLeituraSite({
    nome: (site?.name as string | undefined) ?? siteKey,
    dias, de, ate, deAnt, ateAnt: de,
    sessoes, sessoesAnt, leads, leadsAnt, eventos,
    pixelAtivo: Boolean(site?.meta_pixel_enabled && site?.meta_pixel_id),
  });
}
