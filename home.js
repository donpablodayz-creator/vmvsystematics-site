/* VMV Systematics. Le temps descend : chaque ligne est une idée, chaque plan un contrôle.
   WebGL2 direct, sans librairie ni requête externe. 28 unités de scène = une hauteur d'écran. */
(() => {
"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const root=document.documentElement;

/* ---------- langue, contact ---------- */
const FR={title:"VMV Systematics — Trading pour compte propre",meta:"VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.",
contact:"Contact",contactLong:"Contacter la société",scroll:"Faites défiler",legal:"Mentions légales",
h0a:"Recherche quantitative.",h0b:"Exécution systématique.",p0:"VMV Systematics est une société de trading pour compte propre. Nous cherchons, construisons et exploitons nos propres modèles, avec notre propre capital.",
h1:"Tout part de gens qui connaissent les marchés.",p1:"Nous cherchons des comportements qui ont une raison d’exister : des contraintes, des flux, des habitudes qui reviennent. Poser la bonne question, c’est la part que nous ne déléguons jamais.",
h2:"L’IA lui donne l’échelle.",p2:"Nos machines transforment une question en centaines de modèles candidats, sur plusieurs marchés et plusieurs horizons. Une ampleur de recherche qu’aucune équipe ne couvrirait à la main.",
h3:"Le temps en efface la plupart.",p3:"Chaque modèle est jugé sur des marchés qu’il n’a jamais vus. L’exigence est la même pour tous, et elle est fixée avant de voir le résultat.",
h4:"Les coûts en effacent encore.",p4:"Nous facturons à un modèle tout ce que le marché nous facturera. Si l’avantage ne survit pas à l’addition, ce n’en était pas un.",
h5:"Nous sommes difficiles à impressionner.",p5:"Un excellent backtest, c’est là que nos questions commencent. Chaque essai est compté, et plus nous cherchons, plus la barre monte.",
h6:"Propulsé par l’IA. Sous responsabilité humaine.",p6:"Aucun modèle n’engage notre capital tant que l’un de nous ne sait pas expliquer pourquoi il le devrait. Ce qui reste sur cette page a mérité cette discussion.",
h7:"Conçus pour fonctionner ensemble.",p7:"Nous combinons des stratégies qui se comportent différemment les unes des autres. Quand l’une se tait, les autres continuent.",
h8:"Le risque se décide en premier.",p8:"Les limites sont fixées avant le premier ordre, et elles ne se négocient pas. Durer passe avant n’importe quelle opportunité.",
h9:"Ensuite, les machines tradent.",p9:"Les signaux deviennent des ordres selon des règles, toujours de la même façon. Pas d’humeur, pas d’hésitation, pas d’exception.",
h10:"Et nous continuons de surveiller.",p10:"Chaque stratégie est comparée à ce que nous attendions d’elle. Celles qui dérivent sont réduites ou retirées, et la recherche recommence.",
h11a:"Notre recherche.",h11b:"Nos modèles.",h11c:"Notre capital.",
ai2h:"Une seule exigence pour tous.",ai2p:"Chaque candidat suit le même processus, dans le même ordre. Personne ne saute une étape, et cela vaut pour nous aussi.",
time2h:"Marcher une fois, ce n’est pas marcher.",time2p:"Nous voulons des modèles qui tiennent dans le calme, dans la violence, et pendant les années que tout le monde préférerait oublier.",
costs2h:"Nos tests sont volontairement sévères.",costs2p:"Nous préférons perdre un bon modèle sur le papier que financer un mauvais avec de l’argent réel.",
bar2h:"Dire non, c’est l’essentiel du métier.",bar2p:"Ce que nous écartons protège tout ce que nous gardons.",
risk2h:"Conçu pour les mauvais jours.",risk2p:"Quand les marchés deviennent violents, l’exposition est réduite selon des règles. Nous n’attendons pas de voir ce que nous ressentons.",
trade2h:"Chaque ordre a une raison.",trade2p:"Chacun renvoie à une règle, à un test, et à une personne qui l’a accepté.",
notice:"VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.",illus:"Les lignes de cette page sont dessinées à titre d’illustration. Ce ne sont pas des résultats de trading."};
const MARK={unseen:["Unseen years","Années jamais vues"],regimes:["Different regimes","Autres régimes de marché"],stress:["Stress periods","Périodes de crise"],spread:["Spread","Spread"],comm:["Commission","Commission"],slip:["Slippage","Slippage"],fin:["Overnight financing","Financement overnight"],luck:["Better than luck","Mieux que le hasard"],robust:["Robust to small changes","Robuste aux petits écarts"],review:["Human review","Revue humaine"],limit:["Exposure limit","Limite d’exposition"],loss:["Loss limit","Limite de perte"]};
const LEFT={one:["question","question"],cand:["candidate models","modèles candidats"],still:["still in the running","encore en course"]};
const EN={title:document.title,meta:$('meta[name="description"]').content};$$('[data-i18n]').forEach(e=>EN[e.dataset.i18n]=e.textContent);
let lang="en";const KEY="vmv-lang";
const setLang=l=>{lang=l;const c=l==="fr"?FR:EN;root.lang=l;document.title=c.title;$('meta[name="description"]').content=c.meta;$$('[data-i18n]').forEach(e=>{e.textContent=c[e.dataset.i18n]});$$('[data-lang]').forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.lang===l)));$('.language-switch').setAttribute("aria-label",l==="fr"?"Langue":"Language");marks.forEach(m=>{m.el.textContent=MARK[m.k][l==="fr"?1:0];m.w=m.el.offsetWidth});lastCount="";dirty=true};
$$('[data-mail-user]').forEach(a=>a.href="mailto:"+a.dataset.mailUser+"@"+a.dataset.mailDomain);
$('#year').textContent=new Date().getFullYear();
$$('[data-lang]').forEach(b=>b.addEventListener("click",()=>{try{localStorage.setItem(KEY,b.dataset.lang)}catch{}setLang(b.dataset.lang)}));

/* ---------- plan de la page ---------- */
const U=28,sec={};let off=0;$$('main section').forEach(e=>{const h=+e.dataset.h;e.style.height=`calc(${h}*var(--vh))`;sec[e.dataset.id]={e,a:off/100*U,h:h/100*U,side:e.dataset.side};off+=h});
const TOTAL=off/100*U,at=(id,f)=>sec[id].a+sec[id].h*f;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,sm=t=>{t=clamp(t);return t*t*(3-2*t)},ss=(x,a,b)=>sm((x-a)/(b-a)),mix=(a,b,t)=>a+(b-a)*t;
const PLANES=[["time",.30,"unseen",0,205],["time",.52,"regimes",1,146],["time",.74,"stress",2,104],["costs",.25,"spread",1,80],["costs",.42,"comm",0,60],["costs",.59,"slip",2,44],["costs",.76,"fin",1,33],["bar",.24,"robust",0,21],["bar",.43,"luck",2,10],["humans",.62,"review",3,8]].map(([id,f,k,p,left])=>({s:at(id,f),k,p,left,r:id==="humans"?9.4:14}));
const RED_CUT=PLANES[8].s,REVIEW=PLANES[9].s,NIGHT=at("trade",0)-3.2,R0=at("risk",.10),R1=at("risk",.97),END=at("end",.0)+9;
let dirty=true,lastCount="",marks=[];
{const box=$('.marks');for(const p of PLANES)marks.push({s:p.s,r:p.r,k:p.k});marks.push({s:R0+4,r:5.4,k:"limit"},{s:at("risk",.50),r:5.4,k:"loss"});marks.forEach(m=>{m.el=document.createElement('span');box.append(m.el)})}

/* ---------- WebGL ---------- */
const cv=$('#scene'),gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',desynchronized:false});
const saved=(()=>{try{return localStorage.getItem(KEY)}catch{return null}})();
if(!gl){root.classList.add('no-gl');cv.remove();$('.count').remove();marks.forEach(m=>m.el.remove());marks=[];setLang(saved==="fr"?"fr":"en");return}

/* ---------- les lignes, calculées une fois ---------- */
const N0=320,LANES=132,N=N0+LANES,DY=.3,S=Math.min(4096,Math.ceil((TOTAL+8)/DY)),P=new Float32Array(N*S*2),info=[];
let seed=73;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},gs=()=>(rnd()+rnd()+rnd()+rnd()-2)*1.22;
const J=s=>clamp(Math.round(s/DY),0,S-1);
// prolonge chaque bout pour que l'interpolation ne revienne jamais au centre
const pad=(o,a,b)=>{for(let k=1;k<4;k++){if(a-k>=0){P[o+(a-k)*2]=P[o+a*2];P[o+(a-k)*2+1]=P[o+a*2+1]}if(b+k<S){P[o+(b+k)*2]=P[o+b*2];P[o+(b+k)*2+1]=P[o+b*2+1]}}};
{ // qui s'arrête où : 0 question, 1 la rouge, 2..8 gardées, 9..11 écartées à la revue
  const kill=new Float32Array(N0).fill(1e9),pool=[];for(let i=12;i<N0;i++)pool.push(i);for(let i=pool.length-1;i>0;i--){const j=rnd()*(i+1)|0;[pool[i],pool[j]]=[pool[j],pool[i]]}pool.push(0);
  let alive=N0;for(const p of PLANES.slice(0,9)){const n=alive-p.left-(p.s===RED_CUT?1:0);for(let k=0;k<n&&pool.length;k++)kill[pool.shift()]=p.s;alive=p.left}
  kill[1]=RED_CUT;for(const i of[9,10,11])kill[i]=REVIEW;
  const ba=at("ai",.10),bb=at("ai",.80),b1=at("together",.02),b2=at("together",.28),brk=at("together",.68);
  for(let i=0;i<N0;i++){
    const start=i?mix(ba,bb,Math.pow(i/N0,.62)):19.2,par=i?Math.floor(Math.pow(rnd(),1.5)*Math.min(i,60)):0,keep=i>0&&i<12,o=i*S*2,js=J(start),an=rnd()*6.283,rr=keep?3.5+rnd()*5.5:Math.sqrt(rnd())*12.5,tx=Math.cos(an)*rr,tz=Math.sin(an)*rr;
    let x=0,z=0;if(i){const q=(par*S+js)*2;x=P[q];z=P[q+1]}
    const nz=i===0?.045:keep?.065:.10+rnd()*.075,ph=rnd()*9,k=kill[i],a0=(i-2)/7*6.283,a6=(i-2-(i>6?1:0))/6*6.283,breaks=i===6;
    let vx=0,vz=0,last=J(k<1e8?k+(i===1?0:13):breaks?brk+4:at("trade",.12)+20);
    for(let j=js;j<=last;j++){const s=j*DY,g=i?.018:.004;vx=vx*.45+gs()*nz;vz=vz*.45+gs()*nz;x+=vx+(tx*(i?1:.0)-x)*g;z+=vz+(tz*(i?1:0)-z)*g;
      let X=x+(keep?Math.sin(s*.16+ph)*.7:0),Z=z+(keep?Math.cos(s*.13+ph)*.7:0);
      if(keep&&k>RED_CUT+1){ // gardées : anneau, puis corde, puis limites
        const m0=ss(s,RED_CUT+5,at("humans",.40)),ai=(i-2)/10*6.283,cx=Math.cos(ai)*6.6+Math.sin(s*.21+ph)*.5,cz=Math.sin(ai)*6.6+Math.cos(s*.18+ph)*.5;X=mix(X,cx,m0);Z=mix(Z,cz,m0);
        if(i<9){const m1=ss(s,b1,b2),re=ss(s,brk+2,brk+22),a=mix(a0,a6,re)+(s-b1)*.17,sh=ss(s,at("risk",.24),at("risk",.38))*(1-ss(s,at("risk",.60),at("risk",.74))),r=mix(6.6,2.7,ss(s,b1,at("together",.5)));
          let bx=Math.cos(a)*r+sh*(Math.sin(s*1.7+ph*3)*2.4+Math.sin(s*3.9+ph)*1.2+vx*3),bz=Math.sin(a)*r+sh*(Math.cos(s*1.5+ph*2)*2.4+Math.sin(s*3.3+ph*5)*1.2+vz*3);const q=Math.hypot(bx,bz),L=4.95;if(s>R0&&q>.01){const c=L*Math.tanh(q/L)/q;bx=mix(bx,bx*c,ss(s,R0,R0+6));bz=mix(bz,bz*c,ss(s,R0,R0+6))}X=mix(X,bx,m1);Z=mix(Z,bz,m1)}}
      P[o+j*2]=X;P[o+j*2+1]=Z}
    pad(o,js,last);info.push({start,end:last*DY,kill:k<1e8?k:breaks?brk:1e6,type:i===1?1:keep?2:0,seed:i?rnd():.5,w:i===0?2.6:i===1?3.6:keep?1.7:1.05,c:i>1&&i<9?i-1:0,row:i})}
  // les voies d'exécution : chaque stratégie se ramifie en ordres alignés
  const st=[2,3,4,5,7,8],t0=at("trade",.12),w1=at("watch",.42),w2=END;for(let n=0;n<LANES;n++){const i=N0+n,o=i*S*2,ix=n%12,iz=n/12|0,lx=(ix-5.5)*1.95,lz=(iz-5)*1.95,src=st[(ix/2|0)%6],drift=[17,40,66,93,111,125].includes(n),a=t0+rnd()*5;let wob=0;
    for(let j=J(a);j<=J(w2);j++){const s=j*DY,q=(src*S+Math.min(j,J(t0+18)))*2,m=ss(s,a,a+17),c=ss(s,w1,w2-1);let X=mix(P[q],lx,m),Z=mix(P[q+1],lz,m);if(drift){const d=ss(s,at("watch",.06),at("watch",.34));wob+=gs()*.12*d;X+=wob*6*d+Math.sin(s*.7)*d*1.2;Z+=wob*3*d}const c2=c*c*(3-2*c);P[o+j*2]=X*(1-c2);P[o+j*2+1]=Z*(1-c2)}
    pad(o,J(a),J(w2));
    info.push({start:a,end:drift?at("watch",.36):w2,kill:1e6,type:3,seed:(ix+iz)*.045,w:1.5,c:src-1,row:i,drift})}
}
const RED=info[1];RED.end=RED_CUT-16;
const prog=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\nprecision highp float;precision highp int;\n'+s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a]=gl.getUniformLocation(p,a)}return{p,u}};
const VIEW=`uniform vec4 view;/* largeur, hauteur, décalage, focale */
uniform vec3 night;/* y du bord, courbure, actif */
float dark(vec2 f){float x=(f.x/view.x-.5)*2.;return night.z*smoothstep(-1.,1.,night.x-x*x*night.y-f.y);}
`,CAM=VIEW+`uniform vec4 cam;/* s, orbite, inclinaison, échelle xz */
vec4 proj(vec3 p){p.xz*=cam.w;p.y=cam.x-p.y;float c=cos(cam.y),s=sin(cam.y);p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);c=cos(cam.z);s=sin(cam.z);p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);float d=33.8-p.z;return vec4(p.x*view.w*view.y/view.x+view.z*d,p.y*view.w,0.,d);}
`;
const pLine=prog(CAM+`uniform sampler2D tx;uniform vec4 win;/* début, avance, dpr, temps */uniform vec4 fall;/* actif, y, rotation, courbure */
layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in float rw;out float vs,ve,vh,vd;flat out vec4 vb;flat out vec2 vk;
vec3 at(float s){float f=clamp(s/${DY},0.,${(S-1).toFixed(1)}),i=floor(f);vec2 p=mix(texelFetch(tx,ivec2(int(i),int(a.x)),0).rg,texelFetch(tx,ivec2(min(int(i)+1,${S-1}),int(a.x)),0).rg,f-i);vec3 q=vec3(p.x,s,p.y);
 if(fall.x>.5){float c=${(RED_CUT-8).toFixed(3)},l=s-c;vec2 o=mix(p,vec2(0.),fall.x-1.);float h=fall.w;vec3 v=vec3(p.x*(1.-h*.8)+sin(l*.42+h*2.)*h*3.2,l*(1.-h*.25),p.y*(1.-h*.8)+cos(l*.37)*h*3.);float A=fall.z;v.xy=vec2(cos(A)*v.x-sin(A)*v.y,sin(A)*v.x+cos(A)*v.y);A*=.6;v.yz=vec2(cos(A)*v.y-sin(A)*v.z,sin(A)*v.y+cos(A)*v.z);return vec3(v.x,fall.y+v.y,v.z);}
 if(b.x<.5&&s>a.w){float e=s-a.w;float an=b.y*39.;q.xz+=vec2(cos(an),sin(an))*e*(.12+.25*b.y)+vec2(sin(e*.9+an),cos(e*.8+an))*e*.05;}return q;}
void main(){int k=gl_VertexID/2;float side=float(gl_VertexID&1)*2.-1.;float s0=max(floor(max(a.y,win.x)/${DY})*${DY},a.y);float top=min(a.z,win.y+(b.x<.5||b.x>2.5?(b.y-.5)*9.:0.));float s=min(max(s0,floor(max(a.y,win.x)/${DY})*${DY}+float(k)*${DY}),top);if(fall.x>.5)s=min(${(RED_CUT-16).toFixed(3)}+float(k)*${DY},${RED_CUT.toFixed(3)});
 vec4 C=proj(at(s)),A=proj(at(s-.16)),B=proj(at(s+.16));vec2 d=(B.xy/B.w-A.xy/A.w)*view.xy;d=normalize(d+vec2(0.,-1e-4));vec2 n=vec2(-d.y,d.x);float pw=b.z*clamp(33.8/C.w,.5,2.2)*win.z;float glow=b.x>1.5?step(${NIGHT.toFixed(2)},s):0.;float h=max(pw,1.)*.5+.75+glow*(5.*win.z);vh=max(pw,1.)*.5;vd=min(pw,1.)*(1.-smoothstep(36.,62.,C.w)*.75);
 ve=side*h;vs=s;vb=b;vk=vec2(a.w,a.x);C.xy+=n*side*h*2./view.xy*C.w;gl_Position=top<=s0&&fall.x<.5?vec4(2.,2.,2.,1.):C;}`,
`in float vs,ve,vh,vd;flat in vec4 vb;flat in vec2 vk;out vec4 o;uniform vec4 win,fall;uniform vec2 still,conv;`+VIEW+`
vec3 pal(float i){return i<.5?vec3(.063,.067,.078):i<1.5?vec3(.05,.24,.80):i<2.5?vec3(.0,.47,.36):i<3.5?vec3(.90,.47,.02):i<4.5?vec3(.063,.067,.078):i<5.5?vec3(.0,.55,.82):i<6.5?vec3(.56,.14,.60):vec3(.62,.53,.05);}
vec3 lum(float i){return i<1.5?vec3(.42,.62,1.):i<2.5?vec3(.25,.95,.75):i<3.5?vec3(1.,.70,.30):i<4.5?vec3(.95,.97,1.):i<5.5?vec3(.35,.82,1.):i<6.5?vec3(.90,.55,1.):vec3(1.,.90,.40);}
void main(){float e=abs(ve),k=dark(gl_FragCoord.xy);float a=smoothstep(vh+.7,vh-.5,e)*vd;vec3 c=vec3(.063,.067,.078);
 if(vb.x<.5){a*=.78;float t=vs-vk.x;if(t>0.){float f=fract((vs-win.w*2.2)*.42+vb.y*7.);a*=step(f,.62-t*.04)*(1.-t/13.);}a*=mix(1.,.55,smoothstep(0.,60.,win.y-vs));}
 else if(vb.x<1.5){c=mix(c,vec3(.847,.2,.04),fall.x>.5?1.:smoothstep(still.x,still.x+14.,vs));}
 else{c=mix(c,pal(vb.w),smoothstep(still.y,still.y+26.,vs));if(vs>vk.x)a*=max(0.,1.-(vs-vk.x)/4.)*step(fract(vs*1.3),.6);
  vec3 L=lum(vb.w);float p=0.;if(vb.x>2.5){float f=fract((vs-win.w*7.)/13.-vb.y);p=smoothstep(.80,.985,f)*step(f,.992);}
  float core=a*(vb.x>2.5?.34+p*.9:1.);if(vb.x>2.5){float w=1.-.82*smoothstep(conv.x,conv.y,vs);core*=w;p*=w;}float gl=exp(-e*e/(9.*win.z*win.z))*(.10+p*.75);vec3 dk=L*(core+gl)+vec3(p*core*.6);o=mix(vec4(c*a,a),vec4(dk,clamp(core,0.,1.)*.6),k);return;}
 a=clamp(a,0.,1.)*(1.-k);o=vec4(c*a,a);}`);
const pPlane=prog(CAM+`layout(location=0)in vec2 q;uniform vec4 pl;/* s, rayon, motif, présence */out vec2 v;void main(){v=q*pl.y;gl_Position=proj(vec3(v.x,pl.x,v.y));}`,
`in vec2 v;out vec4 o;uniform vec4 pl;uniform vec3 tone;`+VIEW+`float ln(float x,float w){float a=fwidth(x),f=abs(fract(x-.5)-.5);return smoothstep(w+a,w,f)*clamp(.34/a,0.,1.);}
void main(){float r=length(v),R=pl.y;if(r>R)discard;float a=fwidth(r),ring=smoothstep(R-.16-a,R-.16,r);float g=pl.z<.5?ln(v.y*1.1,.03):pl.z<1.5?max(ln(v.x*.9,.03),ln(v.y*.9,.03)):pl.z<2.5?max(ln(v.x*.9,.03),max(ln(v.x*.45+v.y*.78,.03),ln(v.x*.45-v.y*.78,.03))):0.;
 float A=pl.z>3.5?ring*pl.w:max(ring*.95,g*.42)*pl.w;vec3 c=tone;float k=dark(gl_FragCoord.xy);c=mix(c,vec3(.6,.7,.9),k);float veil=pl.z<3.5?.30*pl.w*(1.-k):0.;float T=A+veil*(1.-A);o=vec4(c*A+vec3(.945,.945,.933)*veil*(1.-A),T);}`);
const pDot=prog(CAM+`layout(location=0)in vec4 a;uniform vec4 win;out float vk,vp;void main(){vec4 p=proj(a.xyz);gl_Position=p;vk=a.w;float on=smoothstep(a.y-.5,a.y+1.,win.y);vp=(a.w>1.5?11.:7.)*win.z*clamp(33.8/p.w,.5,2.)*on;gl_PointSize=max(vp,.01);if(on<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
`in float vk,vp;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*vp,R=vp*.5-.6;float a=smoothstep(R+.6,R-.6,r);if(vk>.5&&vk<1.5){a*=smoothstep(R-2.4,R-1.2,r)*.9;}vec3 c=vk>1.5?vec3(.847,.2,.04):vec3(.063,.067,.078);o=vec4(c*a,a);}`);
const pSky=prog(`layout(location=0)in vec2 q;void main(){gl_Position=vec4(q,0.,1.);}`,`out vec4 o;`+VIEW+`uniform float glow;void main(){vec2 f=gl_FragCoord.xy;float k=dark(f);vec2 u=f/view.xy;float x=(u.x-.5)*2.;float e=(night.x-x*x*night.y-f.y)/view.y;vec2 c=(u-vec2(.5+view.z*.5,.5))*vec2(view.x/view.y,1.);vec3 n=vec3(.031,.039,.055)+vec3(.03,.055,.12)*exp(-dot(c,c)*4.)+vec3(.25,.42,.85)*exp(-max(e,0.)*16.)*.5*night.z*glow;o=vec4(mix(vec3(.945,.945,.933),n,k),1.);}`);
const pTip=prog(CAM+`uniform vec4 tip;uniform float sz;void main(){vec4 p=proj(tip.xyz);gl_Position=p;gl_PointSize=sz;}`,`out vec4 o;uniform vec4 tc;uniform float sz;void main(){float r=length(gl_PointCoord-.5)*sz,c=smoothstep(sz*tc.w+.6,sz*tc.w-.6,r);float h=tc.w<.4?exp(-r*r/(sz*sz*.03)):0.;o=vec4(tc.rgb*max(c,h*.8),c);}`);

const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,S,N,0,gl.RG,gl.FLOAT,P);for(const p of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
const vao=(b,at)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,b);at();gl.bindVertexArray(null);return v};
const buf=(d,u)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,u);return b};
const inst=new Float32Array(N*9),iB=buf(inst.byteLength,gl.DYNAMIC_DRAW),iV=vao(iB,()=>{[[0,4,0],[1,4,16],[2,1,32]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,36,o);gl.vertexAttribDivisor(l,1)})});
const qV=vao(buf(new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW),()=>{gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)});
const pos=(i,s)=>{const q=(i*S+J(s))*2;return[P[q],P[q+1]]};
const hits=[];for(const p of PLANES)for(const c of info){if(c.type>2||c.start>p.s||c.kill<p.s-.01)continue;const[x,z]=pos(c.row,p.s),dead=Math.abs(c.kill-p.s)<.01;hits.push([x,p.s,z,c.row===1&&dead?2:dead?0:1])}
const hV=vao(buf(new Float32Array(hits.flat()),gl.STATIC_DRAW),()=>{gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)});
const rings=[];for(let s=R0;s<=R1;s+=3.6){let m=0;for(const i of[2,3,4,5,7,8]){const[x,z]=pos(i,s);m=Math.max(m,Math.hypot(x,z))}rings.push({s,h:ss(m,4.1,4.75)})}

/* ---------- défilement : la molette est lissée, le tactile reste natif ----------
   Le lissage reste actif avec « réduire les animations » (sinon chaque cran de molette fait un bond) ;
   ce réglage ralentit ce qui bouge tout seul et coupe l'effet de la souris. */
const calm=matchMedia('(prefers-reduced-motion: reduce)');let goal=scrollY,cur=scrollY,own=false,wheel=false;
const maxY=()=>root.scrollHeight-innerHeight;
addEventListener('wheel',e=>{if(e.ctrlKey||e.defaultPrevented)return;e.preventDefault();const d=e.deltaY*(e.deltaMode===1?34:e.deltaMode===2?innerHeight:1);if(!wheel){cur=goal=scrollY}wheel=true;goal=clamp(goal+d,0,maxY())},{passive:false});
addEventListener('scroll',()=>{if(!own){if(wheel&&Math.abs(scrollY-cur)<3)return;wheel=false;cur=goal=scrollY}},{passive:true});
for(const t of['keydown','pointerdown','touchstart'])addEventListener(t,()=>{wheel=false;cur=goal=scrollY},{passive:true});

/* ---------- image ---------- */
let W=0,Hh=0,vhp=1,q=1,dpr=1,small=false;const probe=document.createElement('div');probe.style.cssText='position:absolute;width:0;height:calc(100*var(--vh));visibility:hidden';document.body.append(probe);
const size=()=>{W=root.clientWidth;Hh=probe.offsetHeight||innerHeight;vhp=Hh;dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(5e6/(W*Hh)))*q;cv.width=Math.round(W*dpr);cv.height=Math.round(Hh*dpr);small=W<=800;marks.forEach(m=>m.w=m.el.offsetWidth);dirty=true};
addEventListener('resize',()=>{if(small&&root.clientWidth===W&&Math.abs((probe.offsetHeight||innerHeight)-Hh)<2)return;size()});
const mouse={x:0,y:0,a:0,b:0};if(matchMedia('(pointer:fine)').matches)addEventListener('pointermove',e=>{if(calm.matches)return;mouse.x=e.clientX/innerWidth-.5;mouse.y=e.clientY/innerHeight-.5},{passive:true});
const order=Object.values(sec);const sideOf=o=>o.side==="left"?1:o.side==="right"?-1:0;
const camAt=s=>{let sh=sideOf(order[0]);for(let i=1;i<order.length;i++)sh=mix(sh,sideOf(order[i]),ss(s,order[i].a-7,order[i].a+9));let pitch=.20+.20*ss(s,at("time",.0),at("time",.2))*(1-ss(s,at("humans",.7),at("together",.2)))+.22*ss(s,at("trade",.15),at("trade",.55))*(1-ss(s,at("watch",.5),at("watch",.95)));return{sh:small?0:sh*.46,pitch,orb:.5+s*.0062}};
const F=2.4142;let V=null;
const projJS=(x,s,z)=>{x*=V.k;z*=V.k;let y=V.s-s;let c=Math.cos(V.o),n=Math.sin(V.o);[x,z]=[c*x+n*z,-n*x+c*z];c=Math.cos(V.p);n=Math.sin(V.p);[y,z]=[c*y-n*z,n*y+c*z];const d=33.8-z;return[(x*F*Hh/W/d+V.sh+1)/2*W,(1-y*F/d)/2*Hh,d]};
const common=p=>{gl.useProgram(p.p);const u=p.u;u.cam&&gl.uniform4f(u.cam,V.s,V.o,V.p,V.k);u.view&&gl.uniform4f(u.view,cv.width,cv.height,V.sh,F);u.night&&gl.uniform3f(u.night,V.ny,V.nc,V.non);u.win&&gl.uniform4f(u.win,V.s-25,V.f,dpr,V.t);u.fall&&gl.uniform4f(u.fall,0,0,0,0);return u};
const count=$('.count'),cb=count.querySelector('b'),cs=count.querySelector('span'),bar=$('.progress i'),hint=$('.scroll-hint');
const cStarts=info.slice(0,N0).map(c=>c.start).sort((a,b)=>a-b),cKills=info.slice(0,N0).map(c=>c.kill).sort((a,b)=>a-b);
let T=0,last=0,slow=0,fast=0,night=null;
const draw=()=>{
  const y=scrollY/vhp*U,s=y+14,c=camAt(s);V={s,o:c.orb+mouse.a*.35,p:c.pitch+mouse.b*.12,k:small?.62:1,sh:c.sh,f:s+7,t:T};
  V.ny=(1+(V.s-NIGHT)*F/33.8)/2*cv.height;V.nc=.055*cv.height;V.non=NIGHT<s+60?1:0;
  gl.viewport(0,0,cv.width,cv.height);gl.disable(gl.BLEND);gl.bindVertexArray(qV);let u=common(pSky);gl.uniform1f(u.glow,1-ss(s,at("trade",.4),at("trade",.9)));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  // contrôles et limites
  u=common(pPlane);for(const p of PLANES)if(Math.abs(p.s-s)<34){gl.uniform4f(u.pl,p.s,p.r,p.p,ss(s,p.s-31,p.s-15));gl.uniform3f(u.tone,.063,.067,.078);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  for(const r of rings)if(Math.abs(r.s-s)<26){const on=ss(V.f,r.s-9,r.s-2);if(on<=0)continue;gl.uniform4f(u.pl,r.s,5.4,4,on*mix(.5,1,r.h));gl.uniform3f(u.tone,mix(.063,.847,r.h),mix(.067,.2,r.h),mix(.078,.04,r.h));gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  // lignes visibles seulement
  let n=0;for(const k of info){if(k.start>V.f+5||k.end<s-25)continue;inst.set([k.row,k.start,k.end,k.kill,k.type,k.seed,k.w*(small?.85:1),k.c,0],n*9);n++}
  u=common(pLine);gl.uniform1i(u.tx,0);gl.uniform2f(u.still,at("costs",.55),RED_CUT+4);gl.uniform2f(u.conv,at("watch",.5),END-6);gl.bindVertexArray(iV);gl.bindBuffer(gl.ARRAY_BUFFER,iB);
  if(n){gl.bufferSubData(gl.ARRAY_BUFFER,0,inst,0,n*9);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*112,n)}
  // la ligne rouge : sectionnée au dernier contrôle, elle tombe avec la page
  const f0=RED_CUT-5,f1=at("bar",1)+6,fq=(s-f0)/(f1-f0);
  if(s>RED_CUT-26&&fq<1.05){const h=clamp(fq);if(V.f>=RED_CUT-16){const c0=RED_CUT-8,cy=h<=0?c0:mix(c0,s+1,sm(h*2.6))+Math.pow(h,5)*30;inst.set([1,0,1e5,1e6,1,0,3.6,0,0],0);gl.bufferSubData(gl.ARRAY_BUFFER,0,inst,0,9);if(V.f>=RED_CUT||h>0){gl.uniform4f(u.fall,1,cy,h*5.2,sm(h*2.2)*.8);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*55,1)}else{inst.set([1,RED_CUT-16,RED_CUT,1e6,1,.5,3.6,0,0],0);gl.bufferSubData(gl.ARRAY_BUFFER,0,inst,0,9);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*112,1)}}}
  if(s<at("together",.3)&&s>at("time",0)-20){common(pDot);gl.bindVertexArray(hV);gl.drawArrays(gl.POINTS,0,hits.length)}
  // points de départ, de tête et d'arrivée
  u=common(pTip);const tip=(x,ys,z,px,col,core)=>{gl.uniform4f(u.tip,x,ys,z,0);gl.uniform1f(u.sz,px*dpr);gl.uniform4f(u.tc,...col,core);gl.drawArrays(gl.POINTS,0,1)};
  const ink=[.063,.067,.078],red=[.847,.2,.04];if(s<60){tip(...((p)=>[p[0],19.2,p[1]])(pos(0,19.2)),20,ink,.5)}
  if(V.f<info[1].start+20){const p=pos(0,V.f);tip(p[0],Math.max(V.f,19.2),p[1],13,ink,.5)}
  if(V.f>at("costs",.55)&&V.f<RED_CUT){const p=pos(1,V.f);tip(p[0],V.f,p[1],15,red,.5)}
  if(s>END-40){const g=ss(V.f,END-6,END+2);if(g>0)tip(0,END,0,150*g*(1+.06*Math.sin(T*2)),[.85,.92,1],.045)}
  // étiquettes
  for(const m of marks){const v=Math.abs(m.s-s)<22;if(!v){if(m.on){m.on=false;m.el.style.visibility='hidden'}continue}const sp=projJS(0,m.s,0),co=Math.cos(V.p),d=33.8-m.r*V.k*co,yy=(V.s-m.s)*Math.cos(V.p)-m.r*V.k*Math.sin(V.p),zz=(V.s-m.s)*Math.sin(V.p)+m.r*V.k*Math.cos(V.p),dd=33.8-zz;const py=(1-yy*F/dd)/2*Hh,px=clamp(sp[0],m.w/2+14,W-m.w/2-14);if(!m.on){m.on=true;m.el.style.visibility='visible'}m.el.style.transform=`translate3d(${(px-m.w/2).toFixed(1)}px,${(py-16).toFixed(1)}px,0)`;m.el.style.opacity=ss(V.f,m.s-14,m.s-7)}
  // compteur
  let born=0,gone=0;while(born<N0&&cStarts[born]<=V.f)born++;while(gone<N0&&cKills[gone]<=V.f)gone++;const c1=Math.max(1,born-gone),lab=V.f<at("ai",.08)?(s>at("question",.12)?LEFT.one:null):V.f<PLANES[0].s?LEFT.cand:LEFT.still;
  const show=lab&&s<at("together",.35)&&!(small&&s<at("question",.2)),key=c1+(lab?lab[0]:'')+lang+show;if(key!==lastCount){lastCount=key;count.classList.toggle('on',!!show);if(show){cb.textContent=c1;cs.textContent=lab[lang==="fr"?1:0]}}
  count.classList.toggle('r',!small&&V.sh<0);bar.style.transform=`scaleY(${clamp(scrollY/Math.max(1,maxY()))})`;hint.style.opacity=scrollY<60?1:0;
  const hn=(1-V.ny/cv.height)*Hh<Hh*.035;const nn=V.non&&hn;if(nn!==night){night=nn;root.classList.toggle('night',!!nn);$('meta[name=theme-color]').content=nn?'#080a0e':'#f1f1ee'}
};
// le fond papier reste visible tant que la carte graphique n'a pas fini la première image
let lastY=-1,fence=null,shown=false;const reveal=()=>{if(shown)return;if(!fence){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();return}const r=gl.clientWaitSync(fence,0,0);if(r===gl.ALREADY_SIGNALED||r===gl.CONDITION_SATISFIED){shown=true;dirty=true;cv.classList.add('ready')}};
const frame=t=>{requestAnimationFrame(frame);const raw=t-last,dt=Math.min(.05,raw/1000);last=t;if(document.hidden)return;T+=calm.matches?dt*.4:dt;
  if(wheel){cur+=(goal-cur)*(1-Math.exp(-dt*11));if(Math.abs(goal-cur)<.4){cur=goal}own=true;scrollTo(0,cur);own=false;if(cur===goal)wheel=false}
  mouse.a+=(mouse.x-mouse.a)*.08;mouse.b+=(mouse.y-mouse.b)*.08;const moving=Math.abs(mouse.x-mouse.a)+Math.abs(mouse.y-mouse.b)>.002;
  const s=scrollY/vhp*U+14,live=(s>PLANES[0].s-10&&s<REVIEW||s>NIGHT-10);
  if(scrollY!==lastY||dirty||moving||live){lastY=scrollY;dirty=false;draw()}if(!shown&&lastY>=0)reveal();
  // si la machine peine, on baisse la définition, jamais la réactivité
  if(shown&&raw>24&&raw<120){if(++slow>24&&q>.5){q=Math.max(.5,q-.17);slow=0;size()}}else slow=Math.max(0,slow-.5)};
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();location.reload()});
setLang(saved==="fr"?"fr":"en");size();document.fonts&&document.fonts.ready.then(()=>{marks.forEach(m=>m.w=m.el.offsetWidth);dirty=true});requestAnimationFrame(t=>{last=t;frame(t)});
window.__ready=true;window.__at=(id,f)=>{const o=sec[id];scrollTo(0,(o.a+o.h*f)/U*vhp);wheel=false;cur=goal=scrollY;dirty=true;return scrollY};window.__q=()=>[q,dpr,cv.width,cv.height,gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)];
})();
