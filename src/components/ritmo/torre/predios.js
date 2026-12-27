/* eslint-disable */
// @ts-nocheck
// Seis prédios. p(u,t) devolve a planta: u dá a volta (0 a 1), t sobe (0 a 1). Sempre 72 pontos, 12 por peça da semana.
const TAU=Math.PI*2,NP=72;
const poli=(P,j)=>{const e=NP/P.length,k=Math.floor(j/e),u=(j%e)/e,a=P[k],b=P[(k+1)%P.length];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]};
const ret=(x,z,a,b)=>[[x+a,z-b],[x+a,z+b],[x-a,z+b],[x-a,z-b]];
const asa=(n,i)=>{let m=0;for(let q=0;q<18;q++)if(q%3===n&&i>=4+q*2.55)m++;return 1.14-.142*m};
const BL=[[0,.98,.8,0,0],[10,.84,.88,.17,-.1],[19,.84,.7,-.16,.1],[28,.7,.76,.15,.1],[37,.64,.58,-.12,-.08],[45,.48,.52,.07,.05]];
export const PREDIOS={
 curva:{n:'Curva',g:.6,d:'Gira suave enquanto sobe.',pil:[0,24,48],mastro:1.9,p:(j,t)=>{const a=j/NP*TAU,r=(1.02-.7*Math.pow(t,1.45))*(1+.15*Math.cos(3*a)),w=a+t*2.7;return[r*Math.cos(w),r*Math.sin(w)]}},
 degraus:{n:'Degraus',g:.2,d:'Três alas que recuam aos poucos.',deg:1,mastro:2.3,p:(j,t)=>{const k=Math.floor(j/24),q=j%24,L=asa(k,Math.round(t*52)),h=.25,th=k*TAU/3+.35,ci=h/Math.tan(Math.PI/3);let x,z;if(q<8){x=ci+(L-ci)*q/8;z=-h}else if(q<16){const f=-Math.PI/2+Math.PI*(q-8)/8;x=L+h*.8*Math.cos(f);z=h*Math.sin(f)}else{x=L-(L-ci)*(q-16)/8;z=h}return[x*Math.cos(th)-z*Math.sin(th),x*Math.sin(th)+z*Math.cos(th)]}},
 vela:{n:'Vela',d:'Costas retas e frente que se curva.',pil:[0,24],mastro:1.7,mz:-.66,g:1.95,p:(j,t)=>{const W=.92*(1-.35*Math.pow(t,2.4)),D=1.78*Math.pow(1-Math.pow(t,1.6),.85)+.16,z=-.72;if(j<24)return[W-2*W*j/24,z];const f=Math.PI*(j-24)/48;return[-W*Math.cos(f),z+D*Math.pow(Math.sin(f),.85)]}},
 torcao:{n:'Torção',g:.4,d:'Escolhida. Gira 100 graus até o topo.',pil:[9,27,45,63],mastro:0,p:(j,t)=>{const a=j/NP*TAU,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),r=(.84-.2*t)/Math.pow(Math.pow(c,8)+Math.pow(s,8),1/8),w=a+t*1.75+.3;return[r*Math.cos(w),r*Math.sin(w)]}},
 blocos:{n:'Blocos',g:.62,d:'Volumes retos, deslocados entre si.',deg:1,reto:1,mastro:0,p:(j,t)=>{const i=Math.round(t*52);let b=BL[0];for(const x of BL)if(i>=x[0])b=x;return poli(ret(b[3],b[4],b[1],b[2]),j)}},
 gemeas:{n:'Gêmeas',g:.42,d:'Duas torres ligadas, uma mais alta.',deg:1,reto:1,mastro:0,ter:(j,t)=>poli(t*52<41?ret(0,0,.98,.8):ret(.575,0,.405,.8),j),p:(j,t)=>{const a=.98,g=.17,h=.8,b=.3;return poli(t*52<41?[[a,-h],[a,h],[g,h],[g,b],[-g,b],[-g,h],[-a,h],[-a,-h],[-g,-h],[-g,-b],[g,-b],[g,-h]]:ret((a+g)/2,0,(a-g)/2,h),j)}}};
export const planta=(v,t)=>Array.from({length:NP},(_,j)=>PREDIOS[v].p(j,t));
export const plantaTer=(v,t)=>PREDIOS[v].ter?Array.from({length:NP},(_,j)=>PREDIOS[v].ter(j,t)):planta(v,t);
export const centro=P=>{let x=0,z=0;for(const p of P){x+=p[0];z+=p[1]}return[x/P.length,z/P.length]};
// empurra o contorno para fora por uma distância fixa
export function desloca(P,d){const n=P.length;let A=0;P.forEach((p,j)=>{const q=P[(j+1)%n];A+=p[0]*q[1]-q[0]*p[1]});const s=A>0?1:-1;return P.map((p,j)=>{const a=P[(j-1+n)%n],b=P[(j+1)%n],l1=Math.hypot(p[0]-a[0],p[1]-a[1])||1,l2=Math.hypot(b[0]-p[0],b[1]-p[1])||1,x1=(p[1]-a[1])/l1*s,z1=-(p[0]-a[0])/l1*s,x2=(b[1]-p[1])/l2*s,z2=-(b[0]-p[0])/l2*s;let x=x1+x2,z=z1+z2;const l=Math.hypot(x,z)||1;x/=l;z/=l;const k=(typeof d==='function'?d(j,p):d)/Math.max(.6,x*x1+z*z1);return[p[0]+x*k,p[1]+z*k]})}
