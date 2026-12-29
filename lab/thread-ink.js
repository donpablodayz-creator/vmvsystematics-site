/* THREAD — the engraving: a geometry builder and the two materials every solid object is drawn with.
   Nothing is shaded in grey. A fragment is either paper or ink: tone is made of parallel lines whose width
   follows the light, a crossed set in the deepest shadow, a ruled line along every face border, and a
   silhouette line from an inverted hull. Hatch coordinates are written by the builder in model units, so the
   lines belong to the object and follow its form. When the camera moves in or out, lines are added or
   dropped by octaves, so the density on screen stays that of a copperplate at any scale.
   Parts of an object can turn (uSpin, four channels) or be shown and hidden (uGate) from the scroll. */
import * as THREE from 'three';

export const PAPER = 0xf2efe8, INK = 0x15130f, RED = 0xd8330a, RED_D = 0x94200a;
const HATCH = 5.2;                       // model units (mm) between two hatch lines at weight 1

const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), k3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const AX = { x: 1, y: 2, z: 3 }, vp = new THREE.Vector4();

/* ---------- builder: boxes, cylinders, lathes, rings, tubes, helices -> one indexed BufferGeometry ---------- */
export class Ink {
  constructor() {
    this.P = []; this.N = []; this.U = []; this.K = []; this.H = []; this.S = []; this.T = []; this.G = []; this.I = [];
    this.m = new THREE.Matrix4(); this.st = [];
    // spin: [pivot x, y, z (local), axis 'x'|'y'|'z' (model), channel]; gate: [channel, threshold, +1 shown at or above | -1 shown below];
    // clip: 1 = drawn only above the height uCut (model y), cut clean across the fragment
    this.o = { tone: 0, lw: 1, hull: 1, kind: 0, dir: 0, den: 1, red: 0, spin: null, gate: null, clip: 0 };
  }
  push() { this.st.push(this.m.clone()); return this; }
  pop() { this.m.copy(this.st.pop()); return this; }
  move(x, y, z) { this.m.multiply(new THREE.Matrix4().makeTranslation(x, y, z)); return this; }
  rot(ax, a) { this.m.multiply(new THREE.Matrix4().makeRotationAxis(ax === 'x' ? new THREE.Vector3(1, 0, 0) : ax === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), a)); return this; }
  set(o) { Object.assign(this.o, o); return this; }
  /* a spin fixed where the builder stands now, whatever is moved or turned afterwards */
  spinAt(x, y, z, axis, ch = 0) { s3.set(x, y, z).applyMatrix4(this.m); return [s3.x, s3.y, s3.z, axis, ch, 1]; }

  /* one vertex. p, n, k in local space; (u,v) face coordinates 0..1 (a ruled line is drawn where they reach 0 or 1);
     h1/h2: hatch coordinates in model units, or null to derive them from the position and the dominant normal */
  vert(px, py, pz, nx, ny, nz, u, v, kx, ky, kz, h1, h2, o, tu = 0, tv = 0, mask = 0) {
    v3.set(px, py, pz).applyMatrix4(this.m);
    n3.set(nx, ny, nz).transformDirection(this.m);
    k3.set(kx, ky, kz).transformDirection(this.m);
    if (h1 == null) {
      const ax = Math.abs(n3.x), ay = Math.abs(n3.y), az = Math.abs(n3.z);
      // tops: lines along the long axis; walls: level lines (upright ones would close up on a face seen at a slant)
      if (ay >= ax && ay >= az) { h1 = v3.z; h2 = v3.x + v3.z * 0.6; }
      else if (az >= ax) { h1 = v3.y; h2 = v3.x * 0.8 + v3.y * 0.6; }
      else { h1 = v3.y; h2 = v3.z * 0.8 + v3.y * 0.6; }
      if (o.dir === 1) { const t = h1; h1 = h2; h2 = t; }
      else if (o.dir === 2) { h1 = (v3.x + v3.y + v3.z) * 0.7071; h2 = (v3.x - v3.y + v3.z) * 0.7071; }   // diagonal: the cut face of a section
    }
    this.P.push(v3.x, v3.y, v3.z); this.N.push(n3.x, n3.y, n3.z); this.U.push(u, v);
    this.K.push(k3.x * o.hull, k3.y * o.hull, k3.z * o.hull);
    // tone offset, line weight and kind are packed: kind 0 engraved, 1 always bare, 2 solid dark, 3 a soft cast shadow
    this.H.push(h1 * o.den / HATCH, h2 * o.den / HATCH, o.tone, o.lw + o.kind * 8);
    const sp = o.spin, g = o.gate;
    if (sp) { s3.set(sp[0], sp[1], sp[2]); if (!sp[5]) s3.applyMatrix4(this.m); this.S.push(s3.x, s3.y, s3.z, AX[sp[3]] + 4 * (sp[4] || 0)); } else this.S.push(0, 0, 0, 0);
    this.T.push(tu, tv, mask + (o.red ? 2 : 0));
    if (o.clip) this.G.push(9, -1e9); else if (g) this.G.push((g[0] + 1) * (g[2] < 0 ? -1 : 1), g[1]); else this.G.push(0, 0);
    return this.P.length / 3 - 1;
  }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }

  /* axis-aligned box from two corners; skip = string of faces to leave out, e.g. 'y-' */
  box(x0, y0, z0, x1, y1, z1, opt) {
    const o = opt ? { ...this.o, ...opt } : this.o, skip = o.skip || '';
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1], q = 0.57735;
    const face = (name, nx, ny, nz, c) => {
      if (skip.includes(name)) return;
      const id = c.map(([i, j, k, u, v]) => this.vert(X[i], Y[j], Z[k], nx, ny, nz, u, v, (i * 2 - 1) * q, (j * 2 - 1) * q, (k * 2 - 1) * q, null, null, o));
      this.quad(...id);
    };
    face('x+', 1, 0, 0, [[1, 0, 1, 0, 0], [1, 0, 0, 1, 0], [1, 1, 0, 1, 1], [1, 1, 1, 0, 1]]);
    face('x-', -1, 0, 0, [[0, 0, 0, 0, 0], [0, 0, 1, 1, 0], [0, 1, 1, 1, 1], [0, 1, 0, 0, 1]]);
    face('y+', 0, 1, 0, [[0, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 1, 0, 1, 1], [0, 1, 0, 0, 1]]);
    face('y-', 0, -1, 0, [[0, 0, 0, 0, 0], [1, 0, 0, 1, 0], [1, 0, 1, 1, 1], [0, 0, 1, 0, 1]]);
    face('z+', 0, 0, 1, [[0, 0, 1, 0, 0], [1, 0, 1, 1, 0], [1, 1, 1, 1, 1], [0, 1, 1, 0, 1]]);
    face('z-', 0, 0, -1, [[1, 0, 0, 0, 0], [0, 0, 0, 1, 0], [0, 1, 0, 1, 1], [1, 1, 0, 0, 1]]);
    return this;
  }

  /* cylinder along local axis 'x' | 'y' | 'z' from a to b; the centre is (c1, c2) on the two other axes
     in the order x:(y,z)  y:(z,x)  z:(x,y).
     hatch: default lines along the axis (they swell round the form), 'ring' lines round it, 'lay' a helix,
     'thread' the shallow helix of a screw */
  cyl(axis, a, b, c1, c2, r, opt) {
    const o = opt ? { ...this.o, ...opt } : this.o, n = o.seg || 20, ring = o.hatch === 'ring', lay = o.hatch === 'lay', caps = o.caps !== false;
    const at = (t, ca, sa, rr) => axis === 'x' ? [t, c1 + ca * rr, c2 + sa * rr] : axis === 'y' ? [c2 + sa * rr, t, c1 + ca * rr] : [c1 + ca * rr, c2 + sa * rr, t];
    const dir = (t, ca, sa) => axis === 'x' ? [t, ca, sa] : axis === 'y' ? [sa, t, ca] : [ca, sa, t];
    const row = [[], []];
    for (let j = 0; j <= n; j++) {
      const ang = j / n * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      for (let e = 0; e < 2; e++) {
        const p = at(e ? b : a, ca, sa, r), nn = dir(0, ca, sa), kk = dir((e ? 0.7 : -0.7) * Math.sign(b - a), ca * 0.7, sa * 0.7);
        const t = e ? b : a, scr = o.hatch === 'thread';
        const h1 = ring ? t : scr ? t + ang * r * 0.16 : lay ? t * 0.62 + ang * r * 1.15 : ang * r, h2 = ring || scr ? ang * r : lay ? t : t * 0.8 + ang * r * 0.6;
        row[e].push(this.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], 0.5, e, kk[0], kk[1], kk[2], h1, h2, o));
      }
    }
    const flip = b < a;
    for (let j = 0; j < n; j++) flip ? this.quad(row[0][j], row[1][j], row[1][j + 1], row[0][j + 1]) : this.quad(row[0][j], row[0][j + 1], row[1][j + 1], row[1][j]);
    if (caps) for (let e = 0; e < 2; e++) {
      const t = e ? b : a, s = (e ? 1 : -1) * Math.sign(b - a), nn = dir(s, 0, 0), c = at(t, 0, 0, 0);
      const ci = this.vert(c[0], c[1], c[2], nn[0], nn[1], nn[2], 0.5, 0.5, nn[0], nn[1], nn[2], null, null, o);
      let prev = -1;
      for (let j = 0; j <= n; j++) {
        const ang = j / n * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang), p = at(t, ca, sa, r), kk = dir(s * 0.7, ca * 0.7, sa * 0.7);
        const id = this.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], 0.5, 1, kk[0], kk[1], kk[2], null, null, o);
        if (prev >= 0) s > 0 ? this.I.push(ci, prev, id) : this.I.push(ci, id, prev);
        prev = id;
      }
    }
    return this;
  }

  /* solid of revolution round local axis 'x' | 'y' | 'z' through (c1, c2) (same order as cyl).
     prof = [[t, r], ...]: each segment is one band; a segment that runs towards +t faces outwards, so a closed solid
     starts on the axis at its low end and comes back to the axis at its high end.
     hatch: 'ring' lines round the axis (turned metal), default lines along the profile; flat faces take parallel
     lines unless 'ring' is asked. edges: false leaves out the ruled circles between bands, 'first' keeps the first one. */
  lathe(axis, c1, c2, prof, opt) {
    const o = opt ? { ...this.o, ...opt } : this.o, n = o.seg || 24, ring = o.hatch === 'ring', em = o.edges === undefined ? true : o.edges;
    const at = (t, ca, sa, rr) => axis === 'x' ? [t, c1 + ca * rr, c2 + sa * rr] : axis === 'y' ? [c2 + sa * rr, t, c1 + ca * rr] : [c1 + ca * rr, c2 + sa * rr, t];
    const dir = (t, ca, sa) => axis === 'x' ? [t, ca, sa] : axis === 'y' ? [sa, t, ca] : [ca, sa, t];
    const m = prof.length - 1, nt = [], nr = [];
    for (let i = 0; i < m; i++) { const dt = prof[i + 1][0] - prof[i][0], dr = prof[i + 1][1] - prof[i][1], l = Math.hypot(dt, dr) || 1; nt.push(-dr / l); nr.push(dt / l); }
    const closed = Math.abs(prof[0][0] - prof[m][0]) < 1e-6 && Math.abs(prof[0][1] - prof[m][1]) < 1e-6;
    const kn = i => {                                   // hull direction at profile point i: between its two bands
      const a = i > 0 ? i - 1 : closed ? m - 1 : 0, b = i < m ? i : closed ? 0 : m - 1;
      const t = nt[a] + nt[b], r = nr[a] + nr[b], l = Math.hypot(t, r) || 1;
      return [t / l, r / l];
    };
    let len = 0;
    for (let i = 0; i < m; i++) {
      const [t0, r0] = prof[i], [t1, r1] = prof[i + 1], sl = Math.hypot(t1 - t0, r1 - r0), flat = Math.abs(t1 - t0) < 1e-6, k0 = kn(i), k1 = kn(i + 1);
      const rows = [[], []];
      for (let j = 0; j <= n; j++) {
        const ang = j / n * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang), nn = dir(nt[i], ca * nr[i], sa * nr[i]);
        for (let e = 0; e < 2; e++) {
          const t = e ? t1 : t0, r = e ? r1 : r0, p = at(t, ca, sa, r), k = e ? k1 : k0, kk = dir(k[0], ca * k[1], sa * k[1]), l = len + (e ? sl : 0);
          let h1 = null, h2 = null;
          if (ring) { h1 = l; h2 = ang * Math.max(r0, r1); }
          else if (!flat) { h1 = ang * Math.max(r0, r1); h2 = l * 0.8 + ang * Math.max(r0, r1) * 0.6; }
          rows[e].push(this.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], 0.5, em === true ? e : em === 'first' && i === 0 && e === 0 ? 0 : 0.5, kk[0], kk[1], kk[2], h1, h2, o));
        }
      }
      for (let j = 0; j < n; j++) this.quad(rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]);
      len += sl;
    }
    return this;
  }

  /* flat annulus facing +axis at height t: its two borders are drawn as two clean circles */
  ring(axis, t, c1, c2, r0, r1, opt) {
    const o = opt ? { ...this.o, ...opt, hull: 0 } : { ...this.o, hull: 0 }, n = o.seg || 32;
    const at = (ca, sa, rr) => axis === 'x' ? [t, c1 + ca * rr, c2 + sa * rr] : axis === 'y' ? [c2 + sa * rr, t, c1 + ca * rr] : [c1 + ca * rr, c2 + sa * rr, t];
    const nn = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
    let pa = -1, pb = -1;
    for (let j = 0; j <= n; j++) {
      const ang = j / n * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang), p = at(ca, sa, r0), q = at(ca, sa, r1);
      const a = this.vert(p[0], p[1], p[2], nn[0], nn[1], nn[2], 0.5, r0 > 0 ? 0 : 0.5, 0, 0, 0, null, null, o);
      const b = this.vert(q[0], q[1], q[2], nn[0], nn[1], nn[2], 0.5, 1, 0, 0, 0, null, null, o);
      if (pa >= 0) this.quad(pa, pb, b, a);
      pa = a; pb = b;
    }
    return this;
  }

  /* round tube through points (local space): ring hatching that wraps the form */
  tube(pts, r, opt) {
    const o = opt ? { ...this.o, ...opt } : this.o, seg = o.seg || 10, curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    const steps = o.steps || Math.max(8, Math.round(curve.getLength() / (r * 1.6))), fr = curve.computeFrenetFrames(steps, false), rows = [];
    let len = 0, last = null;
    for (let i = 0; i <= steps; i++) {
      const c = curve.getPointAt(i / steps), N = fr.normals[i], B = fr.binormals[i], row = [];
      if (last) len += c.distanceTo(last);
      last = c;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nx = N.x * ca + B.x * sa, ny = N.y * ca + B.y * sa, nz = N.z * ca + B.z * sa;
        row.push(this.vert(c.x + nx * r, c.y + ny * r, c.z + nz * r, nx, ny, nz, 0.5, 0.5, nx, ny, nz, o.hatch === 'ring' ? len : a * r * 1.7, o.hatch === 'ring' ? a * r : len, o));
      }
      rows.push(row);
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) this.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    return this;
  }

  /* n round strands laid in a helix round the local y axis through (x = cx, z = cz), from y0 down to y1.
     R: radius of the helix (a number, or a function of y), r: radius of a strand, pitch: one turn, hand: +1 | -1.
     Both ends are cut square to the axis, so a cut shows a clean section. twist: slant of the hatching on each strand
     (yarns twisted against the lay). each(i) may return options for strand i, or false to leave it out. */
  helix({ y0, y1, R, r, n, pitch, hand = 1, phase = 0, cx = 0, cz = 0, seg = 10, per = 26, twist = 0, each = null, caps = true }, opt) {
    const base = opt ? { ...this.o, ...opt } : this.o, Rf = typeof R === 'function' ? R : () => R;
    const steps = Math.max(2, Math.ceil(Math.abs(y0 - y1) / pitch * per)), w = hand * 2 * Math.PI / pitch;
    const c = new THREE.Vector3(), c2 = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3();
    const centre = (y, th0, out) => { const th = th0 + w * (y0 - y), rr = Rf(y); return out.set(cx + rr * Math.cos(th), y, cz + rr * Math.sin(th)); };
    for (let i = 0; i < n; i++) {
      const eo = each ? each(i) : null;
      if (eo === false) continue;
      const o = eo ? { ...base, ...eo } : base, th0 = phase + i / n * Math.PI * 2, rows = [], ya = o.y0 ?? y0, yb = o.y1 ?? y1, st = Math.max(2, Math.round(steps * Math.abs(ya - yb) / Math.abs(y0 - y1)));
      const ends = [[], []];
      let len = 0;
      for (let s = 0; s <= st; s++) {
        const y = ya + (yb - ya) * s / st, row = [];
        centre(y, th0, c); centre(y - 0.5, th0, c2); T.subVectors(c2, c).normalize();
        const th = th0 + w * (y0 - y);
        N.set(Math.cos(th), 0, Math.sin(th)); B.crossVectors(T, N).normalize(); N.crossVectors(B, T);
        if (s) len += Math.abs(yb - ya) / st / Math.max(0.2, -T.y);
        for (let j = 0; j <= seg; j++) {
          const a = j / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          const nx = N.x * ca + B.x * sa, ny = N.y * ca + B.y * sa, nz = N.z * ca + B.z * sa;
          q.set(c.x + nx * r, c.y + ny * r, c.z + nz * r);
          if (s === 0 || s === st) { q.addScaledVector(T, (y - q.y) / T.y); ends[s ? 1 : 0].push([q.x, q.y, q.z]); }   // square cut
          row.push(this.vert(q.x, q.y, q.z, nx, ny, nz, 0.5, 0.5, nx, ny, nz, a * r * 1.25 + len * twist, len, o));
        }
        rows.push(row);
      }
      for (let s = 0; s < st; s++) for (let j = 0; j < seg; j++) this.quad(rows[s][j], rows[s][j + 1], rows[s + 1][j + 1], rows[s + 1][j]);
      if (caps) for (let e = 0; e < 2; e++) {
        const y = e ? yb : ya, s = e ? -1 : 1, co = { ...o, ...(o.cap || {}), hull: 0 };
        centre(y, th0, c);
        const ci = this.vert(c.x, c.y, c.z, 0, s, 0, 0.5, 0.5, 0, 0, 0, null, null, co);
        let prev = -1;
        for (const p of ends[e]) {
          const id = this.vert(p[0], p[1], p[2], 0, s, 0, 0.5, 1, 0, 0, 0, null, null, co);
          if (prev >= 0) s > 0 ? this.I.push(ci, id, prev) : this.I.push(ci, prev, id);
          prev = id;
        }
      }
    }
    return this;
  }

  /* a flat panel facing +z (in the current transform) that carries an inscription: rect = [u0, v0, u1, v1] in the atlas */
  label(x0, y0, x1, y1, z, rect, opt) {
    const o = opt ? { ...this.o, ...opt, hull: 0 } : { ...this.o, hull: 0 };
    const c = [[x0, y0, rect[0], rect[1], 0, 0], [x1, y0, rect[2], rect[1], 1, 0], [x1, y1, rect[2], rect[3], 1, 1], [x0, y1, rect[0], rect[3], 0, 1]];
    this.quad(...c.map(([x, y, tu, tv, u, v]) => this.vert(x, y, z, 0, 0, 1, u, v, 0, 0, 0, null, null, o, tu, tv, 1)));
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.U, 2));
    g.setAttribute('aK', f(this.K, 3)); g.setAttribute('aH', f(this.H, 4)); g.setAttribute('aS', f(this.S, 4));
    g.setAttribute('aT', f(this.T, 3)); g.setAttribute('aG', f(this.G, 2));
    g.setIndex(this.I);
    g.computeBoundingSphere();
    return g;
  }
}

/* ---------- shaders ---------- */
export const PAPER_GLSL = /* glsl */`
uniform vec3 uPaper; uniform vec3 uInk; uniform vec3 uRedC; uniform vec3 uRedD;
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 paper(){ vec2 f=gl_FragCoord.xy; return uPaper*(1.-.011*hash21(floor(f*.5))-.009*hash21(floor(f*.17)+7.)); }
`;

const MOVE = /* glsl */`
attribute vec3 aK; attribute vec4 aH; attribute vec4 aS; attribute vec3 aT; attribute vec2 aG;
uniform vec4 uSpin; uniform vec4 uGate; uniform float uCut;
varying float vClip;
vec3 rotAx(vec3 v,float ax,float a){ float c=cos(a), s=sin(a);
  return ax<1.5 ? vec3(v.x, v.y*c-v.z*s, v.y*s+v.z*c) : ax<2.5 ? vec3(v.x*c+v.z*s, v.y, v.z*c-v.x*s) : vec3(v.x*c-v.y*s, v.x*s+v.y*c, v.z); }
float chan(vec4 u,float i){ return i<.5?u.x:i<1.5?u.y:i<2.5?u.z:u.w; }
void moved(inout vec3 p, inout vec3 n, inout vec3 k){
  if(aS.w>.5){ float ch=floor((aS.w-.5)/4.), ax=aS.w-ch*4., a=chan(uSpin,ch);
    p=aS.xyz+rotAx(p-aS.xyz,ax,a); n=rotAx(n,ax,a); k=rotAx(k,ax,a); }
}
bool gone(){ vClip=aG.x>8.5?position.y-uCut:1.; if(abs(aG.x)<.5||aG.x>8.5) return false; float g=chan(uGate,abs(aG.x)-1.); return aG.x>0. ? g<aG.y : g>=aG.y; }
`;

const FILL_V = /* glsl */`
${MOVE}
uniform mat4 uSh;
varying vec2 vUv; varying vec4 vH; varying vec3 vN; varying vec3 vS; varying vec3 vT;
void main(){
  vec3 p=position, n=normal, k=aK; moved(p,n,k);
  vUv=uv; vH=aH; vN=n; vT=aT;
  vec4 s=uSh*vec4(position,1.); vS=s.xyz*.5+.5;
  gl_Position=gone()?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const FILL_F = /* glsl */`
precision highp float;
${PAPER_GLSL}
uniform sampler2D tSh; uniform sampler2D tMask;
uniform vec3 uL; uniform float uF; uniform float uPh; uniform float uB; uniform float uLw; uniform float uShOn; uniform float uTexel; uniform float uBias;
uniform float uShK; uniform float uCap;
varying vec2 vUv; varying vec4 vH; varying vec3 vN; varying vec3 vS; varying vec3 vT; varying float vClip;
float lineSet(float c,float w){
  float fw=max(fwidth(c),1e-5), tri=abs(fract(c)-.5)*2.;
  float wa=w*(1.-.5*uB), wb=w*.5*uB;                    // the octave above comes in between the lines as the view closes in
  float a=clamp((wa-tri)/(2.*fw)+.5,0.,1.)*smoothstep(0.,.07,wa);
  float b=clamp((wb-1.+tri)/(2.*fw)+.5,0.,1.)*smoothstep(0.,.05,wb);
  return mix(max(a,b),w*.92,smoothstep(.34,.62,fw*(1.+uB)));          // too fine to resolve: its average, never moiré
}
float lit(vec2 o,float bias){ return step(vS.z-bias,texture2D(tSh,vS.xy+o*uTexel).r); }
void main(){
  if(vClip<0.) discard;
  vec3 n=normalize(vN);
  float kind=floor(vH.w/8.+.01), lw=vH.w-kind*8.;
  float nl=dot(n,uL), sh=1.;
  if(uShOn>.5){
    float b=uBias*(1.+2.5*(1.-clamp(nl,0.,1.)));
    sh=(lit(vec2(0.),b)*2.+lit(vec2(2.6,1.1),b)+lit(vec2(-2.6,-1.1),b)+lit(vec2(1.1,-2.6),b)+lit(vec2(-1.1,2.6),b)
       +lit(vec2(1.3,.5),b)+lit(vec2(-1.3,-.5),b)+lit(vec2(.5,-1.3),b)+lit(vec2(-.5,1.3),b))/10.;
    sh=mix(sh,smoothstep(.34,.66,sh),uShK);              // a cast shadow that ends on a clean contour
  }
  float lum=.27+.73*clamp(nl*1.2,0.,1.)*sh;
  float d=clamp(1.-lum+vH.z+.09*(1.-sh)*step(0.,nl),0.,1.);
  if(kind>.5&&kind<1.5) d=0.;
  float w1=smoothstep(.13,.84,d)*.70, w2=smoothstep(.72,1.,d)*.36;
  if(kind>2.5){                                          // a cast shadow on the paper: one set of lines that thins out towards its edge
    vec2 q=min(vUv,1.-vUv); w1=vH.z*smoothstep(0.,.5,q.x)*smoothstep(0.,.5,q.y); w2=0.; lw=0.;
  }
  float ink=max(lineSet(vH.x*uF+uPh,w1),lineSet(vH.y*uF+uPh,w2));
  if(kind>1.5&&kind<2.5) ink=1.;
  float fl=floor(vT.z+.5), msk=mod(fl,2.), m=texture2D(tMask,vT.xy).r;
  if(msk>.5){                                            // an inscription: the letter is cut in, outlined and cross-hatched
    float fm=max(fwidth(m),1e-4), in_=clamp((m-.5)/fm+.5,0.,1.), ol=1.-smoothstep(.6,1.9,abs(m-.5)/fm);
    float cut=max(lineSet((vH.x+vH.y*.6)*uF*1.5+uPh,.56),lineSet((vH.x-vH.y*.9)*uF*1.5+uPh,.44));
    cut=mix(1.,cut,smoothstep(uCap,uCap*1.6,66./max(fwidth(vT.y)*1024.,1e-3)));   // small letters are cut solid
    ink=max(ink*(1.-in_),max(ol,cut*in_));
  }
  vec2 e=min(vUv,1.-vUv)/max(fwidth(vUv),vec2(1e-6));
  float t=uLw*lw;
  ink=max(ink,(1.-smoothstep(t-.55,t+.55,min(e.x,e.y)))*step(.05,lw));
  float rd=step(1.5,fl);                                // the red thread is a solid red body; its hatching is a darker red
  gl_FragColor=vec4(mix(mix(paper(),uRedC,rd),mix(uInk,uRedD,rd),ink),1.);
}`;

const HULL_V = /* glsl */`
${MOVE}
uniform vec2 uRes; uniform float uO;
varying float vRd;
void main(){
  vec3 p=position, n=normal, k=aK; moved(p,n,k);
  mat4 pm=projectionMatrix*modelViewMatrix;
  vec4 c=pm*vec4(p,1.), c2=pm*vec4(p+k,1.);
  vec2 d=(c2.xy/c2.w-c.xy/c.w)*uRes;
  float l=length(d), on=step(.01,dot(aK,aK));
  c.xy+=(l>1e-4?d/l:vec2(0.))*uO*on*2./uRes*c.w;
  c.z+=.0004*c.w;
  vRd=step(1.5,aT.z);
  gl_Position=gone()?vec4(2.,2.,2.,1.):c;
}`;

const HULL_F = /* glsl */`
precision highp float;
uniform vec3 uInk; uniform vec3 uRedC;
varying float vRd; varying float vClip;
void main(){ if(vClip<0.) discard; gl_FragColor=vec4(mix(uInk,uRedC,vRd),1.); }`;

/* ---------- inscriptions: the firm's words cut into the steel. One atlas, redrawn when the language changes ---------- */
const AT = { w: 2048, h: 1024, row: 128 };
const SLOTS = {            // name: [row, x0, width] in fractions of the atlas width; a row is 2048 x 128
  time: [0, 0, 0.56], costs: [1, 0, 0.44], bar: [1, 0.46, 0.5], limit: [2, 0, 0.26], expo: [2, 0.28, 0.42],
  timeS: [4, 0, 0.5], costsS: [4, 0.5, 0.5], barS: [5, 0, 0.5],        // the same words in a shorter slot, for the flanges of narrow screens
};
export const slot = n => { const [r, x, w] = SLOTS[n]; return [x, 1 - (r + 1) * AT.row / AT.h, x + w, 1 - r * AT.row / AT.h]; };
export const slotAspect = n => SLOTS[n][2] * AT.w / AT.row;
const acv = document.createElement('canvas');
acv.width = AT.w; acv.height = AT.h;
const actx = acv.getContext('2d');
const atlas = new THREE.CanvasTexture(acv);
atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.anisotropy = 4;
/* words = { slot name: text }. Spaced capitals, fitted to their slot. */
export function inscribe(words) {
  const c = actx;
  c.fillStyle = '#000'; c.fillRect(0, 0, AT.w, AT.h);
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  for (const k in SLOTS) {
    const t = (words[k.replace(/S$/, '')] || '').toUpperCase(), [r, x, w] = SLOTS[k];
    if (!t) continue;
    const bw = w * AT.w, track = 0.2, fit = px => { c.font = `600 ${px}px Archivo, Arial, sans-serif`; let s = 0; for (const ch of t) s += c.measureText(ch).width + track * px; return s - track * px; };
    let px = 96;
    px = Math.min(px, px * (bw * 0.9) / fit(px));
    const tw = fit(px);
    let cx = x * AT.w + (bw - tw) / 2;
    const base = r * AT.row + AT.row / 2 + px * 0.355;
    for (const ch of t) { c.fillText(ch, cx, base); cx += c.measureText(ch).width + track * px; }
  }
  atlas.needsUpdate = true;
}

export const common = { uPaper: { value: new THREE.Color(PAPER) }, uInk: { value: new THREE.Color(INK) }, uRedC: { value: new THREE.Color(RED) }, uRedD: { value: new THREE.Color(RED_D) }, tMask: { value: atlas }, uCap: { value: 14 } };
for (const k of ['uPaper', 'uInk', 'uRedC', 'uRedD']) common[k].value.convertLinearToSRGB();   // the page works in display values: no colour management

/* An engraved object: fill mesh + outline mesh sharing one geometry, with its own baked shadow map.
   home = the camera zoom at which its hatching has its nominal pitch. */
export function engraved(geo, { light = [-0.36, 0.86, 0.36], shadow = 0, bias = 3.2, home = 1 } = {}) {
  const L = new THREE.Vector3(...light).normalize();
  const u = {
    ...common, tSh: { value: null }, uSh: { value: new THREE.Matrix4() }, uL: { value: L }, uF: { value: 1 }, uPh: { value: 0 }, uB: { value: 0 }, uLw: { value: 1.2 },
    uShOn: { value: 0 }, uTexel: { value: 1 / 2048 }, uBias: { value: 0.0016 }, uRes: { value: new THREE.Vector2(1, 1) }, uO: { value: 1.6 },
    uSpin: { value: new THREE.Vector4() }, uGate: { value: new THREE.Vector4() }, uCut: { value: -1e9 }, uShK: { value: 0 },
  };
  const fill = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: FILL_V, fragmentShader: FILL_F }));
  const hull = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: HULL_V, fragmentShader: HULL_F, side: THREE.BackSide }));
  const group = new THREE.Group();
  group.add(fill, hull);
  fill.frustumCulled = hull.frustumCulled = false;
  group.userData = { u, L, shadow, geo, bias, fill, hull, home, f0: 1 };
  return group;
}

/* Bake the shadow map of an engraved object once: the light is fixed to the object, so it never changes. */
export function bake(renderer, obj) {
  const { u, L, shadow } = obj.userData, geo = obj.userData.geo;
  if (!shadow || !geo.boundingSphere || !(geo.boundingSphere.radius > 0)) return;
  const bs = geo.boundingSphere, r = bs.radius * 1.02, cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, r * 4);
  cam.position.copy(bs.center).addScaledVector(L, r * 2);
  cam.up.set(0, 1, 0.001);
  cam.lookAt(bs.center);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  // only the depth is read: 16 bits of it are many times finer than the bias, and the colour buffer is kept to one channel
  const rt = new THREE.WebGLRenderTarget(shadow, shadow, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(shadow, shadow, THREE.UnsignedShortType) });
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const sc = new THREE.Scene(), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.frustumCulled = false; sc.add(m);
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null);
  renderer.setViewport(renderer.getViewport(vp));      // three rounds the viewport of the canvas in one place and floors it in the other: keep the first, whenever a map is baked
  m.material.dispose();
  if (obj.userData.rt) obj.userData.rt.dispose();
  obj.userData.rt = rt;
  u.tSh.value = rt.depthTexture; u.uTexel.value = 1 / shadow; u.uShOn.value = 1; u.uBias.value = (obj.userData.bias || 3.2) / (r * 4 - 0.01);
  u.uSh.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
}

/* per resize: px = device pixels per model unit at the object when the camera zoom is 1, res = drawing buffer size */
export function tune(obj, px, resW, resH, dpr, weight = 1) {
  const d = obj.userData, u = d.u;
  d.f0 = HATCH * px / (5.6 * dpr);                  // about 5.6 CSS px between two lines at zoom 1
  u.uRes.value.set(resW, resH);
  u.uLw.value = 1.15 * dpr * weight; u.uO.value = 1.9 * dpr * weight;
  d.z = -1;
}

/* per frame: the camera zoom. Lines keep their pitch on screen: one octave is exchanged for the next as the view moves. */
export function zoomTo(obj, z) {
  const d = obj.userData;
  if (d.z === z) return;
  d.z = z;
  const r = z / d.home, q = 2 ** Math.floor(Math.log2(r) + 1e-6);
  d.u.uF.value = d.f0 * d.home * q; d.u.uPh.value = 0.5 * (q - 1); d.u.uB.value = Math.min(1, Math.max(0, r / q - 1));
}

/* swap the geometry of an engraved object (the old one is released) and bake its shadow again */
export function regeo(renderer, obj, geo) {
  const d = obj.userData;
  d.geo.dispose();
  d.geo = d.fill.geometry = d.hull.geometry = geo;
  bake(renderer, obj);
}
