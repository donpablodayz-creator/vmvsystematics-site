/* APPROACH — "On instruments". A night instrument approach seen from straight above.
   Everything drawn is a pure function of the scroll position (st.s) plus a slow clock (st.t).
   Layout of this file: copy (FR) -> timeline (curves) -> camera -> the world laid out for this screen (fan, weather,
   flights) -> DOM (text beats, tapes, captions) -> WebGL (setup, passes) -> vector work -> frame. */
import { boot, clamp, mix, ss, rng } from './core.js';
import { QUAD_VS, NOISE_FS, CLOUD_FS, LIGHT_VS, LIGHT_FS, COMP_FS, LINE_VS, LINE_FS } from './approach-shaders.js';
import { AC, aircraftCanvas, shadowAtlas, designatorCanvas, lightData, stripCanvas } from './approach-art.js';

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const canvas = $('#scene');

/* ------------------------------------------------------------------ copy (English lives in the HTML) */
const FR = {
  title: 'VMV Systematics — Trading pour compte propre',
  meta: 'VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.',
  contact: 'Contact', scroll: 'Faites défiler', legal: 'Mentions légales', cta: 'Nous écrire',
  h_hero: 'Recherche quantitative. Exécution systématique.',
  p_hero: 'VMV Systematics est une société de trading pour compte propre. Nous menons notre recherche, construisons nos modèles et n’engageons que notre propre capital.',
  h_people: 'L’humain pose les questions.',
  p_people: 'Ici, chaque modèle part d’une question, venue de personnes qui connaissent les marchés. Cette partie-là, nous ne l’automatisons pas.',
  h_ai: 'L’IA les démultiplie.',
  p_ai: 'Une question devient des centaines de modèles candidats, sur plusieurs marchés et plusieurs échelles de temps. Aucun n’a encore notre confiance.',
  h_time: 'Le temps en efface la plupart.',
  p_time: 'Chaque modèle est jugé sur un historique de marché qu’il n’a jamais vu. Peu\u00a0y\u00a0résistent.',
  h_costs: 'Les coûts en effacent encore.',
  p_costs: 'Chaque survivant paie l’intégralité des coûts de trading avant que quiconque ici n’y croie. Aucune hypothèse ne joue en notre faveur.',
  h_bar: 'Nous sommes durs à convaincre.',
  p_bar: 'Nous écartons la plupart de nos propres idées, sans états d’âme. Ce qui reste a eu toutes les occasions d’échouer.',
  h_humans: 'L’IA propose. L’humain en répond.',
  p_humans: 'Aucun modèle n’accède à notre capital sur la seule foi des chiffres. Quelqu’un doit pouvoir expliquer pourquoi il devrait fonctionner, et l’assumer.',
  h_together: 'Aucune stratégie ne porte seule la société.',
  p_together: 'Nous réunissons des stratégies justement parce qu’elles se comportent différemment. La société repose sur l’ensemble, pas sur l’une d’elles.',
  h_risk: 'Les limites de risque d’abord.',
  p_risk: 'Elles sont fixées avant le premier ordre, et elles tiennent. Durer passe avant tout le reste.',
  h_trade: 'Alors seulement, les machines exécutent.',
  p_trade: 'Chaque ordre suit sa règle, toujours de la même façon.',
  l_trade: 'Aucun ordre ne part sur une intuition.',
  h_watch: 'Et nous veillons.',
  p_watch: 'Le comportement de chaque modèle en conditions réelles est comparé à ce que nous en attendions. Ce qui dérive, nous le réduisons.',
  h_end: '<span>Notre recherche.</span> <span>Nos modèles.</span> <span>Notre capital.</span>',
  notice: 'VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.',
  illus: 'Les scènes de cette page sont une illustration. Elles ne montrent pas de résultats de trading.',
  // words inside the picture
  t_limit: 'Limite', t_exposure: 'Limite d’exposition', t_loss: 'Limite de perte', t_position: 'Taille de position', t_stop: 'Arrêt',
  t_annun: 'Exécution systématique', n_uh: 'Historique jamais vu', n_fc: 'Coûts complets',
  w_hero: 'Recherche', w_people: 'La question', w_ai: 'Candidats', w_time: 'Historique jamais vu', w_costs: 'Coûts complets',
  w_bar: 'Sélection', w_humans: 'Autorisation', w_together: 'Stratégies', w_risk: 'Limites', w_trade: 'Exécution', w_watch: 'Suivi',
};

/* ------------------------------------------------------------------ timeline */
// section starts and heights in screens (same arithmetic as core.js; needed before boot() returns)
const SEC = {};
let TOTAL = 0;
for (const el of $$('main section[data-id]')) { const h = (+el.dataset.h || 100) / 100; SEC[el.dataset.id] = { a: TOTAL, h }; TOTAL += h; }
const A = (id, f = 0) => SEC[id].a + SEC[id].h * f;

// monotone cubic through control points [scroll, value]; flat outside the first and last point
function curve(pts) {
  const n = pts.length, X = pts.map(p => p[0]), Y = pts.map(p => p[1]), D = [], M = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) D[i] = (Y[i + 1] - Y[i]) / (X[i + 1] - X[i]);
  for (let i = 1; i < n - 1; i++) M[i] = D[i - 1] * D[i] <= 0 ? 0 : 2 * D[i - 1] * D[i] / (D[i - 1] + D[i]);
  return x => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * M[i] + (3 * t2 - 2 * t3) * Y[i + 1] + (t3 - t2) * h * M[i + 1];
  };
}

const PEOPLE = A('people'), AI = A('ai'), TIME = A('time'), COSTS = A('costs'), BAR = A('bar'), HUM = A('humans'), TOG = A('together'),
  RISK = A('risk'), T0 = A('trade'), TW = A('watch'), TE = A('end');
const STOP = 156;                    // where the aircraft stands still, metres past the threshold (between the aiming blocks)
const SDEC = T0 + 1.1;               // the decision line on the right tape: where the lights must be in sight
const LG = Math.log;
const K = {
  /* the descent: cloud units per screen height, seen from the aircraft's own distance. It starts with the first scroll */
  span: curve([[0.06, 3.0], [1.4, 2.05], [AI, 2.0], [RISK, 1.9], [T0 - 0.25, 1.7], [T0 + 0.5, 0.6]]),
  /* the camera cuts between the set pieces (log scale): high over the fan, close on the storm, high again over the
     front, close on the release, wide on the five flights, close on the tapes */
  q: curve([[AI + 0.1, 0], [AI + 0.7, LG(0.56)], [TIME - 0.22, LG(0.56)], [TIME + 0.12, LG(1.0)], [COSTS - 0.16, LG(1.0)], [COSTS + 0.2, LG(0.40)],
    [HUM - 0.55, LG(0.40)], [HUM - 0.1, LG(1.12)], [HUM + 1.5, LG(1.12)], [TOG + 0.15, LG(0.60)], [RISK - 0.2, LG(0.60)], [RISK + 0.3, LG(1.16)],
    [T0 - 0.15, LG(1.16)], [T0 + 0.5, 0]]),
  qS: curve([[AI + 0.1, 0], [AI + 0.7, LG(0.62)], [COSTS - 0.16, LG(0.62)], [COSTS + 0.2, LG(0.46)], [HUM - 0.55, LG(0.46)], [HUM - 0.1, 0],
    [HUM + 1.5, 0], [TOG + 0.15, LG(0.56)], [RISK - 0.2, LG(0.56)], [RISK + 0.3, 0]]),
  ay: curve([[AI + 0.1, 0.36], [AI + 0.7, 0.27], [TIME - 0.22, 0.27], [TIME + 0.12, 0.33], [TIME + 1.3, 0.21], [COSTS - 0.16, 0.21], [COSTS + 0.2, 0.20],
    [HUM - 0.55, 0.20], [HUM - 0.1, 0.33], [HUM + 1.5, 0.33], [TOG + 0.15, 0.36], [RISK - 0.2, 0.36], [RISK + 0.3, 0.42], [T0 - 0.15, 0.42], [T0 + 0.5, 0.36]]),
  up: curve([[AI + 0.1, 0], [AI + 0.7, 1], [RISK - 0.2, 1], [RISK + 0.3, 0]]),                 // phones: the aircraft moves up under the type
  /* how fast the deck travels under the aircraft, in screens per screen of scroll: travel, then held beats */
  rate: curve([[AI + 0.05, 0.9], [AI + 0.3, 0], [BAR + 0.3, 0], [BAR + 0.55, 2.3], [HUM - 0.5, 2.3], [HUM - 0.15, 0.3], [HUM + 0.5, 0.1],
    [HUM + 1.35, 0.1], [HUM + 1.7, 0.8], [RISK - 0.1, 0.8], [RISK + 0.45, 0.12], [T0 - 0.35, 0.12], [T0, 0.9]]),
  /* the aircraft's shadow on the deck: distance (screen heights), softness (3 = softest), density */
  shD: curve([[0.06, 0.46], [1.4, 0.30], [RISK, 0.26], [T0 - 0.2, 0.15], [T0 + 0.4, 0]]),
  shK: curve([[0.06, 2.85], [1.4, 2.65], [RISK, 2.5], [T0 - 0.2, 2.1], [T0 + 0.4, 1.2]]),
  shA: curve([[0.06, 1.0], [1.4, 0.85], [RISK, 0.75], [T0, 0.7]]),
  /* the approach */
  fogIn: curve([[T0 - 0.22, 0], [T0 + 0.3, 1]]),                                           // the deck becomes the white-out
  veil: curve([[T0 + 0.62, 1], [T0 + 0.92, 0.84], [T0 + 1.3, 0.55], [T0 + 1.7, 0.25], [T0 + 2.0, 0]]),     // ... which thins to a veil over the lights
  gY: curve([[T0 + 0.6, -480], [T0 + 1.4, -160], [T0 + 2.0, -40], [T0 + 2.25, 40], [T0 + 2.5, 105], [T0 + 2.9, STOP]]),   // metres past the threshold
  gF: curve([[T0 + 0.6, LG(0.36)], [T0 + 1.3, LG(0.44)], [T0 + 2.0, LG(0.72)], [T0 + 2.5, 0]]),                           // ground scale / aircraft scale (log)
  zoom: curve([[T0 + 1.7, 0], [T0 + 2.85, 1]]),                                            // close on the paint
  /* the watch: straight up again, back through the cloud (the lamps glow through it all the way), above a deck with one rift */
  pull: curve([[TW + 0.2, 0], [TW + 1.3, LG(0.085)]]),
  ayE: curve([[TW + 0.2, 0], [TW + 1.3, 1]]),
  veilE: curve([[TW + 0.42, 0], [TW + 0.74, 1]]),
  fogE: curve([[TW + 0.78, 1], [TW + 1.08, 0]]),
  span3: curve([[TW + 0.76, 2.3], [TE + 1, 3.3]]),
  dim: curve([[TE - 0.7, 1], [TE - 0.05, 0.92]]),
  /* instruments */
  spd: curve([[RISK + 0.85, 0.10], [RISK + 1.6, 0.875], [T0 + 0.3, 0.875], [T0 + 1.3, 0.5], [T0 + 2.9, 0.06]]),   // left tape: 1 would be the limit
  lock: curve([[RISK + 0.42, 0], [RISK + 0.84, 1]]),                                       // the limit bugs slide to their place and lock
  /* the release strip */
  stripY: curve([[HUM - 0.62, 1.3], [HUM + 0.15, 0.725], [HUM + 1.45, 0.705], [TOG + 0.3, -0.32]]),
  stripS: curve([[HUM + 1.45, 1], [TOG + 0.3, 0.46]]),
  sign: curve([[HUM + 0.42, 0], [HUM + 1.15, 1]]),
  stamp: curve([[HUM + 1.08, 0], [HUM + 1.48, 1]]),
};
// how far the deck has travelled under the aircraft (cloud units); rebuilt for each screen because phones zoom differently
const TRAVEL = new Float32Array(1025);
const travel = s => { const x = clamp(s / TOTAL) * 1024, i = Math.min(1023, x | 0); return mix(TRAVEL[i], TRAVEL[i + 1], x - i); };

/* ------------------------------------------------------------------ camera */
let V = { w: 1, h: 1, dpr: 1, small: false };
const dom = { limOn: false, show: -1, tL: 1e9, tR: 1e9, hi: 1e9, lo: 1e9, ptr: 1e9, min: 0, maj: 0, an: -1, anLit: false, anX: 1e9, anY: 1e9,
  maxBottom: 0, narrowRight: 0, fanRight: 0, fanBottom: 0, togRight: 0, riskRight: 0, capw: 0, endRight: 0, endTop: 0, endBottom: 0, closeTop: 0, tw0: 40, ax: 0, g: -1, stopY: 1e9, stopO: -1, capO: -1, tx: 1e9, lang: '', smallStrip: null, b0: 1e9, b1: 1e9, bo: -1, bandO: -1, capL: -1, st: null,
  dp: 1, hdrB: 86, hdrL: 0, hdrR: 1e5, w1: 112, xl: 0, xr: 0 };
// where the aircraft sits, how large it is and how the deck lies under it at scroll position s (reused objects)
const C = { ax: 0, ay: 0, ppm: 1, q: 1, span: 3, ppc: 1, deck: 0, plate: 0, plateEdge: 0, plateBottom: 1e5, tapes: 0 }, C2 = { ...C };
function cam(s, o) {
  const h = V.h, small = V.small;
  const q = Math.exp((small ? K.qS : K.q)(s)), z = K.zoom(s), e = K.ayE(s);
  const ppm0 = (small ? 0.20 : 0.26) * h / AC.len;
  let ppm1 = (small ? 0.27 : 0.46) * h / AC.len;
  if (!small) ppm1 = Math.max(ppm0 * 0.9, Math.min(ppm1, (dom.ax - dom.narrowRight - 28) / 22.5));
  o.ax = dom.ax; o.q = q;
  o.ppm = mix(ppm0 * q, ppm1, z) * Math.exp(K.pull(s));
  if (small) {
    const ay0 = Math.max(h * 0.62, Math.min(h * 0.70, dom.maxBottom + h * 0.05 + AC.len * 0.5 * ppm0));
    o.ay = mix(ay0, Math.max(h * 0.44, dom.maxBottom + h * 0.03 + AC.len * 0.5 * o.ppm), K.up(s));
    o.ay = mix(o.ay, h * 0.60, e);
  } else o.ay = h * mix(mix(K.ay(s), 0.41, z), 0.60, e);
  o.span = K.span(s) / q * (small ? 1.5 : 1);         // phones look at the same deck from a little higher
  o.ppc = h / o.span;                                 // CSS pixels per cloud unit
  o.deck = travel(s) * (small ? 1.5 : 1);
  return o;
}

/* ------------------------------------------------------------------ the world, laid out for this screen */
const OFFX = 7.3;                     // where the aircraft flies over the deck (cloud units)
const Wd = {
  edges: [], rootDeck: 0, yb0: 0, yb1: 0, tw: [], laneX: [0, 0, 0, 0, 0], oth: [],
  noteUH: [0, 0], noteFC: [0, 0], stripHW: 0, stripHH: 0, stripX: 0, frontD: 2, fy: 9, fOn: false,
};
const invSS = y => 0.5 - Math.sin(Math.asin(1 - 2 * clamp(y)) / 3);        // inverse of the smoothstep on 0..1
function hermite(out, x0, y0, tx0, ty0, x1, y1, tx1, ty1, n) {             // appends n points (not the first) of a cubic to out
  for (let i = 1; i <= n; i++) {
    const t = i / n, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
    out.push(a * x0 + b * tx0 + c * x1 + d * tx1, a * y0 + b * ty0 + c * y1 + d * ty1);
  }
}
function edge(pts, lvl, wd) {
  const n = pts.length / 2, p = new Float32Array(pts), cum = new Float32Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
  return { p, cum, n, len: cum[n - 1], lvl, wd, die: 1e9, cut: 1e9, leaf: false, band: false, own: false, surv: -1, kids: [], par: null, keep: false, tw: null, anc: null, mid: 0, dm: 0, Rk: 1, g0: 0, dd: 0 };
}

function world() {
  const w = V.w, h = V.h, small = V.small, wide = w / h > 2.1;
  /* travel */
  for (let i = 0, acc = 0; i <= 1024; i++) {
    TRAVEL[i] = acc;
    const sm = (i + 0.5) * TOTAL / 1024;
    acc += K.rate(sm) * K.span(sm) / Math.exp((small ? K.qS : K.q)(sm)) * TOTAL / 1024;
  }
  /* the fan of candidate tracks, fixed on the deck. Designed in the frame of sRef, stored in cloud units from its root */
  const rnd = rng(5), sRef = TIME - 0.3, c = cam(sRef, C2), ppc = c.ppc;
  const nx = c.ax, ny = c.ay + AC.len * 0.5 * c.ppm + h * 0.012;
  Wd.rootDeck = c.deck + (ny - c.ay) / ppc;
  const yB = h * 0.985 - ny;                                      // the candidates are spread evenly along the bottom edge
  let xl = -(nx - w * 0.012), xr = w * 0.988 - nx;
  if (!small) {                                                   // the leftmost track passes under the type, not through it
    const tx = dom.fanRight + 36 - nx, ty = dom.fanBottom + 36 - ny;
    if (ty > 0 && tx < 0) xl = Math.max(xl, tx * yB / ty);
  }
  const N = small ? 36 : wide ? 160 : 130;
  const tx = [];
  let own = 0;
  const a0 = Math.atan2(xl, yB), a1 = Math.atan2(xr, yB);         // evenly spread in angle: the same spacing all round
  for (let i = 0; i < N; i++) { tx.push(Math.tan(a0 + (i + 0.5 + 0.5 * (rnd() - 0.5)) / N * (a1 - a0)) * yB); if (Math.abs(tx[i]) < Math.abs(tx[own])) own = i; }
  tx[own] = 0;
  const cu = v => v / ppc;
  const rad = small ? [0.04, 0.09, 0.145] : [0.085, 0.20, 0.33];   // the three forks, in screen heights from the root
  const wd = small ? [2.0, 1.8, 1.6, 1.5] : [Math.max(2.4, h * 0.0026), Math.max(2.1, h * 0.0022), Math.max(1.8, h * 0.0018), Math.max(1.5, h * 0.00145)];
  const chunks = (a, b, k) => {                                    // split the leaves a..b-1 into k uneven runs
    const cuts = [a]; let acc = 0; const ws = [];
    for (let i = 0; i < k; i++) { ws.push(0.6 + rnd()); acc += ws[i]; }
    let run = 0;
    for (let i = 0; i < k - 1; i++) { run += ws[i]; cuts.push(Math.max(cuts[i] + 1, Math.min(b - (k - 1 - i), Math.round(a + (b - a) * run / acc)))); }
    cuts.push(b);
    return cuts;
  };
  const meanDir = (a, b, r) => {                                   // a point at distance r on the ray to the middle of a run
    let m = 0; for (let i = a; i < b; i++) m += tx[i]; m /= b - a;
    const l = Math.hypot(m, yB);
    return [m / l * r, yB / l * r, m / l, yB / l];
  };
  const edges = [], leaves = new Array(N);
  const link = (parent, e) => { edges.push(e); e.par = parent; if (parent) parent.kids.push(e); return e; };
  const grow = (parent, from, a, b, lvl) => {                      // from = [x, y, dirx, diry] at the parent's end
    if (lvl === 3) {
      for (let i = a; i < b; i++) {
        const l = Math.hypot(tx[i], yB), dx = tx[i] / l, dy = yB / l;
        const r0 = Math.hypot(from[0], from[1]), r1 = r0 * 1.42, x1 = dx * r1, y1 = dy * r1, d = r1 - r0;
        const pts = [from[0], from[1]];
        hermite(pts, from[0], from[1], from[2] * d, from[3] * d, x1, y1, dx * d, dy * d, 5);
        const far = cu(yB) * 2.3 / dy;
        pts.push(dx * far, dy * far);
        const e = link(parent, edge(pts, 3, wd[3]));
        e.leaf = true; e.dx = dx; e.dy = dy; e.r1 = r1; e.own = i === own; e.tx = tx[i];
        leaves[i] = e;
      }
      return;
    }
    const k = Math.min(b - a, lvl === 0 ? (small ? 4 : 6) : lvl === 1 ? 3 + (rnd() < 0.5 ? 1 : 0) : Math.max(1, Math.round((b - a) / (2.4 + rnd() * 1.4))));
    const cs = chunks(a, b, k);
    for (let j = 0; j < k; j++) {
      const r = cu(h * rad[lvl]) * (0.86 + 0.28 * rnd()), to = meanDir(cs[j], cs[j + 1], r);
      const d = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.9;
      const pts = [from[0], from[1]];
      hermite(pts, from[0], from[1], from[2] * d, from[3] * d, to[0], to[1], to[2] * d, to[3] * d, 6);
      grow(link(parent, edge(pts, lvl, wd[lvl])), to, cs[j], cs[j + 1], lvl + 1);
    }
  };
  grow(null, [0, 0, 0, 1], 0, N, 0);

  /* the weather. Storm towers that rise through the deck inside the fan: centre and radius (cloud units from the
     root), height, when each one rises. The camera pushes in on the first */
  const TW_ = small
    ? [[-0.74, 1.00, 0.44, 1.30, 0.10, 1.00], [0.72, 1.55, 0.40, 1.15, 0.25, 1.10], [-0.70, 2.25, 0.38, 1.00, 0.45, 1.25], [0.75, 2.75, 0.36, 1.00, 0.55, 1.35]]
    : [[-1.45, 1.22, 0.80, 1.50, 0.08, 1.30], [1.60, 1.75, 0.55, 1.20, 0.20, 1.20], [-3.40, 1.55, 0.62, 1.25, 0.15, 1.10],
      [-1.05, 2.95, 0.48, 1.10, 0.50, 1.40], [1.05, 3.05, 0.45, 1.10, 0.55, 1.45], [-5.30, 2.45, 0.60, 1.15, 0.30, 1.25]];
  Wd.tw = TW_.map((t, i) => ({ x: t[0], y: t[1], r: t[2], H: t[3], a: TIME + t[4], b: TIME + t[5], g: 0, ph: i * 2.4 + 0.7 }));
  // a track that meets a tower ends at its wall, and everything it carried goes with it. The wall grows: the end follows it
  for (let a = leaves[own]; a; a = a.par) a.keep = true;
  const gone = (k, by) => { k.anc = by; k.die = by.die; for (const c2 of k.kids) gone(c2, by); };
  for (const e of edges) {
    if (e.keep || e.anc) continue;
    const p = e.p, cumv = e.cum;
    let best = 1e9;
    for (const T of Wd.tw) {
      const Rk = T.r * 1.05;
      let ent = -1, dm = 1e9, dat = 0;
      for (let i = 1; i < e.n; i++) {
        const ax_ = p[2 * i - 2], ay_ = p[2 * i - 1], bx = p[2 * i] - ax_, by = p[2 * i + 1] - ay_, fx = ax_ - T.x, fy = ay_ - T.y;
        const qa = bx * bx + by * by, qb = 2 * (fx * bx + fy * by), qc = fx * fx + fy * fy - Rk * Rk, disc = qb * qb - 4 * qa * qc;
        if (qa < 1e-12) continue;
        const tm = clamp(-qb / (2 * qa)), dd = Math.hypot(fx + bx * tm, fy + by * tm);
        if (dd < dm) { dm = dd; dat = cumv[i - 1] + tm * (cumv[i] - cumv[i - 1]); }
        if (ent < 0 && disc >= 0) {
          const t0 = (-qb - Math.sqrt(disc)) / (2 * qa), t1 = (-qb + Math.sqrt(disc)) / (2 * qa);
          if (t1 >= 0 && t0 <= 1) ent = cumv[i - 1] + Math.max(0, t0) * (cumv[i] - cumv[i - 1]);
        }
      }
      if (ent >= 0 && ent < best) {
        best = ent;
        e.tw = T; e.cut = ent; e.mid = Math.max(ent, dat); e.dm = dm; e.Rk = Rk; e.g0 = clamp(2 * dm / Rk - 1, 0.04, 0.97);
        e.die = T.a + (T.b - T.a) * invSS(e.g0);
      }
    }
    if (e.tw) for (const c2 of e.kids) gone(c2, e);
  }
  /* then the front: one wall of cloud across the whole frame, which comes up from the bottom edge. What is left of
     the fan ends at it, each track a little further in, except five */
  Wd.yb0 = small ? 2.0 : 2.3; Wd.yb1 = Wd.yb0 + 1.3; Wd.frontD = small ? 1.7 : 2.1;
  const alive = leaves.filter(e => !e.tw && !e.anc && !e.own), left = alive.filter(e => e.tx < 0), right = alive.filter(e => e.tx > 0);
  const pick = (a, f) => a[Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * f)))];
  const surv = [pick(left, 0.18), pick(left, 0.78), leaves[own], pick(right, 0.3), pick(right, 0.82)];
  const lanes = small ? [0.12, 0.31, 0.5, 0.69, 0.88] : wide ? [0.12, 0.42, 0, 0.79, 0.885] : [0.10, 0.44, 0, 0.82, 0.91];
  const cT = cam(TOG + 1.0, C2), ppcT = cT.ppc, ayT = cT.ay;
  surv.forEach((e, k) => {
    Wd.laneX[k] = k === 2 ? 0 : (lanes[k] * w - cT.ax) / ppcT;
    if (!e || k === 2 || e.surv >= 0) return;
    e.surv = k;
    // its ray as far as the front, then over to its own lane, then straight on
    const pts = Array.from(e.p.subarray(0, (e.n - 1) * 2)), x0 = e.dx / e.dy * Wd.yb0, lx = Wd.laneX[k], y1 = Wd.yb1 + (small ? 1.0 : 1.4), d = (y1 - Wd.yb0) * 0.9;
    pts.push(x0, Wd.yb0);
    hermite(pts, x0, Wd.yb0, e.dx / e.dy * d, d, lx, y1, 0, d, 10);
    pts.push(lx, y1 + 160);
    const ne = edge(pts, 3, wd[2]);
    e.p = ne.p; e.cum = ne.cum; e.n = ne.n; e.len = ne.len; e.wd = ne.wd;
  });
  // the others end at the wall as it comes (tree() follows it), and are given up one after the other
  for (const e of alive) {
    if (e.surv >= 0) continue;
    e.band = true; e.dd = rnd();
    e.die = COSTS + 0.2 + 0.72 * e.dd;
  }
  // a branch is finished when everything it carries is
  const fin = e => { if (e.leaf) return (e.own || e.surv >= 0) ? 1e9 : e.die; let m = 0; for (const k of e.kids) m = Math.max(m, fin(k)); if (!e.tw && !e.anc) e.die = m; return m; };
  for (const e of edges) if (e.lvl === 0) fin(e);
  Wd.edges = edges.filter(e => !e.own);
  Wd.noteUH[0] = Wd.tw[0].x - Wd.tw[0].r * (small ? 0.2 : 0.42); Wd.noteUH[1] = Wd.tw[0].y - Wd.tw[0].r * 0.20;
  Wd.noteFC[0] = small ? -0.9 : 1.9; Wd.noteFC[1] = Wd.yb0 + 0.45;

  /* the other four flights, each on the lane of a survivor: where it sits ahead of us (cloud units), its size, when it comes in */
  const OY = small ? [0.80, 0.62, 0, 0.90, 0.56] : [0.80, 0.60, 0, 0.74, 0.50];
  const OS = [0.72, 0.88, 1, 0.84, 0.93], OE = [1.55, 1.45, 0, 1.62, 1.5], OV = [-0.10, 0.08, 0, -0.06, 0.12], bk = small ? 1 : 3;
  Wd.oth = [0, 1, 3, 4].map(k => ({ k, x: Wd.laneX[k], y: (OY[k] * h - ayT) / ppcT, sc: OS[k], e0: HUM + OE[k], e1: HUM + OE[k] + 0.85, v: OV[k],
    ph: 0.37 * k + 0.2, back: k === bk, R: (h * (small ? 0.036 : 0.09)) / ppcT, sx: 0, sy: 0, hd: 0, gain: 1, px: 0, on: false }));

  /* the release strip */
  Wd.stripHW = small ? w * 0.46 : Math.min(w * (wide ? 0.25 : 0.30), h * 0.62);
  Wd.stripX = small ? w * 0.5 : dom.ax + w * (wide ? 0.0 : -0.02);
}

/* ------------------------------------------------------------------ DOM: text beats, tapes, captions */
const beats = $$('.beat').map(el => {
  const id = el.closest('section').dataset.id, z = SEC[id], d = el.dataset;
  return {
    el, id, narrow: el.classList.contains('narrow'), o: -1, ty: 1e9, right: 0, bottom: 0, tr: 0,
    s0: z.a === 0 && d.from === undefined ? -9 : z.a + (d.from !== undefined ? +d.from : -0.26), late: d.late !== undefined ? z.a + +d.late : 0,
    s1: z.a + (d.to !== undefined ? +d.to : z.h - 0.60),
  };
});
const tapesEl = $('.tapes'), tapeL = $('.tape-l'), tapeR = $('.tape-r'), annun = $('#annun'), noteUH = $('#n-uh'), noteFC = $('#n-fc');
const hdrEl = $('.header'), logoEl = $('.wordmark img'), linksEl = $('.header-actions');
// On stage (not on phones) the two instruments are a second pair of elements at their full size. They are laid out
// and painted when the page starts and wait in place, almost transparent: nothing is painted when they come on
const stageBox = document.createElement('div'), stageL = tapeL.cloneNode(true), stageR = tapeR.cloneNode(true);
stageBox.className = 'tapes stage'; stageBox.setAttribute('aria-hidden', 'true');
stageL.classList.add('out'); stageR.classList.add('out');
stageBox.append(stageL, stageR); tapesEl.after(stageBox);
const mkui = (L, Rt) => ({
  L, R: Rt, winL: $('.win', L), winR: $('.win', Rt), ticksL: $('.ticks', L), ticksR: $('.ticks', Rt), hi: $('.band.hi', L), lo: $('.band.lo', L), idxL: $('.idx', L), idxR: $('.idx', Rt),
  barL: $('.bar', L), barR: $('.bar', Rt), stop: $('.stop', Rt), cLim: $('.c-lim', L), cExp: $('.c-exp', L), cLoss: $('.c-loss', L),
  cPos: $('.c-pos', L), cStop: $('.c-stop', Rt), bugHi: $('.b-hi', L), bugLo: $('.b-lo', L),
  pair: [L, Rt], wins: [$('.win', L), $('.win', Rt)], ptrs: [$('.idx', L), $('.idx', Rt), $('.bar', L), $('.bar', Rt), $('.c-pos', L)],
});
const uiE = mkui(tapeL, tapeR), uiS = mkui(stageL, stageR);
let ui = uiE;                 // the pair that is being driven
// The edge pair is never quite absent either (opacity 0.004 at least) and is laid out in place before the first scroll:
// it is painted from the first frame on. On wide screens it fades part by part (--o in the stylesheet), never as a group
tapeL.style.visibility = tapeR.style.visibility = 'visible';
function sizeTape(tp, tw, g, small) {
  tp.style.width = tw + 'px'; tp.style.setProperty('--tw', tw + 'px');
  tp.style.setProperty('--tk', (small ? (g ? 14 : 5) : tw * 0.21).toFixed(1) + 'px');
  tp.style.setProperty('--tK', (small ? (g ? 26 : 9) : tw * 0.42).toFixed(1) + 'px');
  tp.style.setProperty('--th', (g && !small ? 2 : 1.5) + 'px');
  tp.style.setProperty('--tH', (g ? (small ? 2 : 3) : 1.5) + 'px');
  tp.style.setProperty('--bw', (small ? (g ? 14 : 4) : tw * 0.19).toFixed(1) + 'px');
}
const words = $$('.tw', tapeR).map(e => ({ el: e, a: A(e.dataset.k), y: 1e9, vis: false, cur: false }));
const notes = [{ el: noteUH, x: 1e9, y: 1e9, o: -1, w: 0 }, { el: noteFC, x: 1e9, y: 1e9, o: -1, w: 0 }];
const snap = y => Math.round(y * dom.dp) / dom.dp;      // type sits on whole device pixels: crisp, and the same after a scroll as after a jump
const setT = (el, x, y) => { el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; };
const setO = (el, o) => { el.style.opacity = o.toFixed(3); el.style.visibility = o > 0 ? 'visible' : 'hidden'; };

function measure(lang) {      // after a resize or a language switch: where the text sits (never read in the frame loop otherwise)
  const small = V.small, w = V.w, h = V.h;
  dom.maxBottom = 0; dom.narrowRight = 0; dom.fanRight = 0; dom.fanBottom = 0;
  for (const b of beats) {
    b.right = b.el.offsetLeft + b.el.offsetWidth;
    b.bottom = b.el.offsetTop + b.el.offsetHeight;
    if (b.bottom > dom.maxBottom) dom.maxBottom = b.bottom;
    if (b.narrow && b.right > dom.narrowRight) dom.narrowRight = b.right;
    // the width of the lines of type, not of the block
    let r = 0;
    for (const k of b.el.children) { const rg = document.createRange(); rg.selectNodeContents(k); r = Math.max(r, rg.getBoundingClientRect().right); }
    b.tr = r || b.right;
    if (b.id === 'together') dom.togRight = b.tr;
    if (b.id === 'risk') dom.riskRight = b.tr;
    if (b.id === 'ai' || b.id === 'time' || b.id === 'costs' || b.id === 'bar') { dom.fanRight = Math.max(dom.fanRight, b.tr); dom.fanBottom = Math.max(dom.fanBottom, b.bottom); }
  }
  dom.ax = small ? w * 0.5 : w * (w / h > 2.1 ? 0.64 : 0.66);
  const cl = $('.end .close'), ft = $('.end footer');          // the last screen: closing lines above, legal lines below, both left of the rift
  ft.style.setProperty('--foot', Math.max(380, Math.round(dom.ax - h * 0.36 - cl.offsetLeft - 24)) + 'px');
  dom.endTop = cl.offsetTop + cl.offsetHeight + h * 0.02; dom.endBottom = ft.offsetTop - h * 0.02; dom.closeTop = cl.offsetTop + h * 0.22;
  dom.endRight = 0;
  for (const k of cl.children) { const rg = document.createRange(); rg.selectNodeContents(k); dom.endRight = Math.max(dom.endRight, rg.getBoundingClientRect().right); }
  dom.min = Math.max(12, Math.round(h * 0.02));
  dom.maj = dom.min * 5;
  for (const t of [tapeL, tapeR, stageL, stageR]) { t.style.setProperty('--min', dom.min + 'px'); t.style.setProperty('--maj', dom.maj + 'px'); }
  dom.st = null;
  dom.tL = dom.tR = dom.hi = dom.lo = dom.ptr = dom.stopY = dom.tx = 1e9; dom.g = -1;
  dom.tw0 = small ? 14 : clamp(Math.round(w * 0.0218), 40, 60);
  dom.dp = window.devicePixelRatio || 1;
  // the edge pair starts again from its plain state (a window can cross the phone breakpoint in the middle of the risk chapter)
  tapeL.classList.remove('out'); tapeR.classList.remove('out');
  uiE.cExp.style.display = ''; uiE.cExp.firstElementChild.style.opacity = '';
  tapeL.style.opacity = tapeR.style.opacity = '1'; tapeL.style.setProperty('--o', '1'); tapeR.style.setProperty('--o', '1');
  for (const e of [uiE.cExp, uiE.cLoss, uiE.cPos, uiE.stop, uiE.cStop, uiE.bugHi, uiE.bugLo]) setO(e, 0);
  // the header: its band, the right end of the logo, the left end of the links
  dom.hdrB = hdrEl.offsetHeight; dom.hdrL = logoEl.offsetLeft + logoEl.offsetWidth; dom.hdrR = linksEl.offsetLeft;
  // on stage the instruments stand on either side of the aircraft; in a narrow window they close up, so that the right
  // one and its caption stay in the frame
  const wing = AC.span * 0.5 * (small ? 0.20 : 0.26) * h / AC.len * 1.16;
  let w1 = small ? 58 : clamp(Math.round(h * 0.165), 112, 196), gap = h * 0.075;
  if (!small) {
    let lack = uiS.cStop.offsetWidth + 32 - (w - (dom.ax + wing + gap + w1));
    if (lack > 0) { const g1 = Math.max(h * 0.03, gap - lack); lack -= gap - g1; gap = g1; w1 = Math.max(112, Math.round(w1 - Math.max(0, lack))); }
  }
  dom.w1 = w1; dom.xl = small ? 0 : dom.ax - wing - gap - w1; dom.xr = small ? 0 : Math.max(12, w - (dom.ax + wing + gap + w1));
  for (const wd of words) wd.y = 1e9;
  for (const n of notes) { n.x = n.y = 1e9; n.w = n.el.offsetWidth; }
  world();
  if (R && (lang !== dom.lang || small !== dom.smallStrip)) { dom.lang = lang; dom.smallStrip = small; Wd.stripHH = Wd.stripHW / R.strip(lang, small); }
  else if (R) Wd.stripHH = Wd.stripHW / R.aspect();
}

function layoutDom(s, t) {
  const h = V.h, w = V.w, small = V.small;
  /* text: one beat at a time, fading in place */
  let plate = 0, edgeP = 0, botP = 1e5;
  for (const b of beats) {
    const lt = small && b.late, s0 = lt ? b.late : b.s0, s1 = lt ? b.s1 + 0.16 : b.s1, i = ss(s, s0 - 0.16, s0), u = ss(s, s1, s1 + 0.16), o = i * (1 - u);      // on phones some beats wait for the picture to clear their band
    const ty = Math.round(((1 - i) - u) * 0.04 * h);
    const pp = Math.min(1, o * 2.6);                        // the calm zone is there before the type
    if (pp > plate) { plate = pp; edgeP = small ? b.bottom : b.tr; botP = b.bottom; }
    if (o === b.o || (o > 0 && Math.abs(o - b.o) < 0.003 && ty === b.ty)) continue;
    if (o <= 0) { if (b.o !== 0) { b.el.classList.remove('on'); b.el.style.opacity = '0'; } b.o = 0; b.ty = ty; continue; }      // out of sight, still there for a screen reader
    if (!(b.o > 0)) b.el.classList.add('on');
    b.el.style.opacity = o.toFixed(3);
    if (ty !== b.ty) b.el.style.transform = 'translate3d(0,' + ty + 'px,0)';
    b.o = o; b.ty = ty;
  }
  const eo = small ? ss(s, TE - 0.98, TE - 0.72) : ss(s, TE - 0.75, TE - 0.25);      // the closing lines get the same calm zone (on phones it comes up with them)
  if (eo > plate) { plate = eo; edgeP = small ? dom.endTop + (TE - s) * h : dom.endRight; botP = 1e5; }
  C.plate = plate; C.plateEdge = edgeP; C.plateBottom = botP;

  /* tapes: slide in with the first scroll, leave when the aircraft stands still on the ground for good.
     In the risk chapter they take the stage: the edge tapes fade, and the same two instruments rise from the bottom
     edge, large, on either side of the aircraft; then they leave by the top and the edge tapes come back */
  const g0 = 0.12, gOn = s > RISK - g0 && s < T0 - 0.5;
  const gi = gOn ? ss(s, RISK - 0.1, RISK + 0.5) : 0, go = gOn ? ss(s, T0 - 0.86, T0 - 0.5) : 0;
  const show = ss(s, 0.04, 0.42) * (1 - ss(s, TW + 0.15, TW + 0.5)) * (gOn ? (small ? 1 - go : 1) : s < RISK ? 1 - ss(s, RISK - g0 - 0.18, RISK - g0 - 0.02) : ss(s, T0 - 0.48, T0 - 0.3));      // on phones they fade where they stand: the type is above them
  C.tapes = gOn ? 0 : show;
  const maj = dom.maj, ay = C.ay, g = gOn ? 1 : 0, st = gOn && !small;
  const w0 = dom.tw0, w1 = dom.w1, tw = gOn ? w1 : w0, xl = dom.xl, xr = dom.xr;
  if (st !== dom.st) {                                  // hand over between the two pairs; the caches belong to the pair that is driven
    dom.st = st; ui = st ? uiS : uiE;
    dom.tL = dom.tR = dom.hi = dom.lo = dom.ptr = dom.stopY = dom.tx = dom.b0 = dom.b1 = 1e9; dom.capO = dom.capL = dom.stopO = dom.bo = dom.bandO = -2; dom.show = -1; dom.g = -1;
    dom.limOn = false; uiE.cLim.style.visibility = uiS.cLim.style.visibility = 'hidden';      // ... the word LIMIT too: the pair that is left must not keep it
    stageL.style.visibility = stageR.style.visibility = small ? 'hidden' : 'visible';
    stageL.style.opacity = stageR.style.opacity = st ? '1' : '0.004';
    if (!small && !st) {                                // the big pair waits where it will stand
      sizeTape(stageL, w1, 1, false); sizeTape(stageR, w1, 1, false);
      setT(stageL, xl.toFixed(1), 0); setT(stageR, (-xr).toFixed(1), 0);
    }
  }
  const eShow = st ? 0 : show;
  if (eShow !== dom.show && (Math.abs(eShow - dom.show) > 0.002 || eShow === 0 || eShow === 1)) {
    dom.show = eShow;
    if (small) tapeL.style.opacity = tapeR.style.opacity = clamp(eShow, 0.004, 0.996).toFixed(3);      // phones: the restyled pair fades as one
    else {                                              // wide screens: part by part
      const o = Math.max(0.004, eShow).toFixed(3); tapeL.style.setProperty('--o', o); tapeR.style.setProperty('--o', o);
      if (eShow <= 0) { setO(uiE.stop, 0); setO(uiE.cStop, 0); if (ui === uiE) dom.stopO = 0; }      // the decision line has an opacity of its own
    }
    dom.g = -1;
  }
  if (eShow <= 0 && !st && s >= 0.04) return;           // before the first scroll they are laid out in full, in place: everything is painted once
  if (g !== dom.g) {                                    // the two states of the instruments: sizes change only while they are out of sight
    dom.g = g;
    for (const tp of ui.pair) { sizeTape(tp, tw, g, small); if (small) tp.classList.toggle('out', gOn); }
    const clip = small && g ? Math.round(dom.maxBottom + h * 0.01) : 0;      // on phones a grown tape stays under the type
    const m = clip ? 'linear-gradient(to bottom,transparent ' + clip + 'px,#000 ' + (clip + 44) + 'px)' : 'none';
    for (const tp of ui.wins) { tp.style.webkitMaskImage = m; tp.style.maskImage = m; }
    ui.R.style.setProperty('--wo', g ? '0' : '1');
    dom.tx = 1e9;
  }
  if (gOn && !small) {                                  // the captions of the left tape keep clear of the type: two lines if they must
    const cw = Math.max(96, Math.round(xl - dom.riskRight - 112));
    if (cw !== dom.capw) { dom.capw = cw; stageL.style.setProperty('--capw', cw + 'px'); }
  }
  const tx = gOn ? Math.round(((1 - gi) * (small ? 0.7 : 1.02) - (small ? 0 : go * 1.04)) * h) : s < 0.04 ? 0 : Math.round((1 - ss(s, 0.04, 0.42)) * tw);
  if (tx !== dom.tx) {
    dom.tx = tx;
    if (gOn) { setT(ui.L, xl.toFixed(1), tx); setT(ui.R, (-xr).toFixed(1), tx); }
    else { setT(tapeL, -tx, 0); setT(tapeR, tx, 0); }
  }
  const capO = gOn ? ss(gi, 0.75, 1) * (1 - ss(go, 0, 0.3)) : 0;
  const capL = gOn && !small ? ss(K.lock(s), 0.86, 1) * (1 - ss(go, 0, 0.3)) : capO;      // the limits are named when their bugs lock
  const lo0 = gOn && !small ? 0.004 : 0;                 // on stage they are never quite absent: nothing is painted for the first time when they appear
  const cO = gOn && !small ? 1 - ss(go, 0, 0.3) : capO, cL = Math.max(lo0, capL);      // the placard of the pointer comes in with its instrument
  if (cO !== dom.capO) { dom.capO = cO; setO(ui.cPos, cO); }
  if (cL !== dom.capL) { dom.capL = cL; setO(ui.cExp, cL); setO(ui.cLoss, cL); }
  // right tape: the descent, one small tick per tenth of a screen, a word where each chapter starts
  const tpx = dom.min * 10;
  let ph = (ay - s * tpx) % maj; if (ph < 0) ph += maj;
  ph = Math.round(ph * 4) / 4;
  if (ph !== dom.tR) { dom.tR = ph; setT(ui.ticksR, 0, ph); }
  let cur = 0;
  for (let i = 0; i < words.length; i++) if (words[i].a <= s + 0.3) cur = i;
  for (let i = 0; i < words.length; i++) {
    const wd = words[i], y = snap(ay + (wd.a - s) * tpx), vis = y > 84 && y < h + 30;      // never in the header
    if (vis !== wd.vis) { wd.vis = vis; wd.el.style.visibility = vis ? 'visible' : 'hidden'; }
    if (!vis) continue;
    if (y !== wd.y) { wd.y = y; setT(wd.el, 0, y); }
    if ((i === cur) !== wd.cur) { wd.cur = i === cur; wd.el.classList.toggle('cur', wd.cur); }
  }
  // ... and the decision line, set in the risk chapter and met when the lights come into sight
  const so = Math.max(lo0, ss(s, RISK + 0.75, RISK + 1.1) * (1 - ss(s, SDEC + 0.1, SDEC + 0.35))) * (st || small ? 1 : eShow);      // on the edge tape it fades with the tape
  const sy = snap(ay + (SDEC - s) * tpx + (1 - ss(s, RISK + 0.75, RISK + 1.2)) * h * 0.12);
  if (so !== dom.stopO) { dom.stopO = so; setO(ui.stop, so); setO(ui.cStop, so); }
  if (so > 0 && sy !== dom.stopY) { dom.stopY = sy; setT(ui.stop, 0, sy); setT(ui.cStop, 0, sy); }
  // left tape: position size between its two limits; the upper one comes close and is never reached
  const v = K.spd(s) + 0.012 * Math.sin(s * 1.7) + 0.006 * Math.sin(t * 0.7);
  let lim = h * (g ? 0.36 : 0.25);
  if (small && g) lim = Math.max(h * 0.12, Math.min(lim, (ay - dom.maxBottom - h * 0.10) / 0.9));      // on phones the upper limit stays under the type
  let pl = (ay + v * lim) % maj; if (pl < 0) pl += maj;
  pl = Math.round(pl * 4) / 4;
  if (pl !== dom.tL) { dom.tL = pl; setT(ui.ticksL, 0, pl); }
  const hi = Math.round((ay - lim * (1 - v)) * 4) / 4, lo = Math.round((ay + h * (g ? 0.20 : 0.30) + lim * 0.3 * v) * 4) / 4;
  if (hi !== dom.hi) {
    const hs = snap(hi);
    dom.hi = hi; setT(ui.hi, 0, hi); setT(ui.cLim, 0, hs); setT(ui.cExp, 0, hs);
    const lv = hi > 130 && hi < h * 0.22 - 44 && !g && !small;                              // the word never sits under the logo
    if (lv !== dom.limOn) { dom.limOn = lv; ui.cLim.style.visibility = lv ? 'visible' : 'hidden'; }
    if (small) { ui.cExp.style.display = hi > dom.maxBottom + h * 0.05 ? '' : 'none'; ui.cExp.firstElementChild.style.opacity = (1 - ss(hi, ay - h * 0.115, ay - h * 0.08)).toFixed(2); }      // ... and makes way for the aircraft as the limit closes in          // ... nor under the type
  }
  if (lo !== dom.lo) { dom.lo = lo; setT(ui.lo, 0, lo); setT(ui.cLoss, 0, snap(lo)); }
  if (g && !small) {                                    // on stage each limit has its bug: it slides along the tape, stops on its line and locks
    const lk = K.lock(s), b0 = Math.round(hi - (1 - lk) * h * 0.30), b1 = Math.round(lo + (1 - lk) * h * 0.30), bo = Math.max(0.004, ss(lk, 0, 0.15) * (1 - ss(go, 0, 0.3))), bandO = 0.3 + 0.7 * ss(lk, 0.94, 1);
    if (b0 !== dom.b0 || b1 !== dom.b1) { dom.b0 = b0; dom.b1 = b1; setT(ui.bugHi, 0, b0); setT(ui.bugLo, 0, b1); }
    if (bo !== dom.bo) { dom.bo = bo; setO(ui.bugHi, bo); setO(ui.bugLo, bo); }
    if (bandO !== dom.bandO) { dom.bandO = bandO; ui.hi.style.opacity = ui.lo.style.opacity = bandO.toFixed(3); }      // the limit bands light up as the bugs lock
  } else if (dom.bo !== 0) { dom.bo = 0; setO(ui.bugHi, 0); setO(ui.bugLo, 0); }
  const py = snap(ay);
  if (py !== dom.ptr) { dom.ptr = py; for (const e of ui.ptrs) setT(e, 0, py); }
}

/* ------------------------------------------------------------------ WebGL */
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
const LINE_MAX = 8192, LINE_STRIDE = 9;
const lineData = new Float32Array(LINE_MAX * LINE_STRIDE);
let nSeg = 0, kpx = 1;
let R = null;                 // renderer state, null when WebGL2 is missing (the page then stays readable on its background)

function setup() {
  const float = !!gl.getExtension('EXT_color_buffer_float');
  const fine = float && !!gl.getExtension('OES_texture_float_linear');    // 32-bit noise: half floats terrace the relief
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error('shader: ' + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('program: ' + gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const P = { noise: prog(QUAD_VS, NOISE_FS), cloud: prog(QUAD_VS, CLOUD_FS), light: prog(LIGHT_VS, LIGHT_FS), comp: prog(QUAD_VS, COMP_FS), line: prog(LINE_VS, LINE_FS) };

  /* geometry */
  const buf = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
  const vaoQuad = gl.createVertexArray();
  gl.bindVertexArray(vaoQuad); buf(new Float32Array([-1, -1, 3, -1, -1, 3]));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const corners = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const lights = lightData(), nLights = lights.length / 6;
  const vaoLight = gl.createVertexArray();
  gl.bindVertexArray(vaoLight); buf(corners);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  buf(lights);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(2, 1);
  const vaoLine = gl.createVertexArray();
  gl.bindVertexArray(vaoLine); buf(corners);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const lineBuf = buf(lineData, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 16); gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32); gl.vertexAttribDivisor(3, 1);
  gl.bindVertexArray(null);

  /* textures: units 0 noise, 1 aircraft, 2 designator, 3 cloud target, 4 lights target, 5 soft shadow, 6 strip paper, 7 strip ink */
  const param = (min, mag, wrap) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  };
  const fb = gl.createFramebuffer();
  const NS = 1024;
  gl.activeTexture(gl.TEXTURE0);
  const tNoise = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tNoise);
  gl.texStorage2D(gl.TEXTURE_2D, 11, fine ? gl.RGBA32F : float ? gl.RGBA16F : gl.RGBA8, NS, NS);
  param(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tNoise, 0);
  gl.viewport(0, 0, NS, NS); gl.disable(gl.BLEND);
  gl.useProgram(P.noise.p); gl.uniform1f(P.noise.u.uSize, NS);
  gl.bindVertexArray(vaoQuad); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.generateMipmap(gl.TEXTURE_2D);
  const upload = (unit, src, premul, mips, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const t = tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    param(mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    return t;
  };
  const acCanvas = aircraftCanvas();
  upload(1, acCanvas, true, true);
  upload(2, designatorCanvas(), true, true);
  upload(5, shadowAtlas(acCanvas), false, false);
  let tPaper = null, tInk = null, stripAspect = 4.2;
  const strip = (lang, small) => {                 // the release strip is drawn again when the language or the layout changes
    const s = stripCanvas(lang, small);
    tPaper = upload(6, s.paper, false, true, tPaper);
    tInk = upload(7, s.ink, false, true, tInk);
    stripAspect = s.aspect;
    return stripAspect;
  };
  strip('en', false);

  /* render targets, rebuilt on resize */
  const fbCloud = gl.createFramebuffer(), fbLights = gl.createFramebuffer();
  let tCloud = null, tLights = null, cw = 0, ch = 0, pw = 0, ph = 0;
  const target = (unit, f, w, h, old) => {
    if (old) gl.deleteTexture(old);
    gl.activeTexture(gl.TEXTURE0 + unit);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, float ? gl.RGBA16F : gl.RGBA8, w, h);
    param(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  };
  const resize = () => {
    cw = canvas.width; ch = canvas.height;
    pw = Math.max(2, Math.round(cw * 0.5)); ph = Math.max(2, Math.round(ch * 0.5));
    tCloud = target(3, fbCloud, pw, ph, tCloud);
    tLights = target(4, fbLights, cw, ch, tLights);
  };

  /* samplers never change */
  const samp = (pr, o) => { gl.useProgram(pr.p); for (const k in o) gl.uniform1i(pr.u[k], o[k]); };
  samp(P.cloud, { uN: 0, uAc: 1, uShA: 5 });
  samp(P.light, { uCloud: 3 });
  samp(P.comp, { uN: 0, uAc: 1, uNum: 2, uCloud: 3, uLights: 4, uShA: 5, uStrip: 6, uInk: 7 });
  samp(P.line, { uAc: 1 });

  let warm = false;                 // every program draws on the first frame, so that none is compiled while scrolling
  const draw = F => {
    const s2 = pw / cw, h = V.h;
    gl.bindVertexArray(vaoQuad);
    gl.disable(gl.BLEND);
    /* 1. cloud, at half resolution */
    if (F.cloud) {
      const u = P.cloud.u;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbCloud); gl.viewport(0, 0, pw, ph);
      gl.useProgram(P.cloud.p);
      gl.uniform2f(u.uRes, pw, ph); gl.uniform2f(u.uAnchor, F.ax * kpx * s2, F.ay * kpx * s2);
      gl.uniform2f(u.uOff, F.offX, F.offY); gl.uniform1f(u.uSpan, F.span);
      gl.uniform1f(u.uFog, F.fog); gl.uniform1f(u.uMode, F.mode); gl.uniform3f(u.uLane, F.lane, F.lane0, F.lane1);
      gl.uniform1f(u.uVeil, F.veil); gl.uniform1f(u.uFlow, F.flow);
      gl.uniform4f(u.uSh, F.shX, F.shY, F.shK, F.shA);
      gl.uniform1f(u.uAcH, 40 * F.ppm / h);
      gl.uniform4f(u.uG, h / F.gpm, F.gY, F.glow, F.spread);
      gl.uniform4fv(u.uTw, F.tw); gl.uniform1i(u.uTwN, F.twN);
      gl.uniform3f(u.uFront, F.frontY, F.frontA, V.small ? 1.45 : 1); gl.uniform1fv(u.uTwG, F.twG); gl.uniform4f(u.uDest, 0, F.destY, F.destR, F.destI);
      gl.uniform4fv(u.uOth, F.othC); gl.uniform4fv(u.uOsh, F.othS); gl.uniform1i(u.uOthN, F.othN);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    /* 2. hard lights, additive, high range */
    if (F.lights || !warm) {
      const u = P.light.u;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbLights); gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(P.light.p);
      gl.uniform2f(u.uRes, cw, ch); gl.uniform2f(u.uAnchor, F.ax * kpx, F.ay * kpx);
      gl.uniform1f(u.uGpx, F.gpm * kpx); gl.uniform1f(u.uGY, F.gY); gl.uniform1f(u.uT, F.t);
      gl.uniform1f(u.uCloudOn, F.cloud ? 1 : 0); gl.uniform1f(u.uGain, F.lightGain);
      gl.bindVertexArray(vaoLight);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nLights);
      gl.bindVertexArray(vaoQuad);
      gl.disable(gl.BLEND);
    }
    /* 3. the picture */
    {
      const u = P.comp.u;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
      gl.useProgram(P.comp.p);
      gl.uniform2f(u.uRes, cw, ch); gl.uniform2f(u.uAnchor, F.ax * kpx, F.ay * kpx);
      gl.uniform1f(u.uAcPx, F.ppm * kpx); gl.uniform1f(u.uAcM, AC.m);
      gl.uniform1f(u.uGpx, F.gpm * kpx); gl.uniform1f(u.uGY, F.gY); gl.uniform1f(u.uGround, F.ground ? 1 : 0);
      gl.uniform1f(u.uCloudOn, F.cloud ? 1 : 0); gl.uniform1f(u.uLightsOn, F.lights ? 1 : 0);
      gl.uniform1f(u.uTapes, F.tapes); gl.uniform2f(u.uDim, F.dim, F.dimLow); gl.uniform1f(u.uAcFog, F.acFog); gl.uniform1f(u.uAcGain, F.acGain);
      gl.uniform4f(u.uPlate, F.plate, F.plateEdge * kpx, F.plateFeather * kpx, V.small ? 1 : 0);
      gl.uniform4f(u.uBeacon, F.beacon, F.beaconFog, F.strobe, F.steady);
      gl.uniform4f(u.uLand, F.landAhead, F.landR, F.landI, 0);
      gl.uniform1f(u.uSharp, F.sharp); gl.uniform2f(u.uTop, 0.46, F.top); gl.uniform2f(u.uPlateB, F.plateB * kpx, F.plateBF * kpx);
      gl.uniform4f(u.uHdr, (dom.hdrL + 14) * kpx, (dom.hdrR - 14) * kpx, dom.hdrB * kpx, V.small ? 0 : 1);
      gl.uniform4f(u.uGsh, F.gshX, F.gshY, F.gshK, F.gshLod);
      gl.uniform3f(u.uFogCol, 0.36, 0.40, 0.46);
      gl.uniform4f(u.uSh, F.shX * h * kpx, F.shY * h * kpx, F.shK, F.shA);
      gl.uniform1f(u.uStripOn, F.stripOn); gl.uniform1f(u.uAcLow, F.acLow); gl.uniform1f(u.uCsh, F.mode === 1 ? 0.25 : 1); gl.uniform1f(u.uGain, F.mode === 2 ? 1.6 : 1);
      gl.uniform4f(u.uStripR, F.stripX * kpx, F.stripY * kpx, F.stripHW * kpx, F.stripHH * kpx);
      gl.uniform4f(u.uStripK, F.stripSin, F.stripCos, F.sign, F.stamp);
      gl.uniform4fv(u.uOth, F.othP); gl.uniform4fv(u.uOthK, F.othK); gl.uniform1i(u.uOthN, F.othN);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    /* 4. vector work */
    if (nSeg || !warm) {
      const u = P.line.u;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.line.p); gl.uniform2f(u.uRes, cw, ch);
      gl.uniform4f(u.uAcT, F.ax * kpx, F.ay * kpx, AC.m * F.ppm * kpx, Math.max(0, Math.log2(AC.px / (AC.m * F.ppm * kpx))));
      gl.uniform4f(u.uPlate, F.plate, F.plateEdge * kpx, F.plateFeather * kpx, V.small ? 1 : 0);
      gl.uniform4f(u.uStripR, F.stripX * kpx, F.stripY * kpx, F.stripOn ? F.stripHW * kpx : 0, F.stripOn ? F.stripHH * kpx : 0);
      gl.uniform2f(u.uStripK, F.stripSin, F.stripCos); gl.uniform2f(u.uPlateB, F.plateB * kpx, F.plateBF * kpx);
      gl.uniform2f(u.uHdr, (dom.hdrB - 20) * kpx, (dom.hdrB + 34) * kpx);
      gl.bindVertexArray(vaoLine);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData, 0, nSeg * LINE_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nSeg || 1);
      gl.disable(gl.BLEND);
    }
    warm = true;
  };
  return { resize, draw, strip, aspect: () => stripAspect };
}

const dead = e => { R = null; canvas.style.display = 'none'; window.__err = String((e && e.message) || e); };      // no scene: the page stays readable on its background
if (gl) {
  try { R = setup(); } catch (e) { dead(e); }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); R = null; });
  canvas.addEventListener('webglcontextrestored', () => {      // everything on the GPU is built again; the strip is drawn again for the language
    try { R = setup(); R.resize(); dom.lang = ''; api.invalidate(); } catch (e) { dead(e); }
  });
}

/* ------------------------------------------------------------------ vector work (CSS pixels; scaled to device pixels here) */
const INK = [0.933, 0.945, 0.961], CASE = [0.02, 0.028, 0.04];
let pass = 1, annLit = false;
function seg(x0, y0, x1, y1, w, a, cs = 0.34) {         // one stroke; pass 0 lays a dark casing under it so it reads on bright cloud
  if (nSeg >= LINE_MAX || a <= 0.004) return;
  const o = nSeg++ * LINE_STRIDE, c = pass ? INK : CASE;
  lineData[o] = x0 * kpx; lineData[o + 1] = y0 * kpx; lineData[o + 2] = x1 * kpx; lineData[o + 3] = y1 * kpx;
  lineData[o + 4] = c[0]; lineData[o + 5] = c[1]; lineData[o + 6] = c[2]; lineData[o + 7] = pass ? a : a * cs;
  lineData[o + 8] = (pass ? w : w + 5) * kpx;
}

// the route: one line from the aircraft to a destination far below, drawn ahead of the scroll; marks fixed on the deck come up it
function route(s, deckY) {
  const dr = ss(s, PEOPLE - 0.14, PEOPLE + 0.8), out = 1 - ss(s, T0 - 0.15, T0 + 0.3);
  if (dr <= 0 || out <= 0) return;
  const h = V.h, small = V.small, lw = small ? 2.4 : Math.max(2.6, h * 0.0028), ppc = C.ppc;
  const x = C.ax, y0 = C.ay + AC.len * 0.5 * C.ppm + h * 0.012;
  const mk = ss(s, PEOPLE + 0.7, PEOPLE + 1.35), gone = ss(s, AI - 0.12, AI + 0.3), on = out;
  const yD = h * (small ? 0.93 : 0.90);                  // where the lights of the destination glow up through the deck
  const end = mix(yD, h + 30, gone);
  const tip = y0 + (end - y0) * (1 - (1 - dr) * (1 - dr));
  seg(x, y0, x, tip, lw, on);
  // ticks fixed on the deck: the line measures the travel
  const tk = 0.25 * ppc, lt = small ? 6 : 9;
  for (let y = y0 + ((C.ay - deckY * ppc - y0) % tk + tk) % tk; y < tip - 4; y += tk) seg(x, y, x + lt, y, lw * 0.8, on * 0.8 * ss(y - y0, 0, h * 0.03));
  // waypoints, fixed on the deck too
  const step = 1.7, r = Math.max(7, h * 0.0085);
  const dTop = deckY + (y0 - C.ay) / ppc, dBot = deckY + (tip - C.ay) / ppc;
  for (let n = Math.ceil((dTop - 0.6) / step); n * step + 0.6 < dBot; n++) {
    const y = C.ay + (n * step + 0.6 - deckY) * ppc;
    const o = ss(tip - y, 0, h * 0.035) * ss(y - y0, 0, h * 0.03) * on, q = r * (1 + 0.6 * (1 - ss(tip - y, 0, h * 0.09)) * (1 - mk));
    seg(x, y - q, x + q, y, lw * 0.8, o); seg(x + q, y, x, y + q, lw * 0.8, o); seg(x, y + q, x - q, y, lw * 0.8, o); seg(x - q, y, x, y - q, lw * 0.8, o);
    seg(x + q + 7, y, x + q + 7 + r * 1.8, y, lw * 0.8, o * 0.85);
  }
}

// the fan of candidate tracks: fixed on the deck, opened by the scroll. What the weather meets ends at its wall and turns grey
const mdr = x => 0.30 * Math.sin(x * 0.55 + 1.3) + 0.18 * Math.sin(x * 1.27 + 4.0);      // the line of the front (meander() in the cloud shader)
function tree(s) {
  const op = ss(s, AI + 0.14, AI + 1.2);
  if (op <= 0 || s > RISK + 1) return;
  const w = V.w, h = V.h, ppc = C.ppc, rx = C.ax, ry = C.ay + (Wd.rootDeck - C.deck) * ppc;
  if (ry < -400 * ppc) return;
  const fade = ss(op, 0, 0.12), oth = Wd.oth, zk = mix(1, 1.55, ss(C.q, 0.62, 1.0));      // heavier strokes when the camera is close
  const clear = 1 - ss(s, BAR + 0.22, BAR + 0.48);          // what did not survive is taken off the picture before the deck moves on
  const yc = C.ay + AC.len * 0.5 * C.ppm + h * 0.012, soft = h * 0.07;
  const lwS = V.small ? 2.4 : Math.max(2.6, h * 0.0028), inkS = ss(s, COSTS + 0.3, COSTS + 1.0);      // the survivors take the ink of the route
  for (let k = 0, ne = Wd.edges.length; k < ne; k++) {
    const e = Wd.edges[k], live = e.die > 1e8;
    let dead = live ? 0 : ss(s, e.die, e.die + 0.12), vis = live ? 1 : clear, lim = e.len;
    if (e.anc) vis *= 1 - ss(s, e.die - 0.02, e.die + 0.10);
    else if (e.tw) {                                          // it ends at the wall of a tower, and the wall is still growing
      const g = e.tw.g;
      if (g >= e.g0) {
        const Rc = e.Rk * (0.5 + 0.5 * g), fr = Math.sqrt(Math.max(0, Rc * Rc - e.dm * e.dm) / Math.max(1e-6, e.Rk * e.Rk - e.dm * e.dm));
        lim = e.mid - (e.mid - e.cut) * Math.min(1, fr);
        dead = ss(g, e.g0, e.g0 + 0.05);
      } else dead = 0;
    } else if (e.band && Wd.fOn) {                            // it ends at the wall of the front, which is still coming
      let y = Wd.fy;
      for (let it = 0; it < 3; it++) y = Wd.fy + mdr(OFFX + e.dx / e.dy * y) + 0.05 + 0.24 * e.dd;
      lim = Math.min(e.len, Math.max(e.cum[e.n - 2] * 0.6, e.cum[e.n - 2] + (y / e.dy - e.r1)));
    }
    if (vis <= 0.004) continue;
    let a = (pass ? mix(1, 0.50, dead) : mix(1, 0.55, dead)) * fade * vis;
    const p = e.p, cum = e.cum, n = e.n, sv = e.surv >= 0, wd = (sv ? mix(e.wd, lwS, inkS) : e.wd * mix(1, 0.8, dead)) * zk, cs = sv ? mix(0.22, 0.34, inkS) : 0.22;
    let x0 = rx + p[0] * op * ppc, y0 = ry + p[1] * ppc, ux = 0, uy = 1;
    for (let i = 1; i < n; i++) {
      if (cum[i - 1] >= lim) break;
      let x1 = rx + p[2 * i] * op * ppc, y1 = ry + p[2 * i + 1] * ppc;
      if (cum[i] > lim) { const f = (lim - cum[i - 1]) / (cum[i] - cum[i - 1]); x1 = x0 + (x1 - x0) * f; y1 = y0 + (y1 - y0) * f; }
      if (sv && i === n - 1) {                                    // a lane: one of the other flights may be sitting on it; seen from the wide camera only
        const o = oth[e.surv > 2 ? e.surv - 1 : e.surv];
        a *= 1 - ss(C.q, 0.72, 0.95);
        if (o.back && s > TOG + 0.65) a *= mix(1, 0.42, ss(s, TOG + 0.65, TOG + 0.9));
        if (o.on && !(o.back && s > TOG + 0.7)) {
          const half = AC.len * 0.5 * o.px + 7;
          if (o.sy - half > y0) seg(x0, y0, x1, Math.min(y1, o.sy - half), wd, a * 0.6, cs);
          y0 = Math.max(y0, o.sy + half);
        }
      }
      const l = Math.hypot(x1 - x0, y1 - y0); if (l > 0.01) { ux = (x1 - x0) / l; uy = (y1 - y0) / l; }
      if (!live) { if (!((y0 < -30 && y1 < -30) || (y0 > h + 30 && y1 > h + 30) || (x0 < -30 && x1 < -30) || (x0 > w + 30 && x1 > w + 30))) seg(x0, y0, x1, y1, wd, a, cs); }
      else if (y1 > yc && y1 > y0 && !((y0 > h + 30 && y1 > h + 30) || (x0 < -30 && x1 < -30) || (x0 > w + 30 && x1 > w + 30))) {
        let xa = x0, ya = y0;                                        // what lies behind the nose is flown: not drawn
        if (ya < yc) { xa += (x1 - xa) * (yc - ya) / (y1 - ya); ya = yc; }
        if (ya < yc + soft) {                                        // a soft start under the nose
          const yb = Math.min(y1, yc + soft), xb = xa + (x1 - xa) * (yb - ya) / (y1 - ya);
          seg(xa, ya, xb, yb, wd, a * 0.45, cs); xa = xb; ya = yb;
        }
        if (y1 > ya) seg(xa, ya, x1, y1, wd, a, cs);
      }
      x0 = x1; y0 = y1;
    }
    if ((e.band || e.tw) && dead > 0.25 && y0 > -20 && y0 < h + 20) seg(x0 - uy * 8 * zk, y0 + ux * 8 * zk, x0 + uy * 8 * zk, y0 - ux * 8 * zk, wd * 1.25, a * ss(dead, 0.25, 1), 0.3);     // a dead end
  }
}

// in the cloud: two needles on short scales at the edges of the frame come to their centre marks. Nothing crosses the picture
function needles(s) {
  const a = ss(s, T0 + 0.1, T0 + 0.3) * (1 - ss(s, T0 + 0.95, T0 + 1.15));
  if (a <= 0) return 0;
  const h = V.h, w = V.w, small = V.small, c = ss(s, T0 + 0.18, T0 + 0.78), lw = small ? 1.75 : Math.max(2, h * 0.0019);
  const d = h * (small ? 0.03 : 0.036), t1 = small ? 8 : 12, t2 = small ? 14 : 22, len = small ? 30 : h * 0.05;
  // along the track: a scale on the bottom edge, under the aircraft
  const bx = C.ax, by = h - (small ? 24 : 34);
  seg(bx - 2.6 * d, by, bx + 2.6 * d, by, lw, a * 0.9);
  for (let k = -2; k <= 2; k++) seg(bx + k * d, by, bx + k * d, by - (k ? t1 : t2), lw, a * 0.85);
  const nx = bx + (1 - c) * 1.9 * d;
  seg(nx, by - t2 - 6, nx, by - t2 - 6 - len, lw * 1.6, a);
  // down the slope: a scale on the right edge
  const qx = w - (small ? 30 : dom.tw0 + 190), qy = small ? Math.max(C.ay, dom.maxBottom + h * 0.13) : C.ay;
  seg(qx, qy - 2.6 * d, qx, qy + 2.6 * d, lw, a * 0.9);
  for (let k = -2; k <= 2; k++) seg(qx, qy + k * d, qx - (k ? t1 : t2), qy + k * d, lw, a * 0.85);
  const ny = qy - (1 - c) * 1.9 * d;
  seg(qx - t2 - 6, ny, qx - t2 - 6 - len, ny, lw * 1.6, a);
  annLit = c > 0.985;
  return a;
}
/* ------------------------------------------------------------------ frame */
function note(n, at, o) {          // a caption that stays on its place on the deck
  const m = V.small ? 8 : dom.tw0 + 3;       // in a narrow window it stays in the frame, clear of the tapes
  const x = Math.round(clamp(C.ax + at[0] * C.ppc, m, Math.max(m, V.w - m - n.w))), y = Math.round(C.ay + (Wd.rootDeck + at[1] - C.deck) * C.ppc);
  o *= ss(y, V.small ? dom.maxBottom + 8 : 70, V.small ? dom.maxBottom + 40 : 110);      // it never runs under the type or the header
  if (o !== n.o) { n.o = o; setO(n.el, o); }
  if (o <= 0) return;
  if (x !== n.x || y !== n.y) { n.x = x; n.y = y; setT(n.el, x, y); }
}
const F = { stripX: 0, stripY: 0, stripHW: 0, stripHH: 0, stripSin: 0, stripCos: 1, tw: new Float32Array(24), twG: new Float32Array(6), othC: new Float32Array(16), othS: new Float32Array(16), othP: new Float32Array(16), othK: new Float32Array(16) };   // what the passes need (reused)
function frame(st) {
  const s = st.s, t = st.t, h = V.h, w = V.w, small = V.small, sc = small ? 1.5 : 1;
  if (st.dirty) measure(st.lang);
  kpx = canvas.width / w;
  cam(s, C);
  layoutDom(s, t);
  const ppc = C.ppc, deckY = C.deck + Math.min(t * 0.022, 2.2) * (1 - ss(s, 1.0, 2.8)) * sc;      // a slow drift while nothing is anchored on the deck

  /* captions fixed on the deck */
  note(notes[0], Wd.noteUH, ss(s, TIME + 0.45, TIME + 0.75) * (1 - ss(s, BAR + 0.22, BAR + 0.48)));
  note(notes[1], Wd.noteFC, ss(s, COSTS + 0.75, COSTS + 1.0) * (1 - ss(s, BAR + 0.22, BAR + 0.48)));
  if (!R) return;

  /* the cloud */
  const mode = s > TW + 0.76 ? 2 : s > T0 + 0.62 ? 1 : 0;
  F.mode = mode; F.t = t; F.ax = C.ax; F.ay = C.ay; F.ppm = C.ppm;
  F.fog = mode === 0 ? K.fogIn(s) : mode === 2 ? K.fogE(s) : 0; F.veil = s < TW ? K.veil(s) : K.veilE(s);
  F.flow = (s < TW ? (s - T0) * 2.4 : 7.2 - (s - TW) * 2.0) + t * 0.02; F.lane = small ? 0.5 : 1;
  F.lane0 = -9; F.lane1 = 9;
  if (small && s < TE - 0.55) {            // on phones the rift lies under the type, and closes as the closing lines come up ...
    F.lane1 = Math.min(1.2, (dom.closeTop - h * 0.05 - C.ay) / h + TE - s); F.lane0 = mix((dom.maxBottom + h * 0.05 - C.ay) / h, F.lane1, ss(s, TE - 0.85, TE - 0.55));
  } else if (small) { F.lane0 = (dom.endTop - C.ay) / h + TE - s; F.lane1 = (dom.endBottom - C.ay) / h + TE - s; }      // ... then opens again between them and the legal lines
  if (mode === 2) { F.span = K.span3(s) * sc; F.offX = 8.7; F.offY = 1.5 - (s - TW) * 0.4 + t * 0.012; F.cloud = true; }
  else { F.span = C.span; F.offX = OFFX; F.offY = deckY; F.cloud = mode === 0 || F.veil > 0.002; }
  F.acLow = s > TW + 0.25 ? 0.02 + 0.98 * ss(s, TW + 0.6, TW + 1.2) : 0;
  const sd = K.shD(s) * C.q * (small ? 0.5 : 1), fogK = 1 - ss(F.fog, 0.2, 0.8);
  F.shX = (small ? 0.60 : 0.7593) * sd; F.shY = (small ? 0.80 : 0.6508) * sd; F.shK = K.shK(s); F.shA = mode === 0 ? K.shA(s) * fogK : 0;
  // the weather that rises through the deck: the towers, then the front that comes up from the bottom edge
  const wOn = mode === 0 && s > AI && s < HUM + 0.6;
  F.twN = wOn ? Wd.tw.length : 0;
  for (let i = 0; i < Wd.tw.length; i++) {
    const T = Wd.tw[i], gr = ss(s, T.a, T.b), fl = Math.max(0, Math.sin(t * 0.83 + T.ph) * Math.sin(t * 0.31 + T.ph * 1.7));
    T.g = gr;
    F.tw[i * 4] = OFFX + T.x; F.tw[i * 4 + 1] = Wd.rootDeck + T.y; F.tw[i * 4 + 2] = T.r * (0.5 + 0.5 * gr); F.tw[i * 4 + 3] = T.H * gr * (1 + 0.08 * ss(s, T.b, BAR));      // it goes on building
    F.twG[i] = gr * (0.10 + 0.55 * fl * fl * fl * fl);                                   // a faint light inside, now and then
  }
  const gFr = ss(s, COSTS + 0.12, COSTS + 1.0);
  Wd.fOn = s > COSTS + 0.1; Wd.fy = Wd.yb0 + (1 - gFr) * Wd.frontD;
  F.frontY = Wd.rootDeck + Wd.fy; F.frontA = wOn && Wd.fOn ? 0.45 + 0.55 * gFr : 0;
  // the lights of the destination, under the deck, where the route ends
  F.destY = (h * (small ? 0.93 : 0.90) - C.ay) / h + ss(s, AI - 0.12, AI + 0.45) * 0.3; F.destR = small ? 0.12 : 0.20;
  F.destI = mode === 0 ? ss(s, PEOPLE + 0.55, PEOPLE + 1.25) * (1 - ss(s, AI - 0.05, AI + 0.45)) * (0.80 + 0.10 * Math.sin(t * 1.3)) : 0;

  /* the other flights */
  let nO = 0;
  for (let k = 0; k < Wd.oth.length; k++) {
    const o = Wd.oth[k], e = ss(s, o.e0, o.e1), on = e > 0 && s < RISK + 0.9;
    o.on = on;
    if (!on) continue;
    let ox = o.x, oy = o.y + o.v * (s - TOG) + (1 - e) * (1 - e) * 4.2 * sc + (o.back ? 0 : ss(s, RISK - 0.3, RISK + 0.5) * 5 * sc), hd = 0, gain = 1;      // we catch up with it: it comes up from the bottom edge
    if (o.back) {                                    // one of them turns back; the others carry on untouched
      const tau = clamp((s - (TOG + 0.7)) / 1.05), dist = tau * tau * (3 - 2 * tau) * (Math.PI * o.R + 5.5 * sc), dir = -1;
      if (dist < Math.PI * o.R) { const ph = dist / o.R; ox += dir * o.R * (1 - Math.cos(ph)); oy += o.R * Math.sin(ph); hd = dir * ph; }
      else { ox += dir * 2 * o.R; oy -= dist - Math.PI * o.R; hd = dir * Math.PI; }
      gain = 1 - 0.3 * tau;
    }
    o.sx = C.ax + ox * ppc; o.sy = C.ay + oy * ppc; o.px = C.ppm * o.sc; o.hd = hd;
    const i = nO++ * 4, bp = Math.sin(Math.PI * ((t / 1.5 + o.ph) % 1)), sp = (t / 1.9 + o.ph * 1.7) % 1, e1 = (sp - 0.10) / 0.011, e2 = (sp - 0.19) / 0.011;
    F.othP[i] = o.sx * kpx; F.othP[i + 1] = o.sy * kpx; F.othP[i + 2] = o.px * kpx; F.othP[i + 3] = hd;
    F.othK[i] = gain; F.othK[i + 1] = (0.20 + 0.80 * Math.pow(bp, 6)) * gain; F.othK[i + 2] = (Math.exp(-e1 * e1) + Math.exp(-e2 * e2)) * 0.9 * gain;
    F.othK[i + 3] = Math.max(0, Math.log2(AC.px / (AC.m * o.px * kpx)));
    F.othC[i] = ox * ppc / h; F.othC[i + 1] = oy * ppc / h; F.othC[i + 2] = o.sc; F.othC[i + 3] = hd;
    const lv = 0.35 + 0.65 * (o.sc - 0.7) / 0.3;     // lower flights: a nearer, firmer shadow
    F.othS[i] = F.shX * lv; F.othS[i + 1] = F.shY * lv; F.othS[i + 2] = Math.max(0.6, F.shK * (0.55 + 0.45 * lv)); F.othS[i + 3] = F.shA * 1.05;
  }
  F.othN = mode === 0 ? nO : 0;

  /* the release strip */
  const sOn = s > HUM - 0.65 && s < TOG + 0.45;
  F.stripOn = sOn ? 1 : 0;
  if (sOn) {
    const k = K.stripS(s), yy = K.stripY(s);
    F.stripX = small ? Wd.stripX : mix(Wd.stripX, Math.max(Wd.stripX, dom.togRight + 40 + Wd.stripHW * k), ss(s, HUM + 1.45, HUM + 1.75)); F.stripY = h * (yy + (small ? 0.075 * ss(yy, -0.1, 0.5) : 0));       // phones keep it lower, under the aircraft
    F.stripHW = Wd.stripHW * k; F.stripHH = Wd.stripHH * k; F.stripSin = Math.sin(-0.028); F.stripCos = Math.cos(-0.028);
    F.sign = K.sign(s) * 1.02; F.stamp = K.stamp(s);
  }

  /* the ground */
  const gf = Math.exp(K.gF(s));
  F.gpm = C.ppm * gf; F.gY = K.gY(s);
  F.ground = s > T0 + 0.55; F.lights = F.ground;
  F.glow = mode === 1 ? (s < TW ? ss(s, T0 + 0.62, T0 + 0.92) : 1 + 2.6 * F.veil) : mode === 2 ? 1.5 + 2.0 * F.fog : 0;      // on the way back up the lamps glow through the cloud
  F.spread = mode === 1 ? 1 + 2.4 * F.veil : 2.6;
  F.lightGain = mode === 2 ? 1.7 : 1;
  const land = ss(s, T0 + 1.2, T0 + 2.5);
  F.landAhead = mix(64, 13, land); F.landR = mix(52, 19, land); F.landI = ss(s, T0 + 0.9, T0 + 1.3) * mix(0.55, 1.35, land) * (1 - ss(s, TW + 0.3, TW + 0.8));
  const alt = 30 * (1 / gf - 1);                    // metres above the ground, from the same parallax as the scale
  F.gshX = 0.7593 * alt * 2.5 + 0.35; F.gshY = 0.6508 * alt * 2.5 - 0.3; F.gshK = mix(0.80, 0.5, ss(alt, 3, 20)) * (1 - ss(alt, 30, 70)); F.gshLod = Math.min(3, alt * 0.22);      // soft from high up, crisp only on the runway
  /* the aircraft's lights: one slow beacon, a double strobe, steady tips */
  const bp = Math.sin(Math.PI * ((t / 1.5) % 1)), beacon = 0.20 + 0.80 * bp * bp * bp * bp * bp * bp;
  const sp = (t / 1.9) % 1, e1 = (sp - 0.10) / 0.011, e2 = (sp - 0.19) / 0.011;
  const inCloud = mode === 0 ? F.fog : mode === 1 && s < TW ? ss(F.veil, 0.5, 1) : 0;
  F.beacon = beacon; F.beaconFog = beacon * inCloud * 0.62;
  F.strobe = (Math.exp(-e1 * e1) + Math.exp(-e2 * e2)) * 0.9; F.steady = 0.5;
  F.acFog = 0.5 * inCloud; F.acGain = 1 + 0.55 * ss(s, T0 + 0.7, T0 + 1.3);       // a touch lighter over the dark ground
  /* shades */
  F.plate = C.plate * (mode === 1 ? mix(0.55, 1, F.veil) : mode === 2 ? (small ? 0.7 : 0.5) : 1) * (F.ground && mode !== 2 && !small ? mix(1, 0.5, ss(s, T0 + 1.6, T0 + 2.0)) : 1);
  F.tapes = C.tapes; F.dim = K.dim(s); F.dimLow = ss(s, TE - 0.5, TE - 0.05) * 0.6;
  if (small) { F.plateEdge = C.plateEdge + h * (0.045 + 0.05 * F.stripOn * ss(s, HUM + 1.5, HUM + 1.75)); F.plateFeather = h * 0.13; if (F.ground && mode !== 2) F.plate *= 1.2; }
  else { F.plateEdge = C.plateEdge + w * 0.075; F.plateFeather = w * 0.19; }
  F.plateB = C.plateBottom + h * 0.06; F.plateBF = h * 0.30;                 // the shade ends under the block of type
  F.sharp = mode === 1 ? 0 : 0.8 * (1 - F.fog);
  F.top = small ? 0.62 * ss(s, T0 + 1.0, T0 + 1.3) * (1 - ss(s, TW + 0.3, TW + 0.6)) : 0;      // on phones the lamps and the paint pass under the header

  /* vector work */
  nSeg = 0;
  let an = 0;
  for (pass = 0; pass < 2; pass++) { tree(s); route(s, deckY); an = needles(s); }
  const lit = annLit, ao = an;
  if (ao !== dom.an && (Math.abs(ao - dom.an) > 0.003 || ao === 0)) { dom.an = ao; setO(annun, ao); }
  if (ao > 0) {
    if (lit !== dom.anLit) { dom.anLit = lit; annun.classList.toggle('lit', lit); }
    const x = Math.round(small ? w * 0.5 - 86 : C.ax + 2.6 * h * 0.036 + 28), y = Math.round(small ? h - 104 : h - 34 - 21);
    if (x !== dom.anX || y !== dom.anY) { dom.anX = x; dom.anY = y; setT(annun, x, y); }
  }
  R.draw(F);
}

const fonts = document.fonts && document.fonts.load
  ? Promise.all(['600 40px Archivo', '700 40px Archivo', '800 40px Archivo', '500 20px "IBM Plex Mono"'].map(f => document.fonts.load(f, 'RELEASE AUTORISATION'))).catch(() => 0)
  : null;
const api = boot({
  canvas,
  fr: FR,
  ready: fonts,
  resize: v => { V = v; if (R) R.resize(); },
  frame,
});
api.setThemeColor('#3b4450');
