/* MONOGRAM — geometry: the world (three stacked letters), the camera, and everything that depends on the screen.
   World y is in "world screens" (L.U px each), x in px from the axis. The window is L.R world screens tall
   (1 on desktop, more on phones, where the letters are drawn smaller so that the walls still converge). */
import { clamp, mix, ss } from './core.js';
import { FAN, side, bake } from './monogram-fan.js?v=4';

export const PAPER = '#f4f3ef', INK = '#0b0b0c', RED = '#e0340f', REDL = '#ff5a30';

/* ---- the world ---- */
export const CAP = 1.45, D1 = 4, DOT = CAP + 0.53, NODE = CAP + 1, VBOT = 5.9;                             // first V (its jaws: L.JAW, set by the screen)
export const RING = VBOT + 0.2, SPLIT = VBOT + 0.42;                                                          // between the V and the M
export const MCAP = VBOT + 0.51, HM = 2.7, MLOW = MCAP + 0.406 * HM, MNOTCH = MCAP + 0.5625 * HM, MVTX = MCAP + 0.85 * HM, TREE = MVTX - 0.4;
export const RULE = MCAP + HM, BARH = 0.24;                                                               // the baseline the M stands on
export const V2CAP = RULE + BARH + 0.45, D2 = 1.55, V2APEX = V2CAP + D2, V2BOT = V2APEX + 0.6, MARKET = V2BOT + 0.07;
export const RUNG0 = V2CAP + 0.05, RUNGP = 0.0125;                                                        // the rules of the second V

/* ---- the film, in document screens: held beats H1 (the curtain), SB (the jaws: start, locked, released), H2 (the ring),
        H3 (the baseline), HW (the landing); SA: the vertex of the second V is reached, SL: the drop to the market is over ---- */
export const HERO = 1, FAN0 = 1.27, H1 = [1.95, 3.45], SB = [6.25, 7.2, 7.45], H2 = [8.5, 9.3], H3 = [12.2, 14], SA = 16.05, SL = 16.3, LAND = 16.36,
  HW = [16.4, 16.8], PB = [16.8, 17.35];
const MKF = 0.52;                                                      // desktop: where the market line sits in the window during the landing

export const L = { R: 1 };
export let V = { w: 1, h: 1, dpr: 1, small: false };
export const SVX = [9, 16];                                            // survivors: x in the slit (px)
// first V, below the node (px from the node): the steps of the right wall, the notches left by the rays the walls stopped, the lines of the channel
export const W1 = { ns: 0, sx: new Float32Array(16), sy: new Float32Array(16), nn: [0, 0], nx: [null, null], ny: [null, null], nl: [null, null], nc: 0, cx: new Float32Array(24), cw: 2, lw: 1.75 };

/* camera: [document screen, world y, fraction of the window where that y sits (negative: above it)] */
let KN = [], FK = [], TK = [];
const lin = (K, s) => {
  let i = 0;
  while (i < K.length - 2 && s > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1];
  return mix(a[1] + a[2] * L.R, b[1] + b[2] * L.R, clamp((s - a[0]) / (b[0] - a[0])));
};
const cam0 = s => lin(KN, s);
// world y at the top of the window; corners between travel and held beats are rounded
export const cam = s => {
  const c = cam0(s), k = ss(s, 1.05, 1.4);
  return k > 0 ? mix(c, (cam0(s - 0.1) + cam0(s - 0.05) + c + cam0(s + 0.05) + cam0(s + 0.1)) / 5, k) : c;
};
// the level front of the fan (world y): it falls during the first held beat, stays ahead of the view, and waits in the channel between the jaws
export const front = (s, wt) => Math.min(L.CS, Math.max(lin(FK, s), s > H1[1] ? wt + 1.15 * L.R : 0));
// where the lines have got to (world y): the red line leads, waits with the others while the jaws and the baseline close, and lands on the market
export const tip = (s, wt) => s < FAN0 ? mix(DOT, NODE, clamp((s - HERO) / (FAN0 - HERO))) : s < SB[1] ? Math.min(front(s, wt) + 0.12 * L.R, L.CS + 0.03 * L.R) : lin(TK, s);
export const held = (H, s) => clamp((s - H[0]) / (H[1] - H[0]));

export const setP = (o, cx, cap, mh, arm, din, ht) => { o.cx = cx; o.cap = cap; o.mh = mh; o.arm = arm; o.din = din; o.ht = ht; return o; };
export const geo = (a, b, t) => a * Math.pow(b / a, t);
export const mixP = (o, a, b, t) => setP(o, mix(a.cx, b.cx, t), mix(a.cap, b.cap, t), geo(a.mh, b.mh, t), geo(a.arm, b.arm, t), geo(a.din, b.din, t), geo(a.ht, b.ht, t));
export const hc1 = y => L.a0 * (1 - (y - CAP) / D1);        // half width of the first V's counter at world y (px), on its diagonal walls

/* the last screen: the wordmark (desktop: the crop of the first screen again, lower on the page; phones: the true wordmark at full width)
   and the market line under it. ft: top of the legal lines, cb: bottom of the closing line (px from the top of that screen, measured by
   monogram.js; 0 = not measured). Where the legal lines take more room, the market line and the letters move up, and shrink if they must. */
export function ending(ft = 0, cb = 0) {
  const { w, small } = V, H = L.H, kx = L.kx, yMax = ft ? ft - L.dot - 10 : 1e5;
  L.ft = ft; L.cb = cb;
  if (small) {
    const bw = Math.min(0.92 * w, 4.54 * 0.4 * H), k = bw / 436;
    L.fin = setP(L.fin || {}, (w - bw) / 2 + 366 * k, L.vy + 0.2 * H, 34 * k, 36 * k, 68 * k, 96 * k);
    L.finY = L.fin.cap + 96 * k + 0.07 * H;                  // the market line of the last screen
    if (L.finY > yMax) {
      const yb = yMax - 0.07 * H, k2 = clamp((yb - L.vy - 0.06 * H) / 96, 0.2 * k, k);
      setP(L.fin, (w - 436 * k2) / 2 + 366 * k2, yb - 96 * k2, 34 * k2, 36 * k2, 68 * k2, 96 * k2);
      L.finY = yMax;
    }
  } else {
    const k = Math.min(kx, 0.55 * H / 96);
    L.fin = setP(L.fin || {}, (k < kx ? (w - 436 * k) / 2 : -0.015 * w) + 366 * k, 0.8 * H - 96 * k, 34 * k, 36 * k, 68 * k, 96 * k);
    L.finY = 0.85 * H;
    if (L.finY > yMax) {
      const yb = yMax - 0.05 * H, k2 = clamp((yb - cb - 0.04 * H) / 96, 0.2 * k, k);
      setP(L.fin, (k2 < kx ? (w - 436 * k2) / 2 : -0.015 * w) + 366 * k2, yb - 96 * k2, 34 * k2, 36 * k2, 68 * k2, 96 * k2);
      L.finY = yMax;
    }
  }
}

export function layout(v) {
  V = v;
  const { w, h, small, dpr } = v;
  L.vy = small ? Math.round(h * 0.4) : 0;                    // phones: the film plays in a window under the text plate
  const H = L.H = h - L.vy, U = L.U = small ? H / 1.35 : H, R = L.R = H / U;
  L.snap = x => (Math.floor(x * dpr) + 0.5) / dpr;
  L.ax = L.snap(w / 2);
  const wide = w / h > 2, pad = L.pad = clamp(0.05 * w, 22, 96), logo = clamp(0.115 * w, 150, 220);
  // first V: mouth, slit, and arms so wide that its foot spans the whole screen
  L.a0 = (small ? 0.45 : wide ? 0.34 : 0.325) * w;
  L.arm = 0.56 * w + L.a0 * ((VBOT - CAP) / D1 - 1);
  SVX[0] = small ? 7 : 9; SVX[1] = small ? 12.5 : 16;
  L.ch = small ? 5 : 7;                                      // the red line's clear channel, each side
  L.e = SVX[1] + (small ? 5.5 : 7);                          // half width of the slit when the jaws are closed
  L.hj = small ? L.e + 14 : Math.max(clamp(0.034 * w, 72, 96), 0.088 * L.a0);     // and when they are open
  L.JAW = CAP + D1 * (1 - L.hj / L.a0);                      // the shoulders of the jaws: where the walls have closed to that width
  L.CS = L.JAW + 0.38 * R;                                   // where the lines wait while the jaws close
  L.rw = small ? 2.5 : 3;
  L.dot = Math.max(7, 0.012 * H);
  // the M: stems run off the screen; their inner edge never passes under the header's logo or links, their ladders run in the margin
  L.st = (small ? 0.3525 : Math.min(0.3525, 0.5 - (pad + logo + 30) / w)) * w;
  L.sh = L.st - 0.0165 * w;
  L.vx = (small ? 0.105 : wide ? 0.046 : 0.052) * w;
  L.xs = small ? (L.st + 0.5 * w) / 2 : 0.5 * w - pad / 2;   // spine of a stem
  L.xd = L.sh + 0.035 * w;                                   // where a diagonal's spine enters the M
  L.tk = Math.min(0.028 * w, 0.5 * w - (L.st + 0.5 * w) / 2 - 6);      // half length of a tick, on a diagonal and on a stem
  L.tks = small ? L.tk : pad / 2 - 10;
  L.ns = small ? 4 : 8;                                      // strands per side leaving the vertex (each divides once on the way down)
  L.gap = SVX[0] + (small ? 9 : 13);                         // half width of the measured gap
  L.xm = Math.min(L.st - 0.02 * w, 0.335 * w);               // where the outermost strand lands
  // second V. On a narrow window its arms are shorter, so that during the held landing its outer edges pass between the logo and the links of the header
  L.a2 = (small ? 0.4 : 0.3) * w; L.arm2 = 0.34 * w;
  if (!small) L.arm2 = clamp(0.5 * w - pad - Math.max(logo, 170) - 8 - L.a2 + L.a2 / (D2 * U) * (20 + (MARKET - V2CAP) * U - MKF * H), 0.26 * w, L.arm2);
  L.fp = 4 * RUNGP * U;                                      // pitch of the four survivors on the market: four rules of the second V
  L.fs = clamp(w / 150, 13, 19); L.tr = L.fs * 0.26; L.font = `500 ${L.fs}px "IBM Plex Mono", ui-monospace, monospace`;
  L.rr = (small ? 0.085 : 0.07) * H;                         // the ring
  L.nl = clamp(0.021 * w, 22, 56);                           // a long notch on a wall; a rule on a ledge
  L.lr = clamp(0.045 * w, 36, 150);
  // the wordmark of the first screen (desktop: full width; phones: the first V alone, true to the logo) and of the last one
  const kx = L.kx = small ? 1.5 * w / 140 : 1.03 * w / 436;
  L.logo = setP({}, small ? L.ax : -0.015 * w + 70 * kx, L.vy + (small ? 0.07 : 0.4) * H, 34 * kx, 36 * kx, 68 * kx, 96 * kx);
  ending(L.ft, L.cb);

  // the camera, the level front, the tip of the lines
  const f2 = small ? 0.1 : Math.max(0.1, 128 / H), J = L.JAW;
  KN = [[HERO, CAP, -0.12], [H1[0], NODE, -0.17], [H1[1], NODE, -0.17], [SB[0], J, -0.28], [SB[2], J, -0.28], [H2[0], VBOT, -f2], [H2[1], VBOT, -f2],
    [H3[0], MVTX, -0.1], [H3[1], MVTX, -0.1], [SA, V2APEX, -0.84], [SL, MARKET, small ? -0.8 : -MKF]];
  FK = [[FAN0, NODE, 0], [H1[0], NODE, 0.27], [H1[1], NODE, 0.86]];           // it leaves by the bottom of the frame as the held beat ends
  TK = [[SB[1], L.CS, 0.03], [SB[2], J, 0.76], [H2[0], SPLIT, 0], [H2[1], SPLIT, 0], [H2[1] + RULE - 0.01 - SPLIT, RULE - 0.01, 0],
    [H3[0] + 0.72 * (H3[1] - H3[0]), RULE - 0.01, 0], [H3[1], RULE + BARH + 0.14, 0], [H3[1] + 1.06, RULE + BARH + 0.935, 0], [SA, V2APEX, 0], [LAND, MARKET, 0]];

  /* ---- first V, below the node (px from the node, y down). Left wall: one diagonal. Right wall: the same diagonal, then level
          ledges joined by risers that point at the node, so that every ray it stops ends flush on a ledge. ---- */
  const A0 = hc1(NODE), B = L.a0 / (D1 * U), yJ = (J - NODE) * U, hj = L.hj, nl = small ? 3 : 5, hl = 0.86 * U / (nl + 0.6), yC = yJ - (nl + 0.6) * hl;
  const sx = W1.sx, sy = W1.sy, xC = A0 - B * yC, xE = hj * (yJ - 0.6 * hl) / yJ;
  sx[0] = xC; sy[0] = yC;
  for (let i = 1; i <= nl; i++) {
    const y = yC + i * hl, xi = mix(xC, xE, i / nl);
    sx[2 * i - 1] = sx[2 * i - 2] * y / sy[2 * i - 2]; sy[2 * i - 1] = y;      // outer end of the ledge: the riser above points at the node
    sx[2 * i] = xi; sy[2 * i] = y;                                             // inner end
  }
  W1.ns = 2 * nl + 1;
  const ext = (sd, y) => {                                   // half width of the counter y px under the node
    if (y >= yJ) return hj;
    if (!sd || y <= yC) return A0 - B * y;
    let i = 0;
    while (i < nl && y > sy[2 * i + 2]) i++;
    return sx[2 * i] * y / sy[2 * i];
  };
  const dist = (sd, th) => {                                 // how far a ray goes before a wall or a ledge stops it
    const sn = Math.sin(th), cs = Math.cos(th), tn = sn / cs;
    if (!sd || tn >= xC / yC) return A0 / (sn + B * cs);
    for (let i = 1; i <= nl; i++) if (tn >= sx[2 * i] / sy[2 * i]) return sy[2 * i] / cs;
    return yJ / cs;
  };
  // the rays: at the wall that stops it, each is one pitch from its neighbour and at full width
  const p0 = small ? 3.6 : clamp(9 / dpr, 7.2, 8.5), wm = W1.lw = small ? 1.5 : clamp(0.26 * p0, 1.75, 2.1), thC = Math.atan(hj / yJ), n0 = 0.86 * R * U, sides = [];
  const nc = W1.nc = Math.max(2, Math.round((hj - L.e - 1) / (1.2 * p0))), pc = (hj - L.e - 1) / nc;
  W1.cw = Math.min(2, wm * pc / p0);
  for (let sd = 0; sd < 2; sd++) {
    const th = [], tl = [], pk = [], wk = [], nx = [], ny = [], nn = [];
    for (let a = 1.5; a > thC;) {
      const t = dist(sd, a), y = t * Math.cos(a);
      th.push(a); tl.push(t); pk.push(p0); wk.push(wm);
      if (y > n0 && (!sd || y < yC)) {                       // a diagonal wall keeps a level notch for every ray it stops
        nx.push(t * Math.sin(a)); ny.push(y); nn.push((nx.length % 4 ? 0.6 : 1) * L.nl * clamp((y - n0) / (0.2 * U)) * (small ? 0.55 : 1));
      }
      a -= p0 / t;
    }
    for (let k = 0; k < nc; k++) {                           // the lines that reach the channel between the jaws
      const x = hj - (k + 0.5) * pc, a = Math.atan(x / yJ);
      th.push(a); tl.push(yJ / Math.cos(a)); pk.push(pc); wk.push(W1.cw);
      W1.cx[k] = x;
    }
    for (let k = 1; k >= 0; k--) { const a = Math.atan(SVX[k] / yJ); th.push(a); tl.push(yJ / Math.cos(a)); pk.push(SVX[1] - SVX[0]); wk.push(wm); }   // the survivors
    sides.push(side(th, tl, pk, wk));
    W1.nn[sd] = nx.length; W1.nx[sd] = Float32Array.from(nx); W1.ny[sd] = Float32Array.from(ny); W1.nl[sd] = Float32Array.from(nn);
  }
  bake(dpr, L.ch, sides, ext, yJ, !FAN.n);
}
