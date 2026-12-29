/* BEAM — the world, the camera and the rays.
   World units: 1 = one viewport height, on both axes. x = 0 is the optical axis, y grows down the instrument.
   Every ray is traced once with Snell's law: vertical shaft -> glass rod (a circle, n = 1.5) -> flat face of the long
   glass bar (n = 1.7) -> a faceted exit face whose slope is solved ray by ray so that each ray leaves exactly vertical.
   Further down the survivors go through a biconvex lens (n = 1.7) and a small concave one that sets them parallel again. */
import { clamp, mix, sm, rng } from './core.js';
import { RING } from './beam-iris.js';

const N_ROD = 1.5, N_BAR = 1.7, N_LENS = 1.7, H_MAX = 0.93;

/* ---- the top of the instrument: sky, entrance plate, rod, long bar ---- */
export function layout(v) {
  const wu = v.w / v.h, small = v.small;
  const ax = small ? wu * 0.5 : wu * 0.58;            // axis, from the left edge
  const L = { wu, small, ax, xl: -ax, xr: wu - ax, w: v.w, h: v.h };
  L.narrow = !small && v.w < 1700;                    // a desktop screen that is not the ultrawide
  L.retR = small ? 0.19 : 0.39;                       // the graticule once it has locked
  L.retR0 = small ? 0.235 : 0.80;                      // and on the first frame: larger than the screen
  L.retSy = small ? 0.68 : 0.58;                      // its height on the screen: it never moves sideways
  L.lockS = 0.56;                                     // scroll position of the lock
  L.lockY = L.lockS + L.retSy;                        // world y of the chosen field
  L.plate0 = L.lockY + 0.85; L.plate1 = L.plate0 + 0.26;   // entrance plate
  L.rodR = 0.10; L.rodY = L.plate1 + 0.66;            // glass rod
  const need = Math.max(-L.xl, L.xr) + 0.03;
  L.F = Math.max(small ? 0.52 : 0.90, need / Math.tan(57 * Math.PI / 180));
  L.barY = L.rodY + L.rodR + 0.012 + L.F;             // flat face of the long glass bar
  L.sp = (small ? 9 : v.w > 2000 ? 13 : 10.5) / v.h;  // spacing of the curtain
  L.facet = small ? 0.092 : 0.165;                    // width of one facet of the bar
  return L;
}

/* ---- Snell ---- */
function refract(dx, dy, nx, ny, eta) {               // n points against the ray
  const ci = -(nx * dx + ny * dy), k = 1 - eta * eta * (1 - ci * ci);
  if (k < 0) return null;
  const f = eta * ci - Math.sqrt(k);
  return [eta * dx + f * nx, eta * dy + f * ny];
}
// one ray of the shaft entering the rod at x = h*R; returns its path down to the flat face of the bar
function throughRod(L, h) {
  const R = L.rodR, cy = L.rodY, x = h * R;
  const y1 = cy - Math.sqrt(R * R - x * x);
  let nx = x / R, ny = (y1 - cy) / R;
  const t = refract(0, 1, nx, ny, 1 / N_ROD);
  const cr = -(t[0] * nx + t[1] * ny), x2 = x + t[0] * 2 * R * cr, y2 = y1 + t[1] * 2 * R * cr;
  nx = (x2) / R; ny = (y2 - cy) / R;
  const o = refract(t[0], t[1], -nx, -ny, N_ROD);
  const k = (L.barY - y2) / o[1], x3 = x2 + o[0] * k;
  const d = refract(o[0], o[1], 0, -1, 1 / N_BAR);
  return { x, y1, x2, y2, x3, ox: o[0], oy: o[1], dx: d[0], dy: d[1] };
}

/* ---- the fan and the curtain: N rays that end evenly spaced and exactly vertical ---- */
export function design(L) {
  const half = Math.max(-L.xl, L.xr) + 0.02;
  const lim = Math.abs(throughRod(L, H_MAX).x3) - 0.02;
  const m = Math.floor(Math.min(half, lim) / L.sp);           // rays on each side of the centre one
  const N = 2 * m + 1, rays = new Array(N);
  const per = Math.max(2, Math.round(L.facet / L.sp));        // rays per facet of the bar
  const zone = Math.round((L.small ? 0.05 : 0.105) / L.sp);   // half-width of the central lens, in rays
  let tMax = 0.07, depth = new Float64Array(m + 1).fill(tMax);
  for (let pass = 0; pass < 5; pass++) {
    // 1. entry height of each ray so that it leaves the bar at j*sp (left side; the right side is the mirror image)
    const side = [];
    for (let j = 0; j <= m; j++) {
      const want = -j * L.sp;
      let a = 0, b = H_MAX, r = null;
      for (let it = 0; it < 44; it++) {
        const h = (a + b) / 2;
        r = throughRod(L, h);
        if (r.x3 + depth[j] * r.dx / r.dy > want) a = h; else b = h;
      }
      r.h = (a + b) / 2;
      side.push(r);
    }
    // 2. the faceted exit face: tangent of the glass at each ray is fixed by n1*d1 - n2*d2 being the normal
    const tan = side.map(r => { const nx = N_BAR * r.dx, ny = N_BAR * r.dy - 1, l = Math.hypot(nx, ny); return [-ny / l, nx / l]; });
    let px = 0, py = L.barY + tMax, tx = -1, ty = 0, drop = 0;
    for (let j = 0; j <= m; j++) {
      const r = side[j], T = tan[j];
      const start = j > zone && (j - zone - 1) % per === 0;
      if (start) {                                              // riser, then a new facet at full depth
        px = r.x3 + r.dx * tMax / r.dy; py = L.barY + tMax;
      } else {
        // meet the line through the previous point along the mean tangent
        let ux = tx + T[0], uy = ty + T[1];
        const ul = Math.hypot(ux, uy); ux /= ul; uy /= ul;
        const det = r.dx * (-uy) - r.dy * (-ux);
        const bx = px - r.x3, by = py - L.barY;
        const s = (bx * (-uy) - by * (-ux)) / det;
        px = r.x3 + r.dx * s; py = L.barY + r.dy * s;
      }
      tx = T[0]; ty = T[1];
      r.x4 = px; r.y4 = py; r.tip = start;                      // tip: this ray leaves by the deep end of a facet
      depth[j] = py - L.barY;
      drop = Math.max(drop, tMax - depth[j]);
    }
    const want = Math.max(0.06, drop + 0.05);
    if (pass < 4 && Math.abs(want - tMax) > 1e-4) { for (let j = 0; j <= m; j++) depth[j] += want - tMax; tMax = want; }
    // 3. keep the result
    if (pass === 4) {
      const g0 = Math.abs((side[1].h - side[0].h) / L.sp);
      for (let j = 0; j <= m; j++) {
        const a = side[Math.max(0, j - 1)], b = side[Math.min(m, j + 1)];
        const g = Math.abs((b.h - a.h) / ((Math.min(m, j + 1) - Math.max(0, j - 1)) * L.sp)) / g0;
        const r = side[j];
        r.gain = Math.pow(clamp(g, 0.02, 1), 0.3);
        rays[m - j] = r;
        if (j) rays[m + j] = { ...r, x: -r.x, x2: -r.x2, x3: -r.x3, x4: -r.x4, ox: -r.ox, dx: -r.dx };
      }
    }
  }
  return { rays, N, m, tMax, shaft: Math.abs(rays[0].x) };
}

/* ---- everything below the long bar. Page positions and world positions part company four times: at the gates (the
        view pushes in, holds, steps back, holds, pulls out), at the iris (the view holds), and at the bar that watches
        (push in, hold, pull out). L.off1, L.off2 and L.off3 are page minus world after each. ---- */
export function stations(L, D) {
  const small = L.small, K = small ? 3 : 5;
  L.K = K;
  L.S = small ? 0.15 : Math.min(0.45, 0.2 * L.wu - 0.03);    // the survivors sit between -S and +S
  L.d = 2 * L.S / (K - 1);
  L.barB = L.barY + D.tMax;
  // 3 THE STACK: two slabs across the frame; the first follows the bar closely
  L.s1 = L.barB + 0.34; L.s1b = L.s1 + 0.38;
  L.s2 = L.s1b + 1.00; L.s2b = L.s2 + 0.38;
  // 4 THE GATES: the last plate, with one gate per survivor
  L.g0 = L.s2b + 0.52; L.g1 = L.g0 + 0.50;
  L.rk = Math.min(0.062, 0.275 * L.d); L.gk = L.rk * 1.46;      // radius of a selector, and how far it sits from its opening
  L.cw = small ? 0.007 : 0.009;                                // half-width of an opening
  L.bc = small ? 0.0042 : 0.0065;                              // half-width of a survivor: a beam, not a line
  L.knobY = L.g0 + 0.385; L.filtY = L.knobY + L.rk * 0.74;
  // the view pushes in on the first gates (phones: the middle one) and holds while their selectors turn, steps back
  // until every gate is in the frame and holds while the others turn, then pulls out
  L.Z = small ? 2.4 : 3.0; L.Zm = small ? 1 : 1.4;
  L.fxw = small ? (L.gk + L.rk) * 0.5 : -L.S - 0.035;         // the point the view pushes in on
  L.fsx = small ? 0.5 : 0.385; L.fsy = small ? 0.63 : 0.50;    // where it sits on the screen in the close view
  L.x2 = small ? L.ax + L.fxw - 0.039 : 0.30 * L.wu; L.fsy2 = 0.62;   // and in the second one (x2: beam.js refines it from the text)
  L.pEnd = -0.14;
  L.zA = L.g0 - (small ? 0.50 : 0.30); L.zB = L.zA + 0.75;
  L.zC = L.zB + (small ? 0.85 : 1.6); L.zC2 = L.zC + (small ? 0.7 : 0.55);
  L.zC3 = L.zC2 + (small ? 0.8 : 1.26); L.zD = L.zC3 + (small ? L.fsy2 - L.pEnd : 0.6);
  const a = L.zB, b = L.zC2;                                   // when each selector goes from STOP to RELEASE
  L.relT = small ? [[b - 0.1, b + 0.32], [a + 0.05, a + 0.8], [b + 0.32, b + 0.74]]
    : [[a + 0.05, a + 0.80], [a + 0.76, a + 1.55], [b - 0.12, b + 0.32], [b + 0.30, b + 0.74], [b + 0.72, b + 1.18]];
  L.off1 = L.zD - (L.knobY - L.pEnd);
  const F = fates(L, D);
  // 5 THE LENS, held by two jaws that cross the frame
  L.lensA = L.S + 0.07; L.lensR = small ? 0.7 : 1.2;
  L.lensT = 2 * (L.lensR - Math.sqrt(L.lensR * L.lensR - L.lensA * L.lensA)) + 0.04;
  L.lens0 = L.g1 + 0.36; L.lensY = L.lens0 + L.lensT / 2; L.jawH = small ? 0.085 : 0.12;
  // 6 THE IRIS
  L.irisR = small ? 0.165 : L.narrow ? 0.30 : 0.335;  // radius of the blade field (face view)
  if (!small) {
    // a window that is nearly square: the housing is made smaller, so that the column on its left is still wide enough
    // for the text of the chapter (the page margin, about five letters of the headline, the gap beam.js keeps), and
    // so that the index of its control and the word over it stay in the frame on its right
    const pad = clamp(0.05 * L.w, 22, 96), col = Math.max(260, 4.7 * clamp(Math.min(0.041 * L.w, 0.084 * L.h), 36, 128));
    const word = (2.4 * Math.max(14, 0.021 * L.h) + 14) / L.h;
    const fit = Math.min(L.ax - (pad + col + 30) / L.h - 0.055, L.xr - 0.165 - word) / RING.out;
    if (fit < L.irisR) { L.irisR = Math.max(0.165, fit); L.tight = true; }
  }
  L.faceCy = small ? 0.70 : 0.515;                    // where the iris sits on the screen, face view
  L.apR = L.irisR * 0.24;                             // the fixed aperture
  L.passR = L.apR * 1.17;                             // how what passes falls off across the aperture
  L.beamR = Math.max(L.passR, 0.07 * L.wu);           // the single beam: a seventh of the width before it swells
  L.beamR1 = Math.min(3 * L.beamR, L.irisR * 0.93);   // and once it has swollen
  const O = lenses(L, F);
  L.beamY = O.y2b;
  L.wallY = L.beamY + 0.34; L.wallD = 0.30;           // the wall that carries the iris, seen from above
  L.holdA = L.wallY - 0.30 + L.off1; L.holdB = L.holdA + 2.6;   // the view holds between these scroll positions
  L.off2 = L.off1 + L.holdB - L.holdA;
  // 7 THE RIBBON: fibres in a machined bed, three bars across it, the exit plate
  L.NF = small ? 7 : 20; L.fibW = small ? 0.17 : L.wu * (L.narrow ? 0.19 : 0.215);
  L.fib0 = L.wallY + L.wallD + 0.34;                  // launch block
  L.fibS = L.fib0 + 1.00;                             // from here the fibres run straight
  L.mod0 = L.fibS + 0.03; L.mod1 = L.mod0 + 0.20;
  L.cmb0 = L.mod1 + 0.64; L.cmb1 = L.cmb0 + 0.15;
  L.det0 = L.cmb1 + 0.64; L.det1 = L.det0 + 0.44; L.detY = (L.det0 + L.det1) / 2;
  // the view pushes in on the bar that watches, holds while one fibre drifts and is cut back, pulls out
  L.Zw = small ? 1 : 1.45; L.xw = small ? L.ax - L.fibW : 0.26 * L.wu;   // scale, and where the first fibre sits then (refined by beam.js)
  L.wA = L.det0 - 0.55 + L.off2; L.wB = L.wA + 0.65; L.wC = L.wB + 1.1; L.wD = L.wC + 0.65;
  L.wy = small ? 0.62 : 0.5; L.wEnd = small ? 0.46 : 0.30;     // height of the bar on the screen while it is held, and after
  L.off3 = L.wD - (L.detY - L.wEnd);
  L.xp0 = L.det1 + 0.82; L.xp1 = L.xp0 + (small ? 0.15 : 0.24);   // the exit plate
  L.bed0 = L.fibS + 0.06; L.bedH = (L.xp0 + 0.08 - L.bed0) / Math.ceil((L.xp0 + 0.08 - L.bed0) / 0.5);
  L.endH = small ? 1.6 : 1;                           // height of the closing section (phones: its text holds in the band)
  L.endS = L.xp0 - (small ? 0.47 : 0.585) + L.off3 - (L.endH - 1);  // where it starts: on the last screen the plate sits at 47 % (phones) or 58 % of the height
  // where each chapter starts on the page
  L.tops = {
    hero: 0, people: L.lockS + 0.50, ai: L.rodY - (small ? 0.62 : 0.30), time: L.s1 - 0.42, costs: L.s2 - 0.42, bar: L.g0 - 0.80,
    humans: L.zB - 0.06, together: L.zD + (small ? -0.3 : 0.05), risk: L.holdA - 0.30, trade: L.holdB + (small ? 0.35 : 0.45),
    watch: L.wA - 0.05, end: L.endS,
  };
  aim(L);
  return { F, O };
}

/* ---- the two moves of the view, as keys [scroll, scale, screen x and screen y of the point it turns about] ---- */
export function aim(L) {
  const x0 = L.ax + L.fxw, xa = L.fsx * L.wu;
  L.keysG = [[L.zA, 1, x0, L.knobY - L.zA], [L.zB, L.Z, xa, L.fsy], [L.zC, L.Z, xa, L.fsy],
    [L.zC2, L.Zm, L.x2, L.fsy2], [L.zC3, L.Zm, L.x2, L.fsy2], [L.zD, 1, x0, L.pEnd]];
  const x1 = L.ax - L.fibW;
  L.keysW = [[L.wA, 1, x1, L.detY - (L.wA - L.off2)], [L.wB, L.Zw, L.xw, L.wy], [L.wC, L.Zw, L.xw, L.wy], [L.wD, 1, x1, L.wEnd]];
}
function glide(k, fx, fy, s, o) {
  let i = 0;
  while (i < k.length - 2 && s >= k[i + 1][0]) i++;
  const a = k[i], b = k[i + 1], e = sm((s - a[0]) / (b[0] - a[0]));
  o.z = Math.exp(mix(Math.log(a[1]), Math.log(b[1]), e));
  o.top = fy - mix(a[3], b[3], e) / o.z;
  o.ax = mix(a[2], b[2], e) - fx * o.z;
  return o;
}
/* ---- the view: top of the picture (world y), scale, and where the axis sits (in screen heights from the left) ---- */
export function camera(L, s, o) {
  if (s > L.zA && s < L.zD) return glide(L.keysG, L.fxw, L.knobY, s, o);
  if (s > L.wA && s < L.wD) return glide(L.keysW, -L.fibW, L.detY, s, o);
  o.z = 1; o.ax = L.ax;
  o.top = s <= L.zA ? s : s <= L.wA ? s - L.off1 - clamp(s - L.holdA, 0, L.holdB - L.holdA) : s - L.off3;
  return o;
}

/* ---- what happens to each ray: 1 ends on the first slab, 2 fades inside the dark glass, 3 comes out of it spent and
        ends at once, 4 comes through (K of them, evenly spaced) ---- */
function fates(L, D) {
  const r = rng(77), N = D.N, m = D.m, sp = L.sp, K = L.K, out = new Array(N);
  const idx = [], bands = [];
  for (let k = 0; k < K; k++) idx.push(m + Math.round((k - (K - 1) / 2) * L.d / sp));
  const xs = idx.map(i => (i - m) * sp), lim = L.d * 0.31;
  xs.forEach(x => bands.push([x - Math.min(lim, 0.024 + 0.05 * r()), x + Math.min(lim, 0.024 + 0.05 * r())]));
  if (!L.small) for (let x = L.S + 0.13 + 0.04 * r(); x < L.xr - 0.05;) { const w = 0.035 + 0.065 * r(); bands.push([x, x + w]); x += w + 0.10 + 0.09 * r(); }
  const open = x => bands.some(b => x > b[0] + 0.003 && x < b[1] - 0.003);
  for (let i = 0; i < N; i++) {
    const x = (i - m) * sp, k = idx.indexOf(i);
    if (k >= 0) out[i] = { stage: 4, k };
    else if (!open(x)) out[i] = { stage: 1 };
    else out[i] = r() < 0.6 ? { stage: 2, depth: 0.12 + 0.8 * r() } : { stage: 3 };
  }
  return { rays: out, bands, xs, K };
}

/* ---- the two lenses: every survivor traced through the big one, then the small one is cut so that they leave parallel.
        A survivor is a beam: a few rays across its width go the same way (O.sub) ---- */
function lenses(L, F) {
  const R = L.lensR, n = N_LENS, c1 = L.lens0 + R, c2 = L.lens0 + L.lensT - R, K = F.K, mid = (K - 1) / 2;
  const through = x => {
    const y1 = c1 - Math.sqrt(R * R - x * x);
    const t = refract(0, 1, x / R, (y1 - c1) / R, 1 / n);
    const oy = y1 - c2, b = x * t[0] + oy * t[1], k = -b + Math.sqrt(b * b - (x * x + oy * oy - R * R));
    const x2 = x + t[0] * k, y2 = y1 + t[1] * k;
    const o = refract(t[0], t[1], -x2 / R, -(y2 - c2) / R, n);
    const nx = o[0], ny = o[1] - n, l = Math.hypot(nx, ny);   // face of the small lens that sends this ray straight down
    return { x, y1, x2, y2, ox: o[0], oy: o[1], tx: -ny / l, ty: nx / l };
  };
  const P = F.xs.map(through);
  // outermost ray first: it meets the small lens where the bundle is as wide as the beam; then inwards
  const xo = L.beamR * 0.72, a = P[0], k0 = (Math.abs(a.x2) - xo) / Math.abs(a.ox);
  a.x3 = a.x2 + a.ox * k0; a.y3 = a.y2 + a.oy * k0;
  for (let k = 1; k <= mid; k++) {
    const p = P[k - 1], q = P[k];
    let ux = p.tx + q.tx, uy = p.ty + q.ty; const ul = Math.hypot(ux, uy); ux /= ul; uy /= ul;
    const det = q.ox * (-uy) - q.oy * (-ux), bx = p.x3 - q.x2, by = p.y3 - q.y2, s = (bx * (-uy) - by * (-ux)) / det;
    q.x3 = q.x2 + q.ox * s; q.y3 = q.y2 + q.oy * s;
  }
  for (let k = Math.ceil(mid + 0.5); k < K; k++) { const p = P[K - 1 - k]; P[k].x3 = -p.x3; P[k].y3 = p.y3; }
  const ext = Math.max(0.032, L.beamR * 1.08 - xo);             // the glass is a little wider than the beam it gives
  const yc = P[Math.floor(mid)].y3, prof = [[a.x3 - ext, a.y3 - ext * a.ty / a.tx], ...P.map(p => [p.x3, p.y3]), [-a.x3 + ext, a.y3 - ext * a.ty / a.tx]];
  const face = x => {                                          // height of the small lens' upper face at x
    let i = 0;
    while (i < prof.length - 2 && x > prof[i + 1][0]) i++;
    return mix(prof[i][1], prof[i + 1][1], (x - prof[i][0]) / (prof[i + 1][0] - prof[i][0]));
  };
  const M = L.small ? 3 : 5, sub = [];
  for (let k = 0; k < K; k++) for (let j = 0; j < M; j++) {
    const q = through(F.xs[k] + (j - (M - 1) / 2) * 2 * L.bc / M);
    let x3 = q.x2 + q.ox * (yc - q.y2) / q.oy;
    for (let it = 0; it < 8; it++) x3 = q.x2 + q.ox * (face(x3) - q.y2) / q.oy;
    sub.push({ k, x: q.x, y1: q.y1, x2: q.x2, y2: q.y2, x3, y3: face(x3) });
  }
  return { P, sub, M, prof, y2t: prof[0][1], y2b: yc + 0.034, c1, c2 };
}
