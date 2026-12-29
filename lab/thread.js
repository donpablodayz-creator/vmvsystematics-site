/* THREAD — "From a thread to a cable". One tall engraved drawing; the scroll is the camera going down it.
   World units are screens: x to the right from the centre of the screen, y up, the page going down is -y,
   and at zoom 1 the plane z = 0 is exactly one screen high, so the DOM text and the drawing share one geometry.
   The camera is scripted: it travels, holds, closes in and pulls back (script()). Everything is a pure function
   of the scroll position, plus a slow clock for a little life. */
import * as THREE from 'three';
import { boot, clamp, mix, sm, seg, rng } from './core.js';
import { engraved, bake, regeo, tune, zoomTo, inscribe, common, PAPER_GLSL, PAPER, RED } from './thread-ink.js';
import { machine, redPath, SIZE, INLET, DIE, CARDS } from './thread-machine.js';
import { beam, screws, reed, plateW, ZT } from './thread-frame.js';
import { sealBeam, carriage, head, rope, dyn, cage, cageWires, cable, binding, ROPE, DYN, CAGE, HEAD, SEAL_Z } from './thread-gear.js';
import { Seg, Span, lineUniforms } from './thread-lines.js';

const root = document.documentElement, $ = s => document.querySelector(s);
const canvas = document.getElementById('scene');

const FR = {
  title: 'VMV Systematics — Trading pour compte propre',
  meta: 'VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.',
  contact: 'Contact', scroll: 'Faites défiler', legal: 'Mentions légales', cta: 'Nous écrire',
  c_hero: 'Trading pour compte propre',
  h_hero: '<span class="l"><span class="w">Recherche</span> <span class="w">quantitative.</span></span> <span class="l"><span class="w">Exécution</span> <span class="w">systématique<i class="stop">.<b></b></i></span></span>',
  p_hero: 'VMV Systematics est une société de trading pour compte propre. Nous menons notre recherche, construisons nos modèles et n’engageons que notre propre capital.',
  c_people: 'Une question',
  h_people: 'L’humain pose les questions.',
  p_people: 'Ici, chaque modèle part d’une question, venue de personnes qui connaissent les marchés. Cette partie-là, nous ne l’automatisons pas.',
  c_ai: 'Pl. I — Modèles candidats',
  h_ai: 'L’<span class="hl">IA</span> les démultiplie.',
  p_ai: 'Une question devient des centaines de modèles candidats, sur plusieurs marchés et plusieurs échelles de temps. Aucun n’a encore notre confiance.',
  h_time: 'Le temps en efface la plupart.',
  p_time: 'Chaque modèle est jugé sur un historique de marché qu’il n’a jamais vu. Peu\u00a0y\u00a0résistent.',
  h_costs: 'Les coûts en effacent encore.',
  p_costs: 'Chaque survivant paie l’intégralité des coûts de trading avant que quiconque ici n’y croie. Aucune hypothèse ne joue en notre faveur.',
  c_bar: 'Pl. II — Ce qui reste',
  h_bar: 'Nous sommes durs à convaincre.',
  p_bar: 'Nous écartons la plupart de nos propres idées, sans états d’âme. Ce qui reste a eu toutes les occasions d’échouer.',
  h_humans: 'L’IA propose. L’humain en répond.',
  p_humans: 'Aucun modèle n’accède à notre capital sur la seule foi des chiffres. Quelqu’un doit pouvoir expliquer pourquoi il devrait fonctionner, et l’assumer.',
  c_together: 'Pl. III — L’ensemble',
  h_together: '<span class="l">Aucune stratégie ne porte</span> <span class="l">seule la société.</span>',
  p_together: 'Nous réunissons des stratégies justement parce qu’elles se comportent différemment. La société repose sur l’ensemble, pas sur l’une d’elles.',
  c_risk: 'Pl. IV — Limite',
  h_risk: 'Les limites de risque d’abord.',
  p_risk: 'Elles sont fixées avant le premier ordre, et elles tiennent. Durer passe avant tout le reste.',
  c_trade: 'Pl. V — Exécution',
  h_trade: 'Alors seulement, les machines exécutent.',
  p_trade: 'Chaque ordre suit sa règle, toujours de la même façon. Aucun ne part sur une intuition.',
  c_watch: 'Pl. V — En conditions réelles',
  h_watch: 'Et nous veillons.',
  p_watch: 'Le comportement de chaque modèle en conditions réelles est comparé à ce que nous en attendions. Ce qui dérive, nous le réduisons.',
  c_end: 'Trading pour compte propre',
  h_end: '<span class="l">Notre recherche.</span> <span class="l">Nos modèles.</span> <span class="l">Notre capital<i class="stop">.<b></b></i></span>',
  notice: 'VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.',
  illus: 'Les scènes de cette page sont une illustration. Elles ne montrent pas de résultats de trading.',
};
/* the words cut into the steel: the firm's own, in both languages */
const WORDS = {
  en: { time: 'Unseen history', costs: 'Full costs', bar: 'What survives', limit: 'Limit', expo: 'Exposure' },
  fr: { time: 'Historique jamais vu', costs: 'Coûts complets', bar: 'Ce qui reste', limit: 'Limite', expo: 'Exposition' },
};

/* ---------- the score: where each section starts, and the beats (scroll positions, in screens) ---------- */
const SEC = {};
{ let a = 0; for (const el of document.querySelectorAll('main section[data-id]')) { SEC[el.dataset.id] = a; a += (+el.dataset.h || 100) / 100; } }
const B = {
  fall: [0.02, 0.46],                    // the full stop falls from the title into the machine
  macro: [1.0, 1.5], pl1: [2.0, 3.0],    // close on the bushing and the far wall; then PL. I held: the threads leave card by card
  time: [4.2, 5.85], costs: [6.65, 7.95],           // the two loads: the lead screws drive the crossheads down
  barIn: [8.65, 8.95], frame: [9.7, 10.55],         // close on the red thread, then the whole frame
  seal: [11.3, 12.3], die: [13.0, 13.9],            // the carriage crimps the seals; the closing head and the rope
  dyn: [14.7, 15.75], dynHold: 16.0, dynOut: 16.35,      // the needle climbs to the stop while the view closes in
  cage: [16.9, 17.8], cut: 18.2, sect: [18.75, 19.25],   // the armouring head; the view turns down the axis of the cable
  strip: [19.7, 20.25], out: 20.5,                  // close on the stripped end; pulled back by `out`; then down onto the closing line
};
const GAP = { sd: 0.95, dn: 0.88, ng: 1.05, gk: 1.3, ke: 0.7 };      // from one plate to the next, in screens of the drawing
const LA = GAP.gk - CAGE.drop / 1000 - 0.02;                          // length of cable between the armouring head and the cut
B.redOut = B.pl1[0] + 0.92;

/* monotone cubic through (xs, ys): eases into every hold, never overshoots; beyond the last key it runs on at mEnd */
function spline(xs, ys, mEnd) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[n - 1] = mEnd ?? d[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; if (i < n - 2 || mEnd == null) m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b;
    if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let i = 0;
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    if (x < xs[i]) i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const glide = u => u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);     // linear in the middle, soft at both ends

/* ---------- layout: where everything sits in the drawing (world y in screens, downwards), per screen shape ---------- */
const L = { txt: {} };
const e3 = new THREE.Euler(), q3 = new THREE.Quaternion(), p3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), s1000 = new THREE.Vector3(1000, 1000, 1000);
const FOV = 20, DIST = 0.5 / Math.tan(FOV * Math.PI / 360), zt = ZT / 1000;
let V = { w: 1, h: 1, dpr: 1, small: false };
const NARROW = matchMedia('(max-width:800px),(max-aspect-ratio:1/1)');      // the narrow layout, as in thread.css: small screens, and any upright window
const wx = px => (px - V.w / 2) / V.h;                     // screen px -> world x on the plane z = 0 (camera at home)

function base(v) {
  const S = v.small, asp = v.w / v.h;
  L.asp = asp;
  L.pad = parseFloat(getComputedStyle($('.header')).paddingLeft) || 22;
  L.band = S ? 56 : 72;                            // the top margin of the sheet, px: the header sits on it and nothing is drawn or printed in it
  L.min = (L.band + (S ? 40 : 24)) / v.h;          // no text block starts higher than this, however short the window
  L.aim = (S ? 0.64 : 0.8) * v.w;                  // where the axis of the thread should be, px (the title is fitted to it)
  L.top = Math.max(S ? 0.115 : 0.24, L.min);       // where a text block starts on the screen, in screens
  L.hero = S ? Math.max(0.125, 98 / v.h) : Math.max(clamp(0.46 - 0.31 * Math.min(1, asp / 2), 0.13, 0.3), L.min);
  L.inlet = S ? 0.8 : 0.74;                         // the bushing of the machine: in the first frame, under the title
  L.pg = Math.max(0.03, 58 / v.w);                  // from the thread to the text set beside it in the close view, as a share of the width
}

/* the machine: scaled to its share of the screen, turned three-quarters, hung by its bushing on the axis of the thread */
function fitMachine(v) {
  const S = v.small, c = L.m = S ? { phi: 0.8, psi: -0.5, h: 0.4, wmax: 1.4 * L.asp, ix: 330 } : { phi: 0.74, psi: -0.35, h: 0.78, wmax: 0.58 * L.asp, ix: 572 };
  let mt = 0.075;                                                   // where its top sits on the screen when PL. I is held
  if (S) { mt = Math.max(0.5, L.top + blocks.find(b => b.id === 'ai').el.offsetHeight / v.h + 0.03); c.h = Math.min(0.4, 0.975 - mt); }
  INLET.x = c.ix;
  e3.set(c.phi, c.psi, 0, 'XYZ'); q3.setFromEuler(e3);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < 8; i++) {
    p3.set((i & 1 ? 0.5 : -0.5) * SIZE.x, i & 2 ? SIZE.y + INLET.top : 0, (i & 4 ? 0.5 : -0.5) * SIZE.z).applyQuaternion(q3);
    x0 = Math.min(x0, p3.x); x1 = Math.max(x1, p3.x); y0 = Math.min(y0, p3.y); y1 = Math.max(y1, p3.y);
  }
  c.k = Math.min(c.h / (y1 - y0), c.wmax / (x1 - x0));
  p3.set(INLET.x - SIZE.x / 2, SIZE.y + INLET.top, INLET.z + 3 - SIZE.z / 2).applyQuaternion(q3).multiplyScalar(c.k);
  L.mtop = L.inlet - (y1 * c.k - p3.y); L.mbot = L.inlet + (p3.y - y0 * c.k);
  L.v1 = L.mtop - mt;                                               // top of the view when PL. I is held
}

function world(v) {
  const S = v.small, asp = L.asp;
  L.xa = wx(L.xT);                                 // the axis of the thread, world x
  // PL. II: the load frame. Two lead screws; a fixed girder A, two crossheads B and C that the screws drive down
  L.bossX = S ? asp / 2 + 0.04 : asp / 2 - 0.085; L.bossW = S ? 0.034 : 0.07; L.scr = S ? 0.02 : 0.03;
  L.W = 2 * (L.bossX + L.bossW + 0.014);
  L.half = Math.min(L.bossX - L.bossW - 0.03, asp / 2 * (DIST - zt) / DIST + 0.03);
  L.ft = S ? 0.046 : 0.036;
  L.reed = L.mbot + (S ? 0.15 : 0.27);
  L.A = { top: L.reed + (S ? 0.2 : 0.26), h: S ? 0.34 : 0.27 };
  L.gt = Math.max(0.1, (L.band + 9) / v.h);        // from the top of the view to the girder it holds: clear of the top margin in a short window too
  L.vt = L.A.top - L.gt;             // top of the view while the first load comes on
  L.d1 = L.d2 = S ? 0.13 : 0.18;
  L.B = { top: L.vt + (S ? 0.675 : 0.664), h: S ? 0.38 : 0.33 };
  L.vc = L.B.top + L.d1 - L.gt;
  L.C = { top: L.vc + (S ? 0.675 : 0.664) - L.d1, h: S ? 0.42 : 0.33 };
  L.Cbot = L.C.top + L.d1 + L.d2 + L.C.h;
  // PL. III to V, on the axis
  L.ys = L.Cbot + (S ? 1.25 : 0.85);               // the sealing beam
  L.yd = L.ys + GAP.sd;                            // the closing head: where the rope leaves it
  L.gdn = S ? 1.3 : GAP.dn; L.gng = S ? 1.9 : GAP.ng;    // narrow screens: more rope between the plates, so the text has it to itself
  L.yn = L.yd + L.gdn;                             // the dynamometer
  L.yg = L.yn + L.gng;                             // the armouring head
  L.yk = L.yg + GAP.gk;                            // where the cable is cut: the section
  L.yEnd = L.yk + (S ? 1.05 : GAP.ke);             // top of the closing section
  L.sx = [0, 1, 2, 3, 4, 5, 6].map(j => L.xa + (j - 3) * 0.085);     // where the seven strands cross the sealing beam
}

/* the camera script. A key = a view: the world point (X, Y) shown at the fraction (fx, fy) of the screen at zoom z,
   seen from an angle phi above the horizontal (the camera turns about the centre of the view). */
const cam = { cx: 0, cy: 0.5, z: 1, phi: 0, pz: 0 }, N = {};
let track = null;
function script(v) {
  const S = v.small, asp = L.asp, xa = L.xa, K = [], PI2 = Math.PI / 2;
  const view = (s, X, Y, z, fx = 0.5, fy = 0.5, phi = 0) => {
    // looking straight down, the picture is placed on the screen by shifting the lens (pz), not the camera
    const k = { s, z, phi, cx: X - (fx - 0.5) * asp / z, cy: phi > 1.5 ? Y : Y - (fy - 0.5) / z, pz: phi > 1.5 ? fy - 0.5 : 0 };
    K.push(k);
    return k;
  };
  const top = (s, y) => view(s, 0, y + 0.5, 1);
  N.hero = top(0, 0);
  top(0.28, 0.03);                                 // the title holds while its full stop falls; then the machine comes up
  top(0.52, Math.min(0.42, L.v1));
  const zm = S ? 1.7 : 2.1, fm = S ? [0.64, 0.68] : [0.6, 0.66];
  N.macro = view(B.macro[0], xa, L.inlet, zm, fm[0], fm[1]);
  if (!S) view(B.macro[0] + 0.17, xa, L.inlet, zm, fm[0], fm[1]);        // it holds while the headline is read, then drifts along the far wall
  view(B.macro[1], xa - 0.02, L.inlet + (S ? 0.05 : 0.12), zm, fm[0], fm[1]);
  N.pl1 = top(B.pl1[0], L.v1); top(B.pl1[1], L.v1);
  top(B.time[0], L.vt); top(B.time[1], L.vt);
  top(B.costs[0], L.vc); top(B.costs[1], L.vc);
  const zb = S ? 1.5 : 2.6, yb = L.Cbot - L.C.h;                   // close on the red thread where it enters the last crosshead
  if (!S) { view(B.barIn[0], xa, yb, zb, 0.5, 0.36); view(B.barIn[1], xa, yb, zb, 0.5, 0.36); }
  else { top(B.barIn[0] + 0.1, yb - 0.4); top(B.frame[0], yb - 0.4); }       // narrow screens: the last crosshead is held, it carries the text
  // the whole frame at once: A, B, C and the two screws
  const fh = L.Cbot - L.A.top + 0.13, zf = S ? Math.min(0.46, 0.84 / fh) : Math.min(0.88 / fh, 0.5 * asp / (L.W + 0.04));
  const vf = [0, (L.A.top + L.Cbot) / 2 + (S ? 0.03 : 0.04), zf, S ? 0.5 : 0.72, S ? 0.535 : 0.52];
  view(B.frame[0] + (S ? 0.35 : 0), ...vf); view(B.frame[1], ...vf);
  // PL. III: the sealing beam, then the closing head (the view drifts down it, so the rope comes into the frame)
  const zs = S ? 0.62 : Math.min(1.6, 0.68 * asp), vs = [xa, L.ys, zs, S ? 0.66 : 0.74, S ? 0.76 : 0.5];
  N.seal = view(B.seal[0], ...vs); view(B.seal[1], ...vs);
  const zd = S ? 0.75 : Math.max(0.87 * asp, 1.75), yh = L.yd - (HEAD.y0 + HEAD.y1) / 2000;
  N.die = view(B.die[0], xa, yh, zd, 0.74, S ? 0.25 : 0.56);
  view(B.die[1], xa, yh, zd, 0.74, S ? 0.25 : 0.34);
  // PL. IV: the dynamometer with the rope made fast above it; then close on the stop
  const zn = S ? 0.6 : 1.0, vn = [xa, L.yn - (S ? 0 : 0.285), zn, S ? 0.76 : 0.72, S ? 0.74 : 0.5];
  view(B.dyn[0], ...vn); view(B.dyn[0] + 0.28, ...vn);
  const zl = S ? 1.05 : Math.min(3.2, 1.22 * asp), vl = S ? [xa, L.yn, zl, 0.5, 0.6] : [xa - 0.02, L.yn - 0.125, zl, 0.68, 0.5];    // narrow screens: the dial takes the whole screen
  view(B.dyn[1], ...vl); view(B.dynHold, ...vl);
  view(B.dynOut, xa, L.yn + 0.3, S ? zn : 1.05, S ? 0.76 : 0.72, S ? 0.62 : 0.36);
  // PL. V: the armouring head from above (the view drifts down to the cable it makes), the cut, the section down the axis
  // (narrow screens: the head stands under its text, however long the text is in this language)
  const zc = S ? 0.56 : 0.95, yc = L.yg + 0.28, fc = S ? Math.min(0.88, L.top + blocks.find(b => b.id === 'trade').el.offsetHeight / v.h + 0.325) : 0.52;
  view(B.cage[0], xa, yc, zc, 0.72, fc, 0.42);
  view(B.cage[1], xa, yc + (S ? 0.08 : 0.3), zc, 0.72, fc, 0.42);
  view(B.cut, xa, L.yk + 0.05, S ? 0.8 : 1.5, S ? 0.76 : 0.74, S ? 0.72 : 0.5, 0.25);
  const zx = S ? 2.0 : Math.min(6.2, 2.93 * asp), vx = [xa, L.yk + 0.1, zx, S ? 0.5 : 0.7, S ? 0.77 : 0.5, PI2];
  view(B.sect[0], ...vx); view(B.sect[1], ...vx);
  // the stripped end, close, the view going down its steps: armour, bedding, strands, the red heart. The closing line
  // stays just below the frame while the view pulls back; then the view goes down onto it: the last frame
  const zw = S ? 1 : 2.4, fw = S ? 0.8 : 0.76, lo = Math.max(L.heart, L.kick) + 0.008 + 0.5 / zw;
  view(B.strip[0], xa, fin.wy - lo - (S ? 0.1 : 0.28), zw, fw, 0.5);
  view(B.strip[1] + (S ? 0.1 : 0), xa, fin.wy - lo, zw, fw, 0.5);
  top(B.out + (S ? 0.05 : 0), L.yc - 1);
  top(SEC.end, L.yEnd);
  const xs = K.map(k => k.s), ch = f => spline(xs, K.map(f), 0);
  track = { cx: ch(k => k.cx), cy: ch(k => k.cy), lz: ch(k => Math.log(k.z)), phi: ch(k => k.phi), pz: ch(k => k.pz) };
  L.home = { seal: zs, head: zd, dyn: S ? 0.6 : 1.42, cage: zc, cab: zw };
  // text blocks. Most are fixed on the paper where one of these views frames them; `screen` blocks hold their place
  // on the screen during windows of scroll
  const at = (k, fx, fy) => ({ x: k.cx + (fx - 0.5) * asp / k.z, y: k.cy + (fy - 0.5) / k.z, z: k.z }), pf = S ? 0 : L.pad / v.w;     // narrow screens: the blocks carry their own margin
  const col = k => at(k, pf, L.top);
  // PL. I: the first thread of the sheet crosses the paper on a slant under the text. Where a narrow window brings it up
  // to the foot of the column, the column starts higher
  let ya = L.top;
  if (!S) {
    const c = L.m, b = blocks.find(q => q.id === 'ai'), f = z => DIST / (DIST - z), fy = (y, k) => (0.5 - (y + L.v1 + 0.5) * k) * v.h;
    e3.set(c.phi, c.psi, 0, 'XYZ'); q3.setFromEuler(e3);
    p3.set(INLET.x - SIZE.x / 2, SIZE.y + INLET.top, INLET.z + 3 - SIZE.z / 2).applyQuaternion(q3).multiplyScalar(c.k);
    const ox = xa - p3.x, oy = -L.inlet - p3.y, oz = -p3.z;
    p3.set(DIE.x0 - SIZE.x / 2, DIE.y, DIE.z - SIZE.z / 2).applyQuaternion(q3).multiplyScalar(c.k);      // where it leaves the die, then where it meets the bar
    const ka = f(p3.z + oz), ax = v.w / 2 + (p3.x + ox) * ka * v.h, ay = fy(p3.y + oy, ka), bx = v.w / 2 - L.half * f(zt) * v.h, by = fy(-L.reed, f(zt));
    const cx = L.pad + b.p.offsetLeft + b.p.offsetWidth + 16;
    if (cx > bx && ax > bx) ya = clamp((ay + (ax - cx) * (by - ay) / (ax - bx) - b.el.offsetHeight) / v.h, L.min, L.top);
  }
  L.cover = S ? [0.25, 0.79] : null;            // narrow screens: a plate over the sealing beam carries the text (the strands pass behind it)
  Object.assign(L.txt, {
    hero: { ...at(N.hero, pf, L.hero), solid: 1, b: 0.19 },
    people: S ? { ...col(N.macro), b: B.macro[1] + 0.02 } : { ...at(N.macro, fm[0] + L.pg, Math.max(0.15, 152 / v.h)), free: 1 },   // beside the thread, on the bare paper above the far wall
    ai: { ...at(N.pl1, pf, ya), a: B.pl1[0] - 0.16 },
    time: { x: -asp / 2, y: L.A.top + L.ft + 0.012, z: 1, solid: 1 },
    costs: { x: -asp / 2, y: L.B.top + L.ft + 0.012, z: 1, solid: 1, a: B.time[0] + 0.5, pre: 0.25 },
    bar: S ? { x: -asp / 2, y: yb + L.ft + 0.012, z: 1, solid: 1, a: B.costs[1], pre: 0.25 }
      : { screen: 1, x: pf, y: L.top, w: [[B.barIn[1] + 0.25, B.frame[1] + 0.42]], cl: -L.W / 2 - 0.02, cb: L.ys - 0.17 },   // beside the whole frame, for as long as the frame and then the sealing beam leave it room
    humans: { x: N.seal.cx - 0.5 * asp / zs, y: L.ys - (S ? L.cover[1] - 0.012 : 0.104), z: zs, solid: 1, a: S ? B.seal[0] - 0.1 : null },
    together: S ? { screen: 1, x: pf, y: 0.42, w: [[B.die[0] - 0.14, B.die[1] + 0.12]] }
      : { x: N.die.cx - 0.5 * asp / zd, y: yh, z: zd, solid: 1, mid: 1, rot: [L.yd, 0], a: B.die[0] - 0.1 },                      // on the panel of the closing head, which tilts about the point where the rope leaves it
    risk: { screen: 1, x: pf, y: L.top, w: [[B.die[1] + 0.2, S ? B.dyn[0] + 0.34 : B.dynHold + 0.22]], ct: L.yd + 0.03 },              // it comes in under the head and stays while the view closes in on the stop
    // narrow screens: it waits for the dynamometer to pass, leaves the armouring head to itself, and comes back beside the cable
    trade: { screen: 1, x: pf, y: L.top, w: S ? [[B.dynOut + 0.02, B.cage[1] - 0.1, L.yn + 0.66], [B.cage[1] + 0.2, B.sect[1] + 0.05, L.yg + CAGE.drop / 1000 + 0.16]] : [[B.dynOut - 0.02, B.sect[1] + 0.07]] },
    watch: { screen: 1, x: pf, y: L.top, w: [S ? [B.strip[0] - 0.04, B.strip[1] + 0.08] : [B.sect[1] + 0.15, B.out + 0.1]] },                                // it stays while the view pulls back, and leaves as the closing line comes up
    end: { x: wx(L.pad), y: L.yc, z: 1, solid: 1 },      // the closing line: on the paper, under the end of the cable
  });
}
function camAt(s) {
  cam.cx = track.cx(s); cam.cy = track.cy(s); cam.z = Math.exp(track.lz(s)); cam.phi = track.phi(s); cam.pz = track.pz(s);
  return cam;
}

/* ---------- text blocks: fixed elements that move, hold and scale with the paper ---------- */
const blocks = [...document.querySelectorAll('main section[data-id] > .txt, main section[data-id] > .close')].map(el => ({ el, p: el.querySelector('p'), id: el.parentElement.dataset.id, vis: false, far: false, tf: '', op: -1, h: 0, w: 0, t0: 0, fs: 17 }));
const PARK = 'translate3d(0,-200vh,0)';      // a block that is not in the picture waits above the screen (as in thread.css): out of sight, not hidden
function placeText(c, s, W, H) {
  const flat = 1 - sm(c.phi / 0.1), y0 = L.f0, y1 = L.f1, pm = V.small ? 0 : L.pad, r = devicePixelRatio || 1;
  const sx = x => (x - c.cx) * c.z * H + W / 2, sy = y => ((y - c.cy) * c.z + 0.5) * H;      // drawing -> screen, px (level views)
  for (const b of blocks) {
    const t = L.txt[b.id];
    let x, y, k = 1, op;
    if (t.screen) {
      x = t.x * W; y = t.y * H; op = 0;
      // it waits until what stands beside or above it has left it room (a window may name what must first pass above)
      for (const q of t.w) op = Math.max(op, sm((s - q[0]) / 0.14) * (1 - sm((s - q[1]) / 0.14)) * (q[2] == null ? 1 : sm((y - sy(q[2])) / 50)));
      if (t.cl != null) op *= sm((sx(t.cl) - x - b.w) / 70);
      if (t.ct != null) op *= sm((y - sy(t.ct)) / 70);
      if (t.cb != null) op *= sm((sy(t.cb) - y - b.h) / 70);
    } else {
      k = c.z / t.z;
      x = sx(t.x); y = sy(t.y + (t.dy || 0));
      if (t.rot) {                                            // set on a panel that tilts about a line below it: where its middle is seen
        const dl = t.y - t.rot[0], dc = DIST / c.z;
        y = (0.5 + (t.rot[0] + dl * Math.cos(t.rot[1]) - c.cy) * c.z * dc / (dc + dl * Math.sin(t.rot[1]))) * H;
      }
      if (t.mid) y -= b.h * k / 2;
      op = (t.solid ? 1 : sm((k - 0.72) / 0.18) * (1 - sm((k - 1.05) / 0.2))) * flat;
      if (!t.solid && !t.free) x = clamp(x, pm, Math.max(pm, W - pm - b.w * k));        // a column never leaves the screen sideways
      if (t.free) x = Math.min(x, W - b.w * k);              // nor does the block set beside the thread, while the view closes in on it
      if (t.a != null) op *= mix(t.pre || 0, 1, sm((s - t.a) / 0.14));
      if (t.b != null) op *= 1 - sm((s - t.b) / 0.14);
    }
    op *= sm((y + b.t0 * k - y0) / (y1 - y0));                // nothing is printed in the top margin: a block is gone before it gets there
    const vis = op > 0.01 && y < H * 1.02 && y + b.h * k > -0.02 * H && x < W;
    if (vis !== b.vis) { b.vis = vis; b.el.classList.toggle('vis', vis); }
    if (!vis) { if (b.tf !== PARK) { b.tf = PARK; b.el.style.transform = PARK; } continue; }
    const far = !!t.solid && k * b.fs < 15.5;                 // seen from far, a panel keeps its headline only: no body copy under 15.5 px
    if (far !== b.far) { b.far = far; b.el.classList.toggle('far', far); }
    // a block that is not scaled is set on whole device pixels: its letters are as sharp from wherever the view comes
    const tf = Math.abs(k - 1) > 0.0015 ? `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${k.toFixed(4)})`
      : `translate3d(${(Math.round(x * r) / r).toFixed(3)}px,${(Math.round(y * r) / r).toFixed(3)}px,0)`;
    if (tf !== b.tf) { b.tf = tf; b.el.style.transform = tf; }
    if (Math.abs(op - b.op) > 0.004) { b.op = op; b.el.style.opacity = op.toFixed(3); }
  }
}

/* A headline is set as large as the thread allows: its last full stop must land on the axis.
   Returns the centre and radius of that full stop, in px relative to the top left of `box`. */
const mctx = document.createElement('canvas').getContext('2d');
function fitStop(h, box, name, aim, min, max) {
  const stop = h.querySelector('.stop'), bl = stop.querySelector('b');
  let fs = max;
  for (let i = 0; i < 6; i++) {
    root.style.setProperty(name, fs.toFixed(2) + 'px');
    const a = h.getBoundingClientRect().left, b = bl.getBoundingClientRect().left;
    const next = clamp(fs * (aim - a) / Math.max(1, b - a), min, max);
    if (Math.abs(next - fs) < 0.15) break;
    fs = next;
  }
  mctx.font = `400 ${fs.toFixed(2)}px "Bodoni Moda"`;
  const m = mctx.measureText('.'), sr = stop.getBoundingClientRect(), br = bl.getBoundingClientRect(), tr = box.getBoundingClientRect();
  const left = -m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight;
  return { x: sr.left + (left + right) / 2, y: br.top - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - tr.top, r: Math.max(2.5, (right - left) / 2) };
}
/* Text set on a panel. One line of headline with the body beside it if the panel is long enough (the headline may
   give up a quarter of its size and the body some of its measure for that), else one above the other; `wraps`: the
   headline may take two lines, body under it. In every case the headline is set as large as the panel allows. */
function fitBeam(el, wraps) {
  const h = el.querySelector('h2'), p = el.querySelector('p'), cs = getComputedStyle(el);
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), room = el.clientHeight - 16;
  let fs = parseFloat(getComputedStyle(h).fontSize);
  if (!wraps) {
    mctx.font = getComputedStyle(p).fontSize + ' Archivo';
    const ch = mctx.measureText('0').width, gap = parseFloat(cs.columnGap) || 40, w0 = h.offsetWidth;
    if (w0 + gap + ch * 31 <= avail) return;
    const f = (avail - gap - ch * 25) * fs / w0;
    if (f >= fs * 0.74) { h.style.fontSize = f.toFixed(1) + 'px'; return; }
    el.classList.add('stack');
    fs = Math.min(fs, fs * 0.88 * avail / w0);
  }
  for (let i = 0; i < 16; i++) {
    h.style.fontSize = fs.toFixed(1) + 'px';
    if (h.offsetHeight + p.offsetHeight + (parseFloat(getComputedStyle(el).rowGap) || 12) <= room || fs < 22) break;
    fs *= 0.94;
  }
}
/* a headline on two lines with the body beside it (or, `split`, with the body set under the beam) */
function fitSide(el) {
  const h = el.querySelector('h2'), p = el.querySelector('p'), cs = getComputedStyle(el), split = el.classList.contains('split');
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), room = el.clientHeight - 14;
  mctx.font = getComputedStyle(p).fontSize + ' Archivo';
  const need = split ? 0 : (parseFloat(cs.columnGap) || 40) + mctx.measureText('0').width * 27;
  let fs = parseFloat(getComputedStyle(h).fontSize);
  for (let i = 0; i < 28; i++) {
    h.style.fontSize = fs.toFixed(1) + 'px';
    if ((h.offsetHeight <= room && h.offsetWidth + need <= avail && (split || p.offsetHeight <= room)) || fs < 24) break;
    fs *= 0.96;
  }
}
const dot = { x: 0, wy: 0, r: 6 }, fin = { x: 0, wy: 0, r: 6 };
function fitTitle(v) {
  const S = v.small, t = blocks[0].el, h1 = t.querySelector('h1');
  t.style.transform = `translate3d(${S ? 0 : L.pad}px,0,0)`; blocks[0].tf = '';
  const d = fitStop(h1, t, '--fs', L.aim, S ? 30 : 44, S ? Math.min(v.h * 0.072, v.w * 0.15) : Math.min(v.h * 0.185, v.w * 0.09));
  dot.x = d.x; dot.r = d.r; dot.wy = L.hero + d.y / v.h;
  L.xT = d.x;                                                         // the axis of the thread, px
  root.style.setProperty('--col', Math.max(150, d.x - 40) + 'px');
}
function fitClose(v) {
  const S = v.small, b = blocks[blocks.length - 1], h2 = b.el.querySelector('h2'), foot = b.el.parentElement.querySelector('footer'), min = S ? 28 : 36;
  b.el.style.transform = `translate3d(${L.pad}px,0,0)`; b.tf = '';
  b.el.classList.remove('tight');
  // the block must stand clear above the legal lines: in a short window the line is set smaller, then without its caption
  let f, room, max = S ? v.w * 0.13 : Math.min(v.h * 0.13, v.w * 0.06);
  for (let i = 0; i < 8; i++) {
    h2.style.marginLeft = '';
    f = fitStop(h2, b.el, '--fe', L.xT, min, max);
    if (!S && Math.abs(L.xT - f.x) > 0.5 && L.xT - f.x < 40) { h2.style.marginLeft = (L.xT - f.x).toFixed(1) + 'px'; f = { ...f, x: L.xT }; }   // the stop exactly under the cable
    room = (foot.offsetTop - 16 - b.el.offsetHeight) / v.h;
    const fs = parseFloat(root.style.getPropertyValue('--fe'));
    if (room >= L.min) break;
    if (fs > min + 0.5) max = Math.max(min, fs * 0.88);
    else if (!b.el.classList.contains('tight')) b.el.classList.add('tight');
    else break;
  }
  L.yc = L.yEnd + clamp(room, L.min, S ? 0.33 : 0.44);                // where the closing block starts in the last frame
  L.heart = (S ? 200 : 130) / 1000;                                   // the red heart of the cable ends this far above the last full stop
  fin.x = f.x; fin.r = f.r; L.kick = f.y / v.h; fin.wy = L.yc + L.kick;
}

/* ---------- the scene ---------- */
let renderer = null, scene, camera, key = '', mkey = '572', warm = 0, shq = 1;
let relay = false, later = null, due = 0, wc = 0;     // the text must be laid out again; geometry waiting for the window to settle; frames before the blocks are layers again
const o = { all: [] };

function build() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(PAPER, 1);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.06, 24);
  // the paper: one quad behind everything, with a grain that never moves
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: common, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `precision highp float;${PAPER_GLSL}void main(){gl_FragColor=vec4(paper(),1.);}`,
  }));
  paper.frustumCulled = false; paper.renderOrder = -10;
  // the top margin of the sheet: the same paper laid over the drawing, so the header never sits on ink (uBand: height of the
  // drawing buffer, height of the margin, width of its soft lower edge, in device px)
  o.band = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...common, uBand: { value: new THREE.Vector3(1, 0, 1) } }, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: 'uniform vec3 uBand;void main(){gl_Position=vec4(position.x,mix(1.-2.*(uBand.y+uBand.z)/uBand.x,1.,position.y*.5+.5),0.,1.);}',
    fragmentShader: `precision highp float;${PAPER_GLSL}uniform vec3 uBand;void main(){gl_FragColor=vec4(paper(),1.-smoothstep(uBand.y,uBand.y+uBand.z,uBand.x-gl_FragCoord.y));}`,
  }));
  o.band.frustumCulled = false; o.band.renderOrder = 50;
  shq = innerWidth <= 800 || NARROW.matches ? 0.5 : 1;               // narrow screens: shadow maps of half the size
  const E = (name, geo, opt) => {
    const g = engraved(geo, opt), d = g.userData;
    d.sh0 = d.shadow; d.shadow *= shq;
    g.scale.setScalar(0.001); o[name] = g; o.all.push(g); bake(renderer, g);
    return g;
  };
  const front = [-0.3, 0.6, 0.74], side = [-0.5, 0.3, 0.8], empty = () => new THREE.BufferGeometry();
  E('machine', machine(), { shadow: 2048 });
  for (const n of ['A', 'B', 'C']) E(n, empty(), { shadow: 2048, light: front, bias: 7 });
  E('reed', empty(), { light: front });
  E('scr', empty(), { light: side });
  E('seal', empty(), { shadow: 2048, light: front, bias: 7 });
  E('car', carriage(), { shadow: 1024, light: front, bias: 5 });
  E('head', empty(), { shadow: 2048, light: [-0.4, 0.62, 0.68], bias: 6 });
  E('rope1', empty(), { light: side });
  E('rope2', empty(), { light: side });
  E('dyn', dyn(), { shadow: 2048, light: [-0.42, 0.52, 0.74], bias: 6 });
  E('cage', cage(), { shadow: 2048, light: [-0.4, 0.75, 0.52], bias: 7 });
  E('cabA', cable({ y0: 0, y1: -1000 * LA, lead: 1 }), { light: [-0.45, 0.62, 0.64] });
  E('cabB', empty(), { light: [-0.45, 0.62, 0.64] });
  E('bind', binding(), { light: [-0.45, 0.62, 0.64] });
  o.seal.userData.u.uShK.value = 1;
  o.seal.add(o.car); o.car.scale.setScalar(1);
  o.fan = new Seg(260); o.fan2 = new Seg(260); o.path = new Seg(32); o.fix = new Seg(4); o.str = new Seg(40); o.inm = new Seg(8); o.wire = new Seg(60);
  for (const [a, b] of cageWires()) o.wire.add(a, b, { both: 1 });
  o.wire.done();
  o.span = [new Span(1000), new Span(360)];
  o.stop = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: RED }));
  o.stop.renderOrder = 6;
  scene.add(paper, ...o.all.filter(g => g !== o.car), o.fan.mesh, o.fan2.mesh, o.path.mesh, o.fix.mesh, o.str.mesh, o.inm.mesh, o.wire.mesh, o.span[0].mesh, o.span[1].mesh, o.stop, o.band);
  root.classList.add('gl');
  // a context that is lost comes back empty: the shadows are baked and the words cut again, and every object is drawn once.
  // Meanwhile the title keeps its own full stop
  canvas.addEventListener('webglcontextlost', () => root.classList.remove('gl'));
  canvas.addEventListener('webglcontextrestored', () => {
    for (const g of o.all) { g.userData.rt = null; bake(renderer, g); }      // the old maps went with the old context
    inscribe(WORDS[root.lang === 'fr' ? 'fr' : 'en']);
    warm = 0;
    root.classList.add('gl');
  });
}

/* which threads part where: 0 under the first load, 1 under the second, 2 late, 3 never. Decided once per layout.
   Seven come through: the red one and three on each side of it. */
const T = { x: [], kind: [], n: 0, red: 0, keep: [] };
function assign(n, xr, half) {
  const r = rng(11), dx = 2 * half / n, red = clamp(Math.round((xr + half) / dx), 9, n - 10);
  const late = V.small ? 3 : 6, second = Math.round(n * 0.2);
  T.n = n; T.red = red; T.x.length = T.kind.length = 0;
  for (let i = 0; i < n; i++) { T.x.push(xr + (i - red) * dx); T.kind.push(0); }
  T.kind[red] = 3;
  for (let j = 1; j <= 3; j++) {            // spread on each side of the red one
    T.kind[Math.round(red * (1 - (j - 0.1 - 0.5 * r()) / 3.2))] = 3;
    T.kind[Math.round(red + (n - 1 - red) * (j - 0.1 - 0.5 * r()) / 3.2)] = 3;
  }
  T.kind[red] = 3;
  const free = i => T.kind[i] === 0 && Math.abs(i - red) > 2;
  const pick = (count, kind) => {           // spread evenly across the screen, never two side by side
    for (let j = 0; j < count; j++) {
      let i = Math.floor((j + 0.2 + 0.6 * r()) / count * n), tries = 0;
      while (!(free(i) && T.kind[Math.max(0, i - 1)] !== kind && T.kind[Math.min(n - 1, i + 1)] !== kind) && tries++ < n) i = (i + 1) % n;
      T.kind[i] = kind;
    }
  };
  pick(late, 2); pick(second, 1);
  T.keep = []; for (let i = 0; i < n; i++) if (T.kind[i] === 3) T.keep.push(i);
}

const MOUTH = [[-1, 0], [-0.5, -0.87], [-0.5, 0.87], [0, 0], [0.5, 0.87], [0.5, -0.87], [1, 0]];   // how the seven enter the die: six round one
function threads() {
  const n = T.n, r = rng(29), m = o.machine, S = V.small, hx = SIZE.x / 2, hz = SIZE.z / 2;
  // the sheet: from the die of the machine to the separator bar, then plumb to the first girder
  m.updateMatrixWorld();
  const sx = x => { p3.set(x - hx, DIE.y, DIE.z - hz).applyMatrix4(m.matrixWorld); return p3.x * DIST / (DIST - p3.z); };
  const a0 = sx(DIE.x0), a1 = sx(DIE.x1), fr = T.red / (n - 1), xr = mix(DIE.x0, DIE.x1, clamp((L.xa - a0) / (a1 - a0), fr * 0.86, 1 - (1 - fr) * 0.86));   // the red one leaves plumb when the die allows it
  const yR = -L.reed, yA = -(L.A.top + 0.004), one = (i, x, red) => {
    const g = Math.min(CARDS - 1, Math.floor((x - DIE.x0) / (DIE.x1 - DIE.x0) * CARDS)), st = red ? B.redOut : B.pl1[0] + 0.07 + g * 0.1 + 0.05 * r();
    o.fan.add([x - hx, DIE.y, DIE.z - hz], [T.x[i], yR, zt], { red, start: st, dur: 0.24 });
    o.fan2.add([T.x[i], yR, zt], [T.x[i], yA, zt], { red, start: st + 0.24, dur: 0.14 });
  };
  o.fan.clear(); o.fan2.clear();
  for (let i = 0; i < n; i++) if (i !== T.red) one(i, i < T.red ? mix(DIE.x0, xr, i / T.red) : mix(xr, DIE.x1, (i - T.red) / (n - 1 - T.red)), 0);
  one(T.red, xr, 1);
  o.fan.done(); o.fan2.done();
  // the way of the red thread inside the machine: to the first card while the view is close, then one card after another
  const [pts, first] = redPath(xr), ps = o.path, len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const t0 = B.fall[1], t1 = B.pl1[0] + 0.02, lc = first + CARDS, when = i => i <= first ? mix(t0, t1, len[i] / len[first]) : i <= lc ? t1 + (i - first) * 0.1 : mix(t1 + CARDS * 0.1, B.redOut, (len[i] - len[lc]) / (len[pts.length - 1] - len[lc]));
  ps.clear();
  for (let i = 1; i < pts.length; i++) ps.add(pts[i - 1], pts[i], { red: 1, both: 1, start: when(i - 1), dur: when(i) - when(i - 1) });
  ps.done();
  // the two spans of the load frame: loads come in bursts
  const [s1, s2] = o.span, burst = () => [0.14, 0.3, 0.45, 0.6, 0.76, 0.92][Math.floor(r() * 6)] + (r() - 0.5) * 0.04;
  s1.clear(); s2.clear();
  for (let i = 0; i < n; i++) if (i !== T.red) {
    const k = T.kind[i], lie = (S ? 0.04 : 0.07) + (S ? 0.06 : 0.13) * r(), side = r() < 0.5 ? -1 : 1;
    s1.add(T.x[i], k === 0 ? burst() : 9, 0.07 + 0.17 * r(), r(), 0, lie, side);
    if (k > 0) s2.add(T.x[i], k === 1 ? burst() : k === 2 ? 1.06 + 0.3 * r() : 9, 0.07 + 0.17 * r(), r(), 0, lie, side);
  }
  s1.add(T.x[T.red], 9, 0.1, 0.5, 1); s2.add(T.x[T.red], 9, 0.1, 0.5, 1);
  s1.done(); s2.done();
  s1.u.uS0.value = L.B.top - (L.A.top + L.A.h + 0.044); s2.u.uS0.value = L.C.top - (L.B.top + L.B.h + 0.044);
  s1.u.uK.value = s2.u.uK.value = S ? 0.6 : 1;
  for (const s of o.span) { s.u.uLie.value.set(0, zt, 0.054); s.u.uSlack.value = S ? 0.0025 : 0.004; }
  s1.u.uLie.value.x = L.B.h / 2; s2.u.uLie.value.x = L.C.h / 2;
  // the title thread; then the seven that came through: to the sealing beam, across it, and down the bell mouth of the
  // closing head (those ends are given in the space of the head, which tilts). They thicken as the view closes in;
  // the red one is always the stoutest
  const xa = L.xa, f = o.fix, st = o.str, sz = SEAL_Z / 1000, ws = 0.0056, ya = L.cover ? L.cover[1] : 0.15;
  const wd = j => (T.keep[j] === T.red ? 1.35 : 1) * ws;
  f.clear(); f.add([xa, -dot.wy, 0], [xa, -L.inlet, 0], { red: 1, sway: 1 }); f.done();
  st.clear();
  T.keep.forEach((i, j) => {
    const red = i === T.red, x = L.sx[j];
    st.add([T.x[i], -(L.Cbot + 0.044), zt], [x, -(L.ys - ya), sz], { red, wa: 0, wb: wd(j), ph: j * 0.01 });
    st.add([x, -(L.ys - ya), sz], [x, -(L.ys + 0.15), sz], { red, wa: wd(j), ph: j * 0.01 + 1 });
  });
  st.add([xa, -(fin.wy - L.heart), 0], [wx(fin.x), -fin.wy, 0], { red: 1, start: SEC.end - 0.3, dur: 0.24 });    // it drops from the heart of the cable onto the last full stop
  st.done();
  o.inm.clear();
  for (const j of [1, 5, 0, 3, 6, 2, 4]) {                      // the far ones first
    const q = MOUTH[j], red = T.keep[j] === T.red;
    o.inm.add([q[0] * ROPE.R, HEAD.throat, q[1] * ROPE.R], [L.sx[j], -(L.ys + 0.15), sz], { red, wa: (red ? 0.62 * ROPE.core : ROPE.r) / 1000, wb: wd(j), ph: j * 0.01 + 1.3 });
  }
  o.inm.done();
}

function placeMachine(psi) {
  const m = o.machine, c = L.m;
  e3.set(c.phi, psi, 0, 'XYZ'); m.quaternion.setFromEuler(e3);
  p3.set(INLET.x - SIZE.x / 2, SIZE.y + INLET.top, INLET.z + 3 - SIZE.z / 2).applyQuaternion(m.quaternion).multiplyScalar(c.k);
  m.position.set(L.xa - p3.x, -L.inlet - p3.y, -p3.z);
}

function resize(v) {
  const S = v.small = v.w <= 800 || NARROW.matches, now = relay || !key;
  V = v; relay = false;
  base(v);
  const el = id => blocks.find(q => q.id === id).el, tg = el('together');
  el('bar').classList.toggle('beam', S);
  tg.classList.toggle('beam', !S); tg.classList.toggle('side', !S); tg.classList.toggle('split', !S && L.asp < 2.05);
  // the blocks leave their layers until the next frames, so that each is drawn afresh at its new size
  for (const b of blocks) b.el.style.willChange = 'auto';
  wc = 2;
  for (const b of blocks) { b.tf = ''; b.op = -1; if (!b.el.classList.contains('beam')) { b.el.style.height = ''; b.el.style.removeProperty('--bl'); b.el.style.removeProperty('--br'); } }
  el('people').style.width = S ? '' : Math.min(0.33 * v.w, 860, v.w * (0.4 - L.pg) - 30).toFixed(0) + 'px';       // it stands clear of the thread on any screen
  fitTitle(v);
  fitMachine(v);
  world(v);
  fitClose(v);
  script(v);
  // the panels the beam headlines are set on (world units, beam centred on x = 0), and the plates that carry the words
  const p0 = S ? -L.asp / 2 + 0.012 : -L.bossX + L.bossW + 0.026, pe = S ? L.asp / 2 - 0.012 : L.bossX - L.bossW - 0.03;
  const ph = S ? 0 : clamp(28 + (0.29 * L.W * 1000 - 28) / (0.56 * 16), 70, 134), plate = n => (S ? null : { x1: pe * 1000, h: ph, name: n });
  const p1 = n => (S ? pe : pe - plateW(n, ph) / 1000 - 0.05), band = (id, x0, x1, hgt, z) => {
    const b = blocks.find(q => q.id === id), t = L.txt[id];
    b.el.style.setProperty('--bl', Math.max(L.pad, (x0 - t.x) * z * v.h + 30).toFixed(1) + 'px');
    b.el.style.setProperty('--br', (v.w - (x1 - t.x) * z * v.h + 14).toFixed(1) + 'px');
    b.el.style.height = (hgt * z * v.h).toFixed(1) + 'px';
  };
  const plain = (id, hgt, z) => { const b = el(id); b.style.removeProperty('--bl'); b.style.removeProperty('--br'); b.style.height = (hgt * z * v.h).toFixed(1) + 'px'; };
  const hp = [L.sx[0] - 0.27 - 0.9, L.sx[0] - 0.27];                        // the bare panel of the sealing beam
  // the beam of the closing head: long enough for any view that shows it; its bare panel, left of the housing
  const zh = S ? 0.5 : 0.7 * L.home.head, hb = [-(0.74 * L.asp / zh + 0.08) * 1000, (0.26 * L.asp / zh + 0.08) * 1000];
  const hd = [L.xa + hb[0] / 1000 + 0.05, L.xa - HEAD.hx / 1000 - 0.085], hh = (HEAD.y1 - HEAD.y0 - 2 * (HEAD.ft + HEAD.inset)) / 1000;
  if (S) { plain('time', L.A.h - 2 * L.ft - 0.024, 1); plain('costs', L.B.h - 2 * L.ft - 0.024, 1); plain('bar', L.C.h - 2 * L.ft - 0.024, 1); plain('humans', L.cover[1] - L.cover[0] - 0.024, L.home.seal); }
  else {
    band('time', p0, p1('time'), L.A.h - 2 * L.ft - 0.024, 1); band('costs', p0, p1('costs'), L.B.h - 2 * L.ft - 0.024, 1);
    band('humans', hp[0], hp[1], 0.208, L.home.seal); band('together', hd[0], hd[1], hh, L.home.head);
    tg.style.setProperty('--drop', ((HEAD.ft + HEAD.inset + 34) * L.home.head * v.h / 1000 + 26).toFixed(0) + 'px');      // clear of the lower flange, seen from above
  }
  for (const b of blocks) { const h = b.el.querySelector('h2'); if (h) h.style.fontSize = ''; b.el.classList.remove('stack'); }
  for (const id of S ? ['time', 'costs', 'bar', 'humans'] : ['time', 'costs', 'humans']) fitBeam(el(id), S || id === 'humans');
  if (!S) fitSide(tg);
  for (const b of blocks) {
    b.h = b.el.offsetHeight; b.w = b.el.offsetWidth; b.t0 = b.h;
    for (const c of b.el.children) if (c.offsetHeight) b.t0 = Math.min(b.t0, c.offsetTop);       // where its first line starts
    b.fs = b.p ? parseFloat(getComputedStyle(b.p).fontSize) : 17;
  }
  // the top margin: a block fades out over the last 50 px under it, or over less where a short window leaves less room
  const t0 = id => blocks.find(q => q.id === id).t0;
  const rest = Math.min(L.hero * v.h + t0('hero'), L.top * v.h, (L.gt + L.ft + 0.012) * v.h + Math.min(t0('time'), t0('costs')), (L.yc - L.yEnd) * v.h);
  L.f1 = S ? L.band + 34 : clamp(rest, L.band + 18, L.band + 68); L.f0 = S ? L.band + 18 : Math.max(L.band + 2, L.f1 - 50);
  if (!renderer) return;
  renderer.setPixelRatio(v.dpr);
  renderer.setSize(v.w, v.h, false);
  camera.aspect = v.w / v.h;
  camera.updateProjectionMatrix();
  const rw = v.w * v.dpr, rh = v.h * v.dpr, c = L.m, m = o.machine, px = 0.001 * v.h * v.dpr;
  lineUniforms.uRes.value.set(rw, rh);
  lineUniforms.uW.value = (S ? 1.5 : 1.6) * v.dpr; lineUniforms.uWr.value = (S ? 2.6 : 3.2) * v.dpr;
  lineUniforms.uEw.value = 1.25 * v.dpr; lineUniforms.uPitch.value = 5.6 * v.dpr;
  common.uCap.value = 14 * v.dpr;
  o.band.material.uniforms.uBand.value.set(rh, L.band * v.dpr, 12 * v.dpr);
  if (mkey !== String(c.ix)) { mkey = String(c.ix); regeo(renderer, m, machine(c.ix)); }
  m.scale.setScalar(c.k);
  placeMachine(c.psi);
  // as many threads as the die of the machine can pass without crowding
  m.updateMatrixWorld();
  const dp = x => { p3.set(x - SIZE.x / 2, DIE.y, DIE.z - SIZE.z / 2).applyMatrix4(m.matrixWorld); const f = DIST / (DIST - p3.z); return [p3.x * f, p3.y * f]; };
  const d0 = dp(DIE.x0), d1 = dp(DIE.x1);
  L.n = clamp(Math.floor(Math.hypot(d1[0] - d0[0], d1[1] - d0[1]) * v.h / 4.7), 30, S ? 64 : 230);
  // threads and beams depend on the screen shape only: rebuilt when it changes
  const xr = L.xa * (DIST - zt) / DIST;
  const sq = S ? 0.5 : 1;
  if (sq !== shq) { shq = sq; for (const g of o.all) { g.userData.shadow = g.userData.sh0 * sq; bake(renderer, g); } }
  const k2 = [L.n, S, L.asp.toFixed(3), Math.round(L.xT), Math.round(fin.wy * 1000), Math.round(fin.x)].join();
  const geo = () => {
    assign(L.n, xr, L.half);
    const xs = T.x.map(x => x * 1000), W = L.W * 1000, all = T.kind.map(() => true), ft = L.ft * 1000;
    const boss = { x: L.bossX * 1000, w: L.bossW * 1000, r: L.scr * 1000 }, pan = n => [p0 * 1000, p1(n) * 1000];
    const fl = n => (S ? { x0: -4 * (ft - 6), x1: 4 * (ft - 6), name: n + 'S' } : null), stiff = n => (S ? [] : [p1(n) * 1000 + 24]);
    regeo(renderer, o.A, beam({ W, h: L.A.h * 1000, ft, xs, into: all, out: all, boss, panel: pan('time'), plate: plate('time'), flange: fl('time'), stiff: stiff('time') }));
    regeo(renderer, o.B, beam({ W, h: L.B.h * 1000, ft, xs, into: all, out: T.kind.map(k => k > 0), boss, panel: pan('costs'), plate: plate('costs'), flange: fl('costs'), stiff: stiff('costs') }));
    regeo(renderer, o.C, beam({ W, h: L.C.h * 1000, ft, xs, into: T.kind.map(k => k > 0), out: T.kind.map(k => k === 3), boss, panel: S ? pan('bar') : null, plate: plate('bar'), flange: fl('bar'), stiff: stiff('bar') }));
    regeo(renderer, o.reed, reed({ W, xs: xs.slice(1).map((x, i) => (x + xs[i]) / 2) }));
    regeo(renderer, o.scr, screws({ x: boss.x, top: 240, bot: -(L.Cbot - L.A.top + 0.32) * 1000, r: boss.r }));
    const vw = L.asp / L.home.seal, vb = L.asp / (S ? 0.5 : 0.95);     // what the screen shows of the sealing beam when it is held, and at most
    regeo(renderer, o.seal, sealBeam({ x0: S ? -1200 : -(0.74 * vb + 0.1) * 1000, x1: S ? 1200 : (0.26 * vb + 0.1) * 1000, xs: L.sx.map(x => (x - L.xa) * 1000),
      panel: S ? null : [(hp[0] - L.xa) * 1000, (hp[1] - L.xa) * 1000],
      cover: S ? [-(0.66 * vw + 0.03) * 1000, (0.34 * vw + 0.03) * 1000, L.cover[0] * 1000, L.cover[1] * 1000] : null }));
    regeo(renderer, o.head, head({ x0: hb[0], x1: hb[1], panel: S ? null : [(hd[0] - L.xa) * 1000, (hd[1] - L.xa) * 1000] }));
    regeo(renderer, o.rope1, rope({ y0: 0, y1: -1000 * (L.gdn - 0.53), part: S ? { i: 1, a: -655, b: -713 } : { i: 1, a: -150, b: -208 } }));
    regeo(renderer, o.rope2, rope({ y0: 0, y1: -1000 * (L.gng + CAGE.drop / 1000 - 0.51) }));
    const e = -(fin.wy - (L.yk + 0.1)) * 1000, sp = S ? [520, 430, 320, 200] : [440, 345, 250, 130];
    regeo(renderer, o.cabB, cable({ y0: 0, y1: e + sp[0], cut: 1, strip: sp.map(q => e + q) }));
  };
  // at once on the first layout and when the text changed; while a window is being dragged, when it has settled
  if (k2 !== key || later) {
    key = k2; later = null;
    if (now) geo(); else { later = geo; due = performance.now() + 150; }
  }
  // where things are, once and for all (the beams of the frame and the closing head are placed every frame)
  const xa = L.xa;
  o.scr.position.set(0, -L.A.top, 0);
  o.seal.position.set(xa, -L.ys, 0);
  o.head.position.set(xa, -L.yd, 0);
  o.rope1.position.set(xa, -(L.yd - 0.04), 0);
  o.dyn.position.set(xa, -L.yn, 0);
  o.rope2.position.set(xa, -(L.yn + 0.57), 0);
  o.cage.position.set(xa, -L.yg, 0); o.cage.updateMatrixWorld();
  o.cabA.position.set(xa, -(L.yg + CAGE.drop / 1000 + 0.02), 0);
  o.cabB.position.set(xa, -(L.yk + 0.1), 0);
  o.bind.position.set(xa, 0, 0);
  // vertical extent of each object (world y, downwards), to leave out what is far from the view
  o.machine.userData.yr = [L.mtop - 0.1, L.mbot + 0.1]; o.reed.userData.yr = [L.reed - 0.1, L.reed + 0.1];
  o.A.userData.yr = [L.A.top - 0.15, L.A.top + L.A.h + 0.15]; o.B.userData.yr = [L.B.top - 0.15, L.B.top + L.B.h + L.d1 + 0.15]; o.C.userData.yr = [L.C.top - 0.15, L.Cbot + 0.15];
  o.scr.userData.yr = [L.A.top - 0.3, L.Cbot + 0.4]; o.seal.userData.yr = o.car.userData.yr = [L.ys - 0.3, L.ys + 0.3]; o.head.userData.yr = [L.yd - 0.5, L.yd + 0.1];
  o.rope1.userData.yr = [L.yd - 0.05, L.yn - 0.5]; o.dyn.userData.yr = [L.yn - 0.7, L.yn + 0.7]; o.rope2.userData.yr = [L.yn + 0.5, L.yg + 0.9];
  o.cage.userData.yr = [L.yg - 0.25, L.yg + 1.0]; o.cabA.userData.yr = o.bind.userData.yr = [L.yg + 0.75, L.yk + 0.1]; o.cabB.userData.yr = [L.yk, fin.wy];
  const H = L.home;
  for (const [n, z] of [['seal', H.seal], ['car', H.seal], ['head', H.head], ['rope1', H.head], ['dyn', H.dyn], ['rope2', H.dyn], ['cage', H.cage], ['cabA', H.cage], ['bind', H.cage], ['cabB', H.cab]]) o[n].userData.home = z;
  for (const g of o.all) tune(g, g === m ? c.k * v.h * v.dpr : px, rw, rh, v.dpr, g === m && S ? 0.8 : 1);
  threads();
  o.stop.scale.setScalar(dot.r / v.h);
  warm = 0;
}

/* a beam is seen from below when it is high on the screen and from above when it is low: the eye is at mid-height */
const pitch = (y, c) => clamp(0.52 * ((y - c.cy) * c.z), -0.21, 0.21);
function placeBeam(g, top, h, c) { g.position.set(0, -(top + h / 2), 0); g.rotation.x = pitch(top + h / 2, c); g.updateMatrixWorld(); }
function anchor(g, y, out) { p3.set(0, y, ZT).applyMatrix4(g.matrixWorld); out.set(0, p3.y, p3.z); }

function frame(st) {
  if (wc && !--wc) for (const b of blocks) b.el.style.willChange = '';
  if (relay && V.w > 1) resize(V);                   // the language or the fonts changed the text (core calls resize when the window changes)
  if (later && performance.now() >= due) { const geo = later; later = null; geo(); placeMachine(L.m.psi); threads(); warm = 0; }
  const s = st.s, H = st.h, c = camAt(s), S = V.small;
  // PL. II: the loads. The screws turn, the crossheads go down, the threads part in bursts
  const u1 = seg(s, B.time[0] + 0.1, B.time[1] - 0.1), u2 = seg(s, B.costs[0] + 0.1, B.costs[1] - 0.1), u3 = seg(s, B.barIn[1] - 0.05, B.frame[1] - 0.12);
  const d1 = L.d1 * glide(u1), d2 = L.d2 * glide(u2);
  L.txt.costs.dy = d1;
  // the closing head is seen from a little above, more so when it is low on the screen: the strands are seen going down its mouth
  const hc = (HEAD.y0 + HEAD.y1) / 2000, ph = S ? 0.3 : clamp(0.24 + 0.5 * (L.yd - hc - c.cy) * c.z, 0.1, 0.4);
  if (!S) L.txt.together.rot[1] = ph;
  placeText(c, s, st.w, H);
  if (!renderer) return;
  const d = DIST / c.z, cs = Math.cos(c.phi), sn = Math.sin(c.phi);
  camera.position.set(c.cx, -c.cy + d * sn, d * cs);
  camera.rotation.set(-c.phi, 0, 0);
  camera.projectionMatrix.elements[9] = 2 * c.pz;
  lineUniforms.uPx.value = c.z * H * st.dpr; lineUniforms.uZm.value = c.z;
  const lo = c.cy - 0.5 / c.z - 0.25, hi = c.cy + 0.5 / c.z + 0.25, wide = c.phi > 0.05 || warm < 3;
  for (const g of o.all) { const yr = g.userData.yr; g.visible = wide ? !yr || (yr[1] > lo - 1.2 && yr[0] < hi + 1.2) || warm < 3 : !yr || (yr[1] > lo && yr[0] < hi); if (g.visible) zoomTo(g, c.z); }
  warm++;
  // while the view turns down the axis of the cable, the length above the cut is drawn back and what lies beyond is left out
  const turn = sm((c.phi - 0.45) / 0.7);
  o.cabA.position.y = -(L.yg + CAGE.drop / 1000 + 0.02) + 0.62 * turn;
  if (c.phi > 1.0) o.cage.visible = o.rope2.visible = o.dyn.visible = false;
  if (c.phi > 1.2) o.cabA.visible = o.bind.visible = false;
  o.wire.mesh.visible = o.cage.visible;

  // the full stop falls from the title and draws the thread; it ends in the bushing of the machine
  const yh = mix(dot.wy, L.inlet, sm(seg(s, B.fall[0], B.fall[1])));
  const sway = 0.0026 * Math.sin(st.t * 0.9) * (1 - sm((yh - L.inlet + 0.25) / 0.25));        // it hangs like a plumb line until the machine takes it
  o.fix.u.uFront.value = -yh; o.fix.u.uSway.value = sway;
  o.stop.position.set(L.xa + sway * (yh - dot.wy) / Math.max(1e-4, L.inlet - dot.wy), -yh, 0);
  o.stop.visible = yh < L.inlet - 0.002;
  // PL. I: the machine turns a little as it goes by, its fans turn with the scroll, the red thread runs inside,
  // and the threads are drawn out of the die card by card
  placeMachine(L.m.psi + 0.07 * (seg(s, 0.3, 3.6) - 0.5));
  o.machine.updateMatrixWorld();
  o.machine.userData.u.uSpin.value.x = s * 3.4;
  o.fan.u.uM.value.copy(o.machine.matrixWorld); o.path.u.uM.value.copy(o.machine.matrixWorld);
  o.fan.u.uProg.value = o.fan2.u.uProg.value = o.path.u.uProg.value = o.str.u.uProg.value = s;
  o.fan.u.uThin.value = o.fan2.u.uThin.value = sm((0.82 - c.z) / 0.3);

  placeBeam(o.reed, L.reed, 0, c);
  placeBeam(o.A, L.A.top, L.A.h, c); placeBeam(o.B, L.B.top + d1, L.B.h, c); placeBeam(o.C, L.C.top + d1 + d2, L.C.h, c);
  o.scr.userData.u.uSpin.value.x = -(d1 + d2) / (L.scr * 0.16);
  const [s1, s2] = o.span;
  anchor(o.A, -L.A.h * 500 - 44, s1.u.uTop.value); anchor(o.B, L.B.h * 500 + 2, s1.u.uBot.value);
  anchor(o.B, -L.B.h * 500 - 44, s2.u.uTop.value); anchor(o.C, L.C.h * 500 + 2, s2.u.uBot.value);
  s1.u.uMB.value.copy(o.B.matrixWorld).scale(s1000); s2.u.uMB.value.copy(o.C.matrixWorld).scale(s1000);
  s1.u.uLoad.value = u1; s2.u.uLoad.value = u2 + 0.42 * u3;
  s1.u.uT.value = s2.u.uT.value = st.t;

  // PL. III: the carriage rolls along the beam and crimps the seals one after another; the head tilts, its collar and the rope turn
  const xc = mix(L.sx[0] - 0.15, L.sx[6] + 0.17, glide(seg(s, B.seal[0], B.seal[1]))) - L.xa;
  o.seal.rotation.x = pitch(L.ys, c);
  o.car.position.set(xc * 1000, 0, 0);
  o.seal.userData.u.uGate.value.x = xc * 1000; o.seal.userData.u.uSpin.value.y = xc * 1000 / 1.6;
  o.car.userData.u.uSpin.value.x = -xc * 1000 / 40;
  o.head.rotation.x = ph; o.head.updateMatrixWorld();
  o.inm.u.uM.value.copy(o.head.matrixWorld);
  const lay = (s - B.die[0]) * 1.9;
  o.head.userData.u.uSpin.value.x = o.rope1.userData.u.uSpin.value.x = o.rope2.userData.u.uSpin.value.x = lay;
  // PL. IV: the needle climbs with the scroll and meets the stop. It goes no further. The ring gives a little under the load
  const un = glide(seg(s, B.dyn[0] - 0.05, B.dyn[1] - 0.08));
  o.dyn.userData.u.uSpin.value.x = mix(DYN.a0, DYN.aL, un);
  o.dyn.scale.set(0.001 * (1 - 0.011 * un), 0.001 * (1 + 0.011 * un), 0.001);
  // PL. V: the cage turns, a good third of a turn while it is held, and the armour it lays comes down the cable
  const ct = (s - B.cage[0]) * 2.4;
  o.cage.userData.u.uSpin.value.x = ct;
  o.wire.u.uM.value.copy(o.cage.matrixWorld).multiply(m4.makeRotationY(ct));
  const yf = mix(-110, -1000 * LA - 40, seg(s, B.cage[0], B.cut + 0.3));          // how far down the armour has come, in the space of the cable
  o.cabA.userData.u.uCut.value = yf;
  o.bind.position.y = o.cabA.position.y + Math.max(yf + 20, -1000 * LA + 36) / 1000;
  o.cabA.userData.u.uSpin.value.x = o.cabB.userData.u.uSpin.value.x = (s - B.cut) * 0.8;
  renderer.render(scene, camera);
}

function onLang(lang) { inscribe(WORDS[lang] || WORDS.en); relay = true; }

try { build(); } catch (e) { renderer = null; }
// the contact link of the closing line can be reached with the keyboard from anywhere: the page then goes to its last frame
{ const b = blocks[blocks.length - 1]; b.el.addEventListener('focusin', () => { if (!b.vis) scrollTo(0, root.scrollHeight); }); }

boot({
  canvas, autosize: false, fr: FR, resize, frame, onLang,
  fonts() { inscribe(WORDS[root.lang === 'fr' ? 'fr' : 'en']); relay = true; },
  ready: document.fonts && document.fonts.load ? Promise.all([document.fonts.load('400 80px "Bodoni Moda"'), document.fonts.load('500 14px "IBM Plex Mono"'), document.fonts.load('600 80px Archivo')]).catch(() => 0) : null,
});
