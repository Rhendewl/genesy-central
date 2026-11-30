"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,ArrowRight,BarChart3,Check,ChevronDown,Clock3,History,Link2,Loader2,Pause,Play,Plus,RefreshCw,Trash2,Unplug,Users,X} from "lucide-react";
import "./competitors.css";
import {CompetitorGallery} from "@/components/marketing/CompetitorGallery";
import {Header} from "@/components/layout/Header";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {competitorUsernameInput,type rankPosts} from "@/lib/marketing/competitor-domain";
type Profile={id:string;username:string;name:string|null;active:boolean;followers_count:number|null;last_sync_at:string|null;next_sync_at:string;sync_error:string|null;partial:boolean};
type Snapshot={id:number;collected_at:string;followers_count:number|null;posts:{id:string;like_count:number|null;comments_count:number|null}[]};
type DiscoveryAccount={id:string;username:string;name:string|null;profile_picture_url:string|null;status:"connected"|"error";last_error:string|null;expired:boolean;last_used_at:string|null};
type Discovery={configured:boolean;source:"connection"|"server"|null;loginAvailable:boolean;account:DiscoveryAccount|null};
type Data={profiles:Profile[];posts:ReturnType<typeof rankPosts>;history:Snapshot[];configured:boolean;discovery?:Discovery;isAdmin:boolean;truncated:boolean;loadedProfile:string;loadedDays:string};
const CONNECT_ERRORS:Record<string,string>={
 authorization_denied:"O login foi cancelado na Meta. Nenhuma conta foi conectada.",
 invalid_session:"A sessão do login expirou ou pertence a outro usuário. Tente conectar novamente.",
 admin_only:"Apenas administradores podem conectar a conta usada nas consultas.",
 login_unavailable:"O login da Meta ainda não foi ativado no servidor.",
 no_accounts:"Nenhuma conta profissional do Instagram foi compartilhada no login. Conecte de novo e marque a conta na tela da Meta.",
 migration_pending:"A tabela de conexões ainda não existe no banco. Aplique a migração e tente de novo.",
 connection_failed:"Não foi possível concluir a conexão com a Meta. Tente novamente.",
};
const num=(n:number|null|undefined)=>n==null?"—":new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(n);
const date=(s:string|null)=>s?new Date(s).toLocaleString("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"Ainda não coletado";
const state=(p:Profile)=>!p.active?{label:"Coleta pausada",tone:"paused"}:p.sync_error?{label:/perfil (não está disponível|indisponível)|Meta 110\/2207013/i.test(p.sync_error)?"Perfil indisponível":"Consulta não concluída",tone:"warning"}:p.last_sync_at?{label:"Monitoramento ativo",tone:"ready"}:{label:"Aguardando primeira coleta",tone:"pending"};
export default function CompetitorsPage(){
 const [data,setData]=useState<Data|null>(null),[days,setDays]=useState("30"),[profile,setProfile]=useState("");
 const [adding,setAdding]=useState(false),[username,setUsername]=useState(""),[busy,setBusy]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [notice,setNotice]=useState<{tone:"success"|"warning";text:string}|null>(null),[formError,setFormError]=useState("");
 const sequence=useRef(0),mutationLock=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  // Retorno do login da Meta: mostra o resultado uma vez e limpa o endereço.
  const q=new URLSearchParams(window.location.search),ok=q.get("discovery"),err=q.get("discovery_error");
  if(!ok&&!err)return;
  const account=q.get("account")??"",handle=/^[A-Za-z0-9_.]{1,30}$/.test(account)?`@${account} `:"";
  setNotice(ok==="connected"?{tone:"success",text:`Conta ${handle}conectada. As consultas de concorrentes passam a usar essa conta.`}:{tone:"warning",text:CONNECT_ERRORS[err??""]??CONNECT_ERRORS.connection_failed});
  window.history.replaceState(null,"",window.location.pathname);
 },[]);
 const load=useCallback(async(selected=profile)=>{const ticket=++sequence.current;setLoading(true);try{const r=await fetch(`/api/marketing/competitors?days=${days}&profile=${encodeURIComponent(selected)}`,{cache:"no-store"});const j=await r.json();if(!r.ok)throw Error(j.error||"Não foi possível carregar os dados salvos.");if(mounted.current&&ticket===sequence.current){setData({...j,loadedProfile:selected,loadedDays:days});setError("");}}catch(e){if(mounted.current&&ticket===sequence.current)setError(e instanceof Error?e.message:"Falha ao carregar os dados.");}finally{if(mounted.current&&ticket===sequence.current)setLoading(false);}},[days,profile]);
 useEffect(()=>{void load();},[load]);
 let normalized="";try{normalized=competitorUsernameInput(username);}catch{/* Incomplete input stays editable. */}
 const profiles=data?.profiles??[],selected=profiles.find(p=>p.id===profile),posts=(data?.posts??[]).filter(p=>!profile||p.profile_id===profile);
 async function act(action:"add"|"sync"|"toggle"|"delete"|"disconnect",id?:string,active?:boolean){
  if(mutationLock.current)return;mutationLock.current=true;setBusy(action==="add"?"add":id??action);setNotice(null);setFormError("");
  try{
   const r=await fetch("/api/marketing/competitors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id,active,username,collect:action==="add"&&data?.configured===true})});const j=await r.json();if(!r.ok)throw Error(j.error||"Operação não confirmada.");
   let next=profile;
   if(action==="add"){
    next=j.profile.id;setProfile(next);setUsername("");setAdding(false);
    setNotice(j.collection?.success===false?{tone:"warning",text:`Perfil cadastrado. ${j.collection.error}`}:{tone:"success",text:j.collection?.success?`Perfil cadastrado e primeira coleta concluída: ${num(j.collection.collected)} publicações observadas.`:"Perfil cadastrado. Conecte uma conta do Instagram no topo da página para iniciar a primeira coleta."});
   }else if(action==="delete"){if(profile===id){next="";setProfile("");}setNotice({tone:"success",text:"Concorrente excluído."});}
   else if(action==="disconnect")setNotice({tone:"success",text:"Conta desconectada. As coletas param até uma nova conexão; o histórico continua salvo."});
   else if(action==="sync")setNotice({tone:"success",text:`Coleta concluída: ${num(j.collected)} publicações observadas. Próxima coleta disponível em 24 horas.`});
   else setNotice({tone:"success",text:active?"Coleta automática ativada. Use Coletar agora quando a janela estiver disponível.":"Coleta automática pausada. O histórico continua disponível."});
   await load(next);
  }catch(e){const message=e instanceof Error?e.message:"Operação não confirmada.";if(action==="add")setFormError(message);else{setNotice({tone:"warning",text:message});await load();}}
  finally{mutationLock.current=false;setBusy("");}
 }
 const add=()=>{setFormError("");setAdding(true);};
 return <div className="competitor-radar pb-10"><Header title="Inteligência de concorrentes" subtitle="Escolha os perfis, acompanhe a coleta e encontre os conteúdos que merecem virar referência" actions={<div className="radar-header-actions"><button type="button" className="radar-button radar-button-subtle" disabled={Boolean(busy)||loading} title="Recarrega os dados salvos. Para buscar novos dados da Meta, use Coletar agora no perfil." onClick={()=>void load()}><RefreshCw size={15} className={loading?"animate-spin":""}/> Recarregar dados</button>{data?.isAdmin&&<button type="button" className="radar-button radar-button-primary" disabled={Boolean(busy)||profiles.length>=20} onClick={add}><Plus size={16}/> Adicionar concorrente</button>}</div>}/>
  <div className="radar-content">
   {error&&<div role="alert" className="radar-feedback is-warning">{error}<button type="button" onClick={()=>void load()}>Tentar carregar novamente</button></div>}
   {notice&&<div role={notice.tone==="warning"?"alert":"status"} className={`radar-feedback is-${notice.tone}`}><span>{notice.text}</span><button type="button" aria-label="Dispensar aviso" onClick={()=>setNotice(null)}><X size={15}/></button></div>}
   {loading&&!data&&<p role="status" className="radar-loading"><Loader2 size={18} className="animate-spin"/> Carregando seu radar…</p>}
   {data&&<>
    <DiscoveryBanner discovery={data.discovery} configured={data.configured} isAdmin={data.isAdmin} busy={Boolean(busy)} capacity={`${profiles.length}/20 perfis`} onDisconnect={id=>{if(window.confirm("Desconectar esta conta? As coletas de concorrentes param até uma nova conexão. O histórico continua salvo."))void act("disconnect",id);}}/>
    <section className="radar-profiles" aria-labelledby="radar-profiles-title"><div className="radar-section-heading"><div><span className="radar-eyebrow">1 · ESCOLHA QUEM ESTUDAR</span><h2 id="radar-profiles-title">Seu radar de concorrentes</h2><p>Selecione um card para ver a análise daquele perfil ou compare todos juntos.</p></div>{profiles.length>0&&<button type="button" className={`radar-all ${!profile?"is-selected":""}`} aria-pressed={!profile} disabled={Boolean(busy)} onClick={()=>setProfile("")}><Users size={15}/> Todos os concorrentes {profile?null:<Check size={14}/>}</button>}</div>
     {!profiles.length?<div className="radar-empty"><Users size={30}/><h3>Seu radar começa com um perfil</h3><p>Adicione o @ ou o link de uma conta profissional pública. A primeira coleta mostra os dados que a Meta disponibilizar.</p>{data.isAdmin&&<button type="button" className="radar-button radar-button-primary" onClick={add}><Plus size={16}/> Adicionar primeiro concorrente</button>}</div>:<div className="radar-profile-grid">{profiles.map(p=>{const status=state(p),count=data.posts.filter(post=>post.profile_id===p.id).length,due=Date.parse(p.next_sync_at)<=Date.now(),working=busy===p.id;return <section key={p.id} className={`radar-profile ${profile===p.id?"is-selected":""}`}>
      <button type="button" className="radar-profile-select" aria-label={`Analisar @${p.username}`} aria-pressed={profile===p.id} disabled={Boolean(busy)} onClick={()=>setProfile(p.id)}><span className="radar-profile-avatar">{p.username.slice(0,2).toUpperCase()}</span><span className="radar-profile-identity"><strong>@{p.username}</strong><small>{p.name||"Perfil do Instagram"}</small></span><span className="radar-selection">{profile===p.id?<Check size={16}/>:<ArrowRight size={16}/>}</span></button>
      <span className={`radar-profile-state is-${status.tone}`}><span/>{status.label}</span>
      <div className="radar-profile-metrics"><div><strong>{num(p.followers_count)}</strong><span>seguidores</span></div><div><strong>{count}</strong><span>posts nos últimos {data.loadedDays} dias</span></div></div>
      <p className="radar-profile-time"><Clock3 size={13}/> Última coleta: {date(p.last_sync_at)}</p>
      {p.sync_error&&<p className="radar-profile-error">{p.sync_error}</p>}
      {data.isAdmin&&<div className="radar-profile-actions"><button type="button" className="radar-collect" disabled={Boolean(busy)||!data.configured||!p.active||!due} onClick={()=>void act("sync",p.id)}>{working?<Loader2 size={15} className="animate-spin"/>:<RefreshCw size={14}/>} {working?"Consultando a Meta…":!p.active?"Coleta pausada":!data.configured?"Conexão pendente":!due?"Aguardando janela":p.last_sync_at?"Coletar agora":"Fazer primeira coleta"}</button><details className="radar-manage"><summary aria-label={`Gerenciar @${p.username}`}><ChevronDown size={16}/></summary><div><button type="button" disabled={Boolean(busy)} onClick={()=>void act("toggle",p.id,!p.active)}>{p.active?<Pause size={13}/>:<Play size={13}/>} {p.active?"Pausar coleta":"Ativar coleta"}</button><button type="button" className="radar-delete" disabled={Boolean(busy)} onClick={()=>{if(window.confirm(`Excluir @${p.username} e todo o histórico coletado?`))void act("delete",p.id);}}><Trash2 size={13}/> Excluir concorrente</button></div></details></div>}
      <small className="radar-next-window">{p.active?`Próxima janela: ${date(p.next_sync_at)}`:"Histórico preservado · coleta automática desativada"}</small>
     </section>;})}{data.isAdmin&&profiles.length<20&&<button type="button" className="radar-add-card" disabled={Boolean(busy)} onClick={add}><Plus size={24}/><strong>Adicionar concorrente</strong><span>Cole um @ ou link do perfil</span></button>}</div>}
    </section>
    {profiles.length>0&&<section className="radar-analysis" aria-busy={loading} aria-labelledby="radar-analysis-title"><div className="radar-section-heading"><div><span className="radar-eyebrow">2 · TRANSFORME DADOS EM REFERÊNCIAS</span><h2 id="radar-analysis-title">{selected?`Analisando @${selected.username}`:"Analisando todos os concorrentes"}</h2><p>{selected?"Formato, gancho e desempenho relativo ao histórico deste perfil.":"Compare cada publicação com a média do seu próprio perfil e formato."}</p></div><label className="radar-period">Período<select value={days} disabled={Boolean(busy)} onChange={e=>setDays(e.target.value)}>{[30,60,90].map(n=><option key={n} value={n}>Últimos {n} dias</option>)}</select></label></div>
     {loading&&<p role="status" className="radar-loading"><Loader2 size={15} className="animate-spin"/> Atualizando análise… Os números exibidos são da última consulta concluída.</p>}
     {selected&&<div className="radar-selection-summary"><Activity size={17}/><span><strong>@{selected.username}</strong> · {state(selected).label} · última coleta {date(selected.last_sync_at)}</span><button type="button" disabled={Boolean(busy)} onClick={()=>setProfile("")}>Comparar todos</button></div>}
     {!posts.length&&<div className="radar-analysis-empty"><BarChart3 size={25}/><div><strong>{selected?.sync_error?"A consulta precisa de atenção":"A análise aparece após a coleta"}</strong><p>{selected?.sync_error||"Use Fazer primeira coleta no card do perfil. Publicações fora do período selecionado não aparecem aqui."}</p></div></div>}
     {posts.length>0&&<CompetitorGallery key={profile||"all"} compact posts={posts} profiles={profiles} truncated={data.truncated}/>}
     <details className="radar-details"><summary><BarChart3 size={16}/> Comparar números entre perfis <ChevronDown size={15}/></summary><div className="radar-comparison-scroll"><table><thead><tr><th>Perfil</th><th>Seguidores</th><th>Posts no período</th><th>Média de interações</th></tr></thead><tbody>{profiles.map(p=>{const pp=data.posts.filter(post=>post.profile_id===p.id),complete=pp.filter(post=>post.interactions!==null),mean=complete.length?complete.reduce((sum,post)=>sum+post.interactions!,0)/complete.length:null;return <tr key={p.id}><th><button type="button" disabled={Boolean(busy)} onClick={()=>setProfile(p.id)}>@{p.username}</button></th><td>{num(p.followers_count)}</td><td>{pp.length}</td><td>{num(mean)}<small>{complete.length} posts com métricas completas</small></td></tr>;})}</tbody></table><p>As médias gerais misturam formatos. Para modelar conteúdo, compare o desempenho por formato nos cards da análise. Dados ausentes permanecem indisponíveis.</p></div></details>
     <details className="radar-details" key={`history-${profile}`}><summary><History size={16}/> Histórico de coletas {selected?`· @${selected.username}`:""}<ChevronDown size={15}/></summary>{!profile?<p>Selecione um card de concorrente acima para ver o histórico dele.</p>:data.loadedProfile!==profile?<p>Carregando histórico deste perfil…</p>:!data.history.length?<p>Ainda não há coletas registradas para este perfil.</p>:data.history.map(h=><details key={h.id} className="radar-observation"><summary>{date(h.collected_at)} · {num(h.followers_count)} seguidores · {h.posts.length} posts observados</summary><ul>{h.posts.map(post=><li key={post.id}>Post {post.id} · {num(post.like_count)} curtidas · {num(post.comments_count)} comentários</li>)}</ul></details>)}</details>
    </section>}
   </>}
  </div>
  <Dialog open={adding} onOpenChange={open=>{if(!mutationLock.current)setAdding(open);}}><DialogContent className="radar-add-dialog sm:max-w-lg" showCloseButton={!busy}><span className="radar-dialog-icon"><Users size={24}/></span><DialogTitle>Adicionar concorrente</DialogTitle><DialogDescription>Use o @ ou o link de uma conta profissional pública. A consulta oficial da Meta determina quais dados estão disponíveis.</DialogDescription><form onSubmit={e=>{e.preventDefault();if(normalized)void act("add");}}><label htmlFor="competitor-username">Perfil do Instagram<input id="competitor-username" autoFocus required maxLength={512} value={username} disabled={Boolean(busy)} onChange={e=>{setUsername(e.target.value);setFormError("");}} placeholder="@concorrente ou https://www.instagram.com/perfil/"/></label>{normalized&&<div className="radar-input-preview"><span className="radar-profile-avatar">{normalized.slice(0,2).toUpperCase()}</span><div><strong>@{normalized}</strong><span>Será adicionado ao seu radar</span></div><Check size={17}/></div>}<div className="radar-add-explainer"><Activity size={18}/><div><strong>{data?.configured?"Primeira coleta incluída":"Cadastro disponível · coleta pendente"}</strong><p>{data?.configured?"Vamos cadastrar o perfil e consultar os dados públicos. Depois, a coleta automática ocorre diariamente enquanto o perfil estiver ativo.":"O perfil será cadastrado. Conecte uma conta do Instagram no topo da página antes da primeira coleta."}</p><small>Contas pessoais, privadas ou com restrições podem não estar disponíveis. Curtidas ocultas não são estimadas.</small></div></div>{formError&&<p role="alert" className="radar-feedback is-warning">{formError}</p>}<div className="radar-dialog-actions"><button type="button" className="radar-button radar-button-subtle" disabled={Boolean(busy)} onClick={()=>setAdding(false)}>Cancelar</button><button type="submit" className="radar-button radar-button-primary" disabled={Boolean(busy)||!normalized}>{busy?<Loader2 size={15} className="animate-spin"/>:<Plus size={15}/>} {busy?"Cadastrando e consultando…":data?.configured?"Adicionar e coletar":"Adicionar perfil"}</button></div></form></DialogContent></Dialog>
 </div>;
}
function DiscoveryBanner({discovery,configured,isAdmin,busy,capacity,onDisconnect}:{discovery?:Discovery;configured:boolean;isAdmin:boolean;busy:boolean;capacity:string;onDisconnect:(id:string)=>void}){
 const account=discovery?.account??null,viaConnection=configured&&discovery?.source==="connection"&&account;
 const reconnect=!configured&&account&&(account.status==="error"||account.expired);
 const title=viaConnection?`Coleta configurada · consultas via @${account.username}`:configured?"Coleta configurada · fonte oficial Meta":reconnect?`Reconecte @${account.username} para continuar as coletas`:"Conecte uma conta do Instagram para consultar concorrentes";
 const text=configured?"Perfis ativos entram na coleta diária. O botão de cada perfil inicia a coleta na janela disponível.":reconnect?`${account.expired?"O acesso desta conta expirou.":account.last_error??"A Meta recusou o acesso salvo."} Entre de novo para retomar as consultas.`:!isAdmin?"Peça a um administrador para conectar uma conta do Instagram. Depois disso, basta adicionar o @ dos concorrentes.":discovery?.loginAvailable?"Entre com o Instagram ou o Facebook e escolha qualquer conta profissional. Ela só faz as consultas: não precisa de Página e não altera os relatórios nem as automações.":"O login da Meta ainda não foi ativado no servidor. Configure FACEBOOK_APP_ID, FACEBOOK_APP_SECRET e META_LOGIN_CONFIG_ID e reimplante.";
 const connectLabel=viaConnection?"Trocar conta":reconnect?"Reconectar":"Conectar conta";
 return <div className={`radar-connection ${configured?"is-ready":"is-pending"}`}><span className="radar-connection-dot"/><div><strong>{title}</strong><p>{text}</p></div>
  {isAdmin&&(discovery?.loginAvailable||viaConnection)&&<div className="radar-connection-actions">
   {discovery?.loginAvailable&&<a className={`radar-button ${configured?"radar-button-subtle":"radar-button-primary"}`} href="/api/marketing/competitors/connect" aria-disabled={busy||undefined}><Link2 size={15}/> {connectLabel}</a>}
   {viaConnection&&<button type="button" className="radar-button radar-button-subtle" disabled={busy} onClick={()=>onDisconnect(account.id)}><Unplug size={15}/> Desconectar</button>}
  </div>}
  <span className="radar-capacity">{capacity}</span></div>;
}
