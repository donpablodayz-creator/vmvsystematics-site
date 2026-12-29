/* MONOGRAM — "V, M, V". One 2D canvas, everything a pure function of the scroll (plus a slow clock for two small lives).
   monogram-geo.js: the world, the camera, the layout. monogram-fan.js: the fan of the first V, baked once per layout.
   monogram-draw.js: the three states of the picture. This file: the words, and the text blocks, which on desktop are
   glued to the world (on phones they live in a paper plate). See outils/specs/monogram.md for the storyboard.
   The ?v= of monogram.html is repeated on every import of a monogram-*.js (here and in those modules): change them all together. */
import { boot, clamp, ss } from './core.js';
import { PAPER, CAP, NODE, VBOT, MCAP, MNOTCH, RULE, BARH, V2CAP, D2, HERO, H2, PB, L, V, layout, ending, cam } from './monogram-geo.js?v=4';
import { setCtx, setLabels, F, hero, world, finale } from './monogram-draw.js?v=4';
import { FAN, rebake } from './monogram-fan.js?v=4';

const cv = document.getElementById('scene');
const g = cv.getContext('2d', { alpha: false });
setCtx(g);

const WORDS = {
  en: { hist: 'UNSEEN HISTORY', cost: 'FULL COSTS', expo: 'EXPOSURE LIMIT', loss: 'LOSS LIMIT', lim: 'LIMIT', size: 'POSITION SIZE', size2: ['POSITION', 'SIZE'], rel: 'RELEASE' },
  fr: { hist: 'HISTORIQUE JAMAIS VU', cost: 'COÛTS COMPLETS', expo: 'LIMITE D’EXPOSITION', loss: 'LIMITE DE PERTE', lim: 'LIMITE', size: 'TAILLE DE POSITION', size2: ['TAILLE DE', 'POSITION'], rel: 'AUTORISATION' },
};
setLabels(WORDS.en);

const FR = {
  title: 'VMV Systematics — Trading pour compte propre',
  meta: 'VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.',
  contact: 'Contact', scroll: 'Faites défiler', legal: 'Mentions légales', cta: 'Nous écrire',
  h_hero: 'Recherche quantitative. <br>Exécution systématique.',
  p_hero: 'VMV Systematics est une société de trading pour compte propre. Nous menons notre recherche, construisons nos modèles et n’engageons que notre propre capital.',
  h_people: 'L’humain pose <br>les questions.',
  p_people: 'Ici, chaque modèle part d’une question, venue de personnes qui connaissent les marchés. Cette partie-là, nous ne l’automatisons pas.',
  h_ai: 'L’IA les <br>démultiplie.',
  p_ai: 'Une question devient des centaines de modèles candidats, sur plusieurs marchés et plusieurs échelles de temps. Aucun n’a encore notre confiance.',
  h_time: 'Le temps en <br>efface la plupart.',
  p_time: 'Chaque modèle est jugé sur un historique de marché qu’il n’a jamais vu. Peu y résistent.',
  h_costs: 'Les coûts en <br>effacent encore.',
  p_costs: 'Chaque survivant paie l’intégralité des coûts de trading avant que quiconque ici n’y croie. Aucune hypothèse ne joue en notre faveur.',
  h_bar: '<span class="hl">Nous sommes durs</span> <span class="hr">à convaincre.</span>',
  p_bar: 'Nous écartons la plupart de nos propres idées, sans états d’âme. Ce qui reste a eu toutes les occasions d’échouer.',
  h_humans: 'L’IA propose. <br>L’humain en répond.',
  p_humans: 'Aucun modèle n’accède à notre capital sur la seule foi des chiffres. Quelqu’un doit pouvoir expliquer pourquoi il devrait fonctionner, et l’assumer.',
  h_together: 'Aucune stratégie <br>ne porte seule <br>la société.',
  p_together: 'Nous réunissons des stratégies justement parce qu’elles se comportent différemment. La société repose sur l’ensemble, pas sur l’une d’elles.',
  h_risk: '<span class="hl">Les limites</span> <span class="hr">de risque d’abord.</span>',
  p_risk: 'Elles sont fixées avant le premier ordre, et elles tiennent. Durer passe avant tout le reste.',
  h_trade: 'Alors seulement, <br>les machines <br>exécutent.',
  p_trade: 'Chaque ordre suit sa règle, toujours de la même façon. Aucun ne part sur une intuition.',
  h_watch: 'Et nous veillons.',
  p_watch: 'Le comportement de chaque modèle en conditions réelles est comparé à ce que nous en attendions. Ce qui dérive, nous le réduisons.',
  h_end: 'Notre recherche. Nos modèles. Notre capital.',
  notice: 'VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.',
  illus: 'Les scènes de cette page sont une illustration. Elles ne montrent pas de résultats de trading.',
};

/* ---- text blocks, desktop: each is fixed and moved with the world (world y of the top of the block) ---- */
const TY = { people: CAP + 0.1, ai: NODE + 0.34, time: 0, costs: 0, bar: 0, humans: VBOT + 0.06, together: MCAP + 0.1, risk: RULE, trade: V2CAP + 0.56 };
const BL = [...document.querySelectorAll('main section[data-id] > .txt')].map(el => ({ el, id: el.parentNode.dataset.id, h: 0, vis: -1, y: 1e9, o: -1, px: -1, lk: -1, ol: -1, or: -1, wl: 0, wr: 0 }));
const setVar = (el, k, v) => el.style.setProperty(k, v);
const ROOT = document.documentElement, FOOT = document.querySelector('.end footer'), CLOSE = document.querySelector('.end .close'), CTA = CLOSE.querySelector('a');
const PLATE = [...BL.map(b => b.el), CLOSE], TB = BL.find(b => b.id === 'together').el, TH = TB.querySelector('h2'), TP = TB.querySelector('p'), RG = document.createRange();
let GP = 0, K2 = 1;

function resize(v) {
  layout(v);
  // time and costs pass at the travel's speed, each on its own stretch of wall; the sentence of the bar rides the jaws
  TY.time = cam(4.95) + 0.27; TY.costs = cam(5.9) + 0.27; TY.bar = L.JAW + 0.17;
  K2 = L.a2 / (D2 * L.U);
  for (const b of BL) {
    b.vis = -1; b.y = 1e9; b.o = -1; b.px = -1; b.lk = -1; b.ol = -1; b.or = -1;
    if (v.small) { b.el.style.removeProperty('transform'); b.el.style.removeProperty('opacity'); b.el.style.removeProperty('pointer-events'); }
    if (b.id === 'bar') setVar(b.el, '--gp', (L.e + 0.02 * v.w).toFixed(1));
    if (b.id === 'humans') setVar(b.el, '--gp', (L.rr * 1.4 + Math.max(0.034 * v.w, 56)).toFixed(1));
    if (b.id === 'trade') setVar(b.el, '--tw', ((L.arm2 - 80) / (1 + K2 * 0.5)).toFixed(1));      // a squared block that fits in the left stroke of the second V
    if (b.id === 'risk') { GP = L.gap + 0.02 * v.w; setVar(b.el, '--gp', GP.toFixed(1)); setVar(b.el, '--bh', (BARH * L.U).toFixed(1)); setVar(b.el, '--dl', (L.gap + 16).toFixed(1)); }
  }
  TP.style.removeProperty('max-width'); TH.style.removeProperty('font-size');
  if (!v.small) ROOT.style.removeProperty('--fit');
  F.cap = L.logo.cap;
}

/* what depends on the size of the text itself, measured after a resize, a change of language or the arrival of the fonts */
function measure() {
  const small = V.small, ft = FOOT.offsetTop, cb = small ? 0 : CLOSE.offsetTop + CLOSE.offsetHeight;
  if (ft !== L.ft || cb !== L.cb) ending(ft, cb);          // the last screen keeps clear of the legal lines, however many rows they take
  if (small) {                                             // phones: the text never runs out of its paper plate; on a short screen it is set smaller
    for (let n = 0; ; n++) {
      if (n) setVar(ROOT, '--fit', (1 - 0.04 * n).toFixed(2)); else ROOT.style.removeProperty('--fit');
      let low = 0;
      for (let i = 0; i < PLATE.length; i++) low = Math.max(low, PLATE[i].offsetTop + PLATE[i].offsetHeight);
      if (low <= L.vy - 12 || n > 5) break;
    }
  } else {                                                 // the text of the M stays inside its notch, which narrows downwards (a narrow window only)
    const half = y => L.sh * (1 - (TY.together - MCAP + y / L.U) / (MNOTCH - MCAP));      // half width of the notch y px under the top of the block
    TH.style.removeProperty('font-size'); TP.style.removeProperty('max-width');
    const fs = parseFloat(getComputedStyle(TH).fontSize), y0 = TB.getBoundingClientRect().top;
    for (let i = 1; i < 7; i++) {                          // the headline, line by line
      let out = false;
      RG.selectNodeContents(TH);
      for (const r of RG.getClientRects()) if (r.left < L.ax - half(r.bottom - y0) + 8) out = true;
      if (!out) break;
      TH.style.fontSize = (fs * (1 - 0.05 * i)).toFixed(1) + 'px';
    }
    for (let i = 0; i < 6; i++) {                          // the paragraph
      const room = L.ax + half(TP.offsetTop + TP.offsetHeight) - 20 - TP.offsetLeft;
      if (TP.offsetWidth <= room) break;
      TP.style.maxWidth = Math.max(150, Math.floor(0.96 * room)) + 'px';
    }
  }
}

function place(s, dirty) {
  const { h, small } = V;
  if (small) return;
  const wt = cam(s), U = L.U, q = window.devicePixelRatio || 1;
  for (let i = 0; i < BL.length; i++) {
    const b = BL[i], id = b.id;
    if (dirty) {
      b.h = b.el.offsetHeight;
      if (id === 'risk') { b.wl = b.el.querySelector('.hl').offsetWidth; b.wr = b.el.querySelector('.hr').offsetWidth; }
      if (id === 'trade') TY.trade = V2CAP + ((L.pad - 34 - L.ax + L.a2 + L.arm2) / K2 - b.h) / U;   // its lower left corner stays on the ink
    }
    let y, o = 1;
    if (id === 'hero') y = s < HERO ? F.cap - 0.245 * h : -1e4;
    else if (id === 'watch') { y = F.ym + 0.05 * h; o = 1 - ss(s, PB[0] + 0.13, PB[0] + 0.26); }
    else if (id === 'people' && s < HERO) { y = F.cap + (TY.people - CAP) * U; o = ss(s, 0.6, 0.86); }
    else { y = (TY[id] - wt) * U; if (id === 'together') o = ss(s, H2[1] - 0.05, H2[1] + 0.2); }
    if (id !== 'people') o *= clamp((y - (id === 'hero' ? 44 : 56)) / (id === 'hero' ? 50 : 80));
    const vis = y > -b.h - 40 && y < h + 40 && o > 0.004 ? 1 : 0;
    if (vis !== b.vis) {                      // a block that is off the screen stays in the page (transparent), so that it can still be read aloud or searched
      b.vis = vis; b.el.style.pointerEvents = vis ? 'auto' : 'none';
      if (!vis) { b.o = -1; b.el.style.opacity = '0'; }
    }
    if (!vis) continue;
    y = Math.round(y * q) / q;                // on whole device pixels: the text is as sharp after a scroll as after a jump
    if (Math.abs(y - b.y) > 0.004) { b.y = y; b.el.style.transform = `translate3d(0,${y.toFixed(3)}px,0)`; }
    if (Math.abs(o - b.o) > 0.004) { b.o = o; b.el.style.opacity = o.toFixed(3); }
    if (id === 'bar' || id === 'risk') {      // the two halves of the sentence ride the jaws of the first V, or the halves of the baseline
      const px = id === 'bar' ? F.jaw : Math.min(F.bar, 0.6 * V.w);
      if (Math.abs(px - b.px) > 0.04) { b.px = px; setVar(b.el, '--px', px.toFixed(2)); }
    }
    if (id === 'risk') {                      // the halves show together, once the first is whole on the screen (and most of the second)
      const room = L.ax - F.bar - L.gap - GP - 24, ol = clamp((room - b.wl) / 90), or = Math.min(ol, clamp((room - 0.55 * b.wr) / 90));
      if (Math.abs(ol - b.ol) > 0.004) { b.ol = ol; setVar(b.el, '--ol', ol.toFixed(3)); }
      if (Math.abs(or - b.or) > 0.004) { b.or = or; setVar(b.el, '--or', or.toFixed(3)); }
      if (Math.abs(F.lock - b.lk) > 0.004) { b.lk = F.lock; setVar(b.el, '--lk', F.lock.toFixed(3)); }
    }
  }
}

let warm = null;
function frame(st) {
  const { w, h, dpr, small } = V, s = st.s;
  if (st.dirty) measure();
  if (!g) { place(s, st.dirty); return; }     // no canvas: the page is its text
  try {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (warm !== FAN.tiles) {                 // new tiles go to the GPU now, under the paper, not when the fan first shows
      warm = FAN.tiles;
      for (let k = 0; k < FAN.n; k++) g.drawImage(warm[k].cv, 0, 0, 2, 2);
    }
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    if (small) { g.save(); g.beginPath(); g.rect(0, L.vy, w, L.H); g.clip(); }
    try { if (s < HERO) hero(s, st.t); else if (s > PB[0]) finale(s, st.t); else world(s, st.t, TY); }
    finally { if (small) g.restore(); }
  } finally { place(s, st.dirty); }           // whatever happens to the picture, the text is placed
}

// keyboard focus on the closing link brings the last screen, the only place where that link shows
CTA.addEventListener('focus', () => { if (CTA.matches(':focus-visible')) scrollTo(0, ROOT.scrollHeight); });
// the tiles of the fan are images made once: if the browser loses its drawing surfaces, they are made again
cv.addEventListener('contextrestored', rebake);

boot({
  canvas: cv,
  fr: FR,
  resize,
  frame,
  onLang: l => { setLabels(WORDS[l] || WORDS.en); },
  ready: document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 14px "IBM Plex Mono"'), document.fonts.load('700 40px Archivo')]).catch(() => {}) : null,
});
