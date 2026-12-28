// ─────────────────────────────────────────────────────────────────────────────
// Shader do orbe do Gideon: estrela, anéis áureos prateados e cristal fino.
// A posição dos anéis chega pronta em uM/uR/uT (ver orbe-cristal-aneis.ts).
// Saída em alfa pré-multiplicado: fora da luz, dos anéis e do vidro é transparente.
// ─────────────────────────────────────────────────────────────────────────────

export const ORBE_VERT = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }
`;

export const ORBE_FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTempo;     // relógio real (s)
uniform float uEnergia;   // 0..1 hover
uniform float uPensa;     // 0..1 pensando
uniform float uClaro;     // 0 = tema escuro, 1 = claro; no meio, os dois desenhos se fundem
uniform float uRaio;      // raio do vidro em relação à metade do quadro
uniform mat3 uM[5];       // orientação de cada anel
uniform float uR[5];      // raio de cada anel
uniform float uT[5];      // espessura de cada anel
out vec4 fragColor;

// ── ruído simplex 3D (Ashima / Stefan Gustavson, MIT) ──
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

// Pensando: a cada ~2,6 s a estrela solta uma onda de luz
float pulsoFase(){ return fract(uTempo*0.38); }

// ── Anéis ──
float cenaAneis(vec3 p){
  float d=1e9;
  for(int k=0;k<5;k++){ vec3 l=uM[k]*p; vec2 w=vec2(length(l.xz)-uR[k], l.y); d=min(d, length(w)-uT[k]); }
  return d;
}
vec3 ambiente(vec3 dir, bool claro){
  if (claro) {
    // estúdio branco: prata clara, com uma linha fina mais escura que desenha o metal
    vec3 c = mix(vec3(0.58,0.62,0.70), vec3(0.98,0.99,1.0), smoothstep(-0.55,0.75,dir.y));
    c -= vec3(0.30,0.28,0.24)*exp(-pow((dir.y+0.08)*9.0,2.0));
    c += vec3(1.0)*pow(max(dot(dir, normalize(vec3(-0.45,0.7,0.55))),0.0), 60.0)*0.8;
    return c;
  }
  // estúdio: céu claro, chão escuro, uma faixa de luz no horizonte
  vec3 c = mix(vec3(0.03,0.035,0.05), vec3(0.92,0.95,1.0), smoothstep(-0.35,0.85,dir.y));
  c += vec3(1.0)*exp(-pow(dir.y*7.0,2.0))*0.55;
  c += vec3(1.0)*pow(max(dot(dir, normalize(vec3(-0.45,0.7,0.55))),0.0), 80.0)*3.0;
  c += vec3(0.55,0.75,1.0)*pow(max(dot(dir, normalize(vec3(0.7,-0.2,0.6))),0.0), 30.0)*0.8;
  return c;
}
// Um só cálculo de forma; a cor sai para cada tema pedido (rgb pré-multiplicado).
void aneis(vec2 q, float pxw, out vec4 escuro, out vec4 claro){
  escuro = vec4(0.0); claro = vec4(0.0);
  if (length(q) > 0.95) return;
  vec3 ro = vec3(q, 2.0), rd = vec3(0.0,0.0,-1.0);
  float tt=0.0, dmin=1e9; vec3 pmin=ro;
  for(int i=0;i<64;i++){
    vec3 p = ro + rd*tt;
    float d = cenaAneis(p);
    if (d < dmin){ dmin=d; pmin=p; }
    if (d < 0.0004 || tt > 4.0) break;
    tt += d;
  }
  float cob = smoothstep(pxw, 0.0, dmin);
  if (cob <= 0.0) return;
  const vec2 e = vec2(0.0015,-0.0015);
  vec3 nn = normalize(e.xyy*cenaAneis(pmin+e.xyy) + e.yyx*cenaAneis(pmin+e.yyx) + e.yxy*cenaAneis(pmin+e.yxy) + e.xxx*cenaAneis(pmin+e.xxx));
  vec3 rf = reflect(rd, nn);
  float fres = 0.62 + 0.38*pow(1.0 - max(dot(nn,-rd),0.0), 5.0);
  vec3 tom = fres * vec3(0.94,0.96,1.0);
  vec3 col = vec3(0.0);
  // luz da estrela refletida nas faces internas
  float paraCentro = max(dot(nn, -normalize(pmin+1e-4)), 0.0);
  col += vec3(0.30,0.55,1.0) * paraCentro * exp(-length(pmin)/0.35) * 0.9;
  float fundo = 1.0 - 0.25*smoothstep(0.0,-0.8,pmin.z);
  col *= fundo; tom *= fundo;   // anéis mais ao fundo um pouco mais escuros
  col += vec3(0.75,0.88,1.0) * paraCentro * exp(-length(pmin)/0.22) * 0.6;
  // Pensando: a onda de luz acende cada anel quando passa pelo raio dele
  float ph = pulsoFase();
  float onda = exp(-pow((length(pmin)-ph*0.95)/0.07, 2.0)) * (1.0-ph) * uPensa;
  col += vec3(0.65,0.85,1.0) * onda * 3.6;
  col += vec3(0.35,0.60,1.0) * uPensa * 0.18;
  if (uClaro < 1.0) escuro = vec4((ambiente(rf,false)*tom + col)*cob, cob);
  if (uClaro > 0.0) claro = vec4((ambiente(rf,true)*tom + col)*cob, cob);
}

// ── Estrela ──
vec3 estrela(vec2 q){
  float d = length(q);
  float ph = pulsoFase();
  float flash = exp(-ph*7.0) * uPensa;
  float pulso = 1.0 + 0.07*sin(uTempo*1.3) + 0.12*uEnergia + flash*1.6 + uPensa*0.30;
  vec3 c = vec3(0.95,0.98,1.0)*(exp(-d*d/0.0045)*4.2 + exp(-d/0.075)*1.15)*pulso;
  c += vec3(0.30,0.58,1.0)*exp(-d/0.26)*0.80*pulso;
  // raios finos (cruz + diagonais suaves), girando devagar
  float a0 = uTempo*0.04;
  vec2 s1 = mat2(cos(a0),-sin(a0),sin(a0),cos(a0))*q;
  vec2 s2 = mat2(0.7071,-0.7071,0.7071,0.7071)*s1;
  float raios = exp(-abs(s1.y)*160.0)*exp(-abs(s1.x)*6.5) + exp(-abs(s1.x)*160.0)*exp(-abs(s1.y)*6.5);
  raios += 0.45*(exp(-abs(s2.y)*200.0)*exp(-abs(s2.x)*11.0) + exp(-abs(s2.x)*200.0)*exp(-abs(s2.y)*11.0));
  c += vec3(0.85,0.93,1.0) * raios * 1.5 * pulso;
  c += vec3(0.35,0.62,1.0) * exp(-pow((d-ph*0.95)/0.06,2.0)) * (1.0-ph) * uPensa * 0.75;
  c += vec3(0.25,0.50,1.0) * exp(-d/0.45) * uPensa * 0.22;
  return c;
}

// ── Cristal ──
// O cristal gira devagar; trechos da borda ficam quase invisíveis, como vidro de verdade
float giroBolha(){ return uTempo*0.11; }
float mascaraBorda(vec2 u, float desloc){
  float a = atan(u.y,u.x) - giroBolha() + desloc;
  float n = 0.65*sin(a) + 0.45*sin(2.0*a + 1.3) + 0.35*snoise(vec3(cos(a)*1.4, sin(a)*1.4, uTempo*0.04 + desloc));
  return 0.06 + 0.94*smoothstep(-0.30, 0.70, n);
}
vec3 vidroCristal(vec2 u, float r, vec2 n, float px){
  float rr = min(r, 0.999);
  vec3 v = vec3(0.0);
  float mA = mascaraBorda(u, 0.0), mB = mascaraBorda(u, 2.4);
  float ph = pulsoFase();
  float acende = exp(-pow((ph-0.80)/0.09,2.0)) * uPensa;   // a onda chega à borda e o cristal acende
  mA = mix(mA, 1.0, acende*0.8); mB = mix(mB, 1.0, acende*0.8);
  float fio = exp(-pow((1.0-r)/(0.0035+0.9*px),2.0));
  v += vec3(0.92,0.97,1.0)*fio*1.6*mA*(1.0+acende*1.2);
  v += vec3(0.45,0.70,1.0)*fio*acende*1.5;
  float w = 0.0035+0.7*px;   // dispersão: três fios coloridos logo dentro do aro
  v += vec3(exp(-pow((r-0.986)/w,2.0)), exp(-pow((r-0.979)/w,2.0)), exp(-pow((r-0.972)/w,2.0))) * vec3(0.55,0.35,0.70) * mA;
  v += vec3(0.80,0.90,1.0)*exp(-pow((r-0.955)/(0.003+0.7*px),2.0))*0.40*mB;
  v += vec3(0.70,0.85,1.0)*pow(rr,14.0)*0.20*mA;
  float g = giroBolha();   // reflexos internos que giram com a bolha
  float i1 = exp(-pow((r-0.925)/(0.005+0.6*px),2.0)) * smoothstep(0.86,0.995, dot(n, vec2(cos(g+2.2), sin(g+2.2))));
  float i2 = exp(-pow((r-0.895)/(0.004+0.6*px),2.0)) * smoothstep(0.90,0.997, dot(n, vec2(cos(g-1.0), sin(g-1.0))));
  v += vec3(0.85,0.93,1.0)*(i1*0.55 + i2*0.35);
  vec2 desloca = vec2(0.02,-0.015)*uEnergia*sin(uTempo*2.0);
  vec2 nn = normalize(u + desloca);
  float arco = exp(-pow((r-0.86)/(0.016+0.6*px),2.0)) * smoothstep(0.80,0.985,dot(nn, normalize(vec2(-0.55,0.83))));
  v += vec3(1.0)*arco*1.7;
  float arco2 = exp(-pow((r-0.80)/(0.008+0.6*px),2.0)) * smoothstep(0.90,0.995,dot(nn, normalize(vec2(-0.48,0.88))));
  v += vec3(1.0)*arco2*0.9;
  vec2 gp = u - vec2(-0.30,0.70) - desloca;
  v += vec3(1.0)*(smoothstep(0.035,0.0,length(gp)) + exp(-abs(gp.x)*90.0)*exp(-abs(gp.y)*18.0)*0.6 + exp(-abs(gp.y)*90.0)*exp(-abs(gp.x)*18.0)*0.6)*1.2;
  float arco3 = exp(-pow((r-0.92)/(0.010+0.6*px),2.0)) * smoothstep(0.75,0.98,dot(n, normalize(vec2(0.55,-0.83))));
  v += vec3(0.75,0.90,1.0)*arco3*0.9;
  return v;
}

void main(){
  float m = min(uRes.x,uRes.y);
  vec2 u = (gl_FragCoord.xy-0.5*uRes)/(0.5*m)/uRaio;
  float r = length(u);
  float px = 2.0/(m*uRaio);
  if (r > 1.0+2.0*px){ fragColor = vec4(0.0); return; }

  float rr = min(r,0.999);
  vec2 n = u/max(r,1e-4);
  float z = sqrt(1.0-rr*rr);
  // lente do cristal + ondulação leve no hover + irregularidade que gira com a bolha
  float onda = sin(rr*11.0 - uTempo*2.4)*0.5 + sin(atan(u.y,u.x)*3.0 + uTempo*1.7)*0.5;
  vec2 q = u*(0.86 + 0.40*pow(rr,3.0)) + n*(1.0-z)*0.06 + n*onda*0.028*uEnergia*(0.3+rr);
  float gb = giroBolha();
  q += vec2(cos(gb), sin(gb)) * pow(rr,3.0) * 0.025;

  vec3 col = estrela(q);
  vec4 anE, anC;
  aneis(q, px*0.9, anE, anC);
  vec3 vidro = vidroCristal(u, r, n, px);
  float dentro = clamp((1.0+px-r)/(2.0*px),0.0,1.0);
  vec4 temaClaro = vec4(0.0), temaEscuro = vec4(0.0);

  if (uClaro > 0.0) {
    vec3 c; float al; vec4 an = anC;
    // Tema claro: luz em degradê azul suave, cristal só em fios finos
    vec3 ch = 1.0-exp(-col*(1.5-0.55*uPensa)); float Lc = max(ch.r,max(ch.g,ch.b));
    float aG = smoothstep(0.06+0.10*uPensa, 0.97, Lc);
    aG = aG*aG*(3.0-2.0*aG) * 0.92;
    vec3 corG = mix(vec3(0.36,0.56,0.98), vec3(0.70,0.83,1.0), smoothstep(0.45,0.90,Lc));
    corG = mix(corG, vec3(1.0), smoothstep(0.88,1.0,Lc));
    c = corG*aG; al = aG;
    float veu = 0.07*pow(rr,9.0) + 0.035*smoothstep(0.55,1.0,r)*smoothstep(0.0,0.9,dot(n, normalize(vec2(0.35,-0.94))));
    c += vec3(0.52,0.60,0.74)*veu*(1.0-al); al += veu*(1.0-al);
    c = an.rgb + c*(1.0-an.a); al = an.a + al*(1.0-an.a);
    float mA = mascaraBorda(u, 0.0), mB = mascaraBorda(u, 2.4);
    float w = 0.0030 + 0.8*px;
    float fio = exp(-pow((1.0-r)/w,2.0)) * (0.30 + 0.70*mA);
    float fio2 = exp(-pow((r-0.955)/(0.0025+0.7*px),2.0)) * mB * 0.35;
    float aF = clamp(fio*0.62 + fio2, 0.0, 1.0);
    c = vec3(0.40,0.48,0.62)*aF + c*(1.0-aF); al = aF + al*(1.0-aF);
    vec3 prisma = vec3(exp(-pow((r-0.986)/w,2.0)), exp(-pow((r-0.979)/w,2.0)), exp(-pow((r-0.972)/w,2.0))) * mA;
    vec3 corP = vec3(1.0,0.55,0.75)*prisma.r + vec3(0.45,0.85,0.75)*prisma.g + vec3(0.45,0.55,1.0)*prisma.b;
    float aP = clamp((prisma.r+prisma.g+prisma.b)*0.16, 0.0, 0.4);
    c = corP*aP + c*(1.0-aP); al = aP + al*(1.0-aP);
    vec3 h = 1.0-exp(-vidro); float aH = max(h.r,max(h.g,h.b)) * 0.95;
    vec3 corH = mix(vec3(1.0), h/max(aH,1e-3), 0.5);
    c = corH*aH + c*(1.0-aH); al = aH + al*(1.0-aH);
    float sombraArco = exp(-pow((r-0.83)/0.035,2.0)) * smoothstep(0.80,0.985,dot(n, normalize(vec2(-0.55,0.83)))) * 0.10;
    c = c*(1.0-sombraArco) + vec3(0.55,0.62,0.75)*sombraArco*(1.0-al); al = al + sombraArco*(1.0-al);
    temaClaro = vec4(min(c, vec3(1.0)), clamp(al, 0.0, 1.0));
  }
  if (uClaro < 1.0) {
    vec3 c; float al; vec4 an = anE;
    // Tema escuro: só luz, metal e vidro; o resto é transparente
    c = 1.0-exp(-col); al = max(c.r,max(c.g,c.b));
    vec3 anel = an.rgb*1.25;
    c = anel + c*(1.0-an.a); al = an.a + al*(1.0-an.a);
    vec3 g = 1.0-exp(-vidro); float Lg = max(g.r,max(g.g,g.b));
    c = c*(1.0-Lg) + g*Lg; al = al + (1.0-al)*Lg;
    temaEscuro = vec4(min(c, vec3(1.0)), clamp(al, 0.0, 1.0));
  }
  fragColor = mix(temaEscuro, temaClaro, uClaro) * dentro;
}
`;
