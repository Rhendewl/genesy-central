"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Plus, RefreshCw, Search, Settings2, Trash2, X } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { AdicionarPerfil } from "@/components/marketing/concorrentes/AdicionarPerfil";
import { Avatar, nomeCurto } from "@/components/marketing/concorrentes/Avatar";
import { Capa } from "@/components/marketing/concorrentes/Capa";
import { AvisoDeConexao, JanelaDaConexao, type Discovery } from "@/components/marketing/concorrentes/Conexao";
import { Ficha } from "@/components/marketing/concorrentes/Ficha";
import { Assuntos, CartaoDoAchado, Horarios, LinhaDeSeguidores, Placar } from "@/components/marketing/concorrentes/Graficos";
import { Janela } from "@/components/marketing/concorrentes/Janela";
import { Opcoes } from "@/components/marketing/concorrentes/Opcoes";
import { hora, mil, n0, n1, plural, quando } from "@/components/marketing/concorrentes/formato";
import { useModuleAccess } from "@/hooks/useModuleAccess";
import type { RankedPost } from "@/lib/marketing/competitor-evidence";
import { achadoPrincipal, assuntos, grade, lerPosts, linhaDoPlacar, nomeDoFiltro, passa, type Filtro, type Medida, type PostLido } from "@/lib/marketing/competitor-insights";
import "@/components/inicio/inicio.css";
import "./concorrentes.css";

type Crescimento = { percent: number; days: number } | null;
type Perfil = { id: string; username: string; name: string | null; active: boolean; followers_count: number | null; last_sync_at: string | null; next_sync_at: string; sync_error?: string | null; partial: boolean; avatar_url?: string | null; growth?: Crescimento };
type Voce = { id: string; username: string; name: string | null; avatar_url: string | null; followers_count: number | null; growth: Crescimento; posts: RankedPost[] };
type Coleta = { id: number; collected_at: string; followers_count: number | null };
type Dados = { profiles: Perfil[]; posts: RankedPost[]; history: Coleta[]; configured: boolean; discovery?: Discovery; isAdmin: boolean; truncated: boolean; voce?: Voce | null; guardados?: string[] | null };
type Aviso = { bom: boolean; texto: string };
type Confirmar = { tipo: "excluir"; perfil: Perfil } | { tipo: "desconectar"; id: string };

const ERROS_DA_CONEXAO: Record<string, string> = {
  authorization_denied: "O login foi cancelado na Meta. Nenhuma conta foi conectada.",
  invalid_session: "A sessão do login expirou ou pertence a outro usuário. Tente conectar novamente.",
  admin_only: "Apenas administradores podem conectar a conta usada nas consultas.",
  login_unavailable: "O login da Meta ainda não foi ativado no servidor.",
  no_accounts: "Nenhuma conta profissional do Instagram foi compartilhada no login. Conecte de novo e marque a conta na tela da Meta.",
  migration_pending: "A tabela de conexões ainda não existe no banco. Aplique a migração e tente de novo.",
  connection_failed: "Não foi possível concluir a conexão com a Meta. Tente novamente.",
};
const PASSO = 12;

export default function CompetitorsPage() {
  const { hasAccess: podePauta } = useModuleAccess("ritmo");
  const [dados, setDados] = useState<Dados | null>(null), [fotos, setFotos] = useState<Record<string, string>>({});
  const [dias, setDias] = useState<"30" | "60" | "90">("30"), [perfil, setPerfil] = useState("");
  const [carregando, setCarregando] = useState(true), [erro, setErro] = useState(""), [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(""), [erroDoCadastro, setErroDoCadastro] = useState("");
  const [janela, setJanela] = useState<"" | "adicionar" | "conexao">(""), [confirmar, setConfirmar] = useState<Confirmar | null>(null);
  const [aba, setAba] = useState<"achados" | "placar" | "posts">("achados"), [medida, setMedida] = useState<Medida>("comentarios");
  const [filtro, setFiltro] = useState<Filtro | null>(null), [formato, setFormato] = useState<"" | "VIDEO" | "CAROUSEL_ALBUM" | "IMAGE">(""), [ordem, setOrdem] = useState<"fortes" | "recentes">("fortes");
  const [busca, setBusca] = useState(""), [limite, setLimite] = useState(PASSO), [aberto, setAberto] = useState<PostLido | null>(null);
  const pedido = useRef(0), trava = useRef(false), montada = useRef(false), galeria = useRef<HTMLDivElement>(null), buscouFotos = useRef("");

  useEffect(() => { montada.current = true; return () => { montada.current = false; }; }, []);
  useEffect(() => {
    // Retorno do login da Meta: mostra o resultado uma vez e limpa o endereço.
    const q = new URLSearchParams(window.location.search), ok = q.get("discovery"), falha = q.get("discovery_error");
    if (!ok && !falha) return;
    const conta = q.get("account") ?? "", arroba = /^[A-Za-z0-9_.]{1,30}$/.test(conta) ? `@${conta} ` : "";
    setAviso(ok === "connected" ? { bom: true, texto: `Conta ${arroba}conectada. As coletas passam a usar essa conta.` } : { bom: false, texto: ERROS_DA_CONEXAO[falha ?? ""] ?? ERROS_DA_CONEXAO.connection_failed });
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const carregar = useCallback(async (escolhido = perfil) => {
    const vez = ++pedido.current;
    setCarregando(true);
    try {
      const r = await fetch(`/api/marketing/competitors?days=${dias}&profile=${encodeURIComponent(escolhido)}`, { cache: "no-store" }), j = await r.json();
      if (!r.ok) throw Error(j.error || "Não foi possível carregar os dados salvos.");
      if (montada.current && vez === pedido.current) { setDados(j); setErro(""); }
    } catch (e) { if (montada.current && vez === pedido.current) setErro(e instanceof Error ? e.message : "Falha ao carregar os dados."); }
    finally { if (montada.current && vez === pedido.current) setCarregando(false); }
  }, [dias, perfil]);
  useEffect(() => { void carregar(); }, [carregar]);

  // As fotos chegam depois dos dados, para a tela abrir sem esperar a Meta.
  const lista = dados?.profiles, ids = (lista ?? []).map((p) => p.id).join();
  useEffect(() => {
    if (!ids || !dados?.configured || buscouFotos.current === ids) return;
    buscouFotos.current = ids;
    fetch("/api/marketing/competitors/avatars", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (montada.current && j?.avatars) setFotos(j.avatars); }).catch(() => undefined);
  }, [ids, dados?.configured]);

  const perfis = useMemo(() => (lista ?? []).map((p) => ({ ...p, avatar_url: fotos[p.id] ?? p.avatar_url ?? null })), [lista, fotos]);
  const voce = dados?.voce ?? null, guardados = useMemo(() => (dados?.guardados ? new Set(dados.guardados) : null), [dados?.guardados]);
  const porId = useMemo(() => new Map<string, { id: string; username: string; name: string | null; avatar_url?: string | null }>([...perfis, ...(voce ? [voce] : [])].map((p) => [p.id, p])), [perfis, voce]);
  const selecionado = perfis.find((p) => p.id === perfil) ?? null;
  const lidos = useMemo(() => { const s = new Map((lista ?? []).map((p) => [p.id, p.followers_count])); return lerPosts(dados?.posts ?? [], (id) => s.get(id)); }, [dados?.posts, lista]);
  const meus = useMemo(() => (voce ? lerPosts(voce.posts, () => voce.followers_count) : null), [voce]);
  const doPerfil = useMemo(() => (perfil ? lidos.filter((p) => p.post.profile_id === perfil) : lidos), [lidos, perfil]);
  const achado = useMemo(() => achadoPrincipal(doPerfil), [doPerfil]), temas = useMemo(() => assuntos(doPerfil), [doPerfil]), horarios = useMemo(() => grade(doPerfil), [doPerfil]);
  const meusTemas = useMemo(() => { if (!meus) return null; const m = new Map<string, number>(); for (const p of meus) if (p.assunto) m.set(p.assunto, (m.get(p.assunto) ?? 0) + 1); return m; }, [meus]);
  const linhas = useMemo(() => [
    ...(lista ?? []).map((p) => linhaDoPlacar(p, lidos.filter((l) => l.post.profile_id === p.id), Number(dias))),
    ...(voce && meus ? [linhaDoPlacar(voce, meus, Number(dias))] : []),
  ], [lista, lidos, voce, meus, dias]);
  const visiveis = useMemo(() => {
    const t = busca.trim().toLocaleLowerCase("pt-BR");
    return doPerfil
      .filter((p) => passa(p, filtro, guardados ?? undefined) && (!formato || p.post.media_type === formato) && (!t || `${p.post.caption ?? ""} ${porId.get(p.post.profile_id)?.username ?? ""}`.toLocaleLowerCase("pt-BR").includes(t)))
      .sort((a, b) => (ordem === "recentes" ? 0 : (b.vezes ?? -1) - (a.vezes ?? -1)) || Date.parse(b.post.published_at) - Date.parse(a.post.published_at));
  }, [doPerfil, filtro, guardados, formato, busca, ordem, porId]);
  const acima = visiveis.filter((p) => (p.vezes ?? 0) > 1).length, ultima = perfis.map((p) => p.last_sync_at).filter((d): d is string => !!d).sort().pop();

  const escolher = (id: string) => { setPerfil((atual) => (atual === id ? "" : id)); setLimite(PASSO); };
  const ver = (f: Filtro | null) => {
    setFiltro(f); setLimite(PASSO);
    if (!f) return;
    setAba("posts");
    requestAnimationFrame(() => galeria.current?.scrollIntoView?.({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  };

  async function agir(acao: "add" | "sync" | "toggle" | "delete" | "disconnect", extra: { id?: string; active?: boolean; username?: string } = {}) {
    if (trava.current) return;
    trava.current = true; setOcupado(acao); setAviso(null); setErroDoCadastro("");
    try {
      const r = await fetch("/api/marketing/competitors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: acao, ...extra, collect: acao === "add" && dados?.configured === true }) }), j = await r.json();
      if (!r.ok) throw Error(j.error || "Não foi possível concluir.");
      let proximo = perfil;
      if (acao === "add") {
        proximo = j.profile.id; setPerfil(proximo); setJanela("");
        setAviso(j.collection?.success === false ? { bom: false, texto: `Perfil adicionado. ${j.collection.error}` } : { bom: true, texto: j.collection?.success ? `@${j.profile.username} adicionado, com ${plural(j.collection.collected, "post coletado", "posts coletados")}.` : "Perfil adicionado. A coleta começa quando uma conta for conectada." });
      } else if (acao === "delete") { proximo = ""; setPerfil(""); setAviso({ bom: true, texto: "Perfil excluído." }); }
      else if (acao === "disconnect") { setJanela(""); setAviso({ bom: true, texto: "Conta desconectada. As coletas param até uma nova conexão; o histórico continua salvo." }); }
      else if (acao === "sync") setAviso({ bom: true, texto: `Coleta concluída: ${plural(j.collected, "post", "posts")}.` });
      else setAviso({ bom: true, texto: extra.active ? "Coleta diária retomada." : "Coleta pausada. O histórico continua aqui." });
      await carregar(proximo);
    } catch (e) {
      const texto = e instanceof Error ? e.message : "Não foi possível concluir.";
      if (acao === "add") setErroDoCadastro(texto); else { setAviso({ bom: false, texto }); await carregar(); }
    } finally { trava.current = false; setOcupado(""); setConfirmar(null); }
  }
  async function guardar(p: PostLido) {
    const tinha = guardados?.has(p.chave) ?? false;
    const por = (sim: boolean) => setDados((d) => (d?.guardados ? { ...d, guardados: sim ? [...d.guardados, p.chave] : d.guardados.filter((x) => x !== p.chave) } : d));
    por(!tinha);
    const r = await fetch("/api/marketing/competitors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: tinha ? "unsave" : "save", id: p.post.profile_id, post: p.post.id }) }).catch(() => null);
    if (!r?.ok) { por(tinha); setAberto(null); setAviso({ bom: false, texto: "Não foi possível guardar. Tente de novo." }); }
  }

  const cheio = perfis.length >= 20, adicionar = () => { setErroDoCadastro(""); setJanela("adicionar"); };
  const liberada = selecionado ? Date.parse(selecionado.next_sync_at) <= Date.now() : false;
  return (
    <div className="inicio cc-tela" data-aba={aba}>
      <Header
        title="Concorrentes"
        subtitle={dados ? (ultima ? `Coleta ${quando(ultima)}, ${hora(ultima)}` : "Nenhuma coleta ainda") : undefined}
        actions={dados && perfis.length > 0 ? <>
          <Opcoes rotulo="Período" valor={dias} opcoes={[["30", "30 dias"], ["60", "60"], ["90", "90"]]} onMudar={(d) => { setDias(d); setLimite(PASSO); }} />
          {dados.isAdmin && <button type="button" className="cc-redondo" aria-label="Conta e coleta" title="Conta e coleta" onClick={() => setJanela("conexao")}><Settings2 size={18} /></button>}
          {dados.isAdmin && <button type="button" className="cc-botao cc-prata cc-so-mais" disabled={cheio} title={cheio ? "Limite de 20 perfis" : undefined} onClick={adicionar}><Plus size={17} /> <span>Adicionar perfil</span></button>}
        </> : undefined}
      />
      <div className="cc-conteudo">
        {erro && <div role="alert" className="cc-recado"><span>{erro}</span><button type="button" className="cc-botao" onClick={() => void carregar()}>Tentar de novo</button></div>}
        {aviso && <div role={aviso.bom ? "status" : "alert"} className="cc-recado" data-bom={aviso.bom || undefined}><span>{aviso.texto}</span><button type="button" className="cc-redondo" aria-label="Dispensar aviso" onClick={() => setAviso(null)}><X size={16} /></button></div>}
        {!dados && !erro && <div role="status" aria-label="Carregando" className="cc-esqueletos"><i className="ini-esqueleto" /><i className="ini-esqueleto" /><i className="ini-esqueleto" /></div>}
        {dados && !dados.configured && <AvisoDeConexao discovery={dados.discovery} isAdmin={dados.isAdmin} />}
        {dados && !perfis.length && <div className="cc-vazio"><h2>Quem você quer acompanhar?</h2><p>Adicione um perfil pelo @ e veja o que funciona para ele: assuntos, horários e os posts que passaram do normal.</p>{dados.isAdmin && <button type="button" className="cc-botao cc-prata" onClick={adicionar}><Plus size={17} /> Adicionar perfil</button>}</div>}

        {dados && perfis.length > 0 && <>
          <div className="cc-abas md:hidden"><Opcoes rotulo="Parte da tela" valor={aba} opcoes={[["achados", "Achados"], ["placar", "Placar"], ["posts", "Posts"]]} onMudar={setAba} /></div>
          <div className="cc-perfis" role="group" aria-label="Filtrar por perfil">
            <button type="button" className="cc-perfil cc-todos" aria-pressed={!perfil} onClick={() => { setPerfil(""); setLimite(PASSO); }}><span><b>Todos</b><small>{plural(perfis.length, "perfil", "perfis")}</small></span></button>
            {perfis.map((p) => (
              <button key={p.id} type="button" className="cc-perfil" aria-label={`Ver só @${p.username}`} aria-pressed={perfil === p.id} data-parado={!p.active || !!p.sync_error || undefined} onClick={() => escolher(p.id)}>
                <Avatar perfil={p} tamanho={42} />
                <span><b>{nomeCurto(p)}</b><small>{mil(p.followers_count)}{p.growth && <i data-sobe={p.growth.percent >= 0 || undefined} title={`Seguidores em ${p.growth.days} dias`}> {p.growth.percent >= 0 ? "+" : ""}{n1(p.growth.percent)}%</i>}</small></span>
              </button>
            ))}
          </div>

          {selecionado && <section className="cc-selecionado" aria-label={`Perfil @${selecionado.username}`}>
            <p><a href={`https://www.instagram.com/${selecionado.username}/`} target="_blank" rel="noopener noreferrer">@{selecionado.username}</a>
              <span className={selecionado.sync_error ? "cc-atencao" : undefined}>{selecionado.sync_error || (!selecionado.active ? "Coleta pausada" : selecionado.last_sync_at ? `Coletado ${quando(selecionado.last_sync_at)} às ${hora(selecionado.last_sync_at)}` : "Aguardando a primeira coleta")}</span></p>
            <LinhaDeSeguidores pontos={dados.history} />
            {dados.isAdmin && <div className="cc-par">
              {selecionado.active && <button type="button" className="cc-botao" disabled={!!ocupado || !dados.configured || !liberada} onClick={() => void agir("sync", { id: selecionado.id })}>{ocupado === "sync" ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {ocupado === "sync" ? "Coletando" : liberada ? "Coletar agora" : `Próxima ${quando(selecionado.next_sync_at)}, ${hora(selecionado.next_sync_at)}`}</button>}
              <button type="button" className="cc-botao" disabled={!!ocupado} onClick={() => void agir("toggle", { id: selecionado.id, active: !selecionado.active })}>{selecionado.active ? <Pause size={16} /> : <Play size={16} />} {selecionado.active ? "Pausar" : "Retomar coleta"}</button>
              <button type="button" className="cc-redondo cc-perigo" aria-label={`Excluir @${selecionado.username}`} disabled={!!ocupado} onClick={() => setConfirmar({ tipo: "excluir", perfil: selecionado })}><Trash2 size={17} /></button>
            </div>}
          </section>}

          <div className="cc-paineis" aria-busy={carregando}>
            <CartaoDoAchado achado={achado} posts={doPerfil.length} onVer={ver} />
            <Placar linhas={linhas} perfis={porId} voce={voce?.id ?? ""} perfil={perfil} medida={medida} onMedida={setMedida} onPerfil={escolher} />
            <Assuntos assuntos={temas} seus={meusTemas} onVer={ver} />
            <Horarios grade={horarios} ativo={filtro} onVer={ver} />
          </div>

          <div ref={galeria} role="region" className="cc-posts cc-n-posts" aria-label="Posts">
            <div className="cc-posts-topo">
              <div><h2>{filtro ? nomeDoFiltro(filtro) : "Posts"}</h2><p className="cc-suave">{plural(visiveis.length, "post", "posts")}, {n0(acima)} acima do normal{dados.truncated ? ". Mostrando os 1.000 mais recentes" : ""}</p></div>
              {filtro && <button type="button" className="cc-botao" onClick={() => ver(null)}>Ver todos <X size={15} /></button>}
              <label className="cc-busca"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Buscar na legenda ou no perfil" placeholder="Buscar" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(PASSO); }} /></label>
              <Opcoes rotulo="Ordem" valor={ordem} opcoes={[["fortes", "Mais fortes"], ["recentes", "Recentes"]]} onMudar={setOrdem} />
              <Opcoes rotulo="Formato" valor={formato} opcoes={[["", "Todos"], ["VIDEO", "Vídeo"], ["CAROUSEL_ALBUM", "Carrossel"], ["IMAGE", "Imagem"]]} onMudar={(f) => { setFormato(f); setLimite(PASSO); }} />
              {guardados && guardados.size > 0 && filtro?.tipo !== "guardados" && <button type="button" className="cc-botao" onClick={() => ver({ tipo: "guardados" })}>Guardados ({guardados.size})</button>}
            </div>
            {visiveis.length ? <div className="cc-galeria">{visiveis.slice(0, limite).map((p) => (
              <article key={p.chave}><button type="button" onClick={() => setAberto(p)} aria-label={`Abrir post de @${porId.get(p.post.profile_id)?.username}: ${p.gancho}`}>
                <Capa lido={p} />
                <span className="cc-post">
                  <span className="cc-forca"><strong data-nivel={p.evidencia.level}>{p.vezes === null ? "—" : `${n1(p.vezes)}×`}</strong><small>{p.vezes === null ? "sem base" : p.evidencia.basis === "comments" ? "o normal em comentários" : "o normal"}</small></span>
                  {p.post.preview_url && <span className="cc-gancho">{p.gancho}</span>}
                  <span className="cc-autor"><Avatar perfil={porId.get(p.post.profile_id)!} tamanho={24} /><b>@{porId.get(p.post.profile_id)?.username}</b><small>{quando(p.post.published_at)}</small></span>
                  <small>{p.post.like_count === null ? "" : `${plural(p.post.like_count, "curtida", "curtidas")}, `}{p.post.comments_count === null ? "comentários não informados" : plural(p.post.comments_count, "comentário", "comentários")}</small>
                </span>
              </button></article>
            ))}</div> : <p className="cc-nada">{doPerfil.length ? "Nenhum post com esses filtros." : selecionado?.sync_error ?? "Nenhum post neste período. Aumente o período ou aguarde a próxima coleta."}</p>}
            {visiveis.length > limite && <button type="button" className="cc-botao cc-mais" onClick={() => setLimite((n) => n + PASSO)}>Mostrar mais posts</button>}
          </div>

          <details className="cc-como"><summary>Como ler os números</summary>
            <p><b>O normal</b> é a média de curtidas e comentários do próprio perfil, no mesmo formato e período, com pelo menos 5 posts. Um post em 2× teve o dobro disso. Assim um perfil grande e um pequeno podem ser comparados.</p>
            <p>Quando o perfil esconde as curtidas, a conta usa só os comentários. Alcance, visualizações e salvamentos de outros perfis a Meta não informa. Posts novos ainda podem crescer, e post impulsionado também entra na conta.</p>
          </details>
        </>}
      </div>

      <AdicionarPerfil aberta={janela === "adicionar"} conectado={dados?.configured === true} ocupado={ocupado === "add"} erro={erroDoCadastro} onFechar={() => setJanela("")} onMudar={() => setErroDoCadastro("")} onAdicionar={(username) => void agir("add", { username })} />
      <JanelaDaConexao aberta={janela === "conexao" && !confirmar} discovery={dados?.discovery} perfis={perfis.length} ocupado={!!ocupado} onFechar={() => setJanela("")} onDesconectar={(id) => setConfirmar({ tipo: "desconectar", id })} />
      <Ficha lido={aberto} perfil={aberto ? porId.get(aberto.post.profile_id) ?? null : null} seu={aberto?.post.profile_id === voce?.id} guardado={guardados && aberto ? guardados.has(aberto.chave) : null} podePauta={podePauta} onGuardar={() => aberto && void guardar(aberto)} onFechar={() => setAberto(null)} />
      <Janela
        aberta={!!confirmar}
        travada={!!ocupado}
        onFechar={() => setConfirmar(null)}
        titulo={confirmar?.tipo === "desconectar" ? "Desconectar a conta?" : "Excluir este perfil?"}
        largura={420}
        rodape={<div className="cc-par">
          <button type="button" className="cc-botao" disabled={!!ocupado} onClick={() => setConfirmar(null)}>Cancelar</button>
          <button type="button" className="cc-botao cc-perigo" disabled={!!ocupado} onClick={() => void (confirmar?.tipo === "excluir" ? agir("delete", { id: confirmar.perfil.id }) : confirmar && agir("disconnect", { id: confirmar.id }))}>{ocupado && <Loader2 size={16} className="animate-spin" />}{confirmar?.tipo === "desconectar" ? "Desconectar" : "Excluir"}</button>
        </div>}
      >
        {confirmar?.tipo === "excluir" && <div className="cc-previa cc-folga"><Avatar perfil={confirmar.perfil} tamanho={44} /><p><b>{nomeCurto(confirmar.perfil)}</b><span>@{confirmar.perfil.username}</span></p></div>}
        <p>{confirmar?.tipo === "desconectar" ? "As coletas param até uma nova conexão. O histórico continua salvo." : "O histórico coletado também é apagado e não volta."}</p>
      </Janela>
    </div>
  );
}
