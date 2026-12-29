/* THREAD — the threads: instanced ribbons, anti-aliased analytically. Their shape is computed in the vertex
   shader from the scroll alone, so nothing is simulated or stored:
   - Seg:  straight taut threads from A to B, drawn out as far as a front or a progress that the scroll moves.
           A segment may carry a width in world units: then it is drawn as an engraved strand (outline, twisted yarn).
   - Span: threads held between two beams of the load frame. Each has its own breaking load; past it the upper
           end recoils and hangs as a short limp stub under its clamp, and the lower end falls and lies along the
           beam below.
   A thread is a hairline at the scale of the page and thickens with the camera when the view closes in. */
import * as THREE from 'three';
import { common, PAPER_GLSL } from './thread-ink.js';

function strip(K) {                              // K segments per ribbon
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [];
  for (let i = 0; i <= K; i++) P.push(i / K, -1, 0, i / K, 1, 0);
  for (let i = 0; i < K; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  return g;
}

/* uW, uWr: width of a black and of the red thread in device px at zoom 1; uPx: device px per world unit; uZm: camera zoom */
const shared = { ...common, uRes: { value: new THREE.Vector2(1, 1) }, uW: { value: 1.5 }, uWr: { value: 3 }, uPx: { value: 1000 }, uZm: { value: 1 }, uEw: { value: 1.4 }, uPitch: { value: 5.6 } };
export const lineUniforms = shared;

const RIBBON = /* glsl */`
uniform vec2 uRes; uniform float uW; uniform float uWr; uniform float uPx; uniform float uZm;
varying float vD; varying float vHw; varying float vRed; varying float vA; varying float vL;
void ribbon(vec3 p, vec3 tg, float redv, float alpha, float hw, float len){
  mat4 pv=projectionMatrix*viewMatrix;
  vec4 c=pv*vec4(p,1.), c2=pv*vec4(p+normalize(tg+vec3(0.,-1e-6,0.))*.004,1.);
  vec2 d=(c2.xy/c2.w-c.xy/c.w)*uRes; float l=length(d); d=l>1e-5?d/l:vec2(0.,-1.);
  float w=max(mix(uW,uWr,redv)*max(1.,uZm),2.*hw*uPx), h=w*.5+1.;
  c.xy+=vec2(-d.y,d.x)*position.y*h*2./uRes*c.w;
  vD=position.y*h; vHw=w*.5; vRed=redv; vA=alpha; vL=len*uPx;
  gl_Position=c;
}`;
const FRAG = /* glsl */`
precision highp float;
${PAPER_GLSL}
uniform float uEw; uniform float uPitch;
varying float vD; varying float vHw; varying float vRed; varying float vA; varying float vL;
void main(){
  float ad=abs(vD), cov=clamp(vHw+.5-ad,0.,1.)*vA;
  if(cov<.004) discard;
  float body=smoothstep(1.9,3.3,vHw);                         // a hairline is solid ink; a strand is engraved
  float t=clamp(vD/max(vHw,1e-3),-.999,.999), nz=sqrt(1.-t*t);
  float edge=1.-smoothstep(uEw-.7,uEw+.7,vHw-ad);
  float lum=clamp(.3+.8*(-.5*t+.62*nz),0.,1.), w=smoothstep(.12,.85,1.-lum)*.66;
  float c=(asin(t)*vHw*1.1+vL*.5)/uPitch, fw=max(fwidth(c),1e-5), tri=abs(fract(c)-.5)*2.;
  float ln=clamp((w-tri)/(2.*fw)+.5,0.,1.)*smoothstep(0.,.07,w);
  ln=mix(ln,w*.9,smoothstep(.34,.62,fw));
  // the red thread is a solid red body at any scale; its twist is drawn on it in a darker red
  vec3 col=mix(mix(paper(),uInk,mix(1.,max(edge,ln),body)),mix(uRedC,uRedD,body*max(ln,edge*.55)),vRed);
  gl_FragColor=vec4(col,cov);
}`;

const SEG_V = /* glsl */`
attribute vec3 iA; attribute vec3 iB; attribute vec4 iP; attribute vec4 iQ;
// iP: red, start, duration, flags (1 = sways like a plumb line, 2 = B is in the space of uM as well)
// iQ: half width at A and at B in world units (0 = hairline), phase of the twist
uniform mat4 uM; uniform float uFront; uniform float uProg; uniform float uSway; uniform float uThin;
${RIBBON}
void main(){
  float sw=mod(iP.w,2.), sp=step(1.5,iP.w);
  vec3 A=(uM*vec4(iA,1.)).xyz, B=mix(iB,(uM*vec4(iB,1.)).xyz,sp);
  float tip=min(clamp((A.y-uFront)/max(A.y-B.y,1e-4),0.,1.),clamp((uProg-iP.y)/max(iP.z,1e-4),0.,1.));
  float t=position.x*tip;
  vec3 p=mix(A,B,t);
  p.x+=uSway*sw*t;
  float keep=max(iP.x,step(mod(float(gl_InstanceID),3.),.5));      // seen from far, a sheet keeps one thread in three (uThin)
  ribbon(p,B-A,iP.x,step(.0005,tip)*mix(1.,keep,uThin),mix(iQ.x,iQ.y,t),t*length(B-A)+iQ.z);
}`;

const SPAN_V = /* glsl */`
attribute vec4 iS; attribute vec4 iF;
// iS: x, breaking load, length of the stub (fraction of the span), seed
// iF: part (0 the thread, then its stub; 1 the fallen end; 2, 3 the frayed fibres of the stub), red, length that lies in view, side it falls to
uniform vec3 uTop; uniform vec3 uBot;      // the clamp line above and the entry line below, in world space (y, z used)
uniform mat4 uMB;                          // the beam below: its own space in world units -> world
uniform vec3 uLie;                         // on that beam: y of its top face, z of the entry line, z of its front edge
uniform float uLoad; uniform float uDel; uniform float uT; uniform float uK; uniform float uS0; uniform float uSlack;
${RIBBON}
float h1(float n){ return fract(sin(n*91.345+7.13)*43758.5453); }
float sm(float x){ x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
// the stub under its clamp: it whips back when the thread parts, then hangs limp with a slight kink
vec2 stub(float u,float Ls,float e,float sd,out float th){
  float kf=mix(.3,.7,h1(sd+.2)), al=(h1(sd+.4)-.5)*mix(.25,1.,h1(sd+.6));
  float wh=sin(3.1416*sqrt(e))*(h1(sd+.8)<.5?-1.:1.)*mix(1.6,3.2,h1(sd+.5));
  vec2 p=vec2(0.); th=0.;
  float du=u/12.;
  for(int i=0;i<12;i++){
    float f=(float(i)+.5)*du/Ls;
    th=al*sm((f-kf)*5.+.5)*sm(e*3.)+wh*f*sin(f*3.6+sd*6.);
    p+=vec2(sin(th),-cos(th))*du;
  }
  return p*vec2(uK,1.);
}
// the fallen end, in the space of the beam it lies on: a long shallow arc along the top face
vec3 lie(float u,float x,float sd,float dir){
  float a=6.2832*h1(sd+.4), b=6.2832*h1(sd+.7), zr=mix(.2,1.,h1(sd+.15));
  float lx=dir*u*.95+.004*sin(u*mix(40.,90.,h1(sd+.2))+a)*sm(u/.02);
  float lz=mix(uLie.y,uLie.z,sm(u/.07)*zr)+.008*sin(u*mix(25.,60.,h1(sd+.5))+b)*sm(u/.03);
  float ly=uLie.x+.0012+.008*(.5-.5*cos(u*mix(30.,75.,h1(sd+.3))+b))*sm(u/.02)*h1(sd+.9);
  return vec3(x+lx,ly,lz);
}
void main(){
  float x=iS.x, sd=iS.w, t=position.x, part=iF.x;
  float S=length(uTop.yz-uBot.yz), Ls=iS.z*uS0;
  float brk=step(iS.y,uLoad), e=clamp((uLoad-iS.y)/uDel,0.,1.);
  vec3 p, tg=vec3(0.,-1.,0.); float alpha=1., th=0.;
  if(part<.5){
    if(brk<.5){                            // whole: a little slack until the load comes on
      float sl=(1.-sm(uLoad/.12))*uSlack*(h1(sd+.31)-.5)*2.*(1.+.35*sin(uT*.5+sd*20.));
      p=vec3(x+sl*sin(3.1416*t),mix(uTop.y,uBot.y,t),mix(uTop.z,uBot.z,t));
      tg=vec3(0.,uBot.y-uTop.y,uBot.z-uTop.z);
    } else {
      vec2 q=stub(t*Ls,Ls,e,sd,th);
      p=vec3(x+q.x,uTop.y+q.y,uTop.z); tg=vec3(sin(th),-cos(th),0.);
    }
  } else if(part<1.5){
    // it falls at once: what is down lies along the beam, what is not yet down sags over it
    float g=sm(clamp((uLoad-iS.y)/(uDel*.55),0.,1.)), L=max(S-Ls,1e-4), lay=g*iF.z, st=(1.-g)*(1.-g)*L;
    float u=t*(lay+st);
    vec3 up=normalize(vec3(0.,uTop.y-uBot.y,uTop.z-uBot.z));
    if(u<lay){
      p=(uMB*vec4(lie(u,x,sd,iF.w),1.)).xyz;
      tg=(uMB*vec4(lie(u+.002,x,sd,iF.w),1.)).xyz-p;
    } else {
      float v=(u-lay)/max(st,1e-4);
      p=(uMB*vec4(lie(lay,x,sd,iF.w),1.)).xyz+up*(u-lay)*(1.-.35*g);
      p.x+=iF.w*g*(.05*v*v+.012*sin(v*7.+sd*9.))*uK;
      tg=-up+vec3(iF.w*g*.4,0.,0.);
    }
    alpha=brk;
  } else {
    vec2 q=stub(Ls,Ls,e,sd,th);
    float k=part<2.5?1.:-1., fl=mix(.006,.02,h1(sd+part))*mix(.6,1.,uK), da=k*mix(.2,.8,h1(sd+part*1.7)), u=t*fl, a2=th+da*t;
    p=vec3(x+q.x+sin(th+da*.5*t)*u,uTop.y+q.y-cos(th+da*.5*t)*u,uTop.z);
    tg=vec3(sin(a2),-cos(a2),0.);
    alpha=brk*sm(e*4.);
  }
  ribbon(p,tg,iF.y,alpha,0.,0.);
}`;

function mat(vs, uniforms) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}

export class Seg {
  constructor(max) {
    const g = strip(2);
    this.A = new Float32Array(max * 3); this.B = new Float32Array(max * 3); this.P = new Float32Array(max * 4); this.Q = new Float32Array(max * 4);
    g.setAttribute('iA', this.aA = new THREE.InstancedBufferAttribute(this.A, 3));
    g.setAttribute('iB', this.aB = new THREE.InstancedBufferAttribute(this.B, 3));
    g.setAttribute('iP', this.aP = new THREE.InstancedBufferAttribute(this.P, 4));
    g.setAttribute('iQ', this.aQ = new THREE.InstancedBufferAttribute(this.Q, 4));
    this.u = { ...shared, uM: { value: new THREE.Matrix4() }, uFront: { value: -1e6 }, uProg: { value: 1e6 }, uSway: { value: 0 }, uThin: { value: 0 } };
    this.mesh = new THREE.Mesh(g, mat(SEG_V, this.u));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.max = max; this.n = 0; g.instanceCount = 0;
  }
  clear() { this.n = 0; }
  /* a, b: [x, y, z]; o: red, start, dur (progress), sway, both (B in the space of uM too), wa, wb (half widths, world), ph */
  add(a, b, o = {}) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.A.set(a, i * 3); this.B.set(b, i * 3);
    this.P.set([o.red ? 1 : 0, o.start ?? -1e6, o.dur ?? 1, (o.sway ? 1 : 0) + (o.both ? 2 : 0)], i * 4);
    this.Q.set([o.wa || 0, o.wb ?? o.wa ?? 0, o.ph || 0, 0], i * 4);
  }
  done() { this.mesh.geometry.instanceCount = this.n; this.aA.needsUpdate = this.aB.needsUpdate = this.aP.needsUpdate = this.aQ.needsUpdate = true; }
}

export class Span {
  constructor(max) {
    const g = strip(40);
    this.S = new Float32Array(max * 4); this.F = new Float32Array(max * 4);
    g.setAttribute('iS', this.aS = new THREE.InstancedBufferAttribute(this.S, 4));
    g.setAttribute('iF', this.aF = new THREE.InstancedBufferAttribute(this.F, 4));
    this.u = {
      ...shared, uTop: { value: new THREE.Vector3() }, uBot: { value: new THREE.Vector3(0, -1, 0) }, uMB: { value: new THREE.Matrix4() }, uLie: { value: new THREE.Vector3() },
      uLoad: { value: 0 }, uDel: { value: 0.04 }, uT: { value: 0 }, uK: { value: 1 }, uS0: { value: 1 }, uSlack: { value: 0.004 },
    };
    this.mesh = new THREE.Mesh(g, mat(SPAN_V, this.u));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.max = max; this.n = 0; g.instanceCount = 0;
  }
  clear() { this.n = 0; }
  /* one thread: x, breaking load (9 = never), stub length as a fraction of the span, seed, red, length lying in view, side */
  add(x, load, q, seed, redv = 0, lie = 0.1, side = 1) {
    const parts = load > 8 ? 1 : 4;
    for (let part = 0; part < parts; part++) {
      if (this.n >= this.max) return;
      const i = this.n++;
      this.S.set([x, load, q, seed], i * 4); this.F.set([part, redv, lie, side], i * 4);
    }
  }
  done() { this.mesh.geometry.instanceCount = this.n; this.aS.needsUpdate = this.aF.needsUpdate = true; }
}
