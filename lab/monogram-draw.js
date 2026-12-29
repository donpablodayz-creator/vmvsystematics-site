/* MONOGRAM — drawing. Three states: hero (the wordmark opens), world (the journey down the three letters), finale (pull back).
   Everything is a pure function of the scroll position s; the slow clock only breathes the two red dots. */
import { clamp, mix, ss } from './core.js';
import { PAPER, INK, RED, REDL, CAP, D1, VBOT, DOT, NODE, RING, SPLIT, MCAP, MLOW, MNOTCH, MVTX, TREE, RULE, BARH,
  V2CAP, D2, V2APEX, V2BOT, MARKET, RUNG0, RUNGP, HERO, FAN0, SB, H2, H3, HW, PB, L, V, W1, SVX,
  cam, front, tip, held, setP, mixP, geo, hc1 } from './monogram-geo.js?v=4';
import { FAN } from './monogram-fan.js?v=4';

let g = null;
export const setCtx = c => { g = c; };
// what the text layer needs: market line and cap line of the hero (screen y), offset of the baseline's halves and of the jaws (px), lock (0..1)
export const F = { ym: 0, cap: 0, bar: 1e4, lock: 0, jaw: 0 };
export let LBL = null;
export const setLabels = l => { LBL = l; };

// the M of the logo, x 0..143, y 0..96 (measured on assets/vmv-systematics-white-1200.png)
const ML = [0, 0, 31.5, 0, 71.5, 54, 111.5, 0, 143, 0, 143, 96, 113.5, 96, 113.5, 39, 77, 88, 66, 88, 29.5, 39, 29.5, 96, 0, 96];
const PW = {}, PT = {}, PA = {}, NOTCH = 'rgba(244,243,239,.4)', ENGR = 'rgba(244,243,239,.62)';
let y0 = 0, wt = 0, tw = 0, top = 0, bot = 0, yT = 0;      // per frame: screen y of world 0, camera, tip, window, tip on screen
const Y = wy => y0 + wy * L.U;

/* ---- helpers ---- */
function pathV(P) {
  const xl = P.cx - P.mh, xr = P.cx + P.mh, fl = Math.max(0, P.mh + P.arm - P.mh / P.din * P.ht), yb = P.cap + P.ht;
  g.moveTo(xl - P.arm, P.cap); g.lineTo(xl, P.cap); g.lineTo(P.cx, P.cap + P.din); g.lineTo(xr, P.cap);
  g.lineTo(xr + P.arm, P.cap); g.lineTo(P.cx + fl, yb); g.lineTo(P.cx - fl, yb); g.closePath();
}
function fillV(P) { g.beginPath(); pathV(P); g.fill(); }
function fillM(ox, sx, oy, sy) {
  g.beginPath(); g.moveTo(ox, oy);
  for (let i = 2; i < ML.length; i += 2) g.lineTo(ox + ML[i] * sx, oy + ML[i + 1] * sy);
  g.closePath(); g.fill();
}
function label(txt, x, y, align, col, room) {     // tracked mono caps; align -1 left, 0 centre, 1 right; room: width it must fit in
  let adv = L.fs * 0.6 + L.tr;
  if (room && txt.length * adv > room) adv = room / txt.length;
  const wd = txt.length * adv - L.tr, x0 = align < 0 ? x : align > 0 ? x - wd : x - wd / 2;
  g.fillStyle = col;
  for (let i = 0; i < txt.length; i++) g.fillText(txt[i], x0 + i * adv, y);
}
// a label on a wall of the first V (desktop): where it would pass under the links of the header, it fades out before it reaches them
function wall(txt, x, y, adv) {
  const a = x + txt.length * adv > V.w - L.pad - 190 ? clamp((y - 96) / 40) : 1;
  if (a > 0) { g.globalAlpha = a; label(txt, x, y, -1, PAPER); g.globalAlpha = 1; }
}
function turned(txt, x, y) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); label(txt, 0, 0, 0, PAPER); g.restore(); }
function dot(x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
function vline(x, ya, yb, col, lw) { if (yb > ya) { g.fillStyle = col; g.fillRect(x - lw / 2, ya, lw, yb - ya); } }
// a segment that goes down, drawn only as far as the lines have got to
function sg(x1, y1, x2, y2) {
  if (y1 >= yT || y2 < top - 4) return;
  if (y2 > yT) { x2 = x1 + (x2 - x1) * (yT - y1) / (y2 - y1); y2 = yT; }
  g.moveTo(x1, y1); g.lineTo(x2, y2);
}
const breath = tm => 1 + 0.05 * Math.sin(tm * 1.3);

/* ---- first screen: the wordmark, and the push into the counter of the first V ---- */
export function hero(s, tm) {
  const { w, small } = V, H = L.H, U = L.U, x = clamp(s / HERO), t = 1 - (1 - x) * (1 - x);
  setP(PW, L.ax, L.vy + 0.12 * H, L.a0, L.arm, D1 * U, (VBOT - CAP) * U);
  mixP(PT, L.logo, PW, t);
  F.ym = 1e5; F.cap = PT.cap = mix(L.logo.cap, PW.cap, Math.pow(x, 3.5));       // the cap line holds, then leaves at the speed of the journey
  const sx = PT.mh / 34, sy = PT.ht / 96;
  g.fillStyle = INK;
  fillV(PT);
  if (small) { const ym = PT.cap + PT.ht + 9 * sx; if (ym < L.vy + H) fillM(PT.cx - 71.5 * sx, sx, ym, sx); }   // phones: the M waits under the first V
  else {
    if (PT.cx + 76 * sx < w) fillM(PT.cx + 76 * sx, sx, PT.cap, sy);
    if (PT.cx + 226 * sx < w) fillV(setP(PA, PT.cx + 296 * sx, PT.cap, PT.mh, PT.arm, PT.din, PT.ht));
  }
  dot(PT.cx, PT.cap + mix(0.13 * L.logo.din, (DOT - CAP) * U, t), L.dot * mix(small ? 1.2 : 1.5, 1, t) * breath(tm), RED);
}

/* ---- first V: a fan of straight rays falls with a level front; every ray is stopped by the wall it meets.
        Lower down the walls keep a notch for each ray, the right wall is cut in ledges, and the foot is two jaws that close. ---- */
function fan(yF) {                                 // the baked rays, down to the level front, on device pixels
  const dpr = FAN.dpr, yn = Math.round(Y(NODE) * dpr) - FAN.pad, r1 = Math.min(Math.round(yF * dpr), Math.ceil(bot * dpr)) - yn, r0 = Math.max(0, Math.floor(top * dpr) - yn);
  if (r1 <= r0) return;
  g.imageSmoothingEnabled = false;
  for (let k = 0; k < FAN.n; k++) {
    const t = FAN.tiles[k], a = Math.max(r0, t.r0), b = Math.min(r1, t.r0 + t.nr);
    if (b > a) g.drawImage(t.cv, 0, a - t.r0, t.w, b - a, L.ax - (t.hw + 0.5) / dpr, (yn + a) / dpr, t.w / dpr, (b - a) / dpr);
  }
  g.imageSmoothingEnabled = true;
}
function v1(s) {
  const U = L.U, ax = L.ax, yC = Y(CAP), yN = Y(NODE), yJ = Y(L.JAW), yB = Y(VBOT), hj = L.hj, e = L.e + F.jaw, b2 = 2 * L.a0 / (D1 * U);
  // the letter is wider than the screen; its counter: two walls (the right one stepped lower down), then the channel between the jaws
  g.fillStyle = INK; g.fillRect(0, yC, V.w, yB - yC);
  g.fillStyle = PAPER; g.beginPath(); g.moveTo(ax - L.a0 - b2, yC - 2); g.lineTo(ax + L.a0 + b2, yC - 2);
  for (let i = 0; i < W1.ns; i++) g.lineTo(ax + W1.sx[i], yN + W1.sy[i]);
  g.lineTo(ax + hj, yJ); g.lineTo(ax + hj, yB + 1); g.lineTo(ax - hj, yB + 1); g.lineTo(ax - hj, yJ); g.closePath(); g.fill();
  if (s <= FAN0) return;
  // what the walls have stopped: a level notch for every ray, and a rule engraved along each ledge
  g.fillStyle = NOTCH;
  for (let sd = 0; sd < 2; sd++) {
    const X = W1.nx[sd], Yn = W1.ny[sd], Ln = W1.nl[sd], dr = sd ? 1 : -1;
    for (let i = 0, n = W1.nn[sd]; i < n; i++) {
      const y = yN + Yn[i], l = Ln[i];
      if (y < top - 3 || l < 4) continue;
      if (y > bot + 3) break;
      const x = ax + dr * (X[i] + 1);
      g.fillRect(dr > 0 ? x : x - l, y - 0.75, l, 1.5); g.fillRect(x + dr * l - 0.75, y - 2.5, 1.5, 5);
    }
  }
  g.fillStyle = ENGR;
  for (let i = 1; i < W1.ns; i += 2) {
    const y = yN + W1.sy[i], x = ax + W1.sx[i] + 5;
    if (y > top - 4 && y < bot + 4) { g.fillRect(x, y - 0.75, L.lr, 1.5); g.fillRect(x + L.lr - 0.75, y - 3, 1.5, 6); }
  }
  // the rays; under the shoulders of the jaws, the lines of the channel and the survivors, straight down
  const yF = Math.min(Y(front(s, wt)), bot + 4), lw = W1.lw, cw = W1.cw, y1 = Math.max((Math.round(yN * FAN.dpr) - FAN.pad + FAN.rows) / FAN.dpr, top - 4);
  fan(yF);
  g.fillStyle = INK;
  if (yF > y1) for (let k = 0; k < W1.nc; k++) { g.fillRect(ax + W1.cx[k] - cw / 2, y1, cw, yF - y1); g.fillRect(ax - W1.cx[k] - cw / 2, y1, cw, yF - y1); }
  for (let k = 0; k < 2; k++) {
    const ye = Math.min(s < SB[1] ? yF : yT, Y(SPLIT) - (k ? L.ch : 0));
    if (ye > y1) { g.fillRect(ax + SVX[k] - lw / 2, y1, lw, ye - y1); g.fillRect(ax - SVX[k] - lw / 2, y1, lw, ye - y1); }
  }
  // the jaws: they close on the channel and shear every line they reach
  if (e < hj) { g.fillRect(ax + e, yJ, hj - e + 2, yB - yJ); g.fillRect(ax - hj - 2, yJ, hj - e + 2, yB - yJ); }
}

/* ---- between the V and the M: the ring drawn by hand, then the survivors part towards the four strokes ---- */
const NRG = 120, RG = new Float32Array(NRG * 5);    // x, y, normal x, normal y, pressure
{
  for (let i = 0; i < NRG; i++) {
    const u = i / (NRG - 1), a = -2.2 + u * (Math.PI * 2 + 0.8), r = 1 + 0.045 * Math.sin(a + 0.6) + 0.03 * Math.sin(a * 2 + 2.4) + 0.085 * u * u;
    RG[i * 5] = Math.cos(a) * r * 1.22 + Math.sin(a) * 0.06; RG[i * 5 + 1] = Math.sin(a) * r * 0.8 + Math.cos(a) * 0.035;
    RG[i * 5 + 4] = (0.2 + 0.8 * Math.min(1, u / 0.1)) * (1 - 0.7 * ss(u, 0.45, 1)) * (1 + 0.1 * Math.sin(a * 1.7));
  }
  for (let i = 0; i < NRG; i++) {
    const a = Math.max(0, i - 1) * 5, b = Math.min(NRG - 1, i + 1) * 5, dx = RG[b] - RG[a], dy = RG[b + 1] - RG[a + 1], l = Math.hypot(dx, dy);
    RG[i * 5 + 2] = -dy / l; RG[i * 5 + 3] = dx / l;
  }
}
function ring(q) {
  const n = Math.min(NRG - 1, q * (NRG - 1)), m = Math.floor(n), fr = n - m, rr = L.rr, hw = (V.small ? 2 : 2.7) / rr, cx = L.ax, cy = Y(RING);
  if (n <= 0) return;
  g.fillStyle = RED; g.beginPath();
  for (let pass = 0; pass < 2; pass++) {
    const sg2 = pass ? -1 : 1;
    for (let j = 0; j <= m + 1; j++) {
      const i = pass ? m + 1 - j : j, last = i > m, o = Math.min(i, m) * 5, o2 = Math.min(m + 1, NRG - 1) * 5, k = last ? fr : 0;
      const px = mix(RG[o], RG[o2], k), py = mix(RG[o + 1], RG[o2 + 1], k), wd = (last ? 0.5 : 1) * RG[o + 4] * hw * sg2;
      g.lineTo(cx + (px + RG[o + 2] * wd) * rr, cy + (py + RG[o + 3] * wd) * rr);
    }
  }
  g.closePath(); g.fill();
}
function mid(s) {
  const ax = L.ax, q = held(H2, s), ext = ss(q, 0.42, 1), ySp = Y(SPLIT), yM = Math.min(Y(MCAP), yT), hdr = V.small ? -1e4 : 84;
  if (ext > 0) {
    const ah = clamp((ySp - hdr) / 36);                       // no line of the scene crosses the header
    if (ah > 0) {
      g.globalAlpha = ah; g.beginPath();
      for (let k = 0; k < 2; k++) for (let sd = -1; sd < 2; sd += 2) {
        const xe = k ? L.xs : L.xd, yk = ySp - (k ? L.ch : 0);
        g.moveTo(ax + sd * (SVX[k] - 0.75), yk); g.lineTo(ax + sd * (ext < 1 ? mix(SVX[k], xe, ext) : xe + 0.75), yk);
      }
      g.stroke(); g.globalAlpha = 1;
    }
    if (ext >= 1) {
      g.beginPath();
      for (let k = 0; k < 2; k++) for (let sd = -1; sd < 2; sd += 2) {
        const xe = k ? L.xs : L.xd, ya = Math.max(ySp - (k ? L.ch : 0), hdr + 12);
        if (yM > ya) { g.moveTo(ax + sd * xe, ya); g.lineTo(ax + sd * xe, yM); }
      }
      g.stroke();
    }
  }
  ring(clamp(q / 0.72));
}

/* ---- the M: four strokes, each carrying one survivor at its own rhythm; under its vertex the strands, and the baseline that closes on them ---- */
const LAD = [[-1, 1, 0.03, 0.1, 14], [-1, 0, 0.012, -0.07, 6], [1, 0, 0.019, 0.12, 9], [1, 1, 0.0078, -0.05, 4.5]];   // side, stem?, pitch (world), drift per screen, least pitch (px)
function em(s) {
  const { w, small } = V, U = L.U, ax = L.ax, st = L.st, sh = L.sh, vx = L.vx, W = 0.75 * w, x0 = SVX[0];
  const yC = Y(MCAP), yL = Y(MLOW), yN = Y(MNOTCH), yX = Y(MVTX), yR = Y(RULE), yV = Y(MNOTCH + 0.3);
  g.fillStyle = INK; g.beginPath();
  g.moveTo(ax - W, yC); g.lineTo(ax - sh, yC); g.lineTo(ax, yN); g.lineTo(ax + sh, yC); g.lineTo(ax + W, yC); g.lineTo(ax + W, yR);
  g.lineTo(ax + st, yR); g.lineTo(ax + st, yL); g.lineTo(ax + vx, yX); g.lineTo(ax - vx, yX); g.lineTo(ax - st, yL); g.lineTo(ax - st, yR); g.lineTo(ax - W, yR);
  g.closePath(); g.fill();

  // reversed out: the four spines, and the tree in which each survivor of a diagonal divides, generation after generation, before it leaves the vertex
  const hd = small ? -1e4 : 180, hdr = small ? -1e4 : 96, ns = L.ns, m = Math.round(Math.log2(ns)), e0 = x0 + L.ch, ps = (vx - 5 - e0) / (ns - 1), yTr = Y(TREE), hT = yX - yTr;
  g.strokeStyle = PAPER; g.beginPath();
  for (let sd = -1; sd < 2; sd += 2) {
    sg(ax + sd * L.xs, Math.max(yC, hdr), ax + sd * L.xs, yR);
    if (yC > hdr) sg(ax + sd * L.xd, yC, ax + sd * x0, yV); else if (yV > hdr) sg(ax + sd * mix(L.xd, x0, (hdr - yC) / (yV - yC)), hdr, ax + sd * x0, yV);
    sg(ax + sd * x0, yV, ax + sd * x0, yX);
  }
  g.stroke();
  g.lineWidth = small ? 1.5 : 2; g.beginPath();
  for (let sd = -1; sd < 2; sd += 2) {
    sg(ax + sd * x0, yTr, ax + sd * (x0 + (e0 + ps * (ns - 1) / 2 - x0) / ns), yTr + hT / ns);
    for (let l = 0; l < m; l++) {
      const c = 1 << (m - l), c2 = c / 2, f = 1 / c, n = 1 << l;
      for (let i = 0; i < n; i++) {
        const xa = x0 + (e0 + ps * (i * c + (c - 1) / 2) - x0) * f, ya = yTr + hT * f;
        for (let j = 0; j < 2; j++) sg(ax + sd * xa, ya, ax + sd * (x0 + (e0 + ps * ((2 * i + j) * c2 + (c2 - 1) / 2) - x0) * f * 2), yTr + hT * f * 2);
      }
    }
  }
  g.stroke(); g.lineWidth = 1.5;
  // the ticks: one rhythm per stroke. The stems' ladders are quieter, run in the margin and start well below the header.
  g.fillStyle = PAPER;
  for (let i = 0; i < 4; i++) {
    const sd = LAD[i][0], stem = LAD[i][1], p = Math.max(LAD[i][4], LAD[i][2] * U), base = yC + ((s * LAD[i][3] * U) % p + p) % p;
    const ya = Math.max(top - p, yC + 0.05 * U), yb = Math.min(yT, bot + 2, stem ? yR - 0.03 * U : yV);
    for (let y = base + Math.ceil((ya - base) / p) * p; y < yb; y += p) {
      if (stem) {
        const a = clamp((y - hd) / 60);
        if (a > 0) { g.globalAlpha = 0.6 * a; g.fillRect(ax + sd * L.xs - L.tks, y - 0.8, 2 * L.tks, 1.6); g.globalAlpha = 1; }
        continue;
      }
      const xc = mix(L.xd, x0, (y - yC) / (yV - yC)), xn = Math.max(0, sh * (1 - (y - yC) / (yN - yC)));
      const hl = Math.min(L.tk, 0.72 * (xc - xn), y > yL ? 0.72 * (mix(st, vx, (y - yL) / (yX - yL)) - xc) : 1e4);
      if (hl > 5 && y > hdr) { g.globalAlpha = clamp((y - hdr) / 40); g.fillRect(ax + sd * xc - hl, y - 0.8, 2 * hl, 1.6); g.globalAlpha = 1; }
    }
  }

  // the strands: each leaves the edge of the vertex where a branch of the tree arrives, and divides once. The baseline shears what it reaches.
  const q = held(H3, s), xe = s < H3[0] ? 1e5 : mix(0.5 * w + 40, L.gap, Math.pow(clamp((q - 0.04) / 0.64), 1.25));
  const P = (L.xm - L.gap - 12) / (ns - 0.5), dy = yR - yX, tb = 1 + (BARH * U - 4) / dy, tmx = yT > yX ? (Math.min(yX + 2.6 * (yT - yX), bot + 4) - yX) / dy : 0, fc = 0.42;
  g.strokeStyle = INK;
  if (tmx > 0) {
    g.beginPath();
    for (let j = 0; j < ns; j++) {
      const xs = e0 + ps * j, X = L.gap + 12 + P * j, te = xs + (X - xs) * tb > xe ? Math.min(tb, tmx) : tmx;
      for (let sd = -1; sd < 2; sd += 2) { g.moveTo(ax + sd * xs, yX); g.lineTo(ax + sd * (xs + (X - xs) * te), yX + dy * te); }
      if (tmx <= fc) continue;
      const xf = xs + (X - xs) * fc, kb = (tb - fc) / (1 - fc), Xc = X + P / 2, tc = xf + (Xc - xf) * kb > xe ? Math.min(tb, tmx) : tmx, k = (tc - fc) / (1 - fc);
      for (let sd = -1; sd < 2; sd += 2) { g.moveTo(ax + sd * xf, yX + dy * fc); g.lineTo(ax + sd * (xf + (Xc - xf) * k), yX + dy * tc); }
    }
    g.stroke();
  }
  // the baseline: two halves that close like a press and stop dead at the measured gap
  F.bar = Math.min(xe, 0.5 * w + 40) - L.gap; F.lock = s < H3[0] ? 0 : ss(q, 0.655, 0.7);
  if (xe < 1e4) { g.fillStyle = INK; g.fillRect(0, yR, ax - xe, BARH * U); g.fillRect(ax + xe, yR, w - ax - xe, BARH * U); }
  // the measured gap
  const qd = s > H3[1] ? 1 : ss(q, 0.69, 0.8), yd = yR + BARH * U + 0.045 * L.H;
  if (qd > 0) {
    g.fillStyle = INK; g.fillRect(ax - L.gap * qd, yd - 0.75, L.gap * 2 * qd, 1.5);
    if (qd > 0.98) { g.fillRect(ax - L.gap - 0.75, yd - 7, 1.5, 14); g.fillRect(ax + L.gap - 0.75, yd - 7, 1.5, 14); }
  }
  return qd;
}

/* ---- second V: level rules from the channel to the walls, at an exact pitch; the braid is cut at the same beat.
        At the vertex each line of the braid divides in two; the four cross the foot and land on the market one after the other. ---- */
function rungs(P, alpha) {
  const dpr = V.dpr, p0 = P.din * RUNGP / D2, p = p0 >= 3 ? Math.round(p0 * dpr) / dpr : p0, th = Math.max(1, Math.round(1.5 * dpr)) / dpr;
  const ya = Math.round((P.cap + (RUNG0 - V2CAP) / D2 * P.din) * dpr) / dpr, k = P.mh / L.a2, inner = (L.gap + 3) * k, x0 = SVX[0] * k, lim = Math.min(bot, yT);
  g.globalAlpha = alpha; g.fillStyle = INK;
  for (let y = ya + Math.max(0, Math.ceil((top - ya) / p)) * p; y < lim; y += p) {
    const hw = P.mh * (1 - (y - P.cap) / P.din) - inner;
    if (hw < 4) break;
    const len = hw * ss(yT - y, 0, 0.22 * L.U);
    g.fillRect(P.cx + inner, y, len, th); g.fillRect(P.cx - inner - len, y, len, th);
    g.fillRect(P.cx + x0 - 0.75, y, 1.5, p * 0.55); g.fillRect(P.cx - x0 - 0.75, y, 1.5, p * 0.55);
  }
  g.globalAlpha = 1;
}
function feet(P, ym, q, af) {
  const k = P.mh / L.a2, kk = P.din / P.mh, ya = P.cap + P.din, yb = P.cap + P.ht, x0 = SVX[0] * k, yw = ya - x0 * kk, fp = L.fp * k;
  if (af > 0) {
    g.globalAlpha = af;
    for (let sd = -1; sd < 2; sd += 2) vline(P.cx + sd * x0, ya - ((L.gap + 3) * k + 4) * kk, Math.min(yw, yT), INK, 1.5);
    g.strokeStyle = PAPER; g.beginPath();
    for (let sd = -1; sd < 2; sd += 2) for (let j = 1; j < 3; j++) sg(P.cx + sd * x0, yw, P.cx + sd * j * fp, yb);
    g.stroke(); g.strokeStyle = INK; g.globalAlpha = 1;
  }
  if (fp < 7) g.globalAlpha = clamp((fp - 4) / 3);  // (too close to tell apart in the small wordmark of a phone)
  for (let i = 0; i < 4 && fp > 4; i++) {          // each stops dead on the market, with a level tick
    const pr = clamp((q - 0.05 - 0.22 * i) / 0.2), x = P.cx + (i & 1 ? 1 : -1) * ((i >> 1) + 1) * fp;
    if (pr <= 0) break;
    vline(x, yb - 0.5, yb + (ym - yb) * pr, INK, 1.5);
    if (pr >= 1) { const th = Math.max(1.5, 3 * Math.sqrt(k)); g.fillRect(x - 0.3 * fp, ym - th, 0.6 * fp, th); }
  }
  g.globalAlpha = 1;
}
function v2(s) {
  g.fillStyle = INK;
  fillV(setP(PW, L.ax, Y(V2CAP), L.a2, L.arm2, D2 * L.U, (V2BOT - V2CAP) * L.U));
  rungs(PW, 1);
  feet(PW, Y(MARKET), held(HW, s), 1);
  g.fillStyle = INK; g.fillRect(0, Y(MARKET) - 0.75, V.w, 1.5);
}

/* ---- the red line: one straight line from the first dot to the last point (lighter where it crosses ink), drawn last ---- */
function redSeg(a, b, col) { vline(L.ax, Math.max(Y(a), Y(DOT), top - 4), Math.min(Y(b), yT, bot + 4), col, L.rw); }
function redLine(tm) {
  redSeg(DOT, MNOTCH, RED); redSeg(MNOTCH, MVTX, REDL); redSeg(MVTX, V2APEX, RED); redSeg(V2APEX, V2BOT, REDL); redSeg(V2BOT, MARKET, RED);
  const yd = Y(DOT);
  if (yd > top - 30 && yd < bot + 30) dot(L.ax, yd, L.dot * breath(tm), RED);
  if (tw >= MARKET) dot(L.ax, Y(MARKET), L.dot * 0.9 * breath(tm), RED);
}

/* ---- the firm's words, engraved on the masses ---- */
function words(s, qd, TY) {
  const ax = L.ax, U = L.U, yR = Y(RULE), small = V.small, adv = L.fs * 0.6 + L.tr;
  g.font = L.font; g.textBaseline = 'middle'; g.textAlign = 'left';
  const wh = small ? NODE + 1.16 * L.R : TY.time + 0.09;      // on the notches of a wall (phones: the left one, turned)
  let y = Y(wh);
  if (y > top - 40 && y < bot + (small ? 120 : 40)) { const xw = hc1(wh); small ? turned(LBL.hist, (ax - xw) / 2 - 5, y) : wall(LBL.hist, ax + xw + L.nl + 22, y, adv); }
  y = Y(NODE) + W1.sy[1];                           // on the first ledge
  if (y > top - 60 && y < bot + 160) small ? turned(LBL.cost, (ax + W1.sx[1] + V.w) / 2, y + 0.16 * U) : wall(LBL.cost, ax + W1.sx[1] + L.lr + 21, y, adv);
  y = Y(V2BOT - 0.2);                               // on the foot of the second V
  if (!small && y > top - 40 && y < bot + 40 && s < HW[1]) {
    g.globalAlpha = 1 - ss(s, HW[0] + 0.1, HW[1]);
    // (where the foot is narrow: a shorter lead, then none, then tighter letters)
    const x0 = 2 * L.fp + 30, xe = L.a2 + L.arm2 - L.a2 * (V2BOT - 0.2 - V2CAP) / D2 - 16, ll = clamp(xe - x0 - 16 - LBL.rel.length * adv, 0, 40), xl = ll > 8 ? x0 + ll + 16 : x0;
    g.fillStyle = PAPER;
    if (ll > 8) g.fillRect(ax + x0, y - 0.75, ll, 1.5);
    label(LBL.rel, ax + xl, y, -1, PAPER, xe - xl);
    g.globalAlpha = 1;
  }
  if (yR < bot && yR > top - U) {
    const gx = L.gap + 0.02 * V.w + F.bar;
    if (small) { const yl = yR + BARH * U / 2 + 1; label(LBL.lim, ax - L.gap - 20 - F.bar, yl, 1, PAPER); label(LBL.lim, ax + L.gap + 20 + F.bar, yl, -1, PAPER); }
    else {                                          // a label shows once it is whole on the screen
      const yl = yR + 0.17 * BARH * U, a = clamp((ax - gx - LBL.expo.length * adv - 24) / 60);
      if (a > 0) { g.globalAlpha = a; label(LBL.expo, ax - gx, yl, 1, PAPER); label(LBL.loss, ax + gx, yl, -1, PAPER); g.globalAlpha = 1; }
    }
    if (qd > 0) {
      const xl = ax + L.gap + 16, room = V.w - xl - 14, yl = yR + BARH * U + 0.045 * L.H + 1;
      g.globalAlpha = qd;
      if (small && LBL.size2 && LBL.size.length * adv > room - 16) { label(LBL.size2[0], xl, yl, -1, INK, room); label(LBL.size2[1], xl, yl + L.fs * 1.4, -1, INK, room); }
      else label(LBL.size, xl, yl, -1, INK, room);
      g.globalAlpha = 1;
    }
  }
}

/* ---- the journey ---- */
export function world(s, tm, TY) {
  const U = L.U;
  wt = cam(s); y0 = L.vy - wt * U; tw = tip(s, wt); top = L.vy; bot = L.vy + L.H; yT = Math.min(Y(tw), bot + 4);
  const lo = wt - 0.05, hi = wt + L.R + 0.05, x0 = SVX[0];
  let qd = 0;
  g.lineWidth = 1.5; g.lineJoin = 'miter'; g.lineCap = 'butt'; g.strokeStyle = INK;
  F.bar = 1e4; F.lock = s > H3[1] ? 1 : 0;
  F.jaw = (L.hj - L.e) * (1 - Math.pow(clamp((s - SB[0] - 0.04) / (SB[1] - SB[0] - 0.04)), 1.2));      // the jaws close like a press and stop dead
  if (lo < SPLIT + 0.05) v1(s);
  if (hi > VBOT && lo < MCAP) mid(s);
  if (hi > MCAP && lo < RULE + BARH + 0.3) qd = em(s);
  if (hi > V2CAP - 0.05) v2(s);
  if (hi > MVTX && lo < RUNG0) {                 // the braid: out of the vertex, through the gap, down to the second V
    g.strokeStyle = INK; g.beginPath();
    sg(L.ax - x0, Y(MVTX), L.ax - x0, Y(RUNG0)); sg(L.ax + x0, Y(MVTX), L.ax + x0, Y(RUNG0));
    g.stroke();
  }
  redLine(tm);
  words(s, qd, TY);
  F.ym = Y(MARKET);
}

/* ---- last screens: one pull-back. The wordmark is rigid: every point of it runs straight to its place on the last screen
        while it shrinks, so the letters never slide against each other; the journey is the logo, each letter keeping its stretch of red.
        It starts slowly, snaps back, and settles slowly: the letters are never parked half-way, nor for long under the header. ---- */
export function finale(s, tm) {
  const { w } = V, U = L.U, x = clamp((s - PB[0]) / (PB[1] - PB[0])), t = 0.5 + 0.5 * Math.tanh(9 * (x - 0.5)) / Math.tanh(4.5), fin = L.fin;
  wt = cam(s); y0 = L.vy - wt * U; top = L.vy; bot = L.vy + L.H; yT = 1e5; tw = MARKET;
  setP(PW, L.ax, Y(V2CAP), L.a2, L.arm2, D2 * U, (V2BOT - V2CAP) * U);
  mixP(PT, PW, fin, t);
  const s1 = fin.mh / PW.mh, sg0 = PT.mh / PW.mh, f = (1 - sg0) / (1 - s1), yb0 = PW.cap + PW.ht;
  PT.cx = PW.cx * sg0 + (fin.cx - PW.cx * s1) * f;
  const yb = yb0 * sg0 + (fin.cap + fin.ht - yb0 * s1) * f, sx = PT.mh / 34, sy = PT.ht / 96;
  PT.cap = yb - PT.ht;
  const xm = PT.cx - 220 * sx, c1 = PT.cx - 296 * sx, onM = xm + 143 * sx > 0, onV = c1 + 70 * sx > 0;
  g.lineWidth = 1.5; g.fillStyle = INK; fillV(PT);
  if (onM) fillM(xm, sx, PT.cap, sy);
  if (onV) fillV(setP(PA, c1, PT.cap, PT.mh, PT.arm, PT.din, PT.ht));
  if (t < 0.25) rungs(PT, 1 - t / 0.25);
  const ym = F.ym = yb + geo(Y(MARKET) - yb0, L.finY - fin.cap - fin.ht, t), lw = L.rw, da = PT.cap + PT.din, xM = xm + 71.5 * sx;
  feet(PT, ym, 1, 1 - t / 0.25);
  g.fillStyle = INK; g.fillRect(0, ym - 0.75, w, 1.5);
  vline(PT.cx, Math.max(PT.cap, top - 4), da, RED, lw); vline(PT.cx, da, yb, REDL, lw); vline(PT.cx, yb, ym, RED, lw);
  if (onM) { vline(xM, PT.cap, PT.cap + 54 * sy, RED, lw); vline(xM, PT.cap + 54 * sy, PT.cap + 88 * sy, REDL, lw); vline(xM, PT.cap + 88 * sy, yb, RED, lw); }
  if (onV) { const yd = PT.cap + 0.13 * PT.din; vline(c1, yd, da, RED, lw); vline(c1, da, yb, REDL, lw); dot(c1, yd, L.dot * 0.85, RED); }
  dot(PT.cx, ym, L.dot * 0.9 * breath(tm), RED);
}
