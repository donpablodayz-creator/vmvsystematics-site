/* BEAM — GLSL. One coordinate system everywhere: world units (1 = viewport height), x from the optical axis.
   uView = (axis x in device px, device px per world unit, world y at the top of the picture, px scale of soft widths)
           the second and fourth grow when the view pushes in on the gates
   uSw   = the swing of the view at the iris: (hinge px, wall px before the swing, cos a, face height * sin a in px) */

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec4 uView; uniform vec4 uSw;
`;
const XF = `
vec2 toPx(vec2 p){ float Y=(p.y-uView.z)*uView.y; Y=uSw.x+(Y-uSw.y)*uSw.z+step(uSw.y,Y)*uSw.w; return vec2(uView.x+p.x*uView.y,Y); }
vec4 clip(vec2 px){ return vec4(px.x/uRes.x*2.-1.,1.-px.y/uRes.y*2.,0.,1.); }
`;
const NOISE = `
float h1(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
`;

/* ---- rays: one instance = one straight piece of light, with an analytic soft profile ---- */
export const RAY_VS = HEAD + XF + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aSeg;   // p0, p1 (world)
layout(location=2) in vec4 aPar;   // intensity at p0, at p1, flat half-width (world), soft edge (css px)
layout(location=3) in vec2 aCol;   // world y where it turns red-orange; below .5 = how far it trails the front, 1 = always lit, 2 3 4 5 = a fibre (+ .9 x its phase), 6 = the single beam (the first is then 0 broad .. 1 bounded)
out float vD; out vec4 vK; out vec3 vW;
void main(){
  vec2 a=toPx(aSeg.xy), b=toPx(aSeg.zw), d=b-a; float l=max(length(d),1e-4); d/=l;
  float core=aPar.z*uView.y, soft=aPar.w*uView.w, hw=core+soft*2.4+1.;
  float sd=aQ.x*2.-1.;
  vD=sd*hw; vK=vec4(core,soft,mix(aPar.x,aPar.y,aQ.y),aCol.y); vW=vec3(mix(aSeg.y,aSeg.w,aQ.y),aCol.x,0.);
  gl_Position=clip(mix(a,b,aQ.y)+vec2(-d.y,d.x)*sd*hw);
}`;
export const RAY_FS = HEAD + NOISE + `
uniform float uFront; uniform vec3 uWhite; uniform vec3 uRed;
uniform vec4 uPulse;   // where the packets are (world y), their period, how far the drifting fibre has gone astray (0..1), what is left of it once cut back
uniform vec4 uHole;    // the title's rectangle (device px): the fine lines of the graticule pass behind it
in float vD; in vec4 vK; in vec3 vW; out vec4 o;
void main(){
  if(vK.w>5.5){
    // the single beam: white-hot along its axis, the firm's colour through its body, ember where it thins out, and a
    // faint glow beyond. No edge: one smooth profile. The fine rays in it are only a grain. vW.y: 0 the broad beam,
    // 1 what the aperture lets through (the middle of it, cut clean)
    float u=abs(vD)/vK.x, hd=vW.y, xc=vD/uView.w;
    float n=vn(vec2(xc*.3,7.))*.55+vn(vec2(xc*.07,3.))*.45;
    float body=exp(-u*u*mix(2.4,1.25,hd))*mix(1.,smoothstep(1.05,.76,u),hd);
    float I=body*(1.+.15*(n-.5))+.075*exp(-u*u*.62)*(1.-.75*hd);
    vec3 col=mix(vec3(1.,.2,.05),uRed,smoothstep(.03,.45,body));
    col=mix(col,vec3(1.,.953,.91),exp(-u*u*mix(14.,5.5,hd))*smoothstep(.2,.7,body));
    o=vec4(col*(vK.z*I),1.);
    return;
  }
  float d=max(abs(vD)-vK.x,0.)/vK.y, a=exp(-d*d);
  float f=vK.w>.5?1.:1.-smoothstep(uFront-vK.w-.11,uFront-vK.w,vW.x);
  if(vK.w>1.5){
    // a fibre: light travels down it in soft packets of one size, at one cadence (2); each fibre has its own phase.
    // The one that drifts loses its cadence and its size (3) and is cut back (4). Before the bar that sizes them (5)
    // the light is uneven: swells of every length on a steady glow
    float kind=floor(vK.w+.001), raw=step(4.5,kind), w=max(raw,uPulse.z), ph=(vW.x-uPulse.x)/uPulse.y+fract(vK.w)*1.1, g=1.;
    if(kind>2.5){ ph+=w*.42*sin(ph*2.3); g=1.+w*.6*sin(floor(ph)*2.4+1.); }
    float u=fract(ph)-.5;
    f=(mix(.07,.2,raw)+g*exp(-u*u*(u>0.?110.:24.)*mix(1.,.4,raw)))*(kind>3.5&&kind<4.5?uPulse.w:1.);
  }
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  float e=28.*uView.w, hole=smoothstep(uHole.x-e,uHole.x+e,px.x)*(1.-smoothstep(uHole.z-e,uHole.z+e,px.x))
    *smoothstep(uHole.y-e,uHole.y+e,px.y)*(1.-smoothstep(uHole.w-e,uHole.w+e,px.y));
  vec3 c=mix(uWhite,uRed,smoothstep(vW.y-.03,vW.y+.03,vW.x));
  o=vec4(c*(vK.z*a*f*(1.-.94*hole)),1.);
}`;

/* ---- points of light: stars, and the dull glow where a ray ends ---- */
export const DOT_VS = HEAD + XF + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aS;     // x, y (world), radius (css px), intensity
layout(location=2) in vec4 aT;     // phase, kind (0 sky, 1 chosen field, 2 glow behind the front), warmth, stretch
uniform float uT; uniform vec2 uSky; uniform float uFront; uniform vec4 uHole;   // uSky: level of the sky and of the chosen field; uHole: the title's rectangle, device px
out vec2 vU; out vec3 vC;
void main(){
  float r=aS.z*uView.w, rc=max(r,.8), k=aS.w*(r*r)/(rc*rc);
  vec2 c0=toPx(aS.xy);
  if(aT.y<.5) k*=uSky.x*(1.+.22*sin(uT*(.5+aT.x*1.9)+aT.x*50.))*(1.-.72*step(uHole.x,c0.x)*step(c0.x,uHole.z)*step(uHole.y,c0.y)*step(c0.y,uHole.w));
  else if(aT.y<1.5) k*=uSky.y*(1.+.12*sin(uT*(.5+aT.x*1.9)+aT.x*50.));
  else k*=smoothstep(aS.y-.02,aS.y+.05,uFront);
  vec2 q=aQ*2.-1.; vU=q*2.6;
  vC=mix(vec3(1.,.95,.87),vec3(.93,.95,1.),aT.z)*k;
  gl_Position=clip(c0+q*2.6*rc*vec2(1.+aT.w,1.));
}`;
export const DOT_FS = HEAD + `
in vec2 vU; in vec3 vC; out vec4 o;
void main(){ o=vec4(vC*exp(-dot(vU,vU)),1.); }`;

/* ---- full-screen passes ---- */
export const FULL_VS = `#version 300 es
layout(location=0) in vec2 aQ; out vec2 vUv;
void main(){ vUv=aQ; gl_Position=vec4(aQ*2.-1.,0.,1.); }`;
export const DOWN_FS = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uTx; in vec2 vUv; out vec4 o;
void main(){ o=.25*(texture(uTex,vUv+uTx*vec2(-1,-1))+texture(uTex,vUv+uTx*vec2(1,-1))+texture(uTex,vUv+uTx*vec2(-1,1))+texture(uTex,vUv+uTx)); }`;
export const BLUR_FS = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uTx; in vec2 vUv; out vec4 o;
void main(){ o=texture(uTex,vUv)*.227027+(texture(uTex,vUv+uTx*1.384615)+texture(uTex,vUv-uTx*1.384615))*.316216
  +(texture(uTex,vUv+uTx*3.230769)+texture(uTex,vUv-uTx*3.230769))*.070270; }`;

/* the ground: night sky above the entrance plate, the black table below it, lit by the light nearby */
export const GROUND_FS = HEAD + NOISE + `
uniform sampler2D uSpill; uniform sampler2D uHaze; uniform vec2 uSkyP; uniform vec3 uBand; uniform vec3 uEdge;   // uSkyP: where the sky ends, and the chosen field (world y); uEdge: left and right edge of the table (world x), and the world y from which light hides the holes under it
in vec2 vUv; out vec4 o;
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  float Y=px.y, ic=1./max(uSw.z,.002);
  if(Y<uSw.x) Y=uSw.y+(Y-uSw.x)*ic; else Y=uSw.y+max(Y-uSw.x-uSw.w,0.)*ic;
  vec2 w=vec2((px.x-uView.x)/uView.y,Y/uView.y+uView.z);
  vec3 spill=texture(uSpill,vUv).rgb, c;
  if(w.y<uSkyP.x){
    // sky: a soft band of unresolved stars with dark lanes, running down towards the chosen field
    float bx=w.x-uBand.x*(w.y-uSkyP.y), n=vn(w*vec2(2.6,1.7)+7.)*.6+vn(w*vec2(7.,4.6))*.28+vn(w*17.)*.12;
    float band=exp(-bx*bx/(uBand.y*uBand.y*(.5+1.3*n)))*(.3+1.1*n)*smoothstep(.3,.66,n+.3*vn(w*vec2(1.3,.8)+3.));
    band+=.25*exp(-bx*bx/(uBand.y*uBand.y*.2))*vn(w*vec2(9.,5.)+1.7);
    float b2=bx+uBand.y*3.1;                                     // a second, fainter arm that runs behind the title
    band+=.5*exp(-b2*b2/(uBand.y*uBand.y*(1.2+2.*n)))*(.25+n)*smoothstep(.25,.7,n+.25*vn(w*vec2(1.1,.7)+11.));
    band*=1.-smoothstep(uSkyP.y+.25,uSkyP.x,w.y)*.8;
    c=vec3(.010,.014,.021)+vec3(.085,.078,.066)*band*uBand.z+(h2(px)-.5)*.004;
  } else {
    // table: matte black, a grid of threaded holes with a chamfer that catches the light
    const float g=.05;
    vec2 cell=fract(w/g)-.5; float r=length(cell)*g*uView.y, rh=.0062*uView.y, aa=.75;
    float hole=smoothstep(rh+aa,rh-aa,r), ring=smoothstep(rh*1.34+aa,rh*1.34-aa,r)-hole;
    vec2 dir=cell/max(length(cell),1e-4);
    float lit=max(dot(dir,vec2(.6,.8)),0.), back=max(dot(dir,vec2(-.6,-.8)),0.);
    float grain=vn(w*uView.y*.31)*.5+vn(w*uView.y*.083)*.5;
    float alb=.027+.008*(grain-.5)+.006*vn(w*vec2(3.,40.));
    ring*=1.-.92*smoothstep(.015,.16,max(spill.r,max(spill.g,spill.b)));   // under a sheet of light the rims do not print through
    vec3 hz=texture(uHaze,vUv).rgb;                                       // and below the long bar nothing of a hole shows where light lies over it
    float cover=1.-step(uEdge.z,w.y)*smoothstep(.04,.26,max(hz.r,max(hz.g,hz.b)));
    ring*=cover; hole*=cover;
    alb=mix(alb,.03+.15*lit*lit+.012*back,ring);
    alb=mix(alb,.004+.014*(.5+.5*cos(r/rh*10.))*back,hole);
    // engraved marks along both edges of the table: one every twentieth of a screen, a long one every quarter
    float ed=min(w.x-uEdge.x,uEdge.y-w.x), ty=w.y/.05, tl=abs(fract(ty/5.+.5)-.5)<.1?.034:.016;
    float tick=smoothstep(1.6,.6,abs(fract(ty+.5)-.5)*.05*uView.y)*step(.012,ed)*step(ed,.012+tl);
    c=(alb+.13*tick)*vec3(.86,.93,1.06)*(1.+.25*smoothstep(1.4,0.,abs(w.x)));
    // under the light the holes stay pits: their bright rim is not lit a second time
    c+=spill*(mix(alb,.022,max(ring,hole))*2.6+.008*(1.-hole));
  }
  o=vec4(c,1.);
}`;

/* light over everything: the sharp rays, a tight haze and a wide spill, through a soft-knee tone map */
export const LIGHT_FS = `#version 300 es
precision highp float; uniform sampler2D uLight; uniform sampler2D uHaze; uniform sampler2D uSpill; uniform vec3 uMixL;
in vec2 vUv; out vec4 o;
void main(){
  // haze and spill count for little where the light is thin (a field of fine rays stays black between them)
  vec3 hz=texture(uHaze,vUv).rgb, sp=texture(uSpill,vUv).rgb;
  float hm=max(hz.r,max(hz.g,hz.b)), sm=max(sp.r,max(sp.g,sp.b));
  vec3 l=texture(uLight,vUv).rgb*uMixL.x+hz*(uMixL.y*hm/(hm+.55))+sp*(uMixL.z*sm/(sm+.4));
  // tone map on the strongest channel so the colour holds, then let the very bright go white-hot
  float m=max(l.r,max(l.g,l.b)), t=1.-exp(-pow(m,.85)*1.38);
  vec3 c=l/max(m,1e-5)*t;
  o=vec4(mix(c,vec3(t),smoothstep(1.3,7.,m)*.8)*vec3(1.,.985,.955),1.);
}`;

/* ---- hardware: a texture drawn once in 2D, lit by the spill of the light ---- */
export const SPRITE_VS = HEAD + XF + `
layout(location=0) in vec2 aQ;
uniform vec4 uRect; uniform vec4 uRot;   // rect in world units (x, y, w, h); uRot = (angle, face mode, face height, 0)
out vec2 vT;
void main(){
  vec2 c=uRect.xy+uRect.zw*.5, q=(aQ-.5)*uRect.zw; float cs=cos(uRot.x), sn=sin(uRot.x);
  vec2 p=c+vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs);
  vT=aQ;
  vec2 px=uRot.y>.5?vec2(uView.x+p.x*uView.y,uSw.x+(p.y/uRot.z+.5)*uSw.w):toPx(p);
  gl_Position=clip(px);
}`;
export const SPRITE_FS = HEAD + `
uniform sampler2D uTex; uniform sampler2D uSpill; uniform vec3 uLit;   // spill gain, opacity, 1 = under the firm's colour the piece takes the colour
in vec2 vT; out vec4 o;
void main(){
  vec4 t=texture(uTex,vT);
  vec3 s=texture(uSpill,gl_FragCoord.xy/uRes).rgb;
  float m=max(s.r,max(s.g,s.b)), e=uLit.x*m;
  vec3 c=t.rgb*(1.+uLit.x*s);
  // pale metal beside red-orange light gives up some of its own light and takes the colour: it never washes out to pink
  float k=uLit.z*smoothstep(.35,.7,1.-min(s.r,min(s.g,s.b))/max(m,1e-4));
  c=mix(c,t.rgb*(1./(1.+.8*e)+s/max(m,1e-4)*(1.2*e/(1.+.35*e))),k);
  o=vec4(c,t.a)*uLit.y;
}`;

/* ---- the iris, seen along the axis: twelve identical blades, each the outside of a circle turning on its pivot ---- */
const IRIS = NOISE + `
uniform vec4 uIris;        // pivot radius, arm, blade edge radius, field radius
uniform float uBeta[12];   // angle of each blade
uniform vec2 uBeam;        // radius of the beam, and how what passes falls off across the aperture (it does not swell)
in vec2 vF;
float gD[12]; vec2 gC[12];
void blades(vec2 p){
  for(int k=0;k<12;k++){ float a=float(k)*.5235988; vec2 P=uIris.x*vec2(cos(a),sin(a));
    float b=a+3.14159265+uBeta[k]; vec2 C=P+uIris.y*vec2(cos(b),sin(b)); gC[k]=C; gD[k]=length(p-C)-uIris.z; }
}
`;
export const IRIS_VS = HEAD + XF + `
layout(location=0) in vec2 aQ; uniform vec4 uRect; uniform vec4 uRot; out vec2 vF;
void main(){ vec2 p=uRect.xy+uRect.zw*aQ; vF=p; gl_Position=clip(vec2(uView.x+p.x*uView.y,uSw.x+(p.y/uRot.z+.5)*uSw.w)); }`;
export const IRIS_FS = HEAD + IRIS + `
uniform sampler2D uSpill; out vec4 o;
void main(){
  float r=length(vF), px=1./uView.y;
  if(r>uIris.w+2.*px) discard;
  blades(vF);
  int top=-1;
  for(int k=0;k<12;k++){ int n=k==11?0:k+1; if(top<0&&gD[k]>0.&&gD[n]<=0.) top=k; }
  vec3 s=texture(uSpill,gl_FragCoord.xy/uRes).rgb, c;
  if(top<0){
    // through the opening: the dark of the instrument further down, a few stray-light rings
    float ring=smoothstep(.006,0.,abs(fract(r/uIris.w*9.)-.5)*uIris.w/9.-.0008);
    c=vec3(.006,.008,.011)+vec3(.02,.022,.026)*ring*smoothstep(0.,uIris.w,r)+s*.02;
  } else {
    int n=top==11?0:top+1; float d=gD[top], dn=-gD[n];
    vec2 e=normalize(vF-gC[top]);
    float rr=length(vF-gC[top]);
    float brush=vn(vec2(rr*uView.y*.55,float(top)*7.))*.6+vn(vec2(rr*uView.y*.13,float(top)*3.+atan(e.y,e.x)*6.))*.4;
    float alb=.115+.05*(brush-.5)+.012*sin(float(top)*2.4);
    alb*=1.-.6*exp(-dn/.012)-.25*exp(-dn/.05);                      // shadow of the blade lying on top
    float edge=smoothstep(2.2*px,.6*px,d)*smoothstep(-.4*px,.5*px,d);
    alb+=edge*(.10+.45*max(dot(-e,vec2(-.6,-.8)),0.));              // the bevel of its own edge catches the rim light
    alb*=1.-.72*smoothstep(uBeam.x+.006,uBeam.x-.006,r);            // under the beam the steel keeps out of the colour's way
    c=alb*vec3(.9,.95,1.04)*(1.+.9*smoothstep(uIris.w,0.,r))+s*alb*2.2;
  }
  float a=smoothstep(uIris.w+px,uIris.w-px,r);
  o=vec4(c*a,a);
}`;
export const IRISL_FS = HEAD + IRIS + `
uniform vec3 uRed; out vec4 o;
void main(){
  float r=length(vF), px=1./uView.y;
  if(r>uIris.w) discard;
  blades(vF);
  float open=-1e3; int top=-1;
  for(int k=0;k<12;k++){ open=max(open,gD[k]); int n=k==11?0:k+1; if(top<0&&gD[k]>0.&&gD[n]<=0.) top=k; }
  float beam=smoothstep(uBeam.x+.006,uBeam.x-.006,r), l; vec3 col;
  if(top<0){
    // what passes: seen beyond the blades, soft, hottest on the axis, a thin dark edge from the thickness of the blades.
    // It depends on the aperture alone, not on the beam behind it, so it does not change by a pixel when that swells.
    float q=r/max(uBeam.y,1e-3), g=exp(-q*q*1.25);
    l=2.1*g*smoothstep(0.,.0028,-open);
    col=mix(uRed,vec3(1.,.953,.91),smoothstep(.28,.8,g)*smoothstep(.001,.011,-open));
  } else {
    int n=top==11?0:top+1; float d=gD[top], dn=-gD[n];
    float rr=length(vF-gC[top]);
    float brush=vn(vec2(rr*uView.y*.55,float(top)*7.));
    float q=r/max(uBeam.x,1e-3), g=exp(-q*q*2.2);                   // the footprint is strongest on the axis
    float fine=vn(vec2(rr*uView.y*1.1,float(top)*13.));
    l=beam*(.22+1.15*g)*(.55+.5*brush+.7*fine*fine*fine)*(1.-.8*exp(-dn/.012));
    l+=beam*(.3+g)*.9*smoothstep(2.4*px,.5*px,d)*smoothstep(-.5*px,.5*px,d);
    // ember at the edge, the firm's red-orange through the body, a little hotter towards the axis; never pink
    col=mix(vec3(.50,.115,.03),mix(vec3(.88,.205,.06),uRed,smoothstep(.3,.95,g)),smoothstep(0.,.45,g));
  }
  o=vec4(col*l,1.);
}`;

/* ---- dust: sparse motes that only show where they drift through the light ---- */
export const DUST_VS = HEAD + XF + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aS;     // x, y (world), radius (css px), phase
uniform sampler2D uHaze; uniform float uT; uniform float uWrap;
out vec2 vU; out vec3 vC;
void main(){
  vec2 p=aS.xy;
  p.y=uView.z-.1+mod(aS.y-uView.z-uT*.006*(.4+aS.w),uWrap);       // the field repeats, so it is always around the view
  p.x+=.01*sin(uT*.17*(.6+aS.w)+aS.w*40.);
  vec2 c=toPx(p), q=aQ*2.-1.;
  vec3 l=texture(uHaze,vec2(c.x/uRes.x,1.-c.y/uRes.y)).rgb;
  float m=max(l.r,max(l.g,l.b));
  vC=l/(m+.25)*smoothstep(.03,.5,m)*(.35+.65*fract(aS.w*7.3));
  vU=q*2.2;
  gl_Position=clip(c+q*2.2*aS.z*uView.w);
}`;
export const DUST_FS = HEAD + `
in vec2 vU; in vec3 vC; out vec4 o;
void main(){ o=vec4(vC*exp(-dot(vU,vU)),1.); }`;
