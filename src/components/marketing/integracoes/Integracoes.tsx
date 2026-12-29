"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Check, ChevronDown, Loader2, Plug, Plus, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { format, subDays } from "date-fns";
import { InstagramGlyph } from "@/components/marketing/InstagramReports";
import { IntegracoesTab } from "@/components/trafego/IntegracoesTab";
import { useInstagramMarketing } from "@/hooks/useInstagramMarketing";
import { useMetaIntegrations } from "@/hooks/useMetaIntegrations";
import type { MarketingInstagramConnection } from "@/types/marketing";
import "./integracoes.css";

const num = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1).replace(".", ",")} mil` : n.toLocaleString("pt-BR"));
function ha(iso: string | null) {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

/** O símbolo oficial da Meta (Simple Icons). */
function MetaGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
    </svg>
  );
}

type Estado = "ok" | "atencao" | "erro";
function estadoDoInstagram(c: MarketingInstagramConnection): { e: Estado; texto: string } {
  if (c.status === "disconnected") return { e: "erro", texto: "Desconectado" };
  if (c.status === "error" || /reconecte/i.test(c.sync_error ?? "")) return { e: "erro", texto: "Precisa reconectar" };
  if (c.sync_error) return { e: "atencao", texto: "Falhou na última sincronização" };
  if (c.token_expires_at && new Date(c.token_expires_at).getTime() - Date.now() < 7 * 86_400_000) return { e: "atencao", texto: "Acesso vence em breve" };
  return { e: "ok", texto: "Conectado" };
}
const podePublicar = (c: MarketingInstagramConnection) => (c.requested_scopes ?? []).some((s) => /content_publish/.test(s));

function Perfil({ c, sincronizando, admin, onSync, onSair }: { c: MarketingInstagramConnection; sincronizando: boolean; admin: boolean; onSync: () => void; onSair: () => void }) {
  const est = estadoDoInstagram(c);
  const [sair, setSair] = useState(false);
  return (
    <div className="itg-perfil">
      <div className="itg-avatar">{c.profile_picture_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={c.profile_picture_url} alt="" referrerPolicy="no-referrer" />
        : <span>{(c.display_name || c.username).slice(0, 1).toUpperCase()}</span>}</div>
      <div className="itg-perfil-txt">
        <b>{c.display_name || c.username}</b>
        <a href={`https://instagram.com/${c.username}`} target="_blank" rel="noopener noreferrer">@{c.username}<ArrowUpRight size={13} /></a>
        <div className="itg-numeros"><span><b>{num(c.followers_count || 0)}</b> seguidores</span><span><b>{num(c.media_count || 0)}</b> posts</span></div>
      </div>
      <div className="itg-perfil-lado">
        <span className={`itg-pill ${est.e}`}><i />{est.texto}</span>
        <small>Sincronizado {ha(c.last_sync_at)}</small>
      </div>
      <div className="itg-chips">
        <span className={podePublicar(c) ? "on" : ""}>{podePublicar(c) ? <Check size={12} /> : <AlertTriangle size={12} />}Publicar e agendar</span>
        <span className={c.webhook_subscribed ? "on" : ""}>{c.webhook_subscribed ? <Check size={12} /> : <AlertTriangle size={12} />}Comentários e Direct</span>
        <span className="on"><Check size={12} />Posts e números</span>
      </div>
      {c.sync_error && est.e !== "ok" && <p className="itg-erro">{c.sync_error}</p>}
      {admin && <div className="itg-acoes">
        <button type="button" className="itg-b" disabled={sincronizando} onClick={onSync}><RefreshCw size={15} className={sincronizando ? "animate-spin" : ""} />{sincronizando ? "Sincronizando…" : "Sincronizar agora"}</button>
        <a className="itg-b" href="/api/marketing/instagram/auth"><Plug size={15} />Reconectar</a>
        {sair
          ? <span className="itg-confirma">Desconectar @{c.username}?<button type="button" className="itg-b perigo" onClick={() => { setSair(false); onSair(); }}>Desconectar</button><button type="button" className="itg-link" onClick={() => setSair(false)}>Cancelar</button></span>
          : <button type="button" className="itg-link" onClick={() => setSair(true)}><Unplug size={14} />Desconectar</button>}
      </div>}
    </div>
  );
}

export function Integracoes() {
  const params = useSearchParams();
  const hoje = new Date();
  const [periodo] = useState(() => ({ ini: format(subDays(hoje, 29), "yyyy-MM-dd"), fim: format(hoje, "yyyy-MM-dd"), ci: format(subDays(hoje, 59), "yyyy-MM-dd"), cf: format(subDays(hoje, 30), "yyyy-MM-dd") }));
  const ig = useInstagramMarketing(periodo.ini, periodo.fim, periodo.ci, periodo.cf);
  const meta = useMetaIntegrations();
  const metaRetorno = Boolean(params.get("meta_pending") || params.get("meta_error"));
  const [metaAberta, setMetaAberta] = useState(metaRetorno);
  const [todas, setTodas] = useState(false);

  useEffect(() => {
    if (params.get("instagram_connected") === "1") toast.success("Instagram conectado. Iniciando a primeira sincronização.");
    const erro = params.get("instagram_error");
    if (erro === "account_in_use") toast.error("Esta conta do Instagram já foi conectada por outra pessoa da organização.");
    else if (erro) toast.error("Não foi possível conectar o Instagram. Tente novamente.");
  }, [params]);
  useEffect(() => { if (metaRetorno) setMetaAberta(true); }, [metaRetorno]);

  const contas = ig.connections.filter((c) => c.status !== "disconnected");
  const anuncios = meta.connections.filter((a) => a.platform === "meta");
  const ultimos = useMemo(() => [...ig.media].sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, 6), [ig.media]);
  const estados = [...contas.map((c) => estadoDoInstagram(c).e), ...anuncios.map((a) => (a.status === "connected" ? "ok" : a.status === "error" ? "erro" : "atencao") as Estado)];
  const problemas = estados.filter((e) => e !== "ok").length;
  const ultimaSync = [...contas.map((c) => c.last_sync_at), ...anuncios.map((a) => a.last_sync_at)].filter(Boolean).sort().at(-1) ?? null;
  const carregando = ig.isLoading || meta.isLoading;

  return (
    <div className="itg">
      <header className="itg-cab">
        <div>
          <span className="itg-eyebrow">Marketing</span>
          <h1>Integrações</h1>
          <p>As contas que alimentam a plataforma. Conecte uma vez: Obra Digital, Tráfego, Formulários e o Direct usam a mesma conexão.</p>
        </div>
        {!carregando && <div className="itg-resumo">
          <div><b>{contas.length + anuncios.length}</b><span>{contas.length + anuncios.length === 1 ? "conexão ativa" : "conexões ativas"}</span></div>
          <div><b>{ha(ultimaSync)}</b><span>última sincronização</span></div>
          <div className={problemas ? "atencao" : "ok"}><b>{problemas ? `${problemas} ${problemas === 1 ? "alerta" : "alertas"}` : "Tudo certo"}</b><span>{problemas ? "veja abaixo o que fazer" : "nenhuma conexão com problema"}</span></div>
        </div>}
      </header>

      {carregando ? <div className="itg-carregando"><Loader2 className="animate-spin" /></div> : <div className="itg-grade">
        <motion.section className="itg-card ig" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
          <div className="itg-card-cab">
            <span className="itg-marca ig"><InstagramGlyph size={22} /></span>
            <div><h2>Instagram</h2><p>Perfil profissional: posts, números, publicação e automações do Direct.</p></div>
            {ig.isAdmin && contas.length > 0 && <a className="itg-b" href="/api/marketing/instagram/auth"><Plus size={15} />Outra conta</a>}
          </div>
          {contas.length === 0
            ? <div className="itg-vazio"><span className="itg-marca ig grande"><InstagramGlyph size={30} /></span><b>Conecte o seu Instagram</b><p>Com ele, a Obra Digital liga cada post à pauta, lê os números e publica pra você.</p>{ig.isAdmin && <a className="itg-b p ig" href="/api/marketing/instagram/auth">Conectar Instagram<ArrowUpRight size={16} /></a>}</div>
            : contas.map((c) => <Perfil key={c.id} c={c} admin={ig.isAdmin} sincronizando={Boolean(ig.syncing[c.id])} onSync={() => void ig.sync(c.id)} onSair={() => void ig.disconnect(c.id)} />)}
          {ultimos.length > 0 && <div className="itg-ultimos">
            <span className="itg-eyebrow">Últimos posts sincronizados</span>
            <div>{ultimos.map((m) => (
              <a key={m.id} href={m.permalink ?? undefined} target="_blank" rel="noopener noreferrer" title={(m.caption ?? "").slice(0, 120)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {(m.thumbnail_url || m.media_url) ? <img src={m.thumbnail_url || m.media_url || ""} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <i />}
                <small>{num(m.total_interactions || m.likes + m.comments)}</small>
              </a>
            ))}</div>
          </div>}
          <p className="itg-usado">Usado em <b>Obra Digital</b> · <b>Automações do Direct</b> · <b>Publicação e agenda</b></p>
        </motion.section>

        <motion.section className="itg-card meta" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30, delay: 0.06 }}>
          <div className="itg-card-cab">
            <span className="itg-marca meta"><MetaGlyph /></span>
            <div><h2>Meta Ads</h2><p>Contas de anúncio: campanhas, investimento, leads e despesas.</p></div>
            <button type="button" className="itg-b" onClick={() => meta.initiateOAuth()}><Plus size={15} />Conectar conta</button>
          </div>
          {anuncios.length === 0
            ? <div className="itg-vazio"><span className="itg-marca meta grande"><MetaGlyph size={34} /></span><b>Nenhuma conta de anúncio</b><p>Conecte a Meta pra trazer campanhas e investimento pro Tráfego pago.</p><button type="button" className="itg-b p meta" onClick={() => meta.initiateOAuth()}>Conectar Meta<ArrowUpRight size={16} /></button></div>
            : <ul className="itg-lista">{(todas ? anuncios : anuncios.slice(0, 5)).map((a) => {
              const e: Estado = a.status === "connected" ? "ok" : a.status === "error" ? "erro" : "atencao";
              return (
                <li key={a.id}>
                  <span className="itg-ico meta"><MetaGlyph size={16} /></span>
                  <div><b>{a.account_name}</b><small>{a.client?.name ? `${a.client.name} · ` : ""}{a.account_id ?? ""}</small></div>
                  <div className="itg-li-lado"><span className={`itg-pill ${e}`}><i />{e === "ok" ? "Conectada" : e === "erro" ? "Erro" : a.status === "pending" ? "Pendente" : "Desconectada"}</span><small>Sincronizada {ha(a.last_sync_at)}{a.include_in_expenses ? " · entra nas despesas" : ""}</small></div>
                  <button type="button" className="itg-b icone" aria-label={`Sincronizar ${a.account_name}`} disabled={meta.syncing[a.id] || a.status !== "connected"} onClick={() => void meta.syncAccount(a.id).then((r) => (r.error ? toast.error(r.error) : toast.success("Conta sincronizada")))}><RefreshCw size={15} className={meta.syncing[a.id] ? "animate-spin" : ""} /></button>
                </li>
              );
            })}</ul>}
          {anuncios.length > 5 && <button type="button" className="itg-link itg-todas" onClick={() => setTodas((v) => !v)}>{todas ? "Mostrar menos" : `Ver todas as ${anuncios.length} contas`}<ChevronDown size={14} style={{ transform: todas ? "rotate(180deg)" : undefined }} /></button>}
          <button type="button" className="itg-mais" aria-expanded={metaAberta} onClick={() => setMetaAberta((v) => !v)}>Gerenciar contas, clientes e histórico<ChevronDown size={16} /></button>
          <p className="itg-usado">Usado em <b>Tráfego pago</b> · <b>Formulários Meta</b> · <b>Financeiro</b></p>
        </motion.section>
      </div>}

      <AnimatePresence initial={false}>
        {metaAberta && <motion.section key="meta" className="itg-detalhe" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }}>
          <div className="itg-detalhe-cab"><span className="itg-marca meta pequena"><MetaGlyph size={16} /></span><h3>Meta Ads · gerenciar</h3></div>
          <IntegracoesTab />
        </motion.section>}
      </AnimatePresence>
    </div>
  );
}
