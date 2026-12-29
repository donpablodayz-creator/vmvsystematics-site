/* VMV Systematics — ROUTE, the geography.
   Runs once at load and returns flat Float32Arrays of instances for the renderer in route.js.
   World units are metres; x grows to the right, y grows DOWN the page (the map is heading-down).
   Nothing here is real geography: both places are invented and anonymous. */
import { rng } from './core.js?v=6';

export const KIND = {
  GABLE: 0, HIP: 1, FLAT: 2, TREE: 3, CHIM: 4, FIELD: 5, GLASS: 6, SLAB: 7, DORMER: 8, SHADE: 9, BOAT: 10,
  BOX: 11, TUBE: 12, DISC: 13, TRAY: 14, WORD: 15, PAINT: 16, CAB: 17, BRANCH: 18, CAR: 19, DOOR: 20,
};
export const SHADOW = [0.50, 0.58];          // ground shadow, metres per metre of height (the moon is upper left)
const { GABLE, HIP, FLAT, TREE, CHIM, FIELD, GLASS, SLAB, DORMER, SHADE, BOAT, BOX, DISC, TRAY, CAR } = KIND;
const sm = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const hash2 = (i, j) => (((Math.imul(i + 11, 73856093) ^ Math.imul(j + 7, 19349663)) >>> 0) % 4093) / 4093;
let R = rng(1);

export class Buf {
  constructor(stride) { this.s = stride; this.a = new Float32Array(stride * 4096); this.n = 0; }
  put(v) {
    const at = this.n * this.s;
    if (at + this.s > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a.set(v, at); this.n++;
  }
  done() { return { data: this.a.slice(0, this.n * this.s), n: this.n }; }
}
const bufs = () => ({ under: new Buf(12), base: new Buf(12), tops: new Buf(12), polys: new Buf(4), pools: new Buf(8), pts: new Buf(8) });
const finish = (o, extra) => Object.assign({ under: o.under.done(), base: o.base.done(), tops: o.tops.done(), polys: o.polys.done(), pools: o.pools.done(), pts: o.pts.done() }, extra);

// one instance of the shape shader: centre, half size, angle, height, kind, seed, tone, three free parameters
export const shape = (B, x, y, hx, hy, ang, z, kind, seed, tone, p1 = 0, p2 = 0, p3 = 0) => B.put([x, y, hx, hy, ang, z, kind, seed, tone, p1, p2, p3]);
// a lamp: a pool of light on the ground (drawn under the roofs) and the bright point itself
const light = (o, x, y, I = 1, r = 10, temp = 0, tw = 0.04, pool = 1) => {
  if (pool > 0) o.pools.put([x, y, r * 1.5, 0.62 * I * pool, temp, R(), 0, 0]);
  o.pts.put([x, y, 0.2, 5.5 * I, temp, R(), 1.8, tw]);
};
const spark = (o, x, y, I, temp = 0, tw = 0.05, px = 1.25) => o.pts.put([x, y, 0.16, I, temp, R(), px, tw]);
const tree = (o, x, y, r, z = 8) => shape(o.base, x, y, r * (0.9 + 0.2 * R()), r * (0.9 + 0.2 * R()), R() * 6.28, z, TREE, R(), R());
const poly = (o, V, kind, tone) => {
  for (let k = 1; k + 1 < V.length / 2; k++) {
    o.polys.put([V[0], V[1], kind, tone]); o.polys.put([V[2 * k], V[2 * k + 1], kind, tone]); o.polys.put([V[2 * k + 2], V[2 * k + 3], kind, tone]);
  }
};

/* ---- convex polygons: V = [x0,y0,x1,y1,…], E[k] = label of the edge that leaves vertex k ---- */
function clip(V, E, nx, ny, c, label) {           // keep the points with n·p <= c
  const n = V.length >> 1, oV = [], oE = [];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, ax = V[2 * k], ay = V[2 * k + 1], bx = V[2 * j], by = V[2 * j + 1];
    const da = nx * ax + ny * ay - c, db = nx * bx + ny * by - c;
    if (da <= 0) {
      oV.push(ax, ay); oE.push(E[k]);
      if (db > 0) { const t = da / (da - db); oV.push(ax + (bx - ax) * t, ay + (by - ay) * t); oE.push(label); }
    } else if (db <= 0) {
      const t = da / (da - db); oV.push(ax + (bx - ax) * t, ay + (by - ay) * t); oE.push(E[k]);
    }
  }
  return [oV, oE];
}
const area = V => { let a = 0; for (let k = 0, n = V.length >> 1; k < n; k++) { const j = (k + 1) % n; a += V[2 * k] * V[2 * j + 1] - V[2 * j] * V[2 * k + 1]; } return a / 2; };
const inside = (V, x, y, m) => {
  for (let k = 0, n = V.length >> 1; k < n; k++) {
    const j = (k + 1) % n, tx = V[2 * j] - V[2 * k], ty = V[2 * j + 1] - V[2 * k + 1], l = Math.hypot(tx, ty) || 1;
    if (((x - V[2 * k]) * -ty + (y - V[2 * k + 1]) * tx) / l < m) return false;
  }
  return true;
};
const scatter = (V, n, m, f) => {                 // n random points inside V, at least m from its edges
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let k = 0; k < V.length; k += 2) { x0 = Math.min(x0, V[k]); x1 = Math.max(x1, V[k]); y0 = Math.min(y0, V[k + 1]); y1 = Math.max(y1, V[k + 1]); }
  for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0);
    if (inside(V, x, y, m)) { f(x, y); i++; }
  }
};

/* Voronoi cells of the seeds S, each clipped to a square of half size rad around its seed.
   The cells are the blocks, their edges are the centre lines of the streets. */
function voronoi(S, rad) {
  const grid = new Map(), key = (i, j) => (i + 512) * 2048 + (j + 512);
  S.forEach((p, i) => { const k = key(Math.floor(p.x / rad), Math.floor(p.y / rad)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  return S.map((p, i) => {
    const r = p.r || rad, sp = Math.ceil(2.83 * r / rad);
    let V = [p.x - r, p.y - r, p.x + r, p.y - r, p.x + r, p.y + r, p.x - r, p.y + r], E = [-1, -1, -1, -1];
    const gi = Math.floor(p.x / rad), gj = Math.floor(p.y / rad), cand = [];
    for (let a = -sp; a <= sp; a++) for (let b = -sp; b <= sp; b++) {
      const l = grid.get(key(gi + a, gj + b));
      if (l) for (const j of l) if (j !== i) { const dx = S[j].x - p.x, dy = S[j].y - p.y; cand.push([dx * dx + dy * dy, j]); }
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [d2, j] of cand) {
      let far = 0;
      for (let k = 0; k < V.length; k += 2) far = Math.max(far, (V[k] - p.x) ** 2 + (V[k + 1] - p.y) ** 2);
      if (d2 > 4 * far) break;
      const q = S[j], nx = q.x - p.x, ny = q.y - p.y;
      [V, E] = clip(V, E, nx, ny, (nx * (p.x + q.x) + ny * (p.y + q.y)) / 2, j);
      if (V.length < 6) break;
    }
    return { V, E };
  });
}
function inset(V, E, widthOf) {                   // move every edge inwards by widthOf(label, ax, ay, bx, by)
  let P = V, L = E;
  for (let k = 0, n = V.length >> 1; k < n; k++) {
    const j = (k + 1) % n, ax = V[2 * k], ay = V[2 * k + 1], bx = V[2 * j], by = V[2 * j + 1];
    const tx = bx - ax, ty = by - ay, l = Math.hypot(tx, ty);
    if (l < 1e-4) continue;
    const nx = -ty / l, ny = tx / l, d = widthOf(E[k], ax, ay, bx, by);
    [P, L] = clip(P, L, -nx, -ny, -(nx * ax + ny * ay + d), E[k]);
    if (P.length < 6) return null;
  }
  return Math.abs(area(P)) < 12 ? null : { V: P, E: L };
}

/* ---- houses ---- */
function chimney(o, x, y, ang, tone) {
  const l = 2.0 + R() * 0.9, a = Math.atan2(SHADOW[1], SHADOW[0]), ux = Math.cos(a), uy = Math.sin(a);
  shape(o.tops, x + ux * l * 0.5, y + uy * l * 0.5, l * 0.5 + 0.25, 0.3, a, 0, SHADE, R(), 0);
  shape(o.tops, x, y, 0.4 + R() * 0.16, 0.25 + R() * 0.06, ang, 0, CHIM, R(), tone);
}
function house(o, cx, cy, w, d, ang, st, end) {
  if (st.ok && !st.ok(cx, cy)) return;
  const z = st.z0 + R() * (st.z1 - st.z0), seed = R(), tone = R();
  let kind = R() < st.hip || (end && st.tops) ? HIP : GABLE;
  if (R() < st.flat) kind = FLAT;
  const mat = st.mat === undefined ? 0 : R() < 0.84 ? st.mat : R() < 0.6 ? 0 : 1;      // tiles, slate or zinc: one family per block
  let hx = w / 2, hy = d / 2, a = ang;
  if (kind !== FLAT && (d > w * 1.6 || (R() < 0.07 && d > w * 0.8))) { a += Math.PI / 2; hx = d / 2; hy = w / 2; }   // ridge across the plot
  const c0 = Math.cos(ang), s0 = Math.sin(ang), back = (lx, ly) => [cx + c0 * lx - s0 * ly, cy + s0 * lx + c0 * ly];
  if (st.wing && st.yard && R() < st.wing) {        // a back wing into the courtyard, lower than the house: square to it, never across another
    const wl = 1.3 + R() * 1.9, ww = Math.min(1.4 + R() * 0.9, w / 2 - 0.2), e = (R() < 0.5 ? -1 : 1) * (w / 2 - ww);
    const p = back(e, d / 2 + wl - 0.3), q = back(e, d / 2 + 2 * wl + 0.6);
    if (inside(st.yard, q[0], q[1], 0.6) && !st.wings.some(k => Math.hypot(k[0] - p[0], k[1] - p[1]) < k[2] + wl + ww)) {
      st.wings.push([p[0], p[1], Math.max(wl, ww)]);
      shape(o.base, p[0], p[1], wl, ww, ang + Math.PI / 2, z * 0.62, GABLE, R(), tone, 0.5 + 0.3 * R(), mat);
    }
  } else if (st.yard && R() < 0.3) {                // or a garden wall
    const len = 2.5 + R() * 4, e = (R() < 0.5 ? -1 : 1) * w / 2, p = back(e, d / 2 + len / 2), q = back(e, d / 2 + len + 0.4);
    if (inside(st.yard, q[0], q[1], 0.3)) shape(o.base, p[0], p[1], len / 2, 0.17, ang + Math.PI / 2, 1.9, SLAB, R(), 0.55, 0.5, 0.3);
  }
  shape(o.base, cx, cy, hx, hy, a, z, kind, seed, tone, kind === FLAT ? 0 : 0.58 + 0.36 * R(), mat);
  if (st.win && R() < st.win) spark(o, cx + (R() - 0.5) * hx, cy + (R() - 0.5) * hy, 0.5 + R() * 0.9, st.temp || 0, 0.03, 1.1);
  if (!st.tops || kind === FLAT) return;
  const c = Math.cos(a), s = Math.sin(a), at = (lx, ly) => [cx + c * lx - s * ly, cy + s * lx + c * ly];
  for (let i = 0, n = 1 + (R() < 0.4 ? 1 : 0); i < n; i++) {
    const p = at((i ? -1 : 1) * (hx - 0.5 - R() * 0.7), (R() < 0.5 ? -1 : 1) * (0.45 + R() * Math.min(1.2, hy * 0.3)));
    chimney(o, p[0], p[1], a, tone);
  }
  for (let i = 0, n = Math.floor(R() * 2.6); i < n; i++) {
    if (hx < 2 || hy < 2.2) break;
    const p = at((R() * 2 - 1) * (hx - 1.3), (R() < 0.5 ? -1 : 1) * hy * (0.38 + R() * 0.24));
    shape(o.tops, p[0], p[1], 0.36 + R() * 0.12, 0.46 + R() * 0.1, a, 0, DORMER, R(), R());
  }
}
function row(o, ax, ay, tx, ty, nx, ny, s0, s1, depth, st, vary = 0.2) {
  if (s1 - s0 < 3.5) return;
  const ws = []; let sum = 0;
  while (sum < s1 - s0) { const w = (st.w0 + R() * (st.w1 - st.w0)) * (R() < (st.big || 0) ? 2.1 : 1); ws.push(w); sum += w; }
  if (ws.length > 1 && sum - (s1 - s0) > ws[ws.length - 1] * 0.5) sum -= ws.pop();
  const f = (s1 - s0) / sum, ang = Math.atan2(ty, tx);
  let s = s0;
  ws.forEach((w0, i) => {
    const w = w0 * f, d = depth * (1 - vary * R());
    if (R() >= st.gap) house(o, ax + tx * (s + w / 2) + nx * d / 2, ay + ty * (s + w / 2) + ny * d / 2, w, d, ang, st, i === 0 || i === ws.length - 1);
    s += w;
  });
}
function perimeter(o, P, st) {                    // rows of houses along the building line of a block
  const V = P.V, n = V.length >> 1, ed = [];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, ax = V[2 * k], ay = V[2 * k + 1], bx = V[2 * j], by = V[2 * j + 1];
    const L = Math.hypot(bx - ax, by - ay) || 1e-6, tx = (bx - ax) / L, ty = (by - ay) / L, nx = -ty, ny = tx;
    let wid = 0;
    for (let m = 0; m < n; m++) wid = Math.max(wid, (V[2 * m] - ax) * nx + (V[2 * m + 1] - ay) * ny);
    const depth = Math.min(st.d0 + R() * (st.d1 - st.d0), wid * 0.5);
    ed.push({ ax, ay, tx, ty, nx, ny, L, depth: L < 5 || depth < 3.4 ? 0 : depth });
  }
  const corner = (u, v) => Math.acos(Math.max(-1, Math.min(1, -(u.tx * v.tx + u.ty * v.ty))));     // interior angle between two edges
  for (let k = 0; k < n; k++) {
    const e = ed[k], q = ed[(k + 1) % n];
    if (!e.depth) continue;
    // the row that arrives at a corner runs up to it; the row that leaves it starts clear of the first one
    // (an edge too short to carry a row is skipped: the rows on either side of it are kept apart as if they met)
    let p = ed[(k + n - 1) % n], skip = 0;
    for (let i = 2; !p.depth && i < n; i++) { skip += p.L; p = ed[(k + n - i) % n]; }
    const th0 = corner(p, e), th1 = corner(e, q);
    const s0 = Math.max(0, (th0 > 1.5708 ? Math.min(-e.depth * Math.tan(th0), p.depth * Math.sin(th0)) : (p.depth + e.depth * Math.cos(th0)) / Math.max(Math.sin(th0), 0.38)) - skip * 0.7);
    const s1 = e.L - (th1 < 1.5708 ? e.depth / Math.tan(Math.max(th1, 0.4)) : 0);
    if (st.custom && st.custom(P.E[k], e.ax, e.ay, e.tx, e.ty, e.nx, e.ny, s0, s1)) continue;
    row(o, e.ax, e.ay, e.tx, e.ty, e.nx, e.ny, s0 + 0.15, s1, e.depth, st);
  }
}
function streetLamps(o, ax, ay, bx, by, w, sp, I, r, temp, keep) {
  const L = Math.hypot(bx - ax, by - ay), n = Math.floor(L / sp + R() * 0.7);
  if (n < 1) return;
  const tx = (bx - ax) / L, ty = (by - ay) / L, flip = R() < 0.5 ? 1 : 0;
  for (let m = 0; m < n; m++) {
    const s = (m + 0.5 + (R() - 0.5) * 0.3) / n * L, off = Math.max(0, w - 0.6) * (((m + flip) & 1) ? 1 : -1);
    const x = ax + tx * s - ty * off, y = ay + ty * s + tx * off;
    if (!keep || keep(x, y)) light(o, x, y, I * (0.8 + 0.4 * R()), r, temp);
  }
}
function cars(o, ax, ay, bx, by, off, fill, keep) {   // parked along both kerbs of a street
  const L = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / L, ty = (by - ay) / L, a = Math.atan2(ty, tx);
  for (const e of [-1, 1]) for (let q = 5 + R() * 4; q < L - 6; q += 5.5 + R() * 0.8) {
    if (R() > fill) continue;
    const x = ax + tx * q - ty * e * off, y = ay + ty * q + tx * e * off;
    if (!keep || keep(x, y)) car(o, x, y, R(), R(), a, R(), R(), R());
  }
}
// a parked car. It takes the same random numbers as before the cars were redrawn (l, w, da, seed, tone), so the town keeps every
// roof where it was; two in five of them are simply not there any more, and those that stay differ in length and stand less square
const car = (o, x, y, l, w, a, da, seed, tone) => { if (seed > 0.4) shape(o.base, x, y, 1.85 + l * 0.62, 0.84 + w * 0.08, a + (da - 0.5) * 0.13, 1.4, CAR, seed, tone); };
const along = (y0, y1, step, X, D, f) => {         // walk down a curve x = X(y): f(x, y, nx, ny) with n the unit normal pointing to +x
  for (let y = y0; y < y1; y += step) { const d = D(y), l = Math.hypot(1, d); f(X(y), y, 1 / l, -d / l); }
};

/* ============================ 1. THE TOWN ============================ */
export function makeTown() {
  R = rng(20261);
  const o = bufs(), S = [];
  const PX = y => (y < 13.5 ? 0 : 30 * (1 - Math.cos((y - 13.5) / 150)));           // the street the line follows
  const PD = y => (y < 13.5 ? 0 : 0.2 * Math.sin((y - 13.5) / 150));
  const HW = y => 2.7 + 7.6 * sm((y - 68) / 24);                                    // its half width: a lane, then a boulevard
  const RX = y => -262 + 30 * Math.sin(y / 190 + 0.7) + 10 * Math.sin(y / 77 + 2.0);  // the river
  const RD = y => 30 / 190 * Math.cos(y / 190 + 0.7) + 10 / 77 * Math.cos(y / 77 + 2.0);
  const RIV = 66, QUAY = 7.5, YE = 300, SIDE = 1.2;
  const offP = y => HW(y) + SIDE + 17, offR = RIV + QUAY + SIDE + 18;
  const dP = (x, y) => Math.abs(x - PX(y)) / Math.hypot(1, PD(y)), dR = (x, y) => Math.abs(x - RX(y)) / Math.hypot(1, RD(y));

  const C = [6, -92], R1 = 77, DR = 37, NR = 7, RB = 3;          // the old town: rings of blocks around the church square; a boulevard after ring RB
  const ringOf = (x, y) => Math.round((Math.hypot(x - C[0], y - C[1]) - R1) / DR) + 1;
  const cross = [], py = [31, 62, 97, 133, 170, 207, 244, 281, 318];
  py.forEach((y, k) => {
    const d = PD(y), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l, off = offP(y), x = PX(y);
    S.push({ x: x - nx * off, y: y - ny * off, t: 'pl' }, { x: x + nx * off, y: y + ny * off, t: 'pr' });
    if (k) cross.push((y + py[k - 1]) / 2);
  });
  const ry = [];
  for (let y = -357; y < 470; y += 46) {
    const d = RD(y), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l, x = RX(y);
    S.push({ x: x - nx * offR, y: y - ny * offR, t: 'rl', r: 106 }, { x: x + nx * offR, y: y + ny * offR, t: 'rr', r: 106, park: y > -75 && y < 80 });
    ry.push(y);
  }
  S.push({ x: 0, y: -15, t: 'hero' }, { x: C[0], y: C[1], t: 'sq' });
  const free = (x, y) => (y > 16 ? dP(x, y) > offP(y) + 20 : !(Math.abs(x) < 41 && y > -54)) && dR(x, y) > offR + 21;
  for (let k = 1; k <= NR; k++) {
    const r = R1 + DR * (k - 1), n = Math.round(6.283 * r / 55), ph = R();
    for (let m = 0; m < n; m++) {
      const a = (m + ph + (R() - 0.5) * 0.3) / n * 6.283, rr = r + (R() - 0.5) * 8, x = C[0] + Math.cos(a) * rr, y = C[1] + Math.sin(a) * rr;
      if (free(x, y) && y < YE - 20) S.push({ x, y, t: 'b' });
    }
  }
  const core = R1 + DR * (NR - 1) + DR / 2 + 22;
  for (let j = 0; j < 20; j++) for (let i = 0; i < 21; i++) {
    let x = -560 + i * 52 + (j & 1) * 26, y = -300 + j * 40;
    x += 13 * Math.sin(y / 83 + 1.3) + 8 * Math.sin(x / 61 + y / 47) + (R() - 0.5) * 15;
    y += 10 * Math.sin(x / 97 + 0.4) + (R() - 0.5) * 12;
    if (y > YE - 14 + 20 * Math.sin(x / 85) || Math.hypot(x - C[0], y - C[1]) < core || !free(x, y)) continue;
    S.push({ x, y, t: 'b' });
  }
  for (const q of S) q.ring = ringOf(q.x, q.y);
  const cells = voronoi(S, 64);
  const isRiver = (a, b) => (a.t === 'rl' && b.t === 'rr') || (a.t === 'rr' && b.t === 'rl');
  const isPath = (a, b) => (a.t === 'pl' && b.t === 'pr') || (a.t === 'pr' && b.t === 'pl');
  const inTown = q => q.t === 'b' || q.t === 'pl' || q.t === 'pr';
  const isBoul = (a, b) => inTown(a) && inTown(b) && Math.min(a.ring, b.ring) === RB && Math.max(a.ring, b.ring) === RB + 1;
  const BOUL = 8.6;
  const road = (i, j, ax, ay, bx, by) => {
    if (j < 0) return 1.5;
    const a = S[i], b = S[j];
    if (isRiver(a, b)) return RIV + QUAY;
    if (isPath(a, b)) return HW((ay + by) / 2);
    if (isBoul(a, b)) return BOUL;
    const h = hash2(Math.min(i, j), Math.max(i, j));
    return (a.ring !== b.ring ? 2.3 + 2.0 * h : 1.7 + 1.5 * h * h) + (a.t === 'sq' || b.t === 'sq' ? 2.5 : 0);
  };
  const OLD = { w0: 4.8, w1: 8.8, d0: 7.6, d1: 10.6, z0: 7, z1: 13, hip: 0.08, flat: 0, gap: 0.01, tops: true, big: 0.05, wing: 0.5 };
  const EDGE = { w0: 7, w1: 12, d0: 7.5, d1: 10, z0: 5.5, z1: 9, hip: 0.3, flat: 0, gap: 0.4, tops: true };
  const quiet = (x, y) => Math.hypot(x, y - 3) > 84 && dR(x, y) > RIV + 2;       // the house where it starts stands in the dark
  const lamp = (x, y, I, r) => { if (quiet(x, y)) light(o, x, y, I * 0.5, r * 0.8, -0.9); };
  const calmSt = (x, y) => Math.hypot(x, y - 3) > 30 && dR(x, y) > RIV + QUAY;

  cells.forEach((c, i) => {
    const s = S[i], n = c.V.length >> 1;
    for (let k = 0; k < n; k++) {                  // lamps on the streets this cell owns
      const j = c.E[k];
      if (j <= i || isRiver(s, S[j]) || isPath(s, S[j])) continue;
      const m = (k + 1) % n, ax = c.V[2 * k], ay = c.V[2 * k + 1], bx = c.V[2 * m], by = c.V[2 * m + 1], w = road(i, j, ax, ay, bx, by);
      if (isBoul(s, S[j])) {                       // the ring boulevard where the walls stood: two rows of plane trees, a chain of lamps
        const L = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / L, ty = (by - ay) / L;
        streetLamps(o, ax, ay, bx, by, w + 0.2, 21, 0.62, 9.6, -0.9, quiet);
        cars(o, ax, ay, bx, by, w - 4.6, 0.5, calmSt);
        for (let q = 4; q < L - 3; q += 9.2) for (const e of [-1, 1]) {
          const x = ax + tx * q - ty * e * (w - 2.4), y = ay + ty * q + tx * e * (w - 2.4);
          if (dR(x, y) > RIV + 4 && dP(x, y) > 14) tree(o, x, y, 2.5 + R() * 0.7, 9);
        }
      } else if (w > 2.9) { streetLamps(o, ax, ay, bx, by, w, 54, 0.32, 7.4, -0.9, quiet); cars(o, ax, ay, bx, by, w - 1.15, 0.34, calmSt); }
    }
    const kerb = inset(c.V, c.E, (j, ax, ay, bx, by) => road(i, j, ax, ay, bx, by));
    if (!kerb) return;
    if (s.t === 'sq') { poly(o, kerb.V, 2, 0.5); return; }
    if (s.park) {
      poly(o, kerb.V, 3, R());
      scatter(kerb.V, Math.round(Math.abs(area(kerb.V)) / 46), 2.5, (x, y) => tree(o, x, y, 2.6 + R() * 2.2, 9));
      return;
    }
    if (s.t === 'hero') {                          // the block of the lit roof: a straight row on a small funnel-shaped square
      const kv = clip(kerb.V, kerb.E, 0, 1, 3.4, -7);
      poly(o, kv[0], 0, 0.5);
      const l0 = inset(kerb.V, kerb.E, () => SIDE), lv = clip(l0.V, l0.E, 0, 1, 2.35, -7), line = { V: lv[0], E: lv[1] };
      const yardH = inset(line.V, line.E, () => 9.6);
      perimeter(o, line, Object.assign({}, OLD, {
        mat: 0, yard: yardH ? yardH.V : null, wings: [],
        custom: (lab, ax, ay, tx, ty, nx, ny, s0, s1) => {
          if (lab !== -7) return false;
          const sc = (0 - ax) * tx + (2.35 - ay) * ty;
          row(o, ax, ay, tx, ty, nx, ny, s0, sc - 8, 9.5, OLD, 0);
          row(o, ax, ay, tx, ty, nx, ny, sc + 8, s1, 9.5, OLD, 0);
          return true;
        },
      }));
      if (yardH) { poly(o, yardH.V, 1, R()); scatter(yardH.V, 3, 2.5, (x, y) => tree(o, x, y, 2.2 + R() * 1.4, 7)); }
      return;
    }
    poly(o, kerb.V, 0, R());
    const line = inset(kerb.V, kerb.E, j => (j >= 0 && road(i, j, 0, 0, 0, 0) < 2.3 ? 0.3 : SIDE));
    if (!line) return;
    const outer = s.ring > NR + 1 && (s.y > YE - 62 || s.x > 400 || s.y < -262);
    const yard = inset(line.V, line.E, () => 8.6), um = R();
    perimeter(o, line, Object.assign({}, outer ? EDGE : OLD, { mat: um < 0.5 ? 0 : um < 0.84 ? 1 : 2, yard: yard ? yard.V : null, wings: [] }));
    if (yard) {
      poly(o, yard.V, 1, R());
      scatter(yard.V, Math.round(Math.abs(area(yard.V)) / (outer ? 90 : 240) + R()), 2.2, (x, y) => tree(o, x, y, 1.8 + R() * 1.8, 7));
    }
  });

  // the house where it starts, the small square in front of it
  shape(o.base, 0, -2.4, 8, 4.75, 0, 11.5, GABLE, 0.37, 0.16, 0.8);
  shape(o.tops, 0, 0.05, 2.5, 1.45, 0, 0, GLASS, 0.5, 1, 7);
  chimney(o, 6.3, -3.5, 0, 0.4); chimney(o, -6.9, -1.7, 0, 0.6);
  shape(o.tops, -5.1, 0.4, 0.42, 0.52, 0, 0, DORMER, 0.3, 0.5);
  shape(o.tops, 5.6, -5.0, 0.42, 0.52, 0, 0, DORMER, 0.7, 0.2);
  o.pools.put([1.5, 6.4, 15, 1.0, 0.1, 0.5, 0, 0]);   // its light falls on the square
  o.pts.put([0, 0.05, 4.4, 1.3, 0.06, 0.5, 9, 0]);    // the glow of the one lit roof
  tree(o, -12.4, 8.1, 3.3, 8);
  shape(o.base, 6.6, 7.7, 0.36, 0.36, 0, 0.02, DISC, 0.3, 0.5, 5);                      // a drain cover,
  for (const q of [[-5.6, 4.7], [-3.9, 5.5], [-2.2, 6.3]]) shape(o.base, q[0], q[1], 0.15, 0.15, 0, 0.9, DISC, R(), 0.6, 6);   // three bollards,
  shape(o.base, 9.4, 3.5, 0.95, 0.24, 0.05, 0.5, BOX, 0.4, 0.5, 0, 3);                  // a bench against the wall
  // the church on its square
  {
    const cx = C[0] + 2, cy = C[1], a = 0.12, c = Math.cos(a), s = Math.sin(a), at = (lx, ly) => [cx + c * lx - s * ly, cy + s * lx + c * ly];
    let p = at(21.5, 0); shape(o.base, p[0], p[1], 4.8, 3.9, a + Math.PI / 2, 15, HIP, 0.2, 0.8, 0.9);
    shape(o.base, cx, cy, 18, 5.4, a, 19, GABLE, 0.61, 0.82, 1.15);
    p = at(6, 0); shape(o.base, p[0], p[1], 11, 4.3, a + Math.PI / 2, 18.5, GABLE, 0.33, 0.8, 1.15);
    p = at(-21.6, 0); shape(o.base, p[0], p[1], 3.7, 3.7, a, 34, HIP, 0.9, 0.85, 2.4);
    for (const q of [at(-29, 14), at(-6, 19), at(20, 16), at(-27, -15), at(15, -17), at(31, -2)]) lamp(q[0], q[1], 0.72, 12);
    p = at(4, 22); shape(o.base, p[0], p[1], 3.1, 3.1, 0, 0.7, DISC, 0.2, 0.5, 4);     // the fountain
    for (const q of [at(-16, 24), at(-4, 26), at(8, 25)]) tree(o, q[0], q[1], 3.0, 9);
  }
  // the street the line follows: lamps, then the plane trees of the boulevard
  along(96, YE + 26, 23, PX, PD, (x, y, nx, ny) => { for (const q of [-1, 1]) lamp(x + nx * q * (HW(y) - 0.4), y + ny * q * (HW(y) - 0.4), 1.2, 12); });
  along(100, YE - 8, 6.1, PX, PD, (x, y, nx, ny) => {                                   // cars under the plane trees
    if (cross.some(c => Math.abs(c - y) < 7)) return;
    for (const q of [-1, 1]) if (R() < 0.46) car(o, x + nx * q * (HW(y) - 5.0), y + ny * q * (HW(y) - 5.0), R(), 0.3, Math.atan2(1, PD(y)), R(), R(), R());
  });
  along(96, YE - 4, 9.4, PX, PD, (x, y, nx, ny) => {
    if (cross.some(c => Math.abs(c - y) < 6.5)) return;
    for (const q of [-1, 1]) tree(o, x + nx * q * (HW(y) - 2.5), y + ny * q * (HW(y) - 2.5), 2.5 + R() * 0.6, 9);
  });
  // the river: quay lamps, quay trees, one bridge
  along(-330, 450, 27, RX, RD, (x, y, nx, ny) => { for (const q of [-1, 1]) light(o, x + nx * q * (RIV + 1.3), y + ny * q * (RIV + 1.3), 0.5, 9.6, -0.9); });
  along(-330, 450, 10.6, RX, RD, (x, y, nx, ny) => {
    for (const q of [-1, 1]) if (R() < 0.86) tree(o, x + nx * q * (RIV + QUAY - 1.3), y + ny * q * (RIV + QUAY - 1.3), 2.6 + R() * 0.9, 9);
  });
  {
    const yb = ry[9] + 23, d = RD(yb), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l, x = RX(yb), a = Math.atan2(ny, nx), len = RIV + QUAY + 3;
    for (let k = -2; k <= 2; k++) shape(o.base, x + nx * k * 24, yb + ny * k * 24, 7.4, 1.5, a + Math.PI / 2, 2, BOAT, 0.3, 0.55);
    shape(o.base, x, yb, len, 4.4, a, 3, SLAB, 0.4, 0.62, 1, 0);
    for (let k = -4; k <= 4; k++) for (const q of [-1, 1]) light(o, x + nx * k * 15 - ny * q * 3.8, yb + ny * k * 15 + nx * q * 3.8, 0.42, 7.5, -0.9);
    for (const [dy, e] of [[-16, 0.74], [-34, 0.80], [-58, 0.77]]) {                    // boats moored under the quay
      const yy = yb + dy, dd = RD(yy);
      shape(o.base, RX(yy) + RIV * e, yy, 5.2 + R() * 2.4, 1.5 + R() * 0.4, Math.atan2(1, dd) + (R() - 0.5) * 0.2, 1.2, BOAT, R(), 0.5 + R() * 0.4);
    }
  }
  // beyond the last houses: fields, hedges, the road
  for (let k = 0; k < 150; k++) {
    const x = -640 + R() * 1280, y = YE - 30 + R() * 720, a = (R() < 0.5 ? 0.12 : 1.45) + (R() - 0.5) * 0.5, hx = 34 + R() * 70, hy = 20 + R() * 46;
    if (dR(x, y) > RIV + 10 + Math.hypot(hx, hy)) shape(o.under, x, y, hx, hy, a, 0, FIELD, R(), R(), 2.2 + R() * 2.6, R() < 0.7 ? 1 : 0.3);
  }
  for (let k = 0; k < 260; k++) {
    const x = -620 + R() * 1240, y = YE + 6 + R() * 660;
    if (dP(x, y) > 9 && dR(x, y) > RIV + 6) tree(o, x, y, 2.4 + R() * 3.4, 9);
  }
  along(YE + 40, YE + 150, 44, PX, PD, (x, y, nx, ny) => light(o, x + nx * 4.2, y + ny * 4.2, 0.45, 9.6, -0.9));
  const path = [];
  for (let y = 0; y < 6; y += 0.25) path.push(PX(y), y);
  for (let y = 6; y <= 920; y += 1.5) path.push(PX(y), y);
  return finish(o, { path, river: [-262, 30, 1 / 190, 0.7, 10, 1 / 77, 2.0, RIV], roadFrom: YE - 12 });
}

/* ============================ 4. THE COAST ============================ */
export function makeCoast() {
  R = rng(4177);
  // The far quarter was rebuilt after the city and the shoreline had been approved. It draws from a generator of its own (RF),
  // and the generator of the city is put back where it stood each time (at(n) = its state after n draws), so that on the
  // near shore every roof, lamp and ship is where it was.
  const at = n => rng((4177 + Math.imul(n, 0x6D2B79F5)) | 0), RF = rng(9173);
  const o = bufs(), S = [];
  const SH = x => 30 * Math.sin(x / 470 + 0.4) + 12 * Math.sin(x / 173 + 1.9);                 // near shore: land above (y < SH)
  const SHd = x => 30 / 470 * Math.cos(x / 470 + 0.4) + 12 / 173 * Math.cos(x / 173 + 1.9);
  const BAY = [760, -400, -215];                                                               // an inlet cuts into the far shore on the left (the text lies on its water): depth, from x, to x
  const BAS = [176, 318, 566];                                                                 // a dock basin cut into the far quay: depth, from x, to x
  const bay = x => 1 - sm((x - BAY[1]) / (BAY[2] - BAY[1]));
  const FAR = x => 1500 + 40 * Math.sin(x / 560 + 2.2) + BAY[0] * bay(x) + BAS[0] * sm((x - BAS[1]) / 22) * (1 - sm((x - BAS[2] + 22) / 22));     // far shore: land below
  const FARd = x => FAR(x + 0.5) - FAR(x - 0.5);
  const AX = y => (y > 0 && y < 1500 ? -60 * Math.sin(Math.PI * y / 1500) ** 2 : 0);            // the avenue is straight; the crossing bows a little
  const RX = y => -860 + 110 * Math.sin(y / 360 + 0.8), RD = y => 110 / 360 * Math.cos(y / 360 + 0.8);
  const RIV = 40, QR = 10, QS = 15, QF = 13, AVE = 11, SPK = 7, SIDE = 3;
  const offA = AVE + SIDE + 34, offR = RIV + QR + SIDE + 36;
  const C = [0, -640], RING = 86, NR = 7, NS = 12, RZ = 70 + RING * (NR - 1) + RING / 2;       // the radial quarter
  const dR = (x, y) => Math.abs(x - RX(y)) / Math.hypot(1, RD(y));
  const ok = (x, y) => y < SH(x) - 42 && dR(x, y) > offR + 40;

  // the radial quarter: rings of blocks cut by twelve straight streets; the avenue is the one that runs down the page
  S.push({ x: C[0], y: C[1], t: 'sq' });
  for (let k = 0; k < NR; k++) {
    const r = 70 + RING * k, da = 6.283185 / NS, off = 34, n = k ? Math.max(1, Math.round((r * da - 2 * off) / 88) + 1) : 1;
    for (let j = 0; j < NS; j++) for (let i = 0; i < n; i++) {
      const a = n === 1 ? (j + 0.5) * da : j * da + off / r + (da - 2 * off / r) * i / (n - 1);
      const inner = i > 0 && i < n - 1, rr = r + (inner ? (R() - 0.5) * 14 : 0), x = C[0] + Math.cos(a) * rr, y = C[1] + Math.sin(a) * rr;
      if (ok(x, y)) S.push({ x, y, t: 'b', ring: k, sec: j, first: i === 0, last: i === n - 1, park: inner && R() < 0.06 });
    }
  }
  for (let y = -1790; y < C[1] - RZ - 34; y += 76) S.push({ x: -offA, y, t: 'pl' }, { x: offA, y, t: 'pr' });
  for (let y = 1556; y < 2400; y += 84) S.push({ x: -52, y, t: 'pl', far: true }, { x: 52, y, t: 'pr', far: true });
  for (let y = -1720; y < 130; y += 72) {
    const d = RD(y), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l, x = RX(y);
    S.push({ x: x - nx * offR, y: y - ny * offR, t: 'rl' }, { x: x + nx * offR, y: y + ny * offR, t: 'rr' });
  }
  for (let j = 0, y0 = -1770; j < 30; j++) {        // the outer city: long blocks in rows of unequal depth, each row with its own rhythm
    const dy = 52 + R() * 34, step = 96 + R() * 78, ph = R() * step;
    for (let x0 = -1990 + ph; x0 < 1560; x0 += step * (0.8 + 0.4 * R())) {
      let x = x0 + 26 * Math.sin((y0 + dy / 2) / 210 + 0.6) + (R() - 0.5) * 12, y = y0 + dy / 2 + 20 * Math.sin(x0 / 260 + 1.1) + (R() - 0.5) * 9;
      if (Math.hypot(x - C[0], y - C[1]) < RZ + 46 || (Math.abs(x) < offA + 40 && y < C[1]) || !ok(x, y) || R() < 0.03) continue;
      S.push({ x, y, t: 'b', park: R() < 0.05 });
    }
    y0 += dy;
    if (y0 > 60) break;
  }
  const FA = 0.16, ca = Math.cos(FA), sa = Math.sin(FA);
  R = RF;
  {                                                 // the far shore: a dense quarter of tall roofs, on a skewed grid of unequal blocks
    let cols = [];                                     // whose cross streets shift every two or three rows
    for (let j = 0, v0 = 1400, left = 0; j < 30 && v0 < 2620; j++) {
      const dv = 58 + R() * 64;
      if (left-- <= 0) { cols = []; for (let u = -2400 + R() * 80; u < 2100; u += 66 + R() * 88) cols.push(u); left = 1 + Math.floor(R() * 2.4); }
      for (const u of cols) {
        const uu = u + (R() - 0.5) * 5, vv = v0 + dv / 2 + (R() - 0.5) * 4, x = ca * uu - sa * (vv - 1500), y = 1500 + sa * uu + ca * (vv - 1500);
        if (Math.abs(x) < 52 + 44 || y < FAR(x) + 40 || x < -1960 || x > 1560 || R() < 0.035) continue;
        S.push({ x, y, t: 'b', far: true, row: j, park: R() < 0.05 });
      }
      v0 += dv;
    }
  }
  R = at(5223);
  const cells = voronoi(S, 112);
  const isRiver = (a, b) => (a.t === 'rl' && b.t === 'rr') || (a.t === 'rr' && b.t === 'rl');
  const isPath = (a, b) => (a.t === 'pl' && b.t === 'pr') || (a.t === 'pr' && b.t === 'pl');
  const cls = (i, j) => {                          // what kind of street runs between two blocks
    const a = S[i], b = S[j];
    if (isRiver(a, b)) return 'river';
    if (isPath(a, b)) return 'ave';
    if (a.far || b.far) return a.row !== undefined && b.row !== undefined && Math.min(a.row, b.row) === 3 && Math.max(a.row, b.row) === 4 ? 'fave' : 'far';     // one cross street of the far quarter is an avenue
    if (a.ring !== undefined && b.ring !== undefined) {
      if (a.ring === b.ring) {
        const p = (a.sec + 1) % NS === b.sec ? a : (b.sec + 1) % NS === a.sec ? b : null, q = p === a ? b : a;
        if (p && p.last && q.first) return q.sec === 3 || q.sec === 9 ? 'ave' : 'spoke';
        return 'minor';
      }
      const k = Math.min(a.ring, b.ring);
      return k === 2 || k === 5 ? 'boul' : 'ring';
    }
    if (a.t === 'sq' || b.t === 'sq') return 'ring';
    return hash2(Math.min(i, j) + 3, Math.max(i, j)) < 0.28 ? 'main' : 'minor';
  };
  const road = (i, j) => {
    if (j < 0) return 2;
    const c = cls(i, j), h = hash2(Math.min(i, j), Math.max(i, j));
    return c === 'river' ? RIV + QR : c === 'ave' ? AVE + (S[i].far ? 3 : 0) : c === 'fave' ? 12 : c === 'far' ? 5 + 5 * h : c === 'spoke' ? SPK : c === 'boul' ? 8 : c === 'ring' ? 4.6 : c === 'main' ? 5.2 : 3.0 + 1.6 * h;
  };
  const CITY = { w0: 12, w1: 21, d0: 11, d1: 15, z0: 13, z1: 24, hip: 0.34, flat: 0.12, gap: 0.012, tops: false, win: 0.22, big: 0.07 };
  const BACK = { w0: 9, w1: 17, d0: 8, d1: 12, z0: 8, z1: 15, hip: 0.3, flat: 0.3, gap: 0.22, tops: false, win: 0.12 };
  /* the far quarter, built like the city: blocks of buildings of very unequal height around their courts, here and there
     towers on a podium with their top storeys set back, sheds near the quay */
  const QFAR = x => Math.max(FAR(x - 16), FAR(x), FAR(x + 16), FAR(x + 46)) + QF;              // the building line behind the far quay (a wider apron where the cranes of the dock stand)
  const dryF = (x, y) => y > QFAR(x);
  const FARC = { w0: 15, w1: 30, d0: 12, d1: 17, z0: 15, z1: 44, hip: 0.2, flat: 0.62, gap: 0.03, tops: false, win: 0.36, big: 0.12, temp: 0.7, ok: dryF };
  const FARK = { w0: 10, w1: 20, d0: 9, d1: 13, z0: 9, z1: 20, hip: 0.2, flat: 0.6, gap: 0.3, tops: false, win: 0.15, temp: 0.7, ok: dryF };
  const frame = V => {                              // the block in the axes of the grid: u0, u1, v0, v1
    const b = [1e9, -1e9, 1e9, -1e9];
    for (let k = 0; k < V.length; k += 2) {
      const u = ca * V[k] + sa * V[k + 1], v = -sa * V[k] + ca * V[k + 1];
      b[0] = Math.min(b[0], u); b[1] = Math.max(b[1], u); b[2] = Math.min(b[2], v); b[3] = Math.max(b[3], v);
    }
    return b;
  };
  const fits = (V, x, y, hx, hy) => hx > 5 && hy > 5 && [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(q => {
    const px = x + ca * q[0] * hx - sa * q[1] * hy, py = y + sa * q[0] * hx + ca * q[1] * hy;
    return inside(V, px, py, 0.4) && dryF(px, py);
  });
  const lit = (x, y, hx, hy, z) => { for (let t = 0, n = Math.floor(R() * 2.6 + z / 34); t < n; t++) spark(o, x + (R() - 0.5) * 1.5 * hx, y + (R() - 0.5) * 1.5 * hy, 0.5 + R() * 1.1 + z / 120, 0.7, 0.03, 1.1); };
  const towers = V => {
    const [u0, u1, v0, v1] = frame(V);
    const nu = Math.max(1, Math.round((u1 - u0) / (44 + R() * 30))), nv = Math.max(1, Math.round((v1 - v0) / (40 + R() * 26)));
    const du = (u1 - u0) / nu, dv = (v1 - v0) / nv, g = 2 + R() * 2;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const cu = u0 + (i + 0.5) * du, cv = v0 + (j + 0.5) * dv, x = ca * cu - sa * cv, y = sa * cu + ca * cv;
      let hx = du / 2 - g, hy = dv / 2 - g, ok = false;
      for (let t = 0; t < 3 && !ok; t++) { ok = fits(V, x, y, hx, hy); if (!ok) { hx *= 0.8; hy *= 0.8; } }
      if (!ok) continue;
      const q = R();
      if (q < 0.12) { for (let t = 0; t < 5; t++) tree(o, x + (R() - 0.5) * 1.4 * hx, y + (R() - 0.5) * 1.4 * hy, 3.4 + R() * 2, 9); continue; }
      if (q < 0.5) { const z = 18 + R() * 24; shape(o.base, x, y, hx, hy, FA, z, FLAT, R(), R()); lit(x, y, hx, hy, z); continue; }
      const z = 48 + R() * R() * 104, f = 0.46 + R() * 0.2, lx = (R() - 0.5) * hx * (1 - f) * 1.6, ly = (R() - 0.5) * hy * (1 - f) * 1.6;
      const tx = x + ca * lx - sa * ly, ty = y + sa * lx + ca * ly;
      shape(o.base, x, y, hx, hy, FA, 8 + R() * 6, FLAT, R(), R());                 // the podium,
      shape(o.base, tx, ty, hx * f, hy * f, FA, z, FLAT, R(), R());                  // the tower,
      if (R() < 0.7) shape(o.base, tx, ty, hx * f * 0.6, hy * f * 0.6, FA, z + 8 + R() * 9, FLAT, R(), R());      // its top storeys set back
      lit(tx, ty, hx * f, hy * f, z);
    }
  };
  const sheds = V => {                              // long zinc roofs side by side
    const [u0, u1, v0, v1] = frame(V), n = Math.max(1, Math.round((v1 - v0) / (24 + R() * 10))), dv = (v1 - v0) / n;
    for (let j = 0; j < n; j++) {
      const cu = (u0 + u1) / 2, cv = v0 + (j + 0.5) * dv, x = ca * cu - sa * cv, y = sa * cu + ca * cv;
      let hx = (u1 - u0) / 2 - 3, hy = dv / 2 - 1.6;
      for (let t = 0; t < 4 && !fits(V, x, y, hx, hy); t++) hx *= 0.78;
      if (fits(V, x, y, hx, hy)) shape(o.base, x, y, hx, hy, FA, 9 + R() * 5, GABLE, R(), R(), 0.45, 2);
    }
  };
  const dry = (x, y) => (y < 700 ? y < SH(x) - 3 && dR(x, y) > RIV + 3 : y > FAR(x) + 3);
  CITY.ok = BACK.ok = (x, y) => y < SH(x) - QS && dR(x, y) > RIV + QR;
  const chain = (ax, ay, bx, by, off, sp, I, r, temp, trees) => {     // lamps on both sides of a street, and its trees
    const L = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / L, ty = (by - ay) / L;
    for (let q = sp * 0.5; q < L; q += sp) for (const e of [-1, 1]) {
      const x = ax + tx * q - ty * e * off, y = ay + ty * q + tx * e * off;
      if (dry(x, y)) light(o, x, y, I * (0.85 + 0.3 * R()), r, temp);
    }
    if (trees) for (let q = 5; q < L - 4; q += 12.5) for (const e of [-1, 1]) {
      const x = ax + tx * q - ty * e * (off - 3.4), y = ay + ty * q + tx * e * (off - 3.4);
      if (dry(x, y) && R() < 0.9) tree(o, x, y, 3.4 + R() * 0.9, 10);
    }
  };

  const allDry = V => { for (let k = 0; k < V.length; k += 2) if (!dryF(V[k], V[k + 1])) return false; return true; };
  const cutBack = b => {                             // a block of the far shore cut back from the water, from whichever side keeps most of it
    if (allDry(b.V)) return b;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, best = null, ba = 0;
    for (let k = 0; k < b.V.length; k += 2) { x0 = Math.min(x0, b.V[k]); x1 = Math.max(x1, b.V[k]); y0 = Math.min(y0, b.V[k + 1]); }
    for (const [nx, ny, c0] of [[0, -1, -y0], [-1, 0, -x0], [1, 0, x1]]) for (let t = 1; t < 70; t++) {
      const r = clip(b.V, b.E, nx, ny, c0 - t * 4, -9);
      if (r[0].length < 6) break;
      if (allDry(r[0])) { const a = Math.abs(area(r[0])); if (a > ba) { ba = a; best = r; } break; }
    }
    return best && { V: best[0], E: best[1] };
  };
  // the ground of a block further inland that still touches the inlet is cut too (its buildings already keep off the water)
  const pave = (b, kind, tone) => { const q = b && cutBack(b); if (q) poly(o, q.V, kind, tone); };

  cells.forEach((c, i) => {
    const s = S[i], n = c.V.length >> 1, far = !!s.far;
    if (far) R = RF; else if (R === RF) R = at(66291);
    for (let k = 0; k < n; k++) {
      const j = c.E[k];
      if (j <= i) continue;
      const m = (k + 1) % n, ax = c.V[2 * k], ay = c.V[2 * k + 1], bx = c.V[2 * m], by = c.V[2 * m + 1], w = road(i, j), t = cls(i, j);
      if (t === 'river') continue;
      if (t === 'ave') chain(ax, ay, bx, by, w + 0.5, 18, far ? 1.05 : 1.0, far ? 16 : 15, far ? 0.5 : 0, true);       // the avenue of the line: bright, but the line stays the brightest thing on it
      else if (t === 'spoke') chain(ax, ay, bx, by, w + 0.3, 24, 1.15, 17, 0, false);
      else if (t === 'boul') chain(ax, ay, bx, by, w + 0.3, 25, 1.1, 17, 0, true);
      else if (t === 'fave') chain(ax, ay, bx, by, w + 0.4, 21, 0.95, 16, 0.5, true);                                  // the cross avenue of the far quarter
      else if (t === 'far') { if (hash2(i + 5, j + 9) > 0.5) streetLamps(o, ax, ay, bx, by, w, 34 + 46 * R(), 0.2 + 0.55 * R() * R(), 10, 0.62, dry); }     // its side streets: one in two has lamps, far apart, never a ring of them
      else if (t === 'minor') { const hh = hash2(i + 5, j + 9); if (hh > 0.2) streetLamps(o, ax, ay, bx, by, w, 46 + 30 * hh, 0.26 + 0.3 * hh, 11, 0, dry); }
      else streetLamps(o, ax, ay, bx, by, w, 25, 0.95, 16, 0, dry);
    }
    let kerb = inset(c.V, c.E, j => road(i, j));
    if (!kerb) return;
    if (!far && s.y > SH(s.x) - 320) {             // the waterfront: cut the block along the quay
      const d = SHd(s.x), l = Math.hypot(1, d), nx = -d / l, ny = 1 / l, r = clip(kerb.V, kerb.E, nx, ny, nx * s.x + ny * SH(s.x) - QS, -9);
      kerb = { V: r[0], E: r[1] };
    } else if (far && s.y < FAR(s.x) + 420) {       // the far waterfront: nothing is built beyond the quay, the inlet or the dock
      kerb = cutBack(kerb);
      if (!kerb) return;
    }
    if (kerb.V.length < 6 || Math.abs(area(kerb.V)) < 60) return;
    if (s.t === 'sq') {                            // the round place at the centre of the quarter
      poly(o, kerb.V, 2, 0.5);
      for (let a = 0; a < 6.28; a += 6.283 / 16) { tree(o, C[0] + Math.cos(a) * 21, C[1] + Math.sin(a) * 21, 3.4, 10); light(o, C[0] + Math.cos(a + 0.2) * 29, C[1] + Math.sin(a + 0.2) * 29, 1.2, 17); }
      return;
    }
    if (s.park) {
      if (far) pave(kerb, 3, R()); else poly(o, kerb.V, 3, R());
      scatter(kerb.V, Math.round(Math.abs(area(kerb.V)) / 120), 4, (x, y) => tree(o, x, y, 4 + R() * 3, 10));
      return;
    }
    if (far) pave(kerb, 0, -1.1 + 0.6 * R()); else poly(o, kerb.V, 0, R());      // (the far quarter is paved darker: its blocks are more open)
    const line = inset(kerb.V, kerb.E, () => SIDE);
    if (!line) return;
    if (far) {
      const q = R(), quay = s.y < FAR(s.x) + 210;
      if (q < (quay ? 0.12 : 0.33)) towers(line.V);
      else if (quay && q < 0.42) sheds(line.V);
      else {
        const court = inset(line.V, line.E, () => 13);
        if (court) pave(court, 1, R());
        perimeter(o, line, Object.assign({}, FARC, { mat: R() < 0.6 ? 1 : 2 }));
        const back = inset(line.V, line.E, () => 23);
        if (back && Math.abs(area(back.V)) > 500 && R() < 0.6) perimeter(o, back, Object.assign({}, FARK, { mat: 2 }));
        else if (court) scatter(court.V, Math.round(Math.abs(area(court.V)) / 520 + R()), 4, (x, y) => tree(o, x, y, 3 + R() * 2.5, 9));
      }
      return;
    }
    const yard = inset(line.V, line.E, () => 12);
    if (yard) poly(o, yard.V, 1, R());
    perimeter(o, line, CITY);
    const back = inset(line.V, line.E, () => 21);   // behind the street fronts: lower buildings around small courts
    if (back && Math.abs(area(back.V)) > 420) perimeter(o, back, BACK);
    else if (yard) scatter(yard.V, Math.round(Math.abs(area(yard.V)) / 420 + R()), 4, (x, y) => tree(o, x, y, 3 + R() * 2.5, 9));
  });

  R = at(268837);
  // the quays
  for (let x = -2000; x < 1560; x += 20) {
    const y = SH(x);
    if (dR(x, y - 6) > RIV + 6) light(o, x, y - 3.4, 1.25, 15, 0.05);
  }
  R = RF;
  for (let x = -2000, run = 0, gap = 20; x < 1560; x += 1) {     // the far quay, round the inlet and the dock: lamps unevenly spaced, of unequal strength, some stretches dark
    run += Math.hypot(1, FAR(x + 1) - FAR(x));
    if (run < gap) continue;
    run = 0; gap = 15 + R() * 30;
    if (R() > 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(x / 150 + 1.3) * Math.sin(x / 67))) continue;
    const d = FARd(x), l = Math.hypot(1, d);
    light(o, x - d / l * 3.4, FAR(x) + 3.4 / l, 0.55 + R() * 0.95, 14, 0.5);
  }
  R = at(269589);
  along(-1720, -30, 30, RX, RD, (x, y, nx, ny) => { if (y < SH(x) - 20) for (const q of [-1, 1]) light(o, x + nx * q * (RIV + 2), y + ny * q * (RIV + 2), 1, 15); });
  for (const yb of [-1310, -820, -330]) {           // bridges
    const d = RD(yb), l = Math.hypot(1, d), nx = 1 / l, ny = -d / l, x = RX(yb), a = Math.atan2(ny, nx);
    shape(o.base, x, yb, RIV + QR + 4, 7, a, 4, SLAB, R(), 0.6, 1, 0);
    for (let k = -3; k <= 3; k++) for (const q of [-1, 1]) light(o, x + nx * k * 14 - ny * q * 6, yb + ny * k * 14 + nx * q * 6, 1.1, 12);
  }
  // the harbour: piers and ships to the right of the line, a breakwater, small jetties in the bay on the left
  const pier = (x, len, hw, lamps) => {
    const d = SHd(x), l = Math.hypot(1, d), nx = -d / l, ny = 1 / l, y = SH(x) - 6, a = Math.atan2(ny, nx);
    shape(o.base, x + nx * len / 2, y + ny * len / 2, len / 2, hw, a, 2.5, SLAB, R(), 0.5 + R() * 0.2, 1, 0);
    for (let s = 26; s < len; s += 24) { const q = ((s / 24) & 1) ? 1 : -1; light(o, x + nx * s - ny * q * (hw - 1.5), y + ny * s + nx * q * (hw - 1.5), lamps, 13, 0.1); }
    return [nx, ny, a, y];
  };
  const ship = (x, y, a, hl, hw) => {
    shape(o.base, x, y, hl, hw, a, 5, BOAT, R(), 0.3 + R() * 0.3);
    const c = Math.cos(a), s = Math.sin(a);
    spark(o, x + c * hl * 0.55, y + s * hl * 0.55, 2.4, 0.7, 0.02, 1.4); spark(o, x - c * hl * 0.7, y - s * hl * 0.7, 3.4, 0.8, 0.02, 1.5);
    if (hl > 30) spark(o, x - c * hl * 0.35, y - s * hl * 0.35, 1.6, 0.5, 0.02, 1.2);
  };
  [[150, 205, 9], [292, 255, 10], [436, 180, 8], [584, 235, 10], [742, 165, 8], [905, 215, 9], [1070, 150, 8]].forEach(([x, len, hw], k) => {
    const [nx, ny, a, y] = pier(x, len, hw, 1.1);
    if (k !== 2) ship(x + nx * len * 0.55 - ny * (hw + 11), y + ny * len * 0.55 + nx * (hw + 11), a, 44 + R() * 22, 8 + R() * 2.5);
    if (k % 3 === 1) ship(x + nx * len * 0.4 + ny * (hw + 9), y + ny * len * 0.4 - nx * (hw + 9), a, 26 + R() * 12, 5.5 + R());
  });
  [[-170, 52], [-350, 64], [-545, 44], [-1010, 70], [-1230, 50]].forEach(([x, len]) => {
    const [nx, ny, a, y] = pier(x, len, 3, 0.8);
    for (let k = 0; k < 5; k++) {
      const s = 14 + k * 9 + R() * 3, q = k & 1 ? 1 : -1, bx = x + nx * s - ny * q * 9, by = y + ny * s + nx * q * 9;
      shape(o.base, bx, by, 5.5 + R() * 3, 1.7 + R() * 0.6, a + Math.PI / 2 + (R() - 0.5) * 0.3, 1.5, BOAT, R(), 0.4 + R() * 0.4);
      if (R() < 0.3) spark(o, bx, by, 1.2, 0.3, 0.03, 1.1);
    }
  });
  {
    const P0 = [1180, 120], P1 = [820, 520], P2 = [150, 392], N = 26;   // the breakwater
    const bz = t => [(1 - t) * (1 - t) * P0[0] + 2 * t * (1 - t) * P1[0] + t * t * P2[0], (1 - t) * (1 - t) * P0[1] + 2 * t * (1 - t) * P1[1] + t * t * P2[1]];
    for (let k = 0; k < N; k++) {
      const a = bz(k / N), b = bz((k + 1) / N), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      shape(o.base, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 1.5, 6, Math.atan2(b[1] - a[1], b[0] - a[0]), 3, SLAB, R(), 0.42, 0.7, 0);
      if (k % 4 === 3) spark(o, b[0], b[1], 1.3, 0.3, 0.03, 1.2);
    }
    light(o, P2[0], P2[1], 1.7, 26, 0.75, 0.55);
    light(o, -170, SH(-170) + 48, 1.2, 18, 0.75, 0.5);
  }
  for (let k = 0; k < 7; k++) {                     // ships at sea, clear of the line
    const y = 520 + R() * 860, x = AX(y) + 190 + R() * 900;
    ship(x, y, R() * 6.28, 30 + R() * 30, 6 + R() * 3);
  }
  // the far harbour: piers into the open water, a breakwater before them, ships in the dock, cranes on its quay
  R = RF;
  for (const [x, len, hw] of [[-150, 110, 6], [128, 170, 8], [690, 160, 9], [850, 130, 7]]) {
    const y = FAR(x) + 4;
    shape(o.base, x, y - len / 2, len / 2, hw, Math.PI / 2, 2.5, SLAB, R(), 0.5 + R() * 0.2, 1, 0);
    for (let q = 30; q < len; q += 26 + R() * 14) light(o, x + (R() < 0.5 ? -1 : 1) * (hw - 1.5), y - q, 0.6 + R() * 0.6, 12, 0.5);
    if (len > 120) ship(x + hw + 10 + R() * 3, y - len * (0.45 + R() * 0.2), Math.PI / 2, 36 + R() * 24, 7 + R() * 2.5);
  }
  for (const [x, f] of [[BAS[1] + 26, 0.42], [BAS[2] - 27, 0.6]]) ship(x, FAR(BAS[1] + 100) - BAS[0] * f, Math.PI / 2, 40 + R() * 16, 8 + R() * 2);
  for (let k = 0; k < 3; k++) {                     // gantry cranes along the dock: a lattice girder reaching out over the water, on four legs
    const y = FAR(BAS[1] - 30) + 36 + k * 44 + R() * 8, x = BAS[1] - 4;
    shape(o.base, x + 3, y, 27, 2.6, 0, 34, TRAY, R(), 0.6, 5.2, 1, 0.5);
    for (const [dx, dy] of [[-21, -2.2], [-21, 2.2], [-7, -2.2], [-7, 2.2]]) shape(o.base, x + dx, y + dy, 1.0, 1.0, 0, 30, BOX, R(), 0.5, 1);
    shape(o.base, x + 9 + R() * 12, y, 2.2, 1.9, 0, 36, BOX, R(), 0.7, 0);
    spark(o, x + 29, y, 1.6, 0.6, 0.02, 1.2);
  }
  {
    const P0 = [520, 1318], P1 = [760, 1236], P2 = [1010, 1330], N = 16;      // the breakwater of the far shore
    const bz = t => [(1 - t) * (1 - t) * P0[0] + 2 * t * (1 - t) * P1[0] + t * t * P2[0], (1 - t) * (1 - t) * P0[1] + 2 * t * (1 - t) * P1[1] + t * t * P2[1]];
    for (let k = 0; k < N; k++) {
      const a = bz(k / N), b = bz((k + 1) / N), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      shape(o.base, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 1.5, 6, Math.atan2(b[1] - a[1], b[0] - a[0]), 3, SLAB, R(), 0.42, 0.7, 0);
    }
    light(o, P0[0], P0[1], 1.5, 24, 0.75, 0.5);
  }
  const path = [];
  for (let y = -1760; y <= 2480; y += 4) path.push(AX(y), y);
  return finish(o, { path, river: [-860, 110, 1 / 360, 0.8, 0, 1, 0, RIV], shore: [0, 30, 1 / 470, 0.4, 12, 1 / 173, 1.9], far: [1500, 40, 1 / 560, 2.2, BAY[0], BAY[1], BAY[2], BAS[0], BAS[1], BAS[2]] });
}
