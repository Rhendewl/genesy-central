"use client";
import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMarketingAccess } from "@/hooks/useMarketingAccess";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Film, Heart, ImagePlus, Images, LayoutGrid, Loader2, MessageCircle, Percent, Plus, RefreshCw, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DateTimeInput } from "@/components/ui/DateInput";
import { useModalOpen } from "@/hooks/useModalOpen";
import { InstagramGlyph as Instagram } from "@/components/marketing/InstagramReports";
import { InstagramAutomations } from "@/components/marketing/InstagramAutomations";
import { STUDIO_FORMATS, studioDateKey, studioDateTime, studioSchedule, type InstagramStudioFormat, type StudioConnection, type StudioMedia, type StudioPost } from "@/lib/marketing/instagram-studio";
import { InstagramComposer } from "./InstagramComposer";
import { InstagramPostPreview } from "./InstagramPostPreview";
import "./instagram-studio.css";
type AutomationSummary = { id: string; connection_id: string; name: string; status: string; keywords: string[]; trigger_type: string };
type Data = { connections: StudioConnection[]; posts: StudioPost[]; media: StudioMedia[]; automations: AutomationSummary[]; is_admin: boolean; can_manage_accounts?: boolean };
const STATUS: Record<string, string> = { scheduled: "Programado", publishing: "Processando", published: "Publicado", failed: "Falha no envio", cancelled: "Cancelado" };
const tabs = [{ id: "overview", label: "Visão geral", icon: LayoutGrid }, { id: "posts", label: "Publicações", icon: Images }, { id: "calendar", label: "Agenda", icon: CalendarDays }, { id: "automations", label: "Automações", icon: MessageCircle }] as const;
type StudioTab = typeof tabs[number]["id"];
const formats = [{ id: "reel", icon: Film, text: "Vídeos que colocam sua marca em movimento", color: "#c084fc" }, { id: "carousel", icon: Images, text: "Uma história em vários slides", color: "#60a5fa" }, { id: "story", icon: Sparkles, text: "Bastidores, novidades e presença diária", color: "#fb923c" }, { id: "image", icon: ImagePlus, text: "Uma imagem, uma mensagem", color: "#34d399" }];
async function jsonRequest(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, { method, cache: "no-store", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const json = await res.json().catch(() => null); if (!res.ok || !json) throw new Error(json?.error || "O servidor não respondeu como esperado. Atualize para conferir o status."); return json;
}
function Empty({ title, text }: { title: string; text: string }) { return <div className="ig-empty"><Instagram size={28} /><h3>{title}</h3><p>{text}</p></div>; }
function PostCard({ post, onClick }: { post: StudioPost; onClick: () => void }) {
  return <button className="ig-post-card ig-glass" onClick={onClick}><div className="ig-post-cover">{post.preview_url ? <img src={post.preview_url} alt="Prévia da publicação" loading="lazy" /> : <Instagram size={32} />}<span className="ig-format-badge">{STUDIO_FORMATS[post.format]}</span><span className={`ig-status is-${post.status}`}>{STATUS[post.status] ?? post.status}</span></div><div className="ig-post-info"><p>{post.caption || `${STUDIO_FORMATS[post.format]} sem legenda`}</p><span><Clock3 size={13} />{studioDateTime(post.published_at || post.scheduled_at)}</span>{post.status === "failed" && <small className="ig-error">Abra para consultar o motivo</small>}</div></button>;
}
function MediaCard({ media, rank, followers }: { media: StudioMedia; rank: number; followers: number }) {
  const cover = media.thumbnail_url || (media.media_type !== "VIDEO" ? media.media_url : null);
  const interactions = media.total_interactions ?? ((media.likes ?? 0) + (media.comments ?? 0));
  const engagement = followers > 0 ? (interactions / followers) * 100 : null;
  const content = <><div className="ig-post-cover">{cover ? <img src={cover} alt="Publicação do Instagram" loading="lazy" decoding="async" /> : <Film size={32} />}<span className="ig-format-badge">{media.media_product_type === "REELS" ? "Reel" : media.media_product_type === "STORY" ? "Story" : media.media_type === "CAROUSEL_ALBUM" ? "Carrossel" : "Foto"}</span><span className="ig-status is-published">Publicado <ArrowUpRight size={12} /></span>{rank <= 3 && <span className="ig-rank-badge">#{rank} em engajamento</span>}</div><div className="ig-post-info"><p>{media.caption || "Publicação no Instagram"}</p><span>{studioDateTime(media.published_at)}</span><div className="ig-evidence-metrics"><div className="ig-evidence-number ig-evidence-comments"><span><MessageCircle size={14} />Comentários</span><strong>{media.comments ?? 0}</strong><small>públicos</small></div><div className="ig-evidence-number ig-evidence-likes"><span><Heart size={14} />Curtidas</span><strong>{media.likes ?? 0}</strong><small>públicas</small></div><div className="ig-evidence-number ig-evidence-engagement"><span><Percent size={14} />Engajamento</span><strong>{engagement === null ? "—" : `${engagement.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`}</strong><small>sobre seguidores atuais</small></div></div><div className="ig-post-metrics"><span><small>Interações</small><b>{interactions}</b></span><span><small>Alcance</small><b>{media.reach ?? 0}</b></span><span><small>Salvos</small><b>{media.saved ?? 0}</b></span><span><small>Compart.</small><b>{media.shares ?? 0}</b></span></div></div></>;
  return media.permalink ? <a className="ig-post-card ig-glass" href={media.permalink} target="_blank" rel="noopener noreferrer">{content}</a> : <div className="ig-post-card ig-glass">{content}</div>;
}
function PublicationDetail({ post: initial, account, onClose, onUpdated }: { post: StudioPost; account?: StudioConnection; onClose: () => void; onUpdated: () => void }) {
  useModalOpen(true);
  const [post, setPost] = useState(initial), [error, setError] = useState(""), [busy, setBusy] = useState(false), [date, setDate] = useState(""), [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => { let active = true; jsonRequest(`/api/marketing/instagram/studio?id=${encodeURIComponent(initial.id)}`).then(data => { if (active && data.posts[0]) setPost(data.posts[0]); }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [initial.id]);
  async function mutate(cancel: boolean) {
    setBusy(true); setError("");
    try {
      await jsonRequest(cancel ? "/api/marketing/instagram/scheduled" : "/api/marketing/instagram/studio", cancel ? "DELETE" : "PATCH", cancel ? { id: post.id } : { id: post.id, action: "reschedule", scheduledAt: studioSchedule(date) });
      toast.success(cancel ? "Agendamento cancelado." : "Data da publicação atualizada."); onUpdated(); onClose();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="ig-studio-detail" overlayClassName="ig-studio-overlay"><DialogTitle>{STUDIO_FORMATS[post.format]} · {STATUS[post.status]}</DialogTitle><p className="ig-muted">@{account?.username} · {studioDateTime(post.published_at || post.scheduled_at)} · Fortaleza</p>
    <InstagramPostPreview username={account?.username ?? ""} avatar={account?.profile_picture_url} format={post.format} caption={post.caption} assets={post.asset_urls ?? (post.preview_url ? [{ url: post.preview_url, type: "image/jpeg" }] : [])} />
    {post.status === "published" && <small>A miniatura fica como registro. A publicação completa está no Instagram.</small>}
    {post.status === "publishing" && <div className="ig-notice">O Instagram está processando esta mídia. A fila acompanha a conclusão automaticamente.</div>}
    {post.last_error && <p className="ig-error" role="alert">{post.last_error}</p>}
    {post.status === "scheduled" && <div className="ig-detail-controls"><label>Alterar data · Fortaleza<DateTimeInput aria-label="Nova data e horário" popupZIndex={1250} type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></label><button className="ig-btn" disabled={busy || !date} onClick={() => void mutate(false)}>Reprogramar</button><button className="ig-btn ig-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancelar agendamento</button>{confirmCancel && <div className="ig-notice"><span>Retirar esta publicação da fila?</span><button className="ig-btn ig-danger" disabled={busy} onClick={() => void mutate(true)}>Sim, cancelar</button><button className="ig-btn" onClick={() => setConfirmCancel(false)}>Manter</button></div>}</div>}
    {error && <p className="ig-error" role="alert">{error}</p>}
  </DialogContent></Dialog>;
}
export function InstagramStudio({ initialTab = "overview", embedded = false }: { initialTab?: StudioTab; embedded?: boolean }) {
  const access = useMarketingAccess();
  const visibleTabs = tabs.filter(item => access.can(`marketing.instagram.${item.id}`));
  const [data, setData] = useState<Data>({ connections: [], posts: [], media: [], automations: [], is_admin: false });
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [error, setError] = useState("");
  const [accountId, setAccountId] = useState(""), [tab, setTab] = useState<StudioTab>(initialTab), [search, setSearch] = useState(""), [status, setStatus] = useState("all"), [formatFilter, setFormatFilter] = useState("all"), [sort, setSort] = useState("engagement_desc");
  const [composer, setComposer] = useState<{ format: InstagramStudioFormat; date?: string } | null>(null), [detail, setDetail] = useState<StudioPost | null>(null), [automationCreateSignal, setAutomationCreateSignal] = useState(0);
  // Em lotes: 100+ cards de uma vez pesam no celular (a rolagem e o dock travavam).
  const [mostrar, setMostrar] = useState(24);
  const today = studioDateKey(new Date());
  const [month, setMonth] = useState(today.slice(0, 7)), [day, setDay] = useState(today);
  const load = useCallback(async () => {
    setRefreshing(true);
    try { const next = await jsonRequest("/api/marketing/instagram/studio") as Data; setData(next); setAccountId(current => next.connections.some(c => c.id === current) ? current : next.connections[0]?.id ?? ""); setError(""); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { void load(); const update = () => { if (document.visibilityState === "visible") void load(); }; const timer = window.setInterval(update, 30000); window.addEventListener("instagram-publication-updated", update); return () => { clearInterval(timer); window.removeEventListener("instagram-publication-updated", update); }; }, [load]);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const account = data.connections.find(c => c.id === accountId);
  const posts = useMemo(() => data.posts.filter(p => p.connection_id === accountId), [data.posts, accountId]);
  const media = useMemo(() => data.media.filter(p => p.connection_id === accountId), [data.media, accountId]);
  const feedMedia = useMemo(() => media.filter(item => item.media_product_type !== "STORY"), [media]);
  const engagementFor = useCallback((item: StudioMedia) => {
    const interactions = item.total_interactions ?? ((item.likes ?? 0) + (item.comments ?? 0));
    return account?.followers_count ? interactions / account.followers_count : -1;
  }, [account?.followers_count]);
  const rankedFeedMedia = useMemo(() => [...feedMedia].sort((a, b) => engagementFor(b) - engagementFor(a) || b.published_at.localeCompare(a.published_at)), [engagementFor, feedMedia]);
  const mediaRank = useMemo(() => new Map(rankedFeedMedia.map((item, index) => [item.id, index + 1])), [rankedFeedMedia]);
  const recentPublications = [
    ...rankedFeedMedia.map(item => ({ kind: "media" as const, item, date: item.published_at })),
    ...posts.filter(p => p.status === "published" && !media.some(m => m.instagram_media_id === p.media_id)).map(item => ({ kind: "post" as const, item, date: item.published_at || item.scheduled_at })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const automations = data.automations.filter(a => a.connection_id === accountId);
  const pending = posts.filter(p => ["scheduled", "publishing"].includes(p.status)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const failures = posts.filter(p => p.status === "failed");
  const canCreate = Boolean(data.is_admin && account?.can_publish);
  // Quem gerencia contas (admin ou membro com contas próprias) conecta e cria fluxos.
  const canManageAccounts = Boolean(data.can_manage_accounts ?? data.is_admin);
  const canAutomate = canManageAccounts && access.can("marketing.instagram.automations");
  const openComposer = (format: InstagramStudioFormat, date?: string) => { if (canCreate) setComposer({ format, date }); };
  const openAutomationComposer = () => { setTab("automations"); setAutomationCreateSignal(signal => signal + 1); };
  const visiblePosts = posts.filter(p => p.format !== "story" && !(p.status === "published" && media.some(m => m.instagram_media_id === p.media_id)) && (status === "all" || p.status === status) && (formatFilter === "all" || p.format === formatFilter) && p.caption.toLowerCase().includes(search.toLowerCase()));
  const visibleMedia = useMemo(() => {
    const filtered = feedMedia.filter(m => (status === "all" || status === "published") && (formatFilter === "all" || (m.media_product_type === "REELS" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : "image") === formatFilter) && (m.caption || "").toLowerCase().includes(search.toLowerCase()));
    return [...filtered].sort((a, b) => sort === "engagement_asc" ? engagementFor(a) - engagementFor(b) : sort === "date_desc" ? b.published_at.localeCompare(a.published_at) : sort === "date_asc" ? a.published_at.localeCompare(b.published_at) : engagementFor(b) - engagementFor(a) || b.published_at.localeCompare(a.published_at));
  }, [engagementFor, feedMedia, formatFilter, search, sort, status]);
  const year = Number(month.slice(0, 4)), monthIndex = Number(month.slice(5)) - 1;
  const offset = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(), days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const calendarPosts = posts.filter(p => p.status !== "cancelled");
  const selectedPosts = calendarPosts.filter(p => studioDateKey(p.published_at || p.scheduled_at) === day).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  function shiftMonth(delta: number) { setMonth(new Date(Date.UTC(year, monthIndex + delta, 1)).toISOString().slice(0, 7)); }
  const activeConnection = data.connections.find(c => c.id === accountId) ?? null;
  const headerActions = <>
    {activeConnection && <span className={`ig-webhook-status ${activeConnection.webhook_subscribed ? "is-on" : "is-off"}`} role="status"
      title={activeConnection.webhook_subscribed ? `Webhooks de comentários e mensagens assinados para @${activeConnection.username}` : "Webhooks não assinados: reconecte a conta após liberar as permissões na Meta"}>
      <i aria-hidden="true" />{activeConnection.webhook_subscribed ? "Webhooks ativos" : "Reconectar webhooks"}
    </span>}
    <label className="ig-account-select"><Instagram size={18} /><select aria-label="Conta do Instagram" value={accountId} onChange={e => setAccountId(e.target.value)}>{!data.connections.length && <option value="">Nenhuma conta conectada</option>}{data.connections.map(c => <option key={c.id} value={c.id}>@{c.username}</option>)}</select></label>
    <button className="ig-btn ig-icon-btn" aria-label="Atualizar central" title="Atualizar central" disabled={refreshing} onClick={() => void load()}><RefreshCw size={17} className={refreshing ? "animate-spin" : ""} /></button>
    {tab === "automations"
      ? <button className="ig-btn ig-primary" aria-label="Novo fluxo" disabled={!canAutomate || !accountId} onClick={openAutomationComposer}><Plus size={18} /><span>Novo fluxo</span></button>
      : <button className="ig-btn ig-primary" aria-label="Nova publicação" disabled={!canCreate} onClick={() => openComposer("reel")}><Plus size={18} /><span>Nova publicação</span></button>}
  </>;
  if (loading) return <div className="ig-studio ig-loading"><Loader2 className="animate-spin" /><p>Preparando sua central do Instagram…</p></div>;
  return <div className={`ig-studio${embedded ? " ig-studio-embedded" : ""}`}>{!embedded && <header className="ig-studio-header"><div><span className="ig-eyebrow">MARKETING · CONTEÚDO E CONVERSAS</span><h1>Central do Instagram</h1><p>Planeje, publique e transforme interações em oportunidades.</p></div><div className="ig-header-actions">{headerActions}</div></header>}
    {error && <div className="ig-error" role="alert">{error}<button className="ig-btn" onClick={() => void load()}>Tentar novamente</button></div>}
    {embedded && <div className="ig-header-actions ig-embedded-bar">{headerActions}</div>}
    {!embedded && <nav className="ig-studio-tabs" aria-label="Central do Instagram">{visibleTabs.map(item => <button key={item.id} aria-current={tab === item.id ? "page" : undefined} className={tab === item.id ? "lc-aba-linha" : undefined} onClick={() => setTab(item.id)}>{tab === item.id && <motion.span layoutId="ig-studio-aba" aria-hidden="true" className="lc-linha-luz" transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}<item.icon size={17} />{item.label}{item.id === "calendar" && pending.length > 0 && <span>{pending.length}</span>}</button>)}</nav>}
    {!data.connections.length ? <div className="ig-glass ig-connect"><Empty title="Seu Instagram começa aqui" text="Conecte uma conta profissional para reunir publicações, agenda e automações neste painel." />{canManageAccounts && <a href="/api/marketing/instagram/auth" className="ig-btn ig-primary">Conectar Instagram <ArrowUpRight size={16} /></a>}</div> : <>
      {!account?.can_publish && <div className="ig-notice">Esta conta precisa autorizar publicações.{canManageAccounts && <a href="/api/marketing/instagram/auth" className="ig-btn">Reconectar Instagram</a>}</div>}
      {!data.is_admin && <div className="ig-notice">Você pode acompanhar o conteúdo publicado. A criação e a agenda de envios ficam disponíveis para administradores.</div>}
      {tab === "overview" && <><section><div className="ig-section-title"><div><span className="ig-eyebrow">PRÓXIMA IDEIA, PRÓXIMA PUBLICAÇÃO</span><h2>O que vamos publicar?</h2></div>{access.can("marketing.gerador") && <Link href="/marketing/gerador" className="ig-text-link">Abrir gerador <ArrowUpRight size={15} /></Link>}</div><div className="ig-quick-formats">{formats.map(item => <button className="ig-glass ig-quick-format" key={item.id} disabled={!canCreate} style={{ "--ig-accent": item.color } as React.CSSProperties} onClick={() => openComposer(item.id as InstagramStudioFormat)}><span className="ig-format-icon"><item.icon size={23} /></span><b>{STUDIO_FORMATS[item.id as InstagramStudioFormat]}</b><small>{item.text}</small><Plus size={17} className="ig-quick-plus" /></button>)}</div></section>
        <div className="ig-metrics"><div className="ig-glass"><CalendarDays size={20} /><b>{pending.length}</b><span>Na fila de publicação</span></div><div className="ig-glass"><CheckCircle2 size={20} /><b>{new Set([...media.map(m => m.instagram_media_id), ...posts.filter(p => p.status === "published").map(p => p.media_id || p.id)]).size}</b><span>Publicações recentes</span></div><div className="ig-glass"><MessageCircle size={20} /><b>{automations.filter(a => a.status === "active").length}</b><span>Automações ativas</span></div></div>
        <div className="ig-overview-split"><section className="ig-glass ig-panel"><div className="ig-section-title"><h2>Próximas publicações</h2>{access.can("marketing.instagram.calendar") && <button className="ig-text-link" onClick={() => setTab("calendar")}>Ver agenda <ArrowUpRight size={15} /></button>}</div>{pending.length ? pending.slice(0, 4).map(post => <button className="ig-agenda-row" key={post.id} onClick={() => setDetail(post)}><span className="ig-agenda-thumb">{post.preview_url ? <img src={post.preview_url} alt="" /> : <CalendarDays size={20} />}</span><span><b>{post.caption || STUDIO_FORMATS[post.format]}</b><small>{studioDateTime(post.scheduled_at)} · {STUDIO_FORMATS[post.format]}</small></span><span className={`ig-status is-${post.status}`}>{STATUS[post.status]}</span></button>) : <Empty title="Agenda livre para sua próxima ideia" text="Escolha um formato e programe sua próxima publicação." />}</section><section className="ig-glass ig-panel"><div className="ig-section-title"><h2>Conversas no automático</h2><MessageCircle size={20} /></div><p className="ig-muted">Comentários, palavras-chave e respostas no Direct em um só lugar.</p>{automations.slice(0, 3).map(a => <div className="ig-automation-summary" key={a.id}><span className={`ig-dot ${a.status === "active" ? "is-active" : ""}`} /><div><b>{a.name}</b><small>{a.keywords?.length ? a.keywords.join(" · ") : "Todas as interações do gatilho"}</small></div></div>)}{!automations.length && <p className="ig-muted">Crie sua primeira regra para responder às interações da sua audiência.</p>}{access.can("marketing.instagram.automations") && <button className="ig-btn" onClick={() => setTab("automations")}>Gerenciar automações <ArrowUpRight size={16} /></button>}</section></div>
        {failures.length > 0 && <button className="ig-notice ig-error" onClick={() => { setStatus("failed"); setTab("posts"); }}>{failures.length} publicação(ões) precisam de atenção. Ver motivo do envio <ArrowUpRight size={16} /></button>}
        <section><div className="ig-section-title"><h2>No seu Instagram</h2><Link className="ig-text-link" href="/marketing/relatorios">Analisar resultados <ArrowUpRight size={15} /></Link></div>{recentPublications.length ? <div className="ig-post-grid">{recentPublications.map(entry => entry.kind === "media" ? <MediaCard key={entry.item.id} media={entry.item} rank={mediaRank.get(entry.item.id) ?? 99} followers={account?.followers_count ?? 0} /> : <PostCard key={entry.item.id} post={entry.item} onClick={() => setDetail(entry.item)} />)}</div> : <Empty title="Nenhuma publicação sincronizada" text="As publicações sincronizadas aparecem aqui. Atualize os dados em Relatórios Instagram." />}</section></>}
      {tab === "posts" && <section><div className="ig-post-filters"><label className="ig-search"><Search size={17} /><input aria-label="Buscar publicação" placeholder="Buscar na legenda…" value={search} onChange={e => setSearch(e.target.value)} /></label><select aria-label="Status da publicação" value={status} onChange={e => setStatus(e.target.value)}><option value="all">Todos os status</option>{Object.entries(STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><select aria-label="Formato da publicação" value={formatFilter} onChange={e => setFormatFilter(e.target.value)}><option value="all">Todos os formatos</option>{Object.entries(STUDIO_FORMATS).filter(([key]) => key !== "story").map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><select aria-label="Ordenar publicações" value={sort} onChange={e => setSort(e.target.value)}><option value="engagement_desc">Maior engajamento</option><option value="engagement_asc">Menor engajamento</option><option value="date_desc">Mais recentes</option><option value="date_asc">Mais antigas</option></select></div><p className="ig-muted ig-result-count">{visiblePosts.length + visibleMedia.length} publicações do feed · métricas sincronizadas da conta selecionada</p><div className="ig-post-grid">{visibleMedia.slice(0, mostrar).map(m => <MediaCard key={m.id} media={m} rank={mediaRank.get(m.id) ?? 99} followers={account?.followers_count ?? 0} />)}{visiblePosts.map(p => <PostCard key={p.id} post={p} onClick={() => setDetail(p)} />)}</div>{visibleMedia.length > mostrar && <div className="ig-mais-wrap"><button type="button" className="ig-btn" onClick={() => setMostrar(n => n + 24)}>Mostrar mais {Math.min(24, visibleMedia.length - mostrar)} de {visibleMedia.length - mostrar}</button></div>}{!visiblePosts.length && !visibleMedia.length && <Empty title="Nenhuma publicação por aqui" text="Ajuste os filtros ou crie uma nova publicação." />}</section>}
      {tab === "calendar" && <section className="ig-calendar-layout"><div className="ig-glass ig-panel"><div className="ig-section-title"><div><span className="ig-eyebrow">HORÁRIO DE FORTALEZA · UTC−3</span><h2>{new Date(Date.UTC(year, monthIndex, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })}</h2></div><div className="ig-calendar-nav"><button aria-label="Mês anterior" className="ig-btn ig-icon-btn" onClick={() => shiftMonth(-1)}><ChevronLeft size={17} /></button><button className="ig-btn" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }}>Hoje</button><button aria-label="Próximo mês" className="ig-btn ig-icon-btn" onClick={() => shiftMonth(1)}><ChevronRight size={17} /></button></div></div><div className="ig-calendar-grid">{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(d => <span className="ig-weekday" key={d}>{d}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`empty${i}`} />)}{Array.from({ length: days }, (_, i) => { const key = `${month}-${String(i + 1).padStart(2, "0")}`; const entries = calendarPosts.filter(p => studioDateKey(p.published_at || p.scheduled_at) === key); return <button aria-label={`${i + 1}, ${entries.length} publicações`} aria-pressed={day === key} className={`ig-calendar-day ${key === today ? "is-today" : ""}`} key={key} onClick={() => setDay(key)}><b>{i + 1}</b><span>{entries.slice(0, 3).map(p => <i key={p.id} className={`is-${p.status}`} />)}</span>{entries.length > 0 && <small>{entries.length} publ.</small>}</button>; })}</div><small>A agenda reúne os envios criados pela plataforma, incluindo os publicados.</small></div><aside className="ig-glass ig-panel"><div className="ig-section-title"><h2>{new Date(`${day}T12:00:00-03:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Fortaleza" })}</h2><button className="ig-btn ig-icon-btn" disabled={!canCreate} aria-label="Programar para este dia" onClick={() => openComposer("image", day)}><Plus size={17} /></button></div>{selectedPosts.map(p => <button className="ig-agenda-row" key={p.id} onClick={() => setDetail(p)}><span className="ig-agenda-thumb">{p.preview_url ? <img src={p.preview_url} alt="" /> : <CalendarDays size={20} />}</span><span><b>{p.caption || STUDIO_FORMATS[p.format]}</b><small>{studioDateTime(p.published_at || p.scheduled_at)} · {STUDIO_FORMATS[p.format]}</small></span><span className={`ig-status is-${p.status}`}>{STATUS[p.status]}</span></button>)}{!selectedPosts.length && <Empty title="Um espaço para seu conteúdo" text="Nenhum envio da plataforma está marcado para este dia." />}</aside></section>}
      {tab === "automations" && <InstagramAutomations key={accountId} accountId={accountId} createSignal={automationCreateSignal} compact={embedded} />}
    </>}
    {composer && <InstagramComposer connections={data.connections} accountId={accountId} initialFormat={composer.format} initialDate={composer.date} media={data.media} marcados={data.posts.filter(p => ["scheduled", "publishing"].includes(p.status) && p.scheduled_at).map(p => ({ quando: p.scheduled_at, titulo: (p.caption || "sem legenda").split("\n")[0].slice(0, 48), tipo: STUDIO_FORMATS[p.format] ?? "Post", estado: "agendado", pronto: true }))} onClose={() => setComposer(null)} onSaved={() => void load()} />}
    {detail && <PublicationDetail post={detail} account={account} onClose={() => setDetail(null)} onUpdated={() => void load()} />}
  </div>;
}
