/* eslint-disable */
// @ts-nocheck
// O Canteiro de Ideias: ao lado da torre, um palete onde as ideias dos agentes chegam em caixotes.
// Na primeira vez que o dono abre a Torre depois de uma rodada, o caminhão entrega; depois os caixotes só ficam lá.
// Enquanto há caixote sem decisão, a cena desacelera e olha pro canteiro. Zerou: no chão fica o timer da próxima
// entrega e o botão de adiantar. Portado do protótipo aprovado em 27/12/2026.
import * as H from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const calmo=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
const COR={reel:0x1d7fd6,carrossel:0xd18f2a,stories:0x7c5ce6},HEX={reel:'#0f5fae',carrossel:'#9a5f12',stories:'#5a3fc4'},NOME={reel:'REEL',carrossel:'CARROSSEL',stories:'STORIES'};
const AL_AREA=-Math.PI/2; // a área fica no ângulo 0 do mundo; a cena gira até pô-la de frente
const su=(a,b,t)=>{const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u)};
const curto=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;

/* ---------- texturas ---------- */
function texMadeira(rotulo,carimbo,escuro){const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');
 const gr=x.createLinearGradient(0,0,256,30);gr.addColorStop(0,escuro?'#7c5a33':'#a87b47');gr.addColorStop(.5,escuro?'#8a673c':'#b98a54');gr.addColorStop(1,escuro?'#6e4e2b':'#9a7040');x.fillStyle=gr;x.fillRect(0,0,256,256);
 x.globalAlpha=.18;for(let i=0;i<46;i++){x.strokeStyle=i%3?'#5e421f':'#d2a870';x.lineWidth=.8+((i*7)%10)/5;x.beginPath();const y=(i*53)%256;x.moveTo(0,y);x.bezierCurveTo(70,y+((i*13)%12)-6,180,y+((i*17)%12)-6,256,y);x.stroke()}
 x.globalAlpha=.55;x.fillStyle='#4a3014';for(const y of[62,128,194])x.fillRect(0,y,256,3);
 if(rotulo){x.globalAlpha=.8;x.fillStyle='#3c270e';x.font='800 40px system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.save();x.translate(128,96);x.rotate(-.015);x.fillText(rotulo,0,0);x.font='700 15px system-ui,sans-serif';x.globalAlpha=.55;x.fillText(carimbo,0,150);x.restore()}
 x.globalAlpha=.1;for(let i=0;i<340;i++){x.fillStyle=i%2?'#000':'#fff';x.fillRect((i*97)%256,(i*61)%256,1.4,1.4)}
 const t=new H.CanvasTexture(cv);t.colorSpace=H.SRGBColorSpace;return t}
function texTag(categoria,cor){const cv=document.createElement('canvas');cv.width=512;cv.height=160;const x=cv.getContext('2d');
 x.fillStyle=cor;x.beginPath();x.roundRect(8,14,496,104,52);x.fill();x.strokeStyle='rgba(255,255,255,.22)';x.lineWidth=3;x.stroke();
 x.fillStyle='#fff';x.font='600 54px system-ui,-apple-system,"Segoe UI",sans-serif';x.textAlign='center';x.textBaseline='middle';try{x.letterSpacing='5px'}catch(e){}x.fillText(categoria,258,68);
 x.fillStyle=cor;x.beginPath();x.moveTo(232,116);x.lineTo(280,116);x.lineTo(256,152);x.fill();
 const t=new H.CanvasTexture(cv);t.colorSpace=H.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=H.LinearMipmapLinearFilter;return t}

export function fazCanteiro(o,ui){
 const {s,g,c,YC}=o.guts,cv=ui.cv;
 const mats={},carimboDe=d=>`OBRA DIGITAL · RODADA ${d?new Date(d).toLocaleDateString('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit'}):''}`;
 let carimbo=carimboDe(null);
 const caixaMat=k=>{mats[k+carimbo]??=new H.MeshStandardMaterial({map:texMadeira(NOME[k],carimbo),roughness:.72});return mats[k+carimbo]};
 const matLisa=new H.MeshStandardMaterial({map:texMadeira('','',true),roughness:.8}),metal=new H.MeshStandardMaterial({color:0x3c434b,metalness:.75,roughness:.35});

 /* ---------- a área: palete, postes com luz, aro, timer e botão ---------- */
 const area=new H.Group();area.position.set(2.6,YC,0);area.rotation.y=-Math.PI/2;area.scale.setScalar(.8);g.add(area);
 {const deck=new H.Mesh(new RoundedBoxGeometry(2.5,.06,1.25,2,.02),matLisa);deck.position.y=.12;deck.castShadow=deck.receiveShadow=true;area.add(deck);
  for(const z of[-.5,0,.5]){const sk=new H.Mesh(new H.BoxGeometry(2.45,.09,.12),matLisa);sk.position.set(0,.045,z);area.add(sk)}
  for(const[px,pz]of[[-1.3,-.68],[-1.3,.68],[1.3,-.68],[1.3,.68]]){const p=new H.Mesh(new H.CylinderGeometry(.025,.03,.5,10),metal);p.position.set(px,.25,pz);area.add(p);const lz=new H.Mesh(new H.SphereGeometry(.035,10,8),new H.MeshStandardMaterial({color:0xfff1d4,emissive:0xffd98e,emissiveIntensity:1.6}));lz.position.set(px,.52,pz);area.add(lz)}}
 const aro=new H.Mesh(new H.TorusGeometry(1.72,.028,8,88).rotateX(Math.PI/2),new H.MeshBasicMaterial({color:0x27a3ff,transparent:true,opacity:0}));aro.scale.z=.75;aro.position.y=.015;area.add(aro);
 const GRID=[];for(let r=0;r<2;r++)for(let q=0;q<4;q++)GRID.push(new H.Vector3(-.84+q*.56,.285,-.3+r*.6));
 const tmCv=document.createElement('canvas');tmCv.width=512;tmCv.height=128;const tmTex=new H.CanvasTexture(tmCv);tmTex.colorSpace=H.SRGBColorSpace;
 const tmSp=new H.Sprite(new H.SpriteMaterial({map:tmTex,transparent:true,depthWrite:false}));tmSp.scale.set(1.7,.42,1);tmSp.position.set(0,.98,0);tmSp.visible=false;area.add(tmSp);
 const btCv=document.createElement('canvas');btCv.width=512;btCv.height=96;{const x=btCv.getContext('2d');x.fillStyle='#27a3ff';x.beginPath();x.roundRect(14,10,484,76,38);x.fill();x.fillStyle='#fff';x.font='800 32px system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('🚚  ADIANTAR ENTREGA',256,49)}
 const btTex=new H.CanvasTexture(btCv);btTex.colorSpace=H.SRGBColorSpace;const btSp=new H.Sprite(new H.SpriteMaterial({map:btTex,transparent:true,depthWrite:false}));btSp.scale.set(1.3,.24,1);btSp.position.set(0,.6,0);btSp.visible=false;area.add(btSp);
 // próxima rodada dos agentes: segunda e quinta, 6h45 (relógio de Fortaleza)
 function proxEntrega(){const ag=new Date(),f=new Date(ag.toLocaleString('en-US',{timeZone:'America/Fortaleza'})),dif=ag-f;for(let i=0;i<8;i++){const q=new Date(f.getFullYear(),f.getMonth(),f.getDate()+i,6,45,0);if(q>f&&(q.getDay()===1||q.getDay()===4))return new Date(q.getTime()+dif)}return ag}
 let ultTimer='';function pintaTimer(){const ms=Math.max(0,proxEntrega()-new Date()),h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4),sg=Math.floor(ms%6e4/1e3),txt=`${h}h ${String(m).padStart(2,'0')}m ${String(sg).padStart(2,'0')}s`;if(txt===ultTimer)return;ultTimer=txt;
  const x=tmCv.getContext('2d');x.clearRect(0,0,512,128);x.fillStyle='rgba(14,18,25,.92)';x.beginPath();x.roundRect(10,10,492,108,30);x.fill();x.strokeStyle='rgba(255,255,255,.18)';x.stroke();
  x.fillStyle='#97a3b0';x.font='700 24px system-ui,sans-serif';x.textAlign='center';x.textBaseline='alphabetic';x.fillText('PRÓXIMA ENTREGA',256,48);x.fillStyle='#fff';x.font='800 44px system-ui,sans-serif';x.fillText(txt,256,96);tmTex.needsUpdate=true}

 /* ---------- caminhão ---------- */
 const truck=new H.Group();{const bau=new H.Mesh(new RoundedBoxGeometry(1.5,.62,.62,2,.04),new H.MeshStandardMaterial({color:0x2b3442,roughness:.5}));bau.position.set(-.25,.47,0);bau.castShadow=true;
  const cab=new H.Mesh(new RoundedBoxGeometry(.5,.44,.56,2,.05),new H.MeshStandardMaterial({color:0x2d6fb4,roughness:.35,metalness:.25}));cab.position.set(.78,.38,0);
  const vid=new H.Mesh(new H.BoxGeometry(.06,.2,.44),new H.MeshStandardMaterial({color:0xbfe0ff,roughness:.08,metalness:.5}));vid.position.set(1.0,.46,0);truck.add(bau,cab,vid);
  const pm=new H.MeshStandardMaterial({color:0x0c0e11,roughness:.6});for(const[px,pz]of[[-.8,.3],[-.8,-.3],[-.3,.3],[-.3,-.3],[.75,.3],[.75,-.3]]){const w=new H.Mesh(new H.CylinderGeometry(.14,.14,.1,20).rotateX(Math.PI/2),pm);w.position.set(px,.14,pz);truck.add(w)}
  const farol=new H.PointLight(0xffe9c4,0,5,1.5);farol.position.set(1.4,.3,0);truck.add(farol);truck.userData.farol=farol;truck.userData.freios=[];
  for(const pz of[.18,-.18]){const l=new H.Mesh(new H.BoxGeometry(.03,.07,.09),new H.MeshStandardMaterial({color:0xfff2d0,emissive:0xffdf9e,emissiveIntensity:2.4}));l.position.set(1.04,.3,pz);truck.add(l);
   const f=new H.Mesh(new H.BoxGeometry(.03,.06,.08),new H.MeshStandardMaterial({color:0x5a0d10,emissive:0xe5484d,emissiveIntensity:.3}));f.position.set(-1.0,.42,pz*1.6);truck.add(f);truck.userData.freios.push(f)}
  const tampa=new H.Mesh(new H.BoxGeometry(.035,.6,.6),new H.MeshStandardMaterial({color:0x232b37,roughness:.6}));tampa.geometry.translate(0,-.3,0);tampa.position.set(-1.02,.76,0);truck.add(tampa);truck.userData.tampa=tampa;
  truck.scale.setScalar(.62);truck.visible=false;s.add(truck)}

 /* ---------- caixotes ---------- */
 function caixote(p,i){const gq=new H.Group();
  const b=new H.Mesh(new RoundedBoxGeometry(.3,.26,.3,3,.028),caixaMat(p.tipo));b.castShadow=true;gq.add(b);
  for(const[cx,cz]of[[-.15,-.15],[-.15,.15],[.15,-.15],[.15,.15]]){const q=new H.Mesh(new RoundedBoxGeometry(.034,.27,.034,2,.012),metal);q.position.set(cx,0,cz);gq.add(q)}
  const tp=new H.Mesh(new RoundedBoxGeometry(.315,.035,.315,2,.014),new H.MeshStandardMaterial({color:COR[p.tipo],roughness:.38,emissive:COR[p.tipo],emissiveIntensity:.22}));tp.position.y=.145;gq.add(tp);
  const ty=.48+(Math.floor(i/4)===1?.26:0),tg=new H.Sprite(new H.SpriteMaterial({map:texTag(NOME[p.tipo],HEX[p.tipo]),transparent:true,depthWrite:false}));tg.scale.set(.62,.2,1);tg.position.y=ty;gq.add(tg);
  gq.scale.setScalar(.95);gq.userData={id:p.id,tipo:p.tipo,tag:tg,ty,i};return gq}
 const poeiras=[];function poeira(local){const n=14,ge=new H.BufferGeometry(),ps=new Float32Array(n*3),vs=[],w=area.localToWorld(local.clone());for(let i=0;i<n;i++){const a=i/n*Math.PI*2;ps.set([w.x,w.y,w.z],i*3);vs.push([Math.cos(a)*(.5+(i%3)*.2),.3+(i%4)*.15,Math.sin(a)*(.5+(i%3)*.2)])}
  ge.setAttribute('position',new H.BufferAttribute(ps,3));const pt=new H.Points(ge,new H.PointsMaterial({color:0xb9a381,size:.05,transparent:true,depthWrite:false}));s.add(pt);poeiras.push({pt,ge,ps,vs,t:0})}

 /* ---------- estado ---------- */
 let CX=new Map(),rodada=null,entregando=false,tE=0,apresentou=false,pend=0,efeitos=[],pilha={reel:0,carrossel:0,stories:0};
 const PIL={reel:new H.Vector3(1.55,.08,-.95),carrossel:new H.Vector3(1.55,.08,-.3),stories:new H.Vector3(1.55,.08,.4)};
 const pendentes=()=>[...CX.values()].filter(q=>q.visible&&!q.userData.fim);
 function colocaParado(q,i){q.visible=true;q.position.copy(GRID[i]);q.rotation.y=Math.PI/2;q.userData.chao=-1}

 o.tick=(dt,t,livre)=>{const now=t/1000;
  if(entregando){const tt=now-tE,e=su(0,3.4,tt),bz=u=>{const a1=-14+10*u,b1=4.2+.8*u,a2=-4+6.5*u,b2=5.0-1.9*u;return[a1+(a2-a1)*u,b1+(b2-b1)*u]},[bx,bzz]=bz(e),[tx2,tz2]=bz(Math.min(1,e+.012));truck.position.set(bx,YC,bzz);if(e<1)truck.rotation.y=Math.atan2(-(tz2-bzz),tx2-bx);
   truck.userData.farol.intensity=3.2*(1-su(9,10,tt));truck.userData.freios.forEach(f=>f.material.emissiveIntensity=.3+2.4*su(2.6,3.2,tt)*(1-su(6.6,7,tt)));truck.userData.tampa.rotation.z=-1.9*(su(3.5,3.95,tt)-su(6.5,6.9,tt));
   let i=0;for(const q of CX.values()){if(q.userData.fim)continue;const i0=3.9+i*.3,v=su(i0,i0+.55,tt);if(tt>i0){q.visible=true;if(q.userData.chao==null){const org=area.worldToLocal(new H.Vector3(truck.position.x-.65,.5,truck.position.z));q.position.lerpVectors(org,GRID[i],v);q.position.y=org.y*(1-v)+GRID[i].y*v+Math.sin(v*Math.PI)*.75;q.rotation.y=(i%2?1:-1)*(1-v)*2+Math.PI/2*v;if(v>=1){q.userData.chao=now;poeira(GRID[i])}}}i++}
   if(tt>7.1){const w=su(7.1,10.2,tt);truck.position.set(2.5+15*w,YC,3.1-.4*w-1.1*w*w);truck.rotation.y=-.1-.15*w;if(w>=1){truck.visible=false;entregando=false}}
   if(tt>4&&!apresentou&&rodada){apresentou=true;ui.apresentou?.(rodada.id)}}
  for(const q of CX.values()){if(q.userData.chao>0&&!q.userData.fim){const d=now-q.userData.chao;q.scale.y=.95*(1-.2*Math.exp(-d*6)*Math.cos(d*22))}if(q.visible&&!q.userData.fim)q.userData.tag.position.y=q.userData.ty+.025*Math.sin(now*2.1+q.userData.i)}
  {const wp=area.getWorldPosition(new H.Vector3()),dc=c.position.distanceTo(wp),f=Math.min(1,Math.max(.55,dc/9.5));for(const q of CX.values()){const tg=q.userData.tag;if(tg?.visible)tg.scale.set(.62*f,.2*f,1)}}
  pend=pendentes().length;aro.material.opacity=pend?(.4+.3*Math.sin(now*2.6)):Math.max(0,aro.material.opacity-.02);
  // com caixote pendente ou caminhão na pista, a cena desacelera e olha pro canteiro
  if((pend||entregando)&&!livre&&ui.livre()){const alvoAl=AL_AREA+Math.round((o.al-AL_AREA)/(Math.PI*2))*(Math.PI*2);o.al+=(alvoAl-o.al)*.03;const mob=o.guts.mob();o.alvoExt=entregando?{y:-.14,d:mob?13.8:11.2,s:1.0}:{y:-.06,d:mob?10.6:8.8,s:1.25}}
  else if(o.alvoExt)o.alvoExt=null;
  if(tmSp.visible)pintaTimer();
  for(let k=efeitos.length-1;k>=0;k--)if(efeitos[k](dt))efeitos.splice(k,1);
  for(let k=poeiras.length-1;k>=0;k--){const p=poeiras[k];p.t+=dt;const u=p.t/.7,b=p.ge.attributes.position;for(let i=0;i<14;i++)b.setXYZ(i,p.ps[i*3]+p.vs[i][0]*u*.35,p.ps[i*3+1]+p.vs[i][1]*u*.3-u*u*.12,p.ps[i*3+2]+p.vs[i][2]*u*.35);b.needsUpdate=true;p.pt.material.opacity=Math.max(0,.75*(1-u));if(u>=1){s.remove(p.pt);poeiras.splice(k,1)}}};

 /* ---------- toque: botão de adiantar e caixotes ---------- */
 const ray=new H.Raycaster(),vv=new H.Vector2();
 o.antesDoToque=e=>{const b=cv.getBoundingClientRect();vv.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(vv,c);
  if(btSp.visible&&ray.intersectObject(btSp,false).length){ui.aoAdiantar();return true}
  const vivos=pendentes();if(!vivos.length)return false;const h=ray.intersectObjects(vivos,true)[0];if(!h)return false;let gq=h.object;while(gq.parent&&gq.userData.id===undefined)gq=gq.parent;ui.aoAbrir(gq.userData.id);return true};

 /* ---------- saídas: usada vai pra pilha, descartada some ---------- */
 function usada(q){q.userData.fim=1;q.userData.tag.visible=false;const k=q.userData.tipo,de=q.position.clone(),para=PIL[k].clone();para.y=.08+pilha[k]*.27;pilha[k]++;let u=0;
  efeitos.push(dt=>{u=Math.min(1,u+dt/.7);const e2=u*u*(3-2*u);q.position.lerpVectors(de,para,e2);q.position.y=de.y*(1-e2)+para.y*e2+Math.sin(e2*Math.PI)*.55;if(u>=1)poeira(para);return u>=1})}
 function some(q){q.userData.fim=1;q.userData.tag.visible=false;const y0=q.position.y;let u=0;efeitos.push(dt=>{u=Math.min(1,u+dt/.6);q.position.y=y0-.5*u;q.scale.setScalar(.95*(1-u*.92));if(u>=1){q.visible=false;area.remove(q)}return u>=1})}
 function fimTalvez(){const n=pendentes().length;tmSp.visible=btSp.visible=n===0&&!entregando&&!!rodada;if(tmSp.visible){ultTimer='';pintaTimer()}}

 /* ---------- dados: as ideias sugeridas viram caixotes ---------- */
 o.canteiro=({pautas,rodada:r})=>{const ideias=pautas.filter(p=>p.status==='sugerida'&&p.tipo!=='stories').slice(0,8);const porId=new Map(pautas.map(p=>[p.id,p]));
  if(r&&r.id!==rodada?.id){rodada=r;apresentou=!!r.apresentada_em;carimbo=carimboDe(r.entregue_em)}else if(!r)rodada=null;
  // quem saiu da mesa: decidida (fila ou lixo) ou apagada
  for(const[id,q]of CX){if(ideias.some(p=>p.id===id)||q.userData.fim)continue;const p=porId.get(id);if(p&&(p.status==='pronta'||p.status==='gravada'||p.status==='publicada'))usada(q);else some(q)}
  const novas=ideias.filter(p=>!CX.has(p.id));
  const chega=novas.length>0&&!!r&&!!r.entregue_em&&!r.apresentada_em&&!calmo&&novas.some(p=>p.rodada_id===r.id);
  novas.forEach(p=>{const i=[...CX.values()].filter(q=>!q.userData.fim).length;const q=caixote(p,i);q.visible=false;area.add(q);CX.set(p.id,q);if(!chega)colocaParado(q,i)});
  // caixotes já decididos saem do mapa quando a animação deles acabou e a lista mudou de novo
  for(const[id,q]of CX)if(q.userData.fim&&!q.visible)CX.delete(id);
  if(chega&&!entregando){entregando=true;truck.visible=true;tE=performance.now()/1000;tmSp.visible=btSp.visible=false}
  if(!chega)fimTalvez();
  if(calmo)o.des();else o.vai()};
 o.canteiroPendentes=()=>pendentes().length;
 return o}
