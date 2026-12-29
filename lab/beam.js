/* BEAM — "The instrument". Light is the subject; one optical instrument, seen from straight above, top to bottom.
   Everything drawn is a pure function of the scroll position (plus a slow clock for the twinkle of the sky).
   Files: beam-optics.js (world, camera, Snell ray trace), beam-parts.js / beam-iris.js (hardware textures, 2D),
   beam-shaders.js (GLSL), beam-gl.js (WebGL2 helpers). Storyboard and notes: outils/specs/beam.md */
import { boot, clamp, mix, sm, seg, rng } from './core.js';
import { makeGL } from './beam-gl.js';
import * as SH from './beam-shaders.js';
import { layout, design, stations, aim, camera } from './beam-optics.js';
import * as PT from './beam-parts.js';
import { wall, blade, face, ring, rack, FACE_H, RING, TRAVEL } from './beam-iris.js';

const FR = {
  title: 'VMV Systematics — Trading pour compte propre',
  meta: 'VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.',
  contact: 'Contact', scroll: 'Faites défiler', legal: 'Mentions légales', cta: 'Nous écrire',
  h_hero: 'Recherche quantitative.<br>Exécution systématique.',
  p_hero: 'VMV Systematics est une société de trading pour compte propre. Nous menons notre recherche, construisons nos modèles et n’engageons que notre propre capital.',
  h_people: 'L’humain pose les questions.',
  p_people: 'Ici, chaque modèle part d’une question, venue de personnes qui connaissent les marchés. Cette partie-là, nous ne l’automatisons pas.',
  h_ai: 'L’IA les démultiplie.',
  p_ai: 'Une question devient des centaines de modèles candidats, sur plusieurs marchés et plusieurs échelles de temps. Aucun n’a encore notre confiance.',
  h_time: 'Le temps en efface la plupart.',
  p_time: 'Chaque modèle est jugé sur un historique de marché qu’il n’a jamais vu. Peu y résistent.',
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
  p_trade: 'Chaque ordre suit sa règle, toujours de la même façon. Aucun ne part sur une intuition.',
  h_watch: 'Et nous veillons.',
  p_watch: 'Le comportement de chaque modèle en conditions réelles est comparé à ce que nous en attendions. Ce qui dérive, nous le réduisons.',
  h_end: 'Notre recherche.<br>Nos modèles.<br>Notre capital.',
  notice: 'VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.',
  illus: 'Les scènes de cette page sont une illustration. Elles ne montrent pas de résultats de trading.',
};

const WHITE = [1, 0.953, 0.875], RED = [1, 0.353, 0.188];   // #fff3df unproven light, #ff5a30 what the firm has committed to
const canvas = document.getElementById('scene'), root = document.documentElement;
const G = makeGL(canvas);
let V = { w: 1, h: 1, dpr: 1, small: false }, L = null, D = null, F = null, O = null, need = true, api = null;
const UNDER = ['plate', 'rod', 'bar', 'slab1', 'slab2g', 'gate', 'lens1', 'lens2', 'wall', 'launch'];   // the hardware the light passes over
const OVER = ['strap', 'slab2', 'ferrule', 'modbar', 'comb', 'detector', 'exit'];                       // and the hardware that lies over it
const LIT = { bar: 2.2, slab2g: 2.6 }, TINT = { lens2: 1, wall: 1, launch: 1 };   // how much of the light nearby a piece takes (1.3 unless named), and which pieces stand beside the red-orange beam

/* the chapters start where their stations are: the height of every section (in hundredths of a screen, as in data-h)
   follows the layout of this screen. Core reads them at start-up; build() writes them again when the window changes */
const spans = L => { const ids = Object.keys(L.tops); return ids.map((id, i) => +((i < ids.length - 1 ? L.tops[ids[i + 1]] - L.tops[id] : L.endH) * 100).toFixed(3)); };
{
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;top:0;left:0;width:0;height:calc(100*var(--vh));visibility:hidden';
  document.body.append(probe);
  const w = root.clientWidth, h = probe.offsetHeight || innerHeight;
  probe.remove();
  const L0 = layout({ w, h, small: w <= 800 });
  stations(L0, design(L0));
  const els = document.querySelectorAll('main section[data-id]');
  spans(L0).forEach((pc, i) => { if (els[i]) els[i].dataset.h = pc; });
}

let P = null;
if (G) {
  try {
    P = {
      ray: G.program(SH.RAY_VS, SH.RAY_FS), dot: G.program(SH.DOT_VS, SH.DOT_FS), dust: G.program(SH.DUST_VS, SH.DUST_FS),
      down: G.program(SH.FULL_VS, SH.DOWN_FS), blur: G.program(SH.FULL_VS, SH.BLUR_FS),
      ground: G.program(SH.FULL_VS, SH.GROUND_FS), light: G.program(SH.FULL_VS, SH.LIGHT_FS),
      sprite: G.program(SH.SPRITE_VS, SH.SPRITE_FS), iris: G.program(SH.IRIS_VS, SH.IRIS_FS), irisL: G.program(SH.IRIS_VS, SH.IRISL_FS),
    };
  } catch { P = null; }   // a GPU that cannot build the shaders gets the readable page without the scene
}
if (P) {
  const { gl } = G;
  const T = { light: G.target(4, 4, true), q: G.target(4, 4, true), q2: G.target(4, 4, true), s: G.target(4, 4, true), s2: G.target(4, 4, true) };
  const rays = G.instances([4, 4, 2]), dots = G.instances([4, 4]), dyn = G.instances([4, 4, 2], true), dust = G.instances([4]);
  const DYN = 640, dynData = new Float32Array(10 * DYN), beta = new Float32Array(12);
  dyn.set(dynData, 0);
  const tex = {}, spr = {};
  const rel = new Float32Array(5), lit = new Float32Array(5), amp = new Float32Array(5);
  const hole = new Float32Array(4), holeT = new Float32Array(4), view = new Float32Array(4), sw = new Float32Array(4), C = { top: 0, z: 1, ax: 0 };
  const here = { id: '', u: 0 };          // where the reader is: the chapter and how far into it, kept when the layout changes
  let fx = [], WIN = {}, bandPx = 0, due = 0, sheetDpr = 0, dead = false;
  const sizeTargets = () => {
    const w = canvas.width, h = canvas.height;
    T.light.size(w, h); T.q.size(w / 4, h / 4); T.q2.size(w / 4, h / 4); T.s.size(w / 16, h / 16); T.s2.size(w / 16, h / 16);
  };
  /* the page is as long as the film of this screen: the sections core shares get their heights and positions from the
     layout. True when a chapter has changed length */
  const fitPage = () => {
    const sp = spans(L);
    let off = 0, moved = false;
    api.secs.forEach((z, i) => {
      const pc = sp[i];
      if (pc !== +z.el.dataset.h) { moved = true; z.el.dataset.h = pc; z.el.style.height = `calc(${pc}*var(--vh))`; }
      z.a = off / 100; z.h = pc / 100; off += pc;
    });
    api.total = off / 100;
    return moved;
  };

  /* ---- everything that depends on the screen or the language: rays, stars, hardware textures, where the text goes ---- */
  const build = () => {
    need = false; sheetDpr = V.dpr;
    L = layout(V); D = design(L); ({ F, O } = stations(L, D));
    const moved = fitPage();
    L.drift = Math.round((L.NF - 1) * 0.62);
    fx = PT.fibreX(L);
    place();
    const r = rng(11), r2 = rng(23), gauss = () => (r() + r() + r() + r() - 2) * 0.87;   // r: the sky and the fan as approved; r2: everything added since
    const R = [], S = [];
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (p, q) => { const t = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return t - Math.floor(t); };
      const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy); return mix(mix(h(xi, yi), h(xi + 1, yi), u), mix(h(xi, yi + 1), h(xi + 1, yi + 1), u), w); };
    const lane = x => 0.55 + 1.05 * vn(x * 2.3 + 20, 1.7);                       // slow lanes across the curtain, no hard step
    const fall = x => 0.62 + 0.38 * Math.exp(-x * x / (L.small ? 0.06 : 0.9));   // brightest about the axis
    const SOFT = L.small ? 1.45 : 1.25, BC = L.bc;
    let lead = 0;                                          // below .5: how far this ray trails the head of the light; 1: always lit; 2..4: a fibre
    const ray = (x0, y0, x1, y1, i0, i1, red = 1e6, core = 0, soft = SOFT) => R.push(x0, y0, x1, y1, i0, i1, core, soft, red, lead);
    const dot = (x, y, rad, i, kind, stretch = 0) => S.push(x, y, rad, i, r(), kind, r() * 0.7, stretch);
    const a = D.shaft, p0 = L.plate0, knife = p0 + 0.075, g0 = L.s2 + 0.02, g1 = L.s2b - 0.02;
    // the fan and the curtain: every ray from the opening of the plate down to where it ends
    D.rays.forEach((q, i) => {
      const f = F.rays[i], x = q.x4, w = SOFT * (0.82 + 0.42 * r());
      const I = (L.small ? 1.6 : 1.5) * q.gain * (0.62 + 0.55 * vn(i * 0.9, 3.3) + 0.45 * (r() - 0.5));
      // below the bar the curtain is a body of light and the rays are its grain: one in three is faint, the others of every strength
      const v = r2(), grain = f.stage === 4 ? 1.1 : v < 0.36 ? 0.07 + 0.2 * r2() : 0.42 + 1.05 * r2() * r2();
      const J = I * 1.15 * lane(x) * fall(x) * grain;
      lead = 0.09 * r();
      ray(q.x, p0 - 0.03, q.x, knife, 0, I, 1e6, 0, w);
      ray(q.x, knife, q.x, q.y1, I, I, 1e6, 0, w);
      ray(q.x, q.y1, q.x2, q.y2, I, I, 1e6, 0, w);
      ray(q.x2, q.y2, q.x3, L.barY, I, I, 1e6, 0, w);
      ray(q.x3, L.barY, x, q.y4, I * 0.045, I * 0.06, 1e6, 0, 0.013 * V.h);  // inside clean glass a ray is no line: a little glow
      S.push(x, q.y4, 1.5 + 1.1 * r2(), 0.5 * J, r2(), 2, 0.3, 0.3);        // where it leaves the glass, a point of light on the face
      if (f.stage === 1) { ray(x, q.y4, x, L.s1 + 0.004, J, J, 1e6, 0, w); dot(x, L.s1 + 0.004, 3.4, 0.5 * Math.min(1, J), 2, 0.9); return; }
      ray(x, q.y4, x, g0, J, J, 1e6, 0, w);
      if (f.stage === 2) { ray(x, g0, x, g0 + (g1 - g0) * f.depth, J * 0.8, 0, 1e6, 0, w); return; }
      const J2 = J * (f.stage === 4 ? 0.9 : 0.62);
      ray(x, g0, x, g1, J * 0.85, J2, 1e6, 0, w);
      if (f.stage === 3) { ray(x, g1, x, g1 + 0.018 + 0.06 * r(), J2, 0, 1e6, 0, w * (1 + 0.5 * r())); return; }   // spent: it ends at once
      // a survivor: what is left of its band gathers in the glass and leaves it as a beam, as far as the blade of its gate
      ray(x, g0 + 0.05, x, g1, 0, 1.3, 1e6, BC, 1.4);
      ray(x, g1, x, L.g0 + 0.11, 1.5, 1.6, 1e6, BC, 1.4);
      ray(x, L.g0 + 0.11, x, L.knobY - L.rk * 0.12, 1.6, 1.6, 1e6, BC, 1.4);
      ray(x, g1, x, L.knobY - L.rk * 0.12, 1.0, 1.0, 1e6, BC * 0.22, 2.4);     // hotter along its axis
    });
    // a body of light under the fine rays, so that the curtain glows as a sheet and each band as a band
    lead = 0.02;
    for (const b of F.bands) ray((b[0] + b[1]) / 2, L.s1 + 0.03, (b[0] + b[1]) / 2, g0, 0.13, 0.13, 1e6, (b[1] - b[0]) / 2 - 0.004, 5);
    for (let x = L.xl - 0.02; x < L.xr + 0.04; x += 0.03) {            // it begins at the face of the glass
      const b = 0.25 * (0.5 + 0.95 * vn(x * 1.9 + 5, 2.3)) * fall(x), wpx = 0.022 * V.h, y = D.rays[clamp(Math.round(x / L.sp) + D.m, 0, D.N - 1)].y4;
      ray(x, y, x, y + 0.05, 0, b, 1e6, 0, wpx); ray(x, y + 0.05, x, L.s1, b, b, 1e6, 0, wpx);
    }
    // the ribbon: steady light out of the launch block, then packets of one size from the bar that sizes them,
    // each fibre with its own phase; they end in the ports of the exit plate
    const yF = L.fib0 + 0.30, FI = 0.75, FP = 3.2, fc = L.small ? 0.0022 : 0.0026;
    fx.forEach((x1, i) => {
      const x0 = (i / (L.NF - 1) - 0.5) * 2 * L.apR * 0.82, dr = i === L.drift, ph = 0.9 * ((i * 0.618034 + 0.13) % 1);
      lead = 1;
      for (let j = 0; j < 24; j++) ray(mix(x0, x1, sm(j / 24)), mix(yF, L.fibS, j / 24), mix(x0, x1, sm((j + 1) / 24)), mix(yF, L.fibS, (j + 1) / 24), FI, FI, 0, fc, 1.1);
      ray(x1, L.fibS, x1, L.mod0 + 0.1, FI, FI, 0, fc, 1.1);
      lead = (dr ? 3 : 2) + ph;
      ray(x1, L.mod0 + 0.1, x1, L.det0 + 0.1, FP, FP, 0, fc, 1.1);
      lead = (dr ? 4 : 2) + ph;
      ray(x1, L.det0 + 0.1, x1, L.xp0 + 0.046, FP, FP, 0, fc, 1.1);
    });
    // the chosen field: a tight knot of stars, and the light that falls from each of them onto the plate
    lead = 0;
    const M = L.small ? 150 : 380, sx = L.retR * 0.33;
    for (let j = 0; j < M; j++) {
      const x = clamp(gauss() * sx, -L.retR * 0.9, L.retR * 0.9), y = L.lockY + clamp(gauss() * sx * 0.9, -L.retR * 0.8, L.retR * 0.8);
      const I = 0.45 + 1.5 * r() * r(), ax = Math.abs(x);
      lead = 0.16 * r() * r();
      dot(x, y, 0.7 + 1.5 * r() * r(), 0.3 + 2.4 * r() * r(), 1);
      if (ax < a) { ray(x, y, x, p0 - 0.03, 0, I); ray(x, p0 - 0.03, x, knife, I, 0); }
      else {
        const ye = p0 + clamp(a + 0.075 - ax, 0, 0.075);
        ray(x, y, x, ye, 0, I);
        dot(x, ye, 4.5, 0.32 * I, 2, 1.2);
      }
    }
    for (let j = 0; j < M * 0.6; j++) dot(gauss() * sx * 2.1, L.lockY + gauss() * sx * 2, 0.6 + 0.9 * r(), 0.12 + 0.6 * r() * r(), 1);
    // the sky: thousands of faint points in two arms, one down to the chosen field, a fainter one behind the title
    const skyH = L.plate0 + 0.01, n = Math.round(L.wu * skyH * (L.small ? 11000 : 9000)), slope = L.small ? -0.1 : -0.33, bw = L.small ? 0.035 : 0.11;
    for (let j = 0, tries = 0; j < n && tries < n * 12; tries++) {
      const x = L.xl + r() * L.wu, y = -0.1 + r() * (skyH + 0.1);
      const bx = x - slope * (y - L.lockY), b2 = bx + (L.small ? 0.62 : 0.93), lane = 0.25 + 0.75 * vn(x * 2.6 + 7, y * 1.7 + 7);
      const dens = 0.16 + 1.15 * Math.exp(-bx * bx / bw) * lane * lane * 1.6 + 0.62 * Math.exp(-b2 * b2 / (bw * 2.4)) * lane * 1.3;
      if (r() * 1.25 > dens) continue;
      const m = -Math.log(1 - r() * 0.9997) * 1.05;
      dot(x, y, 0.5 + 0.27 * m, 0.06 * Math.exp(m * 0.74), 0);
      j++;
    }
    for (let j = 0; j < (L.small ? 7 : 22); j++) {            // a few large stars, each with a soft halo
      const x = L.xl + (0.03 + 0.94 * r()) * L.wu, y = 0.06 + r() * (skyH - 0.3), I = 1.6 + 3.4 * r();
      dot(x, y, 1.9 + 1.5 * r(), I, 0); dot(x, y, 15 + 9 * r(), 0.028 * I, 0);
    }
    rays.set(new Float32Array(R), R.length / 10);
    dots.set(new Float32Array(S), S.length / 8);
    { const n = L.small ? 150 : 520, d = new Float32Array(n * 4); for (let j = 0; j < n; j++) { d[j * 4] = L.xl + r() * L.wu; d[j * 4 + 1] = r() * 1.3; d[j * 4 + 2] = 0.9 + 1.1 * r() * r(); d[j * 4 + 3] = r(); } dust.set(d, n); }
    // hardware; the words engraved large on a piece are sheets of their own
    const K = PT.kit(V), tr = api.tr;
    const put = (name, s) => {
      (tex[name] ||= G.texture()).set(s.cv);
      spr[name] = { x: s.x, y: s.y, w: s.w, h: s.h, words: (s.words || []).map((q, i) => (put(name + i, q), name + i)) };
    };
    put('plate', PT.plate(K, L, D, tr)); put('rod', PT.rod(K, L, D, tr)); put('bar', PT.bar(K, L, D)); put('strap', PT.strap(K, L, tr));
    put('slab1', PT.slab1(K, L, F, tr)); put('slab2g', PT.slab2g(K, L)); put('slab2', PT.slab2(K, L, F, tr));
    put('gate', PT.gate(K, L, F, tr)); put('gtile', PT.gtile(K, L, true)); put('gblank', PT.gtile(K, L, false)); put('gmark', PT.gmark(K, L, tr));
    put('glit', PT.glit(K, L, tr)); put('knob', PT.knob(K, L));
    put('lens1', PT.lens1(K, L, O, tr)); put('lens2', PT.lens2(K, L, O));
    put('wall', wall(K, L, tr)); put('blade', blade(K, L)); put('face', face(K, L, tr)); put('ring', ring(K, L, tr)); put('rack', rack(K, L));
    put('launch', PT.launch(K, L, tr)); put('ferrule', PT.ferrule(K, L)); put('bed', PT.bed(K, L)); put('modbar', PT.modbar(K, L, tr)); put('comb', PT.comb(K, L, tr));
    put('detector', PT.detector(K, L)); put('detail', PT.detail(K, L, tr)); put('needle', PT.needle(K)); put('shutter', PT.shutter(K)); put('exit', PT.exit(K, L, tr));
    put('label', PT.label(K, tr('QUANTITATIVE RESEARCH', 'RECHERCHE QUANTITATIVE'), L.small ? 12 : 13));
    const ls = L.lockS;
    L.front = [[ls + 0.05, L.lockY], [ls + 0.55, L.plate0], [ls + 0.75, L.plate1], [ls + 1.30, L.rodY - L.rodR], [ls + 1.45, L.rodY + L.rodR + 0.012]];
    return moved;
  };

  /* ---- where the text goes. On desktop six blocks belong to the table and travel with it, each kept clear of the
          light beside it; the others hold their place and are shown between two scroll positions. On phones every
          block sits in the band at the top, which is as tall as the tallest block of this language needs.
          The two close views are framed from the text they must leave room for. ---- */
  const place = () => {
    const box = id => { const z = api.secs.find(q => q.id === id); return z && (z.el.querySelector('.txt') || z.el.querySelector('.close')); };
    const ink = e => {                                       // the rectangle of the words themselves
      const g = document.createRange(), o = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
      for (const c of e.children) { g.selectNodeContents(c); const q = g.getBoundingClientRect(); if (q.width) { o.l = Math.min(o.l, q.left); o.t = Math.min(o.t, q.top); o.r = Math.max(o.r, q.right); o.b = Math.max(o.b, q.bottom); } }
      return o;
    };
    const set = (id, y, x, gap) => {                         // y: page position of its top; x: world x of what it must stay left of
      const e = box(id);
      if (!e) return;
      if (y !== null) e.style.setProperty('--top', ((y - api.at(id, 0)) * 100).toFixed(2));
      if (x !== undefined) e.style.maxWidth = L.small ? '' : Math.floor((L.ax + x) * V.h - e.getBoundingClientRect().left - gap) + 'px';
    };
    set('people', L.lockY + 0.065, -L.retR, 44); set('ai', L.rodY + 0.16);
    set('time', L.s1b + 0.11, Math.min(...F.bands.map(b => b[0])), 60); set('costs', L.s2b + 0.085, -L.S - L.bc, 64);
    set('bar', L.g0 + 0.075, -L.S - L.cw - 0.058, 36); set('together', L.lensY + L.jawH + 0.10 + L.off1, -L.S - L.bc, 64);
    set('risk', null, -L.irisR * RING.out - 0.055, 30);
    const rk = box('risk'), rh = rk.firstElementChild;        // it stands above the hair line of the wall and grows upwards: in a
    rh.style.fontSize = '';                                   // narrow column its headline is set smaller until its first line clears the header
    if (!L.small) for (let px = parseFloat(getComputedStyle(rh).fontSize); rk.offsetHeight > 0.335 * V.h && px > 28;) rh.style.fontSize = (px = Math.max(28, Math.floor(px * 0.95))) + 'px';
    const fin = box('end'), h2 = fin.firstElementChild;       // the closing line stays clear of the bed of the ribbon
    h2.style.fontSize = '';
    if (!L.small) {
      const l = fin.getBoundingClientRect().left, w = ink(fin).r - l, max = (L.ax - L.fibW - 0.05) * V.h - 48 - l;
      if (w > max) h2.style.fontSize = Math.floor(parseFloat(getComputedStyle(h2).fontSize) * max / w) + 'px';
    }
    if (!L.small) {
      const x1 = ink(box('humans')).r / V.h + 0.11, zm = (L.wu - 0.03 - x1) / (2 * L.S + 3.36 * L.rk);
      if (zm > 1.05) { L.Zm = Math.min(zm, L.Z); L.x2 = x1 - 0.035 * L.Zm; } else { L.Zm = 1; L.x2 = L.ax + L.fxw; }
      const xw = ink(box('watch')).r / V.h + 0.08, zw = (L.wu - 0.05 - xw) / (2 * L.fibW + 0.012);
      if (zw > 1.05) { L.Zw = Math.min(zw, 1.7); L.xw = xw; } else { L.Zw = 1; L.xw = L.ax - L.fibW; }
      aim(L);
    }
    let tall = 0;
    for (const z of api.secs) {
      z.txt = box(z.id) || null;
      if (!z.txt) continue;
      if (z.lift) { z.lift = 0; z.txt.style.transform = ''; }
      const b = z.txt.getBoundingClientRect(), q = ink(z.txt);
      z.ink = [q.l - b.left, q.t - b.top, q.r - b.left, q.b - b.top];
      if (z.id !== 'hero') tall = Math.max(tall, z.ink[3]);
    }
    bandPx = L.small ? Math.round(Math.max(0.36 * V.h, 0.10 * V.h + tall + 12 + 24)) : 0;
    root.style.setProperty('--bandh', bandPx + 'px');
    const tw = L.wA;
    WIN = L.small ? {} : { humans: [L.zB - 0.32, L.zC3 + 0.05], risk: [L.holdA + 0.27, L.holdA + 2.28], trade: [L.holdB + 0.5, tw - 0.15], watch: [tw + 0.38, L.wC + 0.08] };
  };

  /* ---- where the head of the light is, as a function of the scroll ---- */
  const frontOf = (s, cam) => {
    const pts = L.front;
    if (s <= pts[0][0]) return L.lockY - 0.3;
    for (let i = 1; i < pts.length; i++) if (s < pts[i][0]) return mix(pts[i - 1][1], pts[i][1], (s - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
    return Math.max(pts[4][1], Math.min(cam + 1.25, pts[4][1] + (s - pts[4][0]) * 2));
  };

  const common = (p, view, sw) => {
    gl.useProgram(p.p);
    gl.uniform2f(p.u.uRes, canvas.width, canvas.height);
    gl.uniform4fv(p.u.uView, view);
    gl.uniform4fv(p.u.uSw, sw);
  };
  /* ---- the text: never under the fixed header, never across the picture ---- */
  const win = (s, w) => clamp((s - w[0]) / 0.1) * clamp((w[1] - s) / 0.1);
  const fadeText = st => {
    const s = st.s, k = canvas.width / st.w, small = L.small;
    hole.fill(-1e6); holeT.fill(-1e6);
    // every rectangle is read before any style is written: one layout pass per frame, not one per block
    let h1l = 0, h1t = 0, hr = 0, pb = 0;
    for (const z of st.secs) {
      if (!z.near || !z.txt) continue;
      const b = z.txt.getBoundingClientRect();
      z.bl = b.left; z.bt = b.top; z.bb = b.bottom;
      if (z.id === 'hero') {
        const h1 = z.txt.firstElementChild.getBoundingClientRect(), p = z.txt.lastElementChild.getBoundingClientRect();
        h1l = h1.left; h1t = h1.top; hr = Math.max(h1.right, p.right); pb = p.bottom;
      }
    }
    for (const z of st.secs) {
      if (!z.near || !z.txt) continue;
      const top = (z.bt + z.ink[1]) / st.h, w = WIN[z.id];   // top of its first line
      let o;
      if (small) {
        // phones: a block shows only while it sits in the band at the top, and never reaches below it
        const edge = bandPx - 28;                               // nothing is drawn below this line
        o = z.id === 'hero' ? clamp((top - 0.03) / 0.06) : clamp((top - 0.045) / 0.045) * clamp((0.2 - top) / 0.08) * clamp(1 - (z.bt + z.ink[3] - edge) / 22);
        const cut = z.id === 'hero' ? 0 : Math.max(0, Math.round(z.bb - edge));
        if (cut !== (z.cut ?? 0)) { z.cut = cut; z.txt.style.setProperty('--cut', cut + 'px'); }
      } else o = clamp((top - 0.045) / 0.08) * clamp((1 - top) / 0.18);
      if (w) o *= win(s, w);
      else if (!small && z.id === 'people') o *= clamp((s - L.lockS + 0.22) / 0.16);       // it arrives with the lock
      else if (!small && z.id === 'bar') o *= clamp(1 - (s - L.zA) / 0.2);                  // it leaves as the view pushes in
      else if (!small && z.id === 'together') o *= clamp((s - L.zD + 0.14) / 0.14);          // it arrives as the view has pulled out
      else if (!small && z.id === 'ai') {
        // it comes in as soon as the entrance plate has passed, waits on the dark table beside the shaft, then travels with the table
        const lift = Math.round(Math.min(0, 0.6 - (L.rodY + 0.16 - s)) * st.h);
        if (lift !== (z.lift ?? 0)) { z.lift = lift; z.txt.style.transform = lift ? `translateY(${lift}px)` : ''; }
        o = clamp((0.6 + Math.min(0, L.rodY + 0.16 - s - 0.6) - 0.045) / 0.08) * clamp((s - L.plate1 + 0.5) / 0.1);
      }
      if (z.id === 'hero' && o > 0.02) {
        // the sky is dimmed behind the title block; the fine lines of the graticule pass behind the words themselves
        hole[0] = (h1l - 14) * k; hole[1] = (h1t - 8) * k; hole[2] = (hr + 18) * k; hole[3] = (pb + 10) * k;
        holeT[0] = (z.bl + z.ink[0] - 30) * k; holeT[1] = (z.bt + z.ink[1] - 16) * k; holeT[2] = (z.bl + z.ink[2] + 44) * k; holeT[3] = (z.bt + z.ink[3] + 24) * k;
      }
      if (Math.abs(o - (z.fade ?? 1)) > 0.004) { z.fade = o; z.txt.style.setProperty('--fade', o.toFixed(3)); }
    }
    if (small) { const o = clamp((s - 0.3) / 0.25); if (Math.abs(o - bandO) > 0.004) { bandO = o; root.style.setProperty('--band', o.toFixed(3)); } }
  };
  let bandO = -1;
  const sprite = (name, lit, opacity = 1, x = null, y = 0, rot = 0, faceMode = 0, tint = 0) => {
    const s = spr[name], p = P.sprite;
    G.bind(0, tex[name].tex);
    gl.uniform4f(p.u.uRect, x === null ? s.x : x, x === null ? s.y : y, s.w, s.h);
    gl.uniform4f(p.u.uRot, rot, faceMode, FACE_H, 0);
    gl.uniform3f(p.u.uLit, lit, opacity, tint);
    G.fill();
  };
  // a piece and the words engraved on it: a word fades out as it comes under the fixed header
  const part = (name, lit, wo = 1, tint = 0) => {
    sprite(name, lit, 1, null, 0, 0, 0, tint);
    for (const w of spr[name].words) { const o = wo * clamp(((spr[w].y - C.top) * C.z * V.h - 56) / 100); if (o > 0.004) sprite(w, lit, o, null, 0, 0, 0, tint); }
  };
  const blurPass = (src, dst, dx, dy) => {
    G.to(dst); G.bind(0, src.tex);
    gl.uniform2f(P.blur.u.uTx, dx / src.w, dy / src.h);
    G.fill();
  };

  const frame = st => {
    if (dead) { if (L) fadeText(st); return; }             // the context is lost: the text goes on, nothing is drawn until the page has reloaded
    if (!need) { here.id = st.id; here.u = st.u; }
    else if (!L || performance.now() >= due) {
      // a rebuild waits until the window has stopped changing. If the film has another length on this screen, the
      // reader stays at the same point of the same chapter
      if (build() && here.id) { scrollTo(0, Math.max(0, api.at(here.id, here.u) - 0.5) * V.h); st.s = scrollY / V.h; st.c = st.s + 0.5; }
      st.total = api.total;
      // then every view and every part is drawn once, so that nothing compiles or uploads while scrolling
      for (const s of [L.holdA + 1.2, L.holdA + 0.05, L.zB + 0.8, L.wB + 0.5, L.endS]) render(s, st.t);
      G.to(T.s2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      common(P.sprite, view, sw); gl.uniform1i(P.sprite.u.uTex, 0); gl.uniform1i(P.sprite.u.uSpill, 1); G.bind(1, T.s.tex);
      for (const k in spr) sprite(k, 1);
      gl.disable(gl.BLEND);
    }
    fadeText(st);
    render(st.s, st.t);
  };
  let n = 0;                 // pieces of light written into dynData this frame
  const put = (x0, y0, x1, y1, i, red, core, soft, flag, i1 = i) => {
    if (n >= DYN) return;
    const o = n++ * 10, d = dynData;
    d[o] = x0; d[o + 1] = y0; d[o + 2] = x1; d[o + 3] = y1; d[o + 4] = i; d[o + 5] = i1; d[o + 6] = core; d[o + 7] = soft; d[o + 8] = red; d[o + 9] = flag;
  };
  const circle = (x, y, R, m, i) => {                        // a fine ring of light, as m chords
    for (let j = 0; j < m; j++) { const a0 = j / m * 6.2832, a1 = (j + 1) / m * 6.2832; put(x + Math.cos(a0) * R, y + Math.sin(a0) * R, x + Math.cos(a1) * R, y + Math.sin(a1) * R, i, 1e6, 0, 0.8, 1); }
  };
  // the single beam between y0 and y1, R its half-width: one piece of light whose profile the shader draws (white-hot
  // axis, the firm's colour, ember, a faint glow beyond). hard = 1: what the aperture lets through. k0, k: its strength
  // at y0 and at y1
  const beam = (y0, y1, R, hard, k, k0 = k) => put(0, y0, 0, y1, 2.6 * k0, hard, R, 0.625 * R * V.h, 6, 2.6 * k);
  const setIris = (p, beamR) => {
    const R = L.irisR;
    common(p, view, sw);
    gl.uniform4f(p.u.uRect, -R - 0.01, -R - 0.01, 2 * R + 0.02, 2 * R + 0.02);
    gl.uniform4f(p.u.uRot, 0, 1, FACE_H, 0);
    gl.uniform4f(p.u.uIris, R * 1.12, R * 1.12, R, R);
    gl.uniform1fv(p.u.uBeta, beta);
    gl.uniform2f(p.u.uBeam, beamR, L.passR);
  };
  const vis = (name, cam, bot) => { const q = spr[name]; return q.y + q.h > cam - 0.02 && q.y < bot + 0.02; };
  const render = (s, t) => {
    camera(L, s, C);
    const cam = C.top, z = C.z, U = V.h * V.dpr, bot = cam + 1 / z, K = F.K;
    const lock = sm(seg(s, L.lockS - 0.14, L.lockS + 0.1)), front = frontOf(s, cam);
    // the graticule never moves sideways: it tightens onto the chosen field, then stays with it
    const eR = sm(seg(s, 0.02, L.lockS)), Rr = mix(L.retR0, L.retR, eR), ry = s < L.lockS ? s + L.retSy : L.lockY;
    // the swing of the view at the iris
    const hA = L.holdA, a0 = sm(seg(s, hA - 0.25, hA + 0.27)) - sm(seg(s, hA + 2.3, hA + 2.82)), a = a0 < 0.0015 ? 0 : a0;   // below that the face is not drawn: no trace of the hinge
    const ang = a * Math.PI / 2, sinA = Math.sin(ang), cosA = Math.cos(ang);
    const yb = (L.wallY - 0.035 - cam) * U;
    view[0] = C.ax * U; view[1] = U * z; view[2] = cam; view[3] = V.dpr * Math.pow(z, 0.55);
    sw[0] = mix(yb, (L.faceCy - FACE_H / 2) * U, a); sw[1] = yb; sw[2] = cosA; sw[3] = FACE_H * U * sinA;
    const top = cosA > 0.03, faceOn = sinA > 0.002, skyOn = cam < L.plate1;
    // the iris: blades close one after the other, then the beam behind it swells
    const cl = seg(s, hA + 0.30, hA + 1.1), swell = sm(seg(s, hA + 1.25, hA + 2.05)), beamR = mix(L.beamR, L.beamR1, swell), shutI = sm(cl);
    let mean = 0;
    const bLim = 2 * Math.asin((1 - L.apR / L.irisR) / 2.24);
    for (let k = 0; k < 12; k++) { const c = sm(clamp(cl * 1.5 - 0.5 * k / 11)); beta[k] = mix(0.341, bLim, c); mean += c / 12; }
    // the gates: each selector goes from STOP to RELEASE in its turn, always while it is in the frame
    for (let k = 0; k < K; k++) { rel[k] = seg(s, L.relT[k][0], L.relT[k][1]); lit[k] = sm(seg(rel[k], 0.5, 0.82)); }
    // one input fades for a moment under the lens: the single beam hardly notices
    const dip = sm(seg(s, L.zD + 0.30, L.zD + 0.46)) * (1 - sm(seg(s, L.zD + 0.72, L.zD + 0.90)));
    // the ribbon: one fibre drifts while the view holds on the bar that watches, and its slide cuts it back
    const drift = sm(seg(s, L.wB + 0.06, L.wB + 0.52)), shut = sm(seg(s, L.wB + 0.52, L.wB + 0.86));

    n = 0;
    if (skyOn) {
      // hair lines across the whole frame, a double ring, graduations: all fine lines of light
      const g = Rr * 0.26, hi = 0.16 + 0.14 * lock, br = mix(0.55, 1.5, eR);
      put(L.xl - 0.1, ry, -g, ry, hi, 1e6, 0, 0.8, 1); put(g, ry, L.xr + 0.1, ry, hi, 1e6, 0, 0.8, 1);
      put(0, cam - 0.1, 0, ry - g, hi, 1e6, 0, 0.8, 1); put(0, ry + g, 0, Math.min(cam + 1.1, L.plate0), hi * (1 - lock), 1e6, 0, 0.8, 1);
      circle(0, ry, Rr, 120, br); circle(0, ry, Rr * 1.04, 120, br * 0.4); circle(0, ry, Rr * 0.16, 40, br * 0.8);
      for (let j = 0; j < 72; j++) {
        if (j % 18 === 0) continue;
        const an = j * Math.PI / 36, cs = Math.cos(an), sn = Math.sin(an), l = j % 3 === 0 ? 0.105 : 0.07;
        put(cs * Rr * 1.04, ry + sn * Rr * 1.04, cs * Rr * (1 + l), ry + sn * Rr * (1 + l), br * 0.7, 1e6, 0, 0.8, 1);
      }
      for (let q = 0; q < 4; q++) {
        const cs = Math.cos(q * Math.PI / 2), sn = Math.sin(q * Math.PI / 2);
        for (let j = 4; j <= 9; j++) { const d = Rr * j * 0.1, e = Rr * 0.022; put(cs * d - sn * e, ry + sn * d + cs * e, cs * d + sn * e, ry + sn * d - cs * e, br * 0.6, 1e6, 0, 0.8, 1); }
      }
    }
    // the survivors below their gates: white as far as the glass, the firm's colour from there on. Each is a beam:
    // through the big lens it is traced as a few rays, which the small lens sets parallel again
    if (bot > L.knobY - 0.1 && cam < L.beamY + 0.1) {
      const bh = L.rk * 0.12, bc = L.bc, cs = bc / O.M;
      for (let k = 0; k < K; k++) {
        const x = F.xs[k], p = O.P[k], I = amp[k] = 1.7 * lit[k] * (k === K - 2 ? 1 - 0.78 * dip : 1);
        if (I < 0.002) continue;
        put(x, L.knobY - bh, x, L.filtY + L.rk * 0.25, I, 1e6, bc, 1.4, 1);
        put(x, L.filtY + L.rk * 0.25, x, p.y1, I, 0, bc, 1.4, 1);
        put(x, L.filtY + L.rk * 0.25, x, p.y1, I * 0.75, 0, bc * 0.22, 2.4, 1);          // hotter along its axis
        put(x, p.y1 - 0.004, p.x2, p.y2 + 0.004, I * 0.15, 0, bc * 2.4, 8, 1);       // the light the glass catches around it
      }
      for (const q of O.sub) {
        const I = amp[q.k];
        if (I < 0.002) continue;
        put(q.x, q.y1, q.x2, q.y2, I, 0, cs, 1.2, 1);
        put(q.x2, q.y2, q.x3, q.y3, I, 0, cs, 1.2, 1);
        put(q.x3, q.y3, q.x3, L.beamY, I * 0.7, 0, cs * 0.5, 1.2, 1);
        put(q.x3, L.beamY, q.x3, L.beamY + 0.09, I * 0.7, 0, cs * 0.5, 1.2, 1, 0);      // they lose themselves in the single beam
      }
    }
    // the single beam: broad above the blades, and below them what the aperture lets through
    const yw = L.wallY - 0.035, ym = L.wallY + L.wallD * 0.5, yE = L.fib0 + 0.2;
    if (bot > L.beamY - 0.02 && cam < yE) {
      const k = 1 - 0.1 * dip;
      const e = a > 0 ? 0.0003 : 0;                            // the two pieces part at the hinge only while the view swings: no seam otherwise
      beam(L.beamY - 0.014, L.beamY + 0.07, beamR, 0, k, 0);   // it gathers under the small lens
      beam(L.beamY + 0.07, yw - e, beamR, 0, k); beam(yw + e, ym, beamR, 0, k);
      beam(ym, yE, mix(L.beamR, L.apR, shutI), shutI, k);
      if (shutI > 0.5) for (let m = -1; m < 2; m += 2) put(m * L.apR, ym - 0.011, m * beamR, ym - 0.011, 1.5, 0, 0, 2.4, 1, 0.12);   // where the blades stop the rest: strongest next to the opening
    }
    dyn.update(dynData, n);

    /* 1. light, in a high-range buffer */
    G.to(T.light);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (top) {
      common(P.dot, view, sw);
      gl.uniform1f(P.dot.u.uT, t); gl.uniform1f(P.dot.u.uFront, front); gl.uniform4fv(P.dot.u.uHole, hole);
      if (skyOn) gl.uniform2f(P.dot.u.uSky, mix(1, 0.6, lock), mix(1, 2.4, lock)); else gl.uniform2f(P.dot.u.uSky, 0, 0);
      dots.draw();
      common(P.ray, view, sw);
      gl.uniform1f(P.ray.u.uFront, front); gl.uniform3fv(P.ray.u.uWhite, WHITE); gl.uniform3fv(P.ray.u.uRed, RED); gl.uniform4fv(P.ray.u.uHole, holeT);
      gl.uniform4f(P.ray.u.uPulse, s * 0.6 + t * 0.05, L.small ? 0.125 : 0.16, drift, 1 - 0.86 * shut);
      rays.draw(); dyn.draw();
    }
    if (faceOn) { setIris(P.irisL, beamR); gl.uniform3fv(P.irisL.u.uRed, RED); G.fill(); }
    gl.disable(gl.BLEND);

    /* 2. haze and spill: blurred copies of the light at 1/4 and 1/16 */
    gl.useProgram(P.down.p);
    G.to(T.q); G.bind(0, T.light.tex); gl.uniform2f(P.down.u.uTx, 1 / T.light.w, 1 / T.light.h); G.fill();
    gl.useProgram(P.blur.p);
    blurPass(T.q, T.q2, 1, 0); blurPass(T.q2, T.q, 0, 1);
    gl.useProgram(P.down.p);
    G.to(T.s); G.bind(0, T.q.tex); gl.uniform2f(P.down.u.uTx, 1 / T.q.w, 1 / T.q.h); G.fill();
    gl.useProgram(P.blur.p);
    blurPass(T.s, T.s2, 1, 0); blurPass(T.s2, T.s, 0, 1);

    /* 3. the picture: ground, the hardware the light passes over, the face of the iris, the light,
          then the hardware that lies over the light, and the dust */
    G.to(null);
    common(P.ground, view, sw);
    G.bind(1, T.s.tex); gl.uniform1i(P.ground.u.uSpill, 1); G.bind(2, T.q.tex); gl.uniform1i(P.ground.u.uHaze, 2);
    gl.uniform2f(P.ground.u.uSkyP, L.plate0 + 0.002, L.lockY);
    gl.uniform3f(P.ground.u.uBand, L.small ? -0.1 : -0.33, L.small ? 0.2 : 0.3, 2.2);
    gl.uniform3f(P.ground.u.uEdge, L.xl, L.xr, L.barY);
    G.fill();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    common(P.sprite, view, sw);
    gl.uniform1i(P.sprite.u.uTex, 0); gl.uniform1i(P.sprite.u.uSpill, 1);
    const bays = Math.ceil((Math.max(-L.xl, L.xr) - L.S) / L.d) + 1;
    if (top) {
      if (skyOn) sprite('label', 0, 0.42 + 0.4 * lock, Math.min(Rr * 1.13, L.xr - spr.label.w - 0.06), ry - spr.label.h - Rr * 0.022 - 0.004);
      for (const k of UNDER) if (vis(k, cam, bot)) part(k, LIT[k] || 1.3, k === 'gate' || k === 'lens1' ? clamp(1 - (z - 1) / 0.12) : 1, TINT[k] || 0);   // no word cut by the frame while the view is pushed in
      if (shutI > 0.5 && vis('wall', cam, bot)) sprite('blade', 1.3, 1, null, 0, 0, 0, 1);
      if (vis('gate', cam, bot)) {
        for (let k = 0; k < K; k++) sprite('gtile', 1.3, 1, F.xs[k] + spr.gtile.x, spr.gtile.y);
        for (let j = 1; j <= bays; j++) for (let m = -1; m < 2; m += 2) if (m > 0 || z > 1.03 || L.small) sprite('gblank', 1.3, 1, m * (L.S + j * L.d) + spr.gblank.x, spr.gblank.y);
        for (let k = 0; k < K; k++) {
          sprite('gmark', 0.6, 1, F.xs[k] + L.gk + spr.gmark.x, L.knobY + spr.gmark.y);
          if (lit[k] > 0.004) sprite('glit', 0.6, lit[k], F.xs[k] + L.gk + spr.glit.x, L.knobY + spr.glit.y);   // the glass and the word take the firm's colour with the release
        }
      }
      for (let y = L.bed0 + Math.max(0, Math.floor((cam - L.bed0) / L.bedH)) * L.bedH; y < Math.min(bot, L.xp0 + 0.04); y += L.bedH) sprite('bed', 1.0, 1, spr.bed.x, y);
    }
    if (faceOn) {
      const gain = 1.5 + 3.5 * swell, c1 = sm(cl);
      sprite('face', gain, 1, null, 0, 0, 1);
      if (!L.small) sprite('rack', gain, 1, L.irisR * RING.out + 0.105 + TRAVEL * (1 - c1) + spr.rack.x, spr.rack.y, 0, 1);
      setIris(P.iris, beamR); G.bind(1, T.s.tex); gl.uniform1i(P.iris.u.uSpill, 1); G.fill();
      common(P.sprite, view, sw);
      sprite('ring', gain * 1.3, 1, null, 0, (mean - 1) * 0.9, 1);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.useProgram(P.light.p);
    G.bind(0, T.light.tex); G.bind(1, T.q.tex); G.bind(2, T.s.tex);
    gl.uniform1i(P.light.u.uLight, 0); gl.uniform1i(P.light.u.uHaze, 1); gl.uniform1i(P.light.u.uSpill, 2);
    gl.uniform3f(P.light.u.uMixL, 1, 0.3, 0.16);
    G.fill();
    if (top) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      common(P.sprite, view, sw);
      G.bind(1, T.s.tex);
      // red light on pale metal is kept low: it must not turn pink
      for (const k of OVER) if (vis(k, cam, bot)) part(k, k === 'strap' || k === 'slab2' ? 1.5 : k === 'detector' ? 0.28 : 0.45);
      if (vis('gate', cam, bot)) for (let k = 0; k < K; k++) sprite('knob', 1.5, 1, F.xs[k] + L.gk + spr.knob.x, L.knobY + spr.knob.y, sm(rel[k]) * 1.2217);
      if (vis('detector', cam, bot)) {
        sprite('detail', 0.3);
        sprite('shutter', 0.45, 1, fx[L.drift] + spr.shutter.x, L.det0 + PT.SLIDE + spr.shutter.y + PT.SHUT * shut);
        for (let i = 0; i < L.NF; i++) {
          const o = 0.014 * Math.sin(i * 2.4 + 1) + 0.0025 * Math.sin(t * 0.45 + i * 1.7) + (i === L.drift ? 0.05 * drift : 0);
          sprite('needle', 0.2, 1, fx[i] + spr.needle.x, L.det0 + PT.LEVEL + o + spr.needle.y);
        }
      }
      if (!skyOn) {
        gl.blendFunc(gl.ONE, gl.ONE);
        common(P.dust, view, sw);
        G.bind(0, T.q.tex); gl.uniform1i(P.dust.u.uHaze, 0); gl.uniform1f(P.dust.u.uT, t); gl.uniform1f(P.dust.u.uWrap, 1.3);
        dust.draw();
      }
    }
    gl.disable(gl.BLEND);
  };

  api = boot({
    canvas, fr: FR, maxPixels: 4.6e6,
    resize: v => {
      // the picture follows the window at once, drawn from the layout it has; the layout, the rays and the sheets are
      // made again when the window has kept its size for a moment. When only the resolution drops (core does that on
      // a slow machine) nothing is made again: the sheets are in world units, and finer than needed
      const same = L && v.w === V.w && v.h === V.h && v.small === V.small && v.dpr <= sheetDpr;
      if (L && !need && v.h === V.h) {                     // the page is still as tall: where the reader is can be read now, even if no frame has run since the last scroll
        const c = scrollY / V.h + 0.5, z = api.secs.findLast(q => c >= q.a) || api.secs[0];
        here.id = z.id; here.u = clamp((c - z.a) / z.h);
      }
      V = v; sizeTargets();
      if (!same) { need = true; if (L) due = performance.now() + 150; }
    },
    onLang: () => { need = true; },
    fonts: () => { if (L && !need) place(); },             // the text is measured again once every face has arrived
    frame,
    ready: Promise.all([document.fonts.load('500 14px "IBM Plex Mono"'), document.fonts.load('400 40px "Bodoni Moda"')]).catch(() => {}),
  });
  { const info = window.__info; window.__info = () => Object.assign(info(), { total: api.total }); }   // core keeps the length it read at start-up
  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); dead = true; });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
} else {
  document.documentElement.classList.add('nogl');
  api = boot({ fr: FR });
}
