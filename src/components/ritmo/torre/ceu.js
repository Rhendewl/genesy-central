/* eslint-disable */
// @ts-nocheck
import * as H from 'three';
// Céu da torre: cores por hora (Fortaleza e João Pessoa: sol nasce ~5h20 e se põe ~17h30), nuvens, estrelas e chuva.
const hx=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255],lp=(a,b,u)=>a+(b-a)*u,l3=(a,b,u)=>a.map((x,i)=>lp(x,b[i],u));
// hora, zênite, horizonte, chão, dia (0 a 1), crepúsculo (0 a 1)
const K=[[0,0x05080f,0x121d2d,0x090d13,0,0],[4.5,0x060a14,0x18243a,0x0a0e15,0,0],[5.3,0x26365c,0xd98a6a,0x33313a,.28,1],[6.6,0x3f6ea8,0xecc9a4,0x7f8283,.8,.45],[9,0x2f6fb8,0xa9cbe6,0x8c979c,1,0],[15,0x2f6fb8,0xa9cbe6,0x8c979c,1,0],[16.7,0x4672a8,0xf0c790,0x86817a,.85,.5],[17.6,0x2c3260,0xec8050,0x43394a,.32,1],[18.4,0x111b3a,0x46507c,0x171c2a,.08,.5],[19.3,0x05080f,0x121d2d,0x090d13,0,0],[24,0x05080f,0x121d2d,0x090d13,0,0]];
export function hora(h,ch,escuro){h=((h%24)+24)%24;let i=0;while(K[i+1][0]<h)i++;const a=K[i],b=K[i+1],u=(h-a[0])/(b[0]-a[0]);let top=l3(hx(a[1]),hx(b[1]),u),hor=l3(hx(a[2]),hx(b[2]),u),ch0=l3(hx(a[3]),hx(b[3]),u);const dia=lp(a[4],b[4],u),crep=lp(a[5],b[5],u);
 const k=escuro?lp(1,.62,dia):1;top=top.map(x=>x*k);hor=hor.map(x=>x*k);ch0=ch0.map(x=>x*k);if(!escuro){top=l3(top,[1,1,1],.16*dia);hor=l3(hor,[1,1,1],.34*dia);ch0=l3(ch0,[1,1,1],.4*dia)}
 const cz=[.30,.35,.41].map(x=>x*lp(.3,escuro?.95:1.7,dia)+.02),cs=cz.map(x=>x*1.35);top=l3(top,cz.map(x=>x*.72),ch*.9);hor=l3(hor,cs,ch*.72);ch0=l3(ch0,cz.map(x=>x*.6),ch*.6);
 const sobe=h>5.2&&h<17.9,s=sobe?(h-5.2)/12.7:(((h-18.2)+24)%24)/11;return{top,hor,chao:ch0,dia,crep,noite:1-dia,brilho:lp(.3,escuro?.62:1.1,dia),sol:sobe,s,pos:[.28+.46*s,.37+(sobe?.5:.44)*Math.sin(Math.PI*Math.min(1,Math.max(0,s)))],cor:sobe?l3([1,.96,.86],[1,.55,.25],crep):[.62,.7,.86]}}
export function fazCeu(U){Object.assign(U,{cT:{value:new H.Vector3},cH:{value:new H.Vector3},cG:{value:new H.Vector3},cS:{value:new H.Vector3},pS:{value:new H.Vector2},uN:{value:1},uK:{value:0},uC:{value:0},uB:{value:.5},uA:{value:1.6},uG:{value:0},uM:{value:0}});
 const q=new H.Mesh(new H.PlaneGeometry(2,2),new H.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:U,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',fragmentShader:`varying vec2 v;uniform vec3 cT;uniform vec3 cH;uniform vec3 cG;uniform vec3 cS;uniform vec2 pS;uniform float uN;uniform float uK;uniform float uC;uniform float uA;uniform float uG;uniform float uT;uniform float uM;
 float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
 float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
 void main(){float y=(v.y-.34)/.66,yc=clamp(y,0.,1.);vec3 c=mix(cH,cT,pow(yc,.62));vec2 d=(v-pS)*vec2(uA,1.);float r=length(d),cl=1.-uC;
 vec2 g=vec2((v.x-.5)*uA+uG*.12,v.y)*95.;vec2 gi=floor(g);float e=h(gi);vec2 o=fract(g)-.5-(vec2(h(gi+7.),h(gi+13.))-.5)*.7;c+=step(.955,e)*smoothstep(.09,.0,length(o))*(.55+.45*sin(uT*1.6+e*400.))*uN*uN*cl*smoothstep(.12,.55,y)*vec3(.85,.92,1.);
 float dentro=smoothstep(-.03,.03,y);c+=cS*(exp(-r*4.2)*mix(.12,.5,uK)*uM+exp(-r*7.)*.16*(1.-uM))*cl*dentro;c=mix(c,mix(cS,vec3(1.),.35*uM),smoothstep(mix(.021,.03,uM),mix(.018,.026,uM),r)*cl*dentro*mix(.85,1.,uM));
 float w=1./(yc+.2);vec2 p=vec2((v.x-.5)*uA*w+uG*.35,w*1.15)*1.25+vec2(uT*.02,uT*.006);float f=fb(p),lo=mix(.52,.2,uC),a=smoothstep(lo,lo+.32,f)*smoothstep(.0,.2,y)*mix(.62,.96,uC),luz=smoothstep(.15,.75,fb(p*1.02+vec2(.12,-.1)));
 float borda=smoothstep(lo,lo+.12,f)-smoothstep(lo+.12,lo+.5,f);vec3 nv=mix(mix(mix(cH,vec3(1.),.55)*mix(.8,1.,cl),cT*.95+cH*.25,luz*.7),cT*1.3+cH*.45,uN);nv+=cS*(.35+.65*uK)*uM*borda*cl*(1.-uN);nv-=vec3(.06,.05,.04)*(1.-luz)*(1.-uN)*cl;nv=mix(nv,mix(cT*.75,cH*1.05,1.-luz),uC);c=mix(c,nv,a);
 float halo=exp(-r*2.2)*.22*uM*cl*dentro*(1.-uN);c+=cS*halo;
 c=mix(c,mix(cH,cG,.55),smoothstep(.03,-.1,y));c=mix(c,cG,smoothstep(-.05,-.42,y));c+=(h(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}`}));q.renderOrder=-20;q.frustumCulled=false;
 const M=900,ps=new Float32Array(M*6),fx=new Float32Array(M*4);for(let i=0;i<M;i++){const x=(Math.random()-.5)*15,z=(Math.random()-.5)*13+3,y=Math.random()*14,v=11+Math.random()*5;for(let j=0;j<2;j++){ps.set([x,y,z],(i*2+j)*3);fx.set([j,v],(i*2+j)*2)}}
 const g=new H.BufferGeometry();g.setAttribute('position',new H.BufferAttribute(ps,3));g.setAttribute('fx',new H.BufferAttribute(fx,2));const ch=new H.LineSegments(g,new H.ShaderMaterial({transparent:true,depthWrite:false,uniforms:U,vertexShader:'attribute vec2 fx;uniform float uT;varying float a;void main(){vec3 p=position;p.y=mod(p.y-uT*fx.y,14.)-.4+fx.x*.34;p.x+=fx.x*.035;a=fx.x;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:'uniform float uC;uniform float uN;varying float a;void main(){gl_FragColor=vec4(mix(vec3(.93,.96,1.),vec3(.6,.7,.82),uN),uC*uC*.36*(1.-a*.7));}'}));ch.frustumCulled=false;ch.renderOrder=20;
 return{q,ch}}
