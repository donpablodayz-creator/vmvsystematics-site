/* VMV Systematics — ROUTE, "Night flight".
   One red-orange line followed from straight above, down the page: a town, a hall, a yard, a coast.
   Everything drawn is a pure function of the scroll position (plus a slow clock for twinkle, glitter and pulses).
   Files: route-map.js builds the town and the coast once, route-hall.js the hall, route-yard.js the yard and its
   moving parts, route-glsl.js holds the shaders, this file owns the film: the timeline (tracks keyed on section
   positions), the four scenes (the hall, the building behind it and the yard are one place with one camera), the
   words painted in the picture, the cloud, the glow and the final pass. */
import { boot, clamp, mix, sm, ss, rng } from './core.js?v=6';
import { makeTown, makeCoast, SHADOW, KIND } from './route-map.js?v=6';
import { makeHall, HALL } from './route-hall.js?v=6';
import { makeYard } from './route-yard.js?v=6';
import * as SRC from './route-glsl.js?v=6';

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
  h_time: 'Nous refusons d’être dupes du hasard.',
  p_time: 'Les bonnes stratégies sont rares, les chanceuses sont partout. Un historique jamais vu en efface la plupart.',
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
  h_trade: 'Alors seulement, les machines exécutent.',
  p_trade: 'Chaque ordre suit sa règle, toujours de la même façon. Aucun ne part sur une intuition.',
  h_watch: 'Et nous veillons.',
  p_watch: 'Le comportement de chaque modèle en conditions réelles est comparé à ce que nous en attendions. Ce qui dérive, nous le réduisons.',
  h_end: 'Notre recherche. Nos modèles. Notre capital.',
  notice: 'VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d’investissement à des tiers et ne sollicite pas le public.',
  illus: 'Les scènes de cette page sont une illustration. Elles ne montrent pas de résultats de trading.',
};

/* the words inside the picture: [English, French, style, width of the face]. Style 0 = painted on a floor, 1 = engraved in a plate. */
const WORDS = {
  unseenA: ['UNSEEN', 'HISTORIQUE', 0, 'condensed'], unseenB: ['HISTORY', 'JAMAIS VU', 0, 'condensed'],
  costsA: ['FULL', 'COÛTS', 0, 'condensed'], costsB: ['COSTS', 'COMPLETS', 0, 'condensed'],
  release: ['RELEASE', 'AUTORISATION', 1, 'condensed'], stop: ['STOP', 'ARRÊT', 1, 'condensed'],
  exposure: ['EXPOSURE LIMIT', 'LIMITE D’EXPOSITION', 1, 'semi-condensed'], loss: ['LOSS LIMIT', 'LIMITE DE PERTE', 1, 'semi-condensed'], size: ['POSITION SIZE', 'TAILLE DE POSITION', 1, 'semi-condensed'],
};

const canvas = document.getElementById('scene');
let V = { w: 1, h: 1, dpr: 1, small: false };
let gl = null, draw = null, LANG = 'en';

/* a smooth track through key points [x, value]: monotone cubic, so nothing overshoots or bounces */
function track(pts, col = 1, log = false) {
  const n = pts.length, xs = new Float64Array(n), ys = new Float64Array(n), m = new Float64Array(n);
  for (let i = 0; i < n; i++) { xs[i] = pts[i][0]; const v = pts[i][Math.min(col, pts[i].length - 1)]; ys[i] = log ? Math.log(v) : v; }
  for (let i = 0; i < n; i++) {
    const d0 = i > 0 ? (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]) : 0, d1 = i < n - 1 ? (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) : 0;
    m[i] = i === 0 ? d1 : i === n - 1 ? d0 : d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1);
  }
  return x => {
    let v;
    if (x <= xs[0]) v = ys[0];
    else if (x >= xs[n - 1]) v = ys[n - 1];
    else {
      let i = 0;
      while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      v = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    }
    return log ? Math.exp(v) : v;
  };
}
// keys [x, value on wide and desk screens, value on phones]
const duo = (pts, log) => { const a = track(pts, 1, log), b = track(pts, 2, log); return x => (V.small ? b(x) : a(x)); };

/* the shader programs are compiled one at a time, with a breath between two of them: the page shows its first words at once
   and the town comes up behind them. (All of them at once is faster on paper, but on some machines the driver then stalls
   for ten seconds and more: measured, see outils/route.) */
const Q = SRC.QUAD_VS, LIST = {
  shape: [SRC.SHAPE_VS, SRC.SHAPE_FS], poly: [SRC.POLY_VS, SRC.POLY_FS], light: [SRC.LIGHT_VS, SRC.LIGHT_FS], hpool: [SRC.HPOOL_VS, SRC.HPOOL_FS],
  hbead: [SRC.HBEAD_VS, SRC.HBEAD_FS], ribbon: [SRC.RIBBON_VS, SRC.RIBBON_FS], ground: [Q, SRC.GROUND_FS], hfloor: [Q, SRC.HFLOOR_FS],
  yground: [Q, SRC.YGROUND_FS], roof: [Q, SRC.ROOF_FS], region: [Q, SRC.REGION_FS], down: [Q, SRC.DOWN_FS], up: [Q, SRC.UP_FS],
  final: [Q, SRC.FINAL_FS], noise: [Q, SRC.NOISE_FS], sky: [Q, SRC.SKY_FS],
};
const pause = ms => new Promise(r => setTimeout(r, ms));
const compile = async gl => {
  const set = {};
  for (const k in LIST) {
    const p = gl.createProgram(), sh = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
      const x = gl.createShader(type);
      gl.shaderSource(x, LIST[k][i]); gl.compileShader(x); gl.attachShader(p, x);
      return x;
    });
    gl.linkProgram(p);
    gl.getProgramParameter(p, gl.LINK_STATUS);           // waits for this one; build() reads the answer
    set[k] = { p, sh };
    await pause(0);
  }
  return set;
};
const places = () => ({ town: makeTown(), coast: makeCoast(), hall: makeHall(), yards: [makeYard(false), makeYard(true)] });

try {
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
} catch (e) {
  window.__err = 'scene: ' + (e && e.message ? e.message : e);
  gl = null;
}

// the words are drawn with the page's own typefaces: wait for them (never for long). If they come later than that, the
// words are drawn once more when they are there (late)
const FACES = ['800 84px Archivo', '600 84px Archivo', '500 84px "IBM Plex Mono"'];
let late = false;
const typeface = document.fonts && document.fonts.load
  ? Promise.race([Promise.all(FACES.map(f => document.fonts.load(f))).then(() => 1), new Promise(r => setTimeout(r, 2500))]).then(ok => { late = !ok; }).catch(() => 0)
  : Promise.resolve();

// the film: the first words are painted, the places are laid out, the shaders compiled, then everything is put together
const film = async () => {
  await Promise.race([new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))), pause(150)]);
  const maps = places(), set = await compile(gl);
  await typeface;
  const d = build(gl, set, maps);
  d.resize(true); d.atlas(); d.start(api);
  if (late && FACES.every(f => document.fonts.check(f))) late = false;
  draw = d;
};

const chartEl = document.querySelector('.chart'), chartBar = chartEl.querySelector('i'), chartLab = chartEl.querySelector('span');
const footEl = document.querySelector('footer');
const api = boot({
  canvas: gl ? canvas : null,
  fr: FR,
  ready: gl ? film().catch(e => {
    if (!gl.isContextLost()) { window.__err = 'scene: ' + (e && e.message ? e.message : e); canvas.style.display = 'none'; }
  }) : null,
  resize(v) { const was = V.small; V = v; if (draw) draw.resize(was !== v.small); },
  onLang(l) { LANG = l; if (draw) draw.layout(); },
  frame(st) { if (draw) draw.frame(st.s, st.t); },
  fonts() {                                          // every typeface of the page has arrived
    if (!draw) return;
    if (late && FACES.every(f => document.fonts.check(f))) { late = false; draw.atlas(); } else draw.timing();
  },
});

/* the browser may take the WebGL context away (a driver reset, a tab left in the background). Until it gives it back the
   text stands on the page background; then the film is built again from nothing */
if (gl) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); draw = null; chartEl.classList.remove('on'); });
  canvas.addEventListener('webglcontextrestored', () => { film().catch(() => { draw = null; }); });
}

/* ====================================================================================================== */
function build(gl, set, maps) {
  const HDR = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  /* ---- programs ---- */
  const PR = {};
  for (const k in set) {
    const { p, sh } = set[k], u = {};
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(k + ': ' + sh.map(x => gl.getShaderInfoLog(x)).join(' ') + gl.getProgramInfoLog(p));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
    PR[k] = { p, u };
  }
  let cur = null;
  const use = pr => { if (cur !== pr) { cur = pr; gl.useProgram(pr.p); } return pr.u; };
  gl.uniform1i(use(PR.shape).uWords, 3);

  /* ---- geometry ---- */
  const F = 4;
  const buffer = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
  const quadBuf = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(quadVao); gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const quad = () => { gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const instanced = (data, stride, usage) => {       // a unit quad drawn once per instance; stride/4 vec4 attributes
    const vao = gl.createVertexArray(), buf = buffer(data, usage);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < stride / 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, stride * F, i * 4 * F); gl.vertexAttribDivisor(i + 1, 1); }
    return { vao, buf, n: data.length / stride };
  };
  const moving = (max, stride = 12) => { const data = new Float32Array(max * stride), o = instanced(data, stride, gl.DYNAMIC_DRAW); o.data = data; o.n = 0; o.s = stride; return o; };   // instances rewritten while the film runs
  const upload = o => { if (o.n) { gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.data, 0, o.n * o.s); } };
  const polygons = data => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(data);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 4 * F, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 4 * F, 2 * F);
    return { vao, n: data.length / 4 };
  };
  const ribbon = pts => {                             // pts: flat [x, y, …]; a strip with the path length on every vertex
    const n = pts.length / 2, d = new Float32Array(n * 14), len = new Float32Array(n);
    for (let i = 1; i < n; i++) len[i] = len[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let tx = pts[2 * b] - pts[2 * a], ty = pts[2 * b + 1] - pts[2 * a + 1];
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      d.set([pts[2 * i], pts[2 * i + 1], -ty, tx, -1, len[i], 1, pts[2 * i], pts[2 * i + 1], -ty, tx, 1, len[i], 1], i * 14);
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(d);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 7 * F, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 7 * F, 2 * F);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 7 * F, 4 * F);
    return { vao, n: n * 2, pts, len };
  };
  const P2 = [0, 0];
  const posAt = (rb, l) => {                          // position on a path at length l -> P2
    const len = rb.len, n = len.length;
    let a = 0, b = n - 1;
    if (l <= 0) { P2[0] = rb.pts[0]; P2[1] = rb.pts[1]; return; }
    if (l >= len[b]) { P2[0] = rb.pts[2 * b]; P2[1] = rb.pts[2 * b + 1]; return; }
    while (b - a > 1) { const c = (a + b) >> 1; if (len[c] <= l) a = c; else b = c; }
    const f = (l - len[a]) / (len[b] - len[a] || 1);
    P2[0] = mix(rb.pts[2 * a], rb.pts[2 * b], f); P2[1] = mix(rb.pts[2 * a + 1], rb.pts[2 * b + 1], f);
  };
  const lenAtY = (rb, y) => {                         // path length where the path reaches world y (paths run down the page)
    const n = rb.len.length;
    let a = 0, b = n - 1;
    if (y <= rb.pts[1]) return 0;
    if (y >= rb.pts[2 * b + 1]) return rb.len[b];
    while (b - a > 1) { const c = (a + b) >> 1; if (rb.pts[2 * c + 1] <= y) a = c; else b = c; }
    return mix(rb.len[a], rb.len[b], (y - rb.pts[2 * a + 1]) / (rb.pts[2 * b + 1] - rb.pts[2 * a + 1] || 1));
  };
  // a place: instances under the shadows, casting them, on top of them, above the line; ground polygons; pools and points of light; its words
  const place = m => ({
    m, under: instanced(m.under.data, 12), base: instanced(m.base.data, 12), tops: instanced(m.tops.data, 12),
    over: m.over ? instanced(m.over.data, 12) : null, polys: m.polys ? polygons(m.polys.data) : null,
    pools: m.pools ? instanced(m.pools.data, 8) : null, pts: instanced(m.pts.data, 8),
    words: m.words || [], wu: moving(96), wt: moving(8), tpl: {},
  });
  const town = place(maps.town), coast = place(maps.coast), hall = place(maps.hall);
  town.path = ribbon(town.m.path);
  coast.path = ribbon(coast.m.path);
  hall.path = ribbon(hall.m.path);
  hall.hp = instanced(hall.m.hp.data, 8);
  hall.beads = instanced(hall.m.beads.data, 8);
  hall.far = instanced(hall.m.far.data, 8);
  const yards = maps.yards.map(m => {
    const p = place(m);
    p.L = p.m.L; p.lines = p.L.paths.map(q => ribbon(q)); p.trunk = ribbon(p.L.trunk); p.roof = instanced(p.m.roof.data, 12);
    p.db = moving(40); p.dt = moving(40); p.dl = moving(8, 8);
    return p;
  });
  const headBuf = new Float32Array(16), head = instanced(headBuf, 8, gl.DYNAMIC_DRAW);

  /* ---- textures and targets ---- */
  const noise = gl.createTexture();
  {
    const r = rng(77), px = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < px.length; i++) px[i] = Math.floor(r() * 256);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  /* the cloud: one tileable deck of moonlit cloud, baked once from a tileable atlas of noise (texture unit 4) */
  const SKY = innerWidth <= 800 ? 1024 : 2048;
  {
    const sized = (unit, size, half) => {
      const t = gl.createTexture();
      gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, size, size, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    const fb = gl.createFramebuffer(), bake = (pr, tex, size, n) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, size, size);
      const u = use(pr);
      gl.uniform1f(u.uSize, size);
      if (n !== undefined) gl.uniform1i(u.uN, n);
      quad();
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const pn = PR.noise, ps = PR.sky;
    const atl = sized(gl.TEXTURE5, 1024, HDR), sky = sized(gl.TEXTURE4, SKY, false);
    bake(pn, atl, 1024);
    bake(ps, sky, SKY, 5);
    gl.activeTexture(gl.TEXTURE4);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb); gl.deleteTexture(atl);
    gl.activeTexture(gl.TEXTURE0);
  }
  /* the words of the picture: one strip per word and language in a single-channel texture, drawn with the page's typeface;
     the ten figures share the last row, in the mono face */
  const wordsTex = gl.createTexture(), WM = {}, ROW = 104;
  let wordsOk = false;
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, wordsTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  gl.activeTexture(gl.TEXTURE0);
  const atlas = () => {
    const cv = document.createElement('canvas'), c = cv.getContext('2d'), FS = 84, BASE = 84;
    cv.width = cv.height = 2048;
    c.fillStyle = '#000'; c.fillRect(0, 0, 2048, 2048); c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
    let row = 0;
    for (const k of Object.keys(WORDS)) for (let l = 0; l < 2; l++) {
      const eng = WORDS[k][2];
      c.font = (eng ? '600 ' : '800 ') + FS + 'px Archivo, Arial, sans-serif';
      if ('fontStretch' in c) c.fontStretch = WORDS[k][3];
      if ('letterSpacing' in c) c.letterSpacing = eng ? '5px' : '2px';
      const mt = c.measureText(WORDS[k][l]), w = Math.min(2036, Math.ceil(mt.width)), cap = c.measureText('H').actualBoundingBoxAscent || FS * 0.7;
      c.fillText(WORDS[k][l], 6, row * ROW + BASE, 2036);
      // acc: how far an accent stands above the capitals (the overshoot of a round letter does not count)
      const acc = (mt.actualBoundingBoxAscent || cap) - cap;
      WM[k + l] = { u0: 0, uw: (w + 12) / 2048, v0: row * ROW / 2048, wpx: w + 12, cap, off: BASE - cap / 2 - ROW / 2, acc: acc > cap * 0.1 ? acc : 0 };
      row++;
    }
    c.font = '500 ' + FS + 'px "IBM Plex Mono", monospace';
    if ('fontStretch' in c) c.fontStretch = 'normal';
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    const capD = c.measureText('0').actualBoundingBoxAscent || FS * 0.7;
    for (let d = 0, x = 8; d < 10; d++) {
      const w = Math.ceil(c.measureText(String(d)).width);
      c.fillText(String(d), x, row * ROW + BASE);
      WM['d' + d] = { u0: (x - 5) / 2048, uw: (w + 10) / 2048, v0: row * ROW / 2048, wpx: w + 10, cap: capD, off: BASE - capD / 2 - ROW / 2 };
      x += w + 30;
    }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, wordsTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    wordsOk = true;
    layout();
  };
  // place every word for the current language and screen: its capitals are "cap" metres tall, shrunk if the word is too long.
  // A word that belongs to a moving part is only laid out (tpl): pose() of the yard draws it.
  const layout = () => {
    if (!wordsOk) return;
    const li = LANG === 'fr' ? 1 : 0, vi = V.small ? 1 : 0;
    for (const pl of [hall, yards[0], yards[1]]) {
      pl.wu.n = pl.wt.n = 0;
      let gcap = 1e9;                                    // words of one group (the rating plates, the words on the floor) share the size of the longest
      for (const w of pl.words) if (w.group) { const m = WM[w.key + li]; gcap = Math.min(gcap, w.cap[vi], w.max[vi] * m.cap / m.wpx); }
      for (const w of pl.words) {
        const d = w.layer ? pl.wt : pl.wu;
        if (w.num) {                                     // figures painted on the ground: one strip per figure
          const k = w.cap[vi] / WM.d0.cap, adv = 0.84;
          let x = w.x - WM.d0.wpx * k * adv * w.num.length / 2;
          for (const ch of w.num) {
            const m = WM['d' + ch], hx = m.wpx * k / 2;
            d.data.set([x + hx * adv, w.y - m.off * k, hx, ROW * k / 2, 0, 0, KIND.WORD, 0.5, m.u0 * 0.5, m.uw, m.v0, ROW / 2048], d.n * 12); d.n++;
            x += m.wpx * k * adv;
          }
          continue;
        }
        const m = WM[w.key + li];
        let cap = w.group ? gcap : w.cap[vi];
        if (m.wpx * cap / m.cap > w.max[vi]) cap = w.max[vi] * m.cap / m.wpx;
        const k = cap / m.cap, hx = m.wpx * k / 2, hy = ROW * k / 2;
        // a word painted on the floor that carries an accent (COÛTS) moves down by the height of the accent: it clears the ladder above it
        const inst = [w.x - w.align * hx, w.y - m.off * k + (w.layer ? 0 : m.acc * k), hx, hy, 0, 0, KIND.WORD, 1, w.tone, m.uw, m.v0, ROW / 2048];
        if (w.dyn) pl.tpl[w.key] = { i: inst, ox: inst[0] - w.x, oy: inst[1] - w.y };
        else { d.data.set(inst, d.n * 12); d.n++; }
      }
      upload(pl.wu); upload(pl.wt);
    }
    timing();
  };
  let W = 1, H = 1, RT = null;
  const target = (w, h) => {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, HDR ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };
  const resize = relay => {
    if (RT) for (const t of [RT.scene, ...RT.glow]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
    W = canvas.width; H = canvas.height;
    RT = { scene: target(W, H), glow: [] };
    for (let i = 1; i <= 4; i++) RT.glow.push(target(Math.max(2, Math.ceil(W / (1 << i))), Math.max(2, Math.ceil(H / (1 << i)))));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (relay) layout(); else timing();
  };
  const inst = o => { if (o && o.n) { gl.bindVertexArray(o.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.n); } };

  /* ---- camera: world metres -> clip space; S = CSS pixels per metre ---- */
  const cam = { x: 0, y: 0, S: 1, px: 1, sx: 1, sy: 1 };
  const look = (x, y, S) => { cam.x = x; cam.y = y; cam.S = S; cam.px = S * W / V.w; cam.sx = 2 * S / V.w; cam.sy = 2 * S / V.h; };
  // put the world point (ax, ay) at the fraction (fx, fy) of the screen
  const aim = (ax, ay, fx, fy, S) => look(ax - (fx - 0.5) * V.w / S, ay - (fy - 0.5) * V.h / S, S);
  const view = (u, t) => { gl.uniform4f(u.uView, cam.x, cam.y, cam.px, t); gl.uniform2f(u.uRes, W, H); };
  // half width of the core of the line, device px: never under 4 CSS px wide, heavier in the close views
  const lineHalf = S => (V.small ? 1.8 + 0.6 * ss(S, 10, 40) : 2.1 + 1.4 * ss(S, 12, 64)) * W / V.w;

  /* the line along a path, visible up to len1 (m); LN holds its pulses and is reused, never reallocated */
  const LN = { pulse: 0, phase: 0, gap: 160, back: 0, backPhase: 0, tail: -1e6, soft: 0, gain: 1, wide: 1, rod: 0 };
  const drawLine = (rb, len1, hw) => {
    const u = use(PR.ribbon);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px);
    gl.uniform4f(u.uR, hw * 42 + 8, 0, len1, -LN.soft);
    gl.uniform4f(u.uR2, hw, LN.pulse, LN.phase, LN.gap);
    gl.uniform4f(u.uR3, LN.tail, LN.back, LN.backPhase, LN.gain); gl.uniform1f(u.uWide, LN.wide); gl.uniform1f(u.uRod, LN.rod);
    gl.bindVertexArray(rb.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, rb.n);
  };
  const drawHead = (x, y, amount, hw) => {             // the head of the line: a hot bead in a red glow
    if (amount <= 0.001) return;
    const g = LN.rod ? 0.6 : 1;                        // among floodlit steel its glow is kept tight
    headBuf[0] = x; headBuf[1] = y; headBuf[2] = 0; headBuf[3] = 1.5 * amount * g; headBuf[4] = 2; headBuf[5] = 0.3; headBuf[6] = hw * 6.5 * g; headBuf[7] = 0;
    headBuf[8] = x; headBuf[9] = y; headBuf[10] = 0; headBuf[11] = 3.4 * amount; headBuf[12] = 3; headBuf[13] = 0.6; headBuf[14] = hw * 3.1; headBuf[15] = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, head.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, headBuf);
    const u = use(PR.light);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px); gl.uniform4f(u.uL, 1, 1, 0, 1);
    inst(head);
  };

  /* every place is drawn the same way: ground, what lies on it, cast shadows, pools of light, shapes, points of light */
  const shapes = (b, pass) => {
    if (!b || !b.n) return;
    const u = use(PR.shape);
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px);
    gl.uniform3f(u.uPass, pass, SHADOW[0], SHADOW[1]);
    inst(b);
  };
  const LAMP = new Float32Array(24), DARK = new Float32Array(24), HV = [-1e5, 1, -1e5, -1e5];
  for (let i = 0; i < 6; i++) DARK[i * 4 + 2] = 1;
  const MOONLIT = [0, 0, 0, 0.84], INDOORS = [0.070, 0.078, 0.090, 0.74], FLOODLIT = [0, 0, 0, 0.8];   // light without a direction (r, g, b), opacity of the cast shadows
  const env = (soft, lamps, lineW, t, amb) => {         // what the shape shader needs to know about the place
    const u = use(PR.shape);
    gl.uniform1f(u.uSoft, soft); gl.uniform4fv(u.uLamp, lamps); gl.uniform1f(u.uLineW, lineW); gl.uniform1f(u.uT, t);
    gl.uniform4f(u.uAmb, amb[0], amb[1], amb[2], amb[3]);
    gl.uniform4f(u.uHall, HV[0], HV[1], HV[2], HV[3]);
  };
  const lights = (b, mode, gain, t) => {
    if (!b || !b.n || gain <= 0) return;
    const u = use(PR.light);
    gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px); gl.uniform4f(u.uL, mode, gain, t, 1);
    inst(b);
  };
  const urban = (pl, t, o) => {
    gl.disable(gl.BLEND);
    o.ground(pl, t, o);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    shapes(pl.under, 0);
    shapes(pl.wu, 0);
    if (o.road) {                                        // the country road beyond the last houses
      const u = use(PR.ribbon);
      gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px);
      gl.uniform4f(u.uR, 2, 3.4, 1e9, 1); gl.uniform4f(u.uR2, 1, 0, 0, 1); gl.uniform4f(u.uR3, o.road, 0, 0, 1);
      gl.bindVertexArray(pl.path.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, pl.path.n);
    }
    if (pl.polys) {
      gl.disable(gl.BLEND);
      const u = use(PR.poly);
      gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px);
      gl.bindVertexArray(pl.polys.vao); gl.drawArrays(gl.TRIANGLES, 0, pl.polys.n);
      gl.enable(gl.BLEND);
    }
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    shapes(pl.base, 1); shapes(o.db, 1); shapes(pl.over, 1);
    gl.blendFunc(gl.ONE, gl.ONE);
    lights(pl.pools, 0, 1, t);
    if (o.light) o.light(t);
    if (o.mid) o.mid();                                  // the line where it lies on the ground, under the eaves and the trees
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    shapes(pl.base, 0); shapes(o.db, 0);
    shapes(pl.tops, 0); shapes(pl.wt, 0); shapes(o.dt, 0);
    gl.blendFunc(gl.ONE, gl.ONE);
    lights(pl.pools, 2, 0.07, t);                        // a little of each lamp reaches the eaves and the roofs around it
    lights(pl.pts, 1, 1, t);
    if (o.points) o.points(t);
  };
  const openGround = (pl, t, o) => {                     // the town and the coast: paving, earth, river, sea
    const u = use(PR.ground);
    view(u, t);
    gl.uniform1fv(u.uRiv, pl.m.river);
    if (pl.m.shore) { gl.uniform1fv(u.uShore, pl.m.shore); gl.uniform1fv(u.uFar, pl.m.far); }
    gl.uniform4f(u.uWat, pl.m.shore ? 1 : 0, o.contour, o.edge, o.cell);
    gl.uniform3f(u.uGlit, o.glitX, o.glitW, o.glit);
    gl.uniform2f(u.uCalm, 0.56, o.calm);
    quad();
  };
  let HD = 0, HWD = 1, FARB = 0, GLOW = 0.34;            // head of the line (m along its path), its half width, how high above the hall, the glow of the scene: for the callbacks below
  const TOWN = {
    ground: openGround, edge: 300, road: lenAtY(town.path, town.m.roadFrom), contour: 60, glitX: -262, glitW: 70, glit: 0.8, cell: 1.1, calm: 0,
    mid() { LN.pulse = LN.back = 0; drawLine(town.path, HD, HWD); posAt(town.path, Math.max(HD, 0)); drawHead(P2[0], P2[1], clamp(HD / 3), HWD); },
  };
  const COAST = {
    ground: openGround, edge: 1e7, road: 0, contour: 64, glitX: 0, glitW: 360, glit: 1, cell: 4.4, calm: 0,
    mid() { drawLine(coast.path, HD, HWD); posAt(coast.path, HD); drawHead(P2[0], P2[1], 1, HWD); },
  };
  const HALLO = {
    ground(pl, t) {
      const u = use(PR.hfloor);
      view(u, t);
      gl.uniform4f(u.uGeo, -1e5, HALL.WR, HALL.Y0, HALL.END); gl.uniform4f(u.uRows, HALL.XL, HALL.XR, HALL.SP, HALL.YC);
      gl.uniform4f(u.uCor, HALL.COR[0], HALL.COR[1], HALL.COR[2], HALL.COR[3]); gl.uniform2f(u.uCool, HALL.COOL[0], HALL.COOL[1]);
      gl.uniform4f(u.uAmb, INDOORS[0], INDOORS[1], INDOORS[2], INDOORS[3]);
      quad();
    },
    points(t) {                                          // a point of light over the door of every running cabinet; from high up, a glow where a few still run
      lights(hall.far, 2, FARB * 0.1, t);
      const u = use(PR.hbead);
      gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px); gl.uniform1f(u.uT, t); gl.uniform4f(u.uHall, HV[0], HV[1], HV[2], HV[3]); gl.uniform1f(u.uFarB, FARB);
      inst(hall.beads);
    },
    light(t) {                                           // the light of the running cabinets on the floor of their aisle
      lights(hall.far, 0, FARB * 0.6, t);
      const u = use(PR.hpool);
      gl.uniform4f(u.uCam, cam.x, cam.y, cam.sx, cam.sy); gl.uniform1f(u.uPx, cam.px); gl.uniform4f(u.uHall, HV[0], HV[1], HV[2], HV[3]);
      inst(hall.hp);
    },
  };
  const YARDO = {
    ground(pl, t) {                                      // where the hall is in the frame too, the ground of the yard starts under the building between them
      const u = use(PR.yground); view(u, t); gl.uniform4fv(u.uLamp, LAMP);
      if (YARDO.clip > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, W, Math.max(0, Math.min(H, Math.round(H - YARDO.clip)))); }
      quad();
      gl.disable(gl.SCISSOR_TEST);
    },
    db: null, dt: null, clip: 0,
  };
  const POSE = { blade: new Float32Array(5), seal: new Float32Array(5), trip: 0, stop: 0, dial: new Float32Array(3), lock: new Float32Array(3), charge: new Float32Array(3), close: new Float32Array(3) };

  /* ---- the film: built once the sections are known ---- */
  let A = null, K = null, SECS = null, CLOUDS = [], chartW = -1, chartL = -1, chartOn = null;
  const ROUTE = 16700;                                   // length of the route on the closing map (m)
  let END = 0.91;                                        // where it ends down the last screen (fraction of the height)
  const CM = new Float32Array(4);
  const start = api => {
    A = (id, f = 0) => api.at(id, f);
    SECS = api.secs;
    const pe = A('people'), ai = A('ai'), ti = A('time'), co = A('costs'), ba = A('bar'), hu = A('humans'), to = A('together'), ri = A('risk'), tr = A('trade'), wa = A('watch'), en = A('end');
    /* cloud crosses the frame at three changes of place (the fourth, from the hall to the yard, is the roof of the building between them).
       at: where it closes; v: screens it travels per screen of scroll; core, edge: half depth of its solid part, width of its broken edge (screens);
       soft: how gently its forms fade (a bank is crisp, a haze is not); size, stretch, ang: its forms; off: which part of the baked deck */
    CLOUDS = [
      { at: ai + 0.02, v: 2.9, core: 0.64, edge: 0.50, soft: 0.40, gain: 0.74, size: 1.7, stretch: 1.5, ang: 0.5, off: [0.13, 0.27] },      // a thin veil over the fields
      { at: tr - 0.02, v: 2.9, core: 0.64, edge: 0.48, soft: 0.24, gain: 0.95, size: 1.2, stretch: 1, ang: 0, off: [0.61, 0.05] },           // a bank of cloud before the city
      { at: wa + 1.15, v: 2.9, core: 0.66, edge: 0.60, soft: 0.56, gain: 0.66, size: 0.95, stretch: 2.5, ang: -0.45, off: [0.35, 0.7] },     // a high haze for the last pull back
    ];
    const fxY = () => (V.w > 2 * V.h ? 0.645 : 0.655);   // where the middle bay of the yard stands across the screen
    K = {
      // 1. the town: down onto the one lit roof, then away along the street, gaining height
      tZoom: duo([[0, 6.3, 4.3], [pe + 0.02, 76, 44], [pe + 0.34, 72, 42], [A('people', 0.40), 21, 15], [A('people', 0.57), 10, 7.4], [A('people', 0.74), 6.2, 4.6], [A('people', 0.87), 5.0, 3.8], [ai + 0.05, 4.2, 3.2]], true),
      tHead: track([[pe + 0.12, -1], [A('people', 0.17), 9], [A('people', 0.40), 42], [A('people', 0.57), 122], [A('people', 0.74), 252], [A('people', 0.87), 372], [ai + 0.05, 520]]),
      tFy: duo([[0, 0.55, 0.62], [pe, 0.43, 0.62], [A('people', 0.45), 0.37, 0.62], [ai, 0.36, 0.62]]),
      // 2. the hall: in close, up for the light to spread, down again to cross the first threshold, up over the second, then high above the whole of it
      hZoom: duo([[ai, 110, 34], [A('ai', 0.27), 110, 34], [A('ai', 0.62), 38, 15], [ti - 0.5, 38, 15], [ti - 0.05, 52, 19], [ti + 0.5, 52, 19], [co + 0.05, 38, 15], [co + 0.42, 30, 12], [ba - 0.26, 5.2, 5.0], [ba + 0.3, 5.2, 5.0]], true),
      hY: duo([[ai - 0.3, 6.5, 6.5], [ai, 8, 8], [A('ai', 0.27), 9.8, 9.8], [A('ai', 0.62), 34, 32], [ti, 75, 70.5], [co, 119, 114.5], [co + 0.42, 137, 131], [ba - 0.26, 121, 96], [ba + 0.3, 128, 101]]),
      h0: A('ai', 0.11), h1: A('ai', 0.27), h2: A('ai', 0.62), h3: A('ai', 0.88),
      f1a: co - 0.5, f1b: co - 0.15, f2a: co + 0.42, f2b: co + 0.8,
      // the dive from above the hall onto the building behind it
      d0: ba + 0.3, d1: hu - 0.05,
      // 3. the yard: the camera, then one closing after another
      yY: duo([[hu - 0.05, -20, -22], [A('humans', 0.2), 0.9, 0.6], [hu + 2.1, 1.5, 1.2], [to + 0.7, 14.8, 16], [to + 1.25, 26, 27], [ri + 0.07, 37.55, 36.5], [A('risk', 0.60), 37.85, 54.5], [A('risk', 1) + 0.3, 59, 74]]),
      yFx: s => mix(fxY(), 0.62, ss(s, A('risk', 0.72), A('risk', 1))),
      yIn: track([[ba + 0.42, 0], [hu + 0.45, 1]]),
      c0: [0, 1, 2, 3, 4].map(k => A('humans', 0.2 + 0.09 * k)), c1: [0, 1, 2, 3, 4].map(k => A('humans', 0.315 + 0.09 * k)),
      trip0: A('together', 0.10), trip1: A('together', 0.20), stop0: A('together', 0.19), stop1: A('together', 0.27),
      b0: [0, 1, 2].map(i => A('risk', 0.05 + 0.19 * i)), bLen: A('risk', 0.19) - ri, pan0: A('together', 0.45), pan1: A('together', 0.9), RATE: 12,
      // 4. the coast: the avenue, the shoreline, the water, the far shore (on phones it holds over the water while the text is there)
      cY: duo([[tr - 0.2, -1150, -1150], [A('trade', 0.45), 0, 0], [A('trade', 0.9), 1500, 1430], [wa + 0.45, 1620, 1430], [wa + 1.15, 2060, 2060]]),
      cHead: track([[tr - 0.2, -1150], [A('trade', 0.36), -235], [A('trade', 0.44), 900], [A('trade', 0.52), 1500], [A('trade', 0.9), 1570], [wa + 1.15, 2110]]),
      cFx: duo([[tr, 0.62, 0.5], [tr + 0.5, 0.60, 0.5], [A('trade', 0.30), 0.60, 0.5], [A('trade', 0.44), 0.60, 0.78], [wa + 0.6, 0.60, 0.78], [wa + 1.15, 0.60, 0.86]]),
      // closing: the pull back over the whole route
      r0: wa + 1.15, r1: en,
      // a soft shade under the text; the calm zones themselves are parts of the picture
      plate: duo([[0, 0.30, 0.74], [pe - 0.2, 0.58, 0.86], [A('people', 0.14), 0.58, 0.86], [A('people', 0.34), 0.42, 0.3], [A('people', 0.5), 0.12, 0.1], [ai, 0.12, 0.1], [ai + 0.4, 0.26, 0.12], [hu, 0.26, 0.12], [hu + 0.4, 0.30, 0.12],
        [tr - 0.4, 0.3, 0.12], [A('trade', 0.2), 0.3, 0.3], [A('trade', 0.82), 0.3, 0.3], [A('trade', 0.96), 0.4, 0.3], [wa + 1.15, 0.4, 0.4], [en, 0.5, 0.62]]),
    };
    timing();
    for (const s of [0, A('people', 0.3), A('ai', 0.5), A('time', 0.3), ba, A('humans', 0.5), A('risk', 0.4), A('trade', 0.5), en]) frame(s, 3);   // compile and upload everything before the first visible frame
  };
  /* when each block of text may be there: never on cloud, never after its picture has gone (u = progress of the middle of the screen through the section) */
  const timing = () => {
    if (!A) return;
    // on phones a block of text only comes once it has reached its band at the top of the screen, and it may stay a little longer
    const set = (id, sIn, sOut) => {
      const z = SECS.find(q => q.id === id), u = s => (s + 0.5 - z.a) / z.h;
      z.el.style.setProperty('--a', Math.max(V.small ? 0.375 / z.h : -0.03, sIn === null ? -1 : u(sIn)).toFixed(3));
      z.el.style.setProperty('--b', (sOut === null ? (V.small ? 1.03 : 0.955) : u(sOut)).toFixed(3));
    };
    for (const z of SECS) if (z.id !== 'hero' && z.id !== 'trade' && z.id !== 'end') set(z.id, null, null);
    set('people', null, A('people', V.small ? 0.2 : 0.23));                         // the text leaves with the dark roof it lies on
    set('ai', CLOUDS[0].at + 0.3, null);
    set('humans', A('humans') + 0.24, A('humans', V.small ? 1.03 : 0.985) - 0.5);  // not before the yard is there; it stays until the last blade is shut
    set('risk', null, CLOUDS[1].at - 0.56);
    set('watch', null, CLOUDS[2].at - 0.58);
    // the closing shot: on wide and desk screens the route ends above the legal lines, however many lines they take
    // (phones keep theirs on a dark band of their own)
    const last = SECS[SECS.length - 1].el;
    END = V.small || !footEl ? 0.91 : clamp(1 - (last.getBoundingClientRect().bottom - footEl.getBoundingClientRect().top) / V.h - 0.03, 0.6, 0.91);
  };

  /* the line down the central corridor of the hall, as far as its head (hd), until the building behind the hall has left the frame */
  const hallTrunk = (s, top, hd, hw) => {
    if (top > HALL.SPLIT + 2) return;
    LN.pulse = LN.back = 0;
    drawLine(hall.path, lenAtY(hall.path, hd), hw);
    if (K.yIn(s) <= 0) drawHead(0, hd, 1, hw);
  };
  /* the hall, the building behind it and the yard are one place: this draws the yard part, in its own coordinates */
  const yardLines = (yd, s, S) => {
    const L = yd.L, P = POSE;
    LN.pulse = LN.back = 0; LN.wide = V.small ? 0.1 : 0.12; LN.rod = 1;
    const hw = Math.max(lineHalf(S) * 0.7, L.CR * cam.px + 0.4), rest = L.JAW - 0.2, cut = L.YD - 0.85, yin = mix(L.YS, rest, K.yIn(s));
    let tJ = 1e9;
    for (let k = 0; k < 5; k++) {
      const hy = s < K.c1[k] ? yin : rest + (s - K.c1[k]) * K.RATE, rb = yd.lines[k], len = lenAtY(rb, hy), on = hy > L.YS + 0.3 ? 1 : 0;
      if (k === 3 && P.trip > 0) {                       // the line that trips: dark beyond the open link
        const g = 1 - ss(s, K.trip0 + 0.02, K.trip1 + 0.03);
        drawLine(rb, Math.min(len, lenAtY(rb, cut)), hw);
        LN.tail = lenAtY(rb, cut); LN.gain = g;
        if (g > 0.002) drawLine(rb, len, hw);
        LN.tail = -1e6; LN.gain = 1;
        if (hy < L.YJ1 && g > 0.002) { posAt(rb, len); drawHead(P2[0], P2[1], g, hw); }
      } else if (on) {
        drawLine(rb, len, hw);
        if (hy < L.YJ1) { posAt(rb, len); drawHead(P2[0], P2[1], 1, hw); }
      }
      if (k !== 3) tJ = Math.min(tJ, K.c1[k] + (L.YJ1 - rest) / K.RATE);
    }
    let ty = Math.min(L.YJ1 + (s - tJ) * K.RATE, L.YB[0] - 1.3);
    for (let i = 0; i < 3; i++) {
      const e = K.b0[i] + 0.9 * K.bLen;
      if (s > e) ty = Math.min(L.YB[i] - 1.3 + (s - e) * K.RATE * 1.9, i < 2 ? L.YB[i + 1] - 1.3 : 1e9);
    }
    if (ty > L.YJ1) { const tw = Math.max(hw * 1.2, L.CT * cam.px + 0.4); drawLine(yd.trunk, lenAtY(yd.trunk, ty), tw); drawHead(0, Math.min(ty, L.YEND), 1, tw); }
    LN.wide = 1; LN.rod = 0;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    shapes(yd.over, 0);                                  // the gantry crosses above the lines, and every clamp holds its conductor
  };

  /* phones: on the building behind the hall the line lies in the open, as it does on a wide screen. It comes out from under the
     band of roof that carries the text, runs down the building and becomes five there */
  const roofRun = (yd, s, S, cy, OFF, hd, hwT) => {
    const L = yd.L, band = cy - 0.14 * V.h / S, soft = band > HALL.END ? 64 * W / V.w : 0, y0 = Math.max(HALL.END, band) + 0.5 * soft / cam.px;
    if (y0 > HALL.END + L.DEEP) return;
    LN.pulse = LN.back = 0; LN.soft = soft; cam.y = cy;
    if (y0 < HALL.SPLIT) { LN.tail = lenAtY(hall.path, y0); LN.wide = mix(0.5, 0.05, ss(K.yIn(s), 0, 0.2)); hallTrunk(s, cy - 0.5 * V.h / S, hd, hwT); }
    cam.y = cy - OFF; LN.wide = 0.1; LN.rod = 1;
    const hw = Math.max(lineHalf(S) * 0.7, L.CR * cam.px + 0.4), hy = mix(L.YS, L.JAW - 0.2, K.yIn(s));
    if (hy > L.YS + 0.3) for (let k = 0; k < 5; k++) {
      const rb = yd.lines[k], len = lenAtY(rb, Math.min(hy, L.YR));
      LN.tail = lenAtY(rb, Math.max(y0 - OFF, L.YS));
      if (len <= LN.tail) continue;
      drawLine(rb, len, hw);
      if (hy < L.YR) { posAt(rb, len); drawHead(P2[0], P2[1], 1, hw); }
    }
    LN.tail = -1e6; LN.soft = 0; LN.wide = 1; LN.rod = 0; cam.y = cy;
  };

  const scenes = [
    (s, t) => {                                          // 1. THE TOWN
      const U = V.small ? V.w / 390 : mix(V.w / 2752, V.h / 1152, ss(s, 0.05, 1.25)), S = K.tZoom(s) * U, hd = K.tHead(s);
      // the camera stays on the lit roof while the line comes out of it, then catches up with its head
      posAt(town.path, Math.max(0, hd - (V.small ? 6 : 8) * (1 - ss(hd, 8, 60))));
      // wide: the roof on the right-hand third, the river under the title. phone: the lit roof and the line in the middle, the text above
      aim(P2[0], P2[1], V.small ? 0.5 : mix(0.72, 0.61, sm(s / 1.15)), K.tFy(s), S);
      HD = hd; HWD = lineHalf(S); HV[0] = -1e5; GLOW = 0.34;
      env(1, DARK, 0, t, MOONLIT);
      urban(town, t, TOWN);
      return S;
    },
    (s, t) => {                                          // 2 and 3. THE HALL, the building behind it, THE YARD: one place, one camera
      const yd = yards[V.small ? 1 : 0], L = yd.L, U = V.small ? V.w / 390 : V.w / 2752;
      const OFF = HALL.END + L.DEEP - L.YR;              // from the coordinates of the yard to those of the hall
      const Sy = (V.small ? 30 : 84) * U, Sh = K.hZoom(s) * U, e = sm((s - K.d0) / (K.d1 - K.d0));
      // the dive: the scale changes evenly while the building behind the hall comes to fill the frame
      const S = Math.exp(mix(Math.log(Sh), Math.log(Sy), e)), w = e <= 0 ? 0 : e >= 1 ? 1 : (1 - Sh / S) / (1 - Sh / Sy);
      const cy = mix(K.hY(s), OFF + K.yY(s) - ((V.small ? 0.68 : 0.53) - 0.5) * V.h / Sy, w);
      // phones: the five bays and their operating boxes fit the width only if the yard is aimed a little left of the middle
      const fx = V.small ? mix(mix(0.5, 0.458, e), 0.31, ss(s, K.pan0, K.pan1)) : mix(0.62, K.yFx(s), e);
      look(-(fx - 0.5) * V.w / S, cy, S);
      const half = 0.5 * V.h / S, top = cy - half, inHall = top < HALL.END + 0.6, inYard = cy + half > HALL.END + L.DEEP * 0.5;
      const hwT = lineHalf(S);
      GLOW = mix(0.34, 0.13, e);
      FARB = 1 - (V.small ? ss(S / U, 6, 10) : ss(S / U, 8, 18));
      // the head of the line comes in from the top, then rides at a fixed height of the screen while the camera climbs: the light
      // spreads out from it along the rows in a V. Then it runs on down the hall, every row lights up, and it stops on the building.
      const ride = cy + ((V.small ? 0.80 : Math.min(0.72, 0.30 * V.w / V.h)) - 0.5) * 2 * half;
      const ign = mix(mix(cy - half - 4, ride, ss(s, K.h0, K.h1)), 640, ss(s, K.h2, K.h3)), hd = Math.min(ign, HALL.SPLIT);
      if (inHall) {
        // the two tests come down the hall with the camera: a row is judged as its ladder crosses a line a little below the middle of the screen
        const front = cy + (V.small ? 0.4 : 0.24) * half;
        HV[0] = ign; HV[1] = 1.2; HV[2] = mix(front, 420, ss(s, K.f1a, K.f1b)); HV[3] = mix(front, 420, ss(s, K.f2a, K.f2b));
        env(mix(0.5, 0.14, ss(S / U, 22, 100)), DARK, Math.max(0.8, 0.34 * hwT), t, INDOORS);
        urban(hall, t, HALLO);
      }
      if (inYard) {
        cam.y = cy - OFF;
        // the six floodlights nearest to the camera (those further away do not reach the frame)
        const ls = L.lamps;
        let i0 = 0;
        while (i0 + 6 < ls.length && Math.abs(ls[i0][1] - cam.y) > Math.abs(ls[i0 + 6][1] - cam.y)) i0++;
        for (let i = 0; i < 6; i++) { const q = ls[i0 + i]; LAMP[i * 4] = q[0]; LAMP[i * 4 + 1] = q[1]; LAMP[i * 4 + 2] = q[2]; LAMP[i * 4 + 3] = q[3]; }
        // the moving parts: five blades, the link that opens, three breakers
        const P = POSE;
        for (let k = 0; k < 5; k++) { P.blade[k] = sm((s - K.c0[k]) / (K.c1[k] - K.c0[k])); P.seal[k] = clamp((s - K.c1[k]) / 0.1); }
        P.trip = ss(s, K.trip0, K.trip1); P.stop = clamp((s - K.stop0) / (K.stop1 - K.stop0));
        for (let i = 0; i < 3; i++) {
          const f = (s - K.b0[i]) / K.bLen;
          P.dial[i] = ss(f, 0.0, 0.30); P.lock[i] = ss(f, 0.28, 0.38); P.charge[i] = ss(f, 0.36, 0.62); P.close[i] = ss(f, 0.64, 0.90);
        }
        L.pose(P, yd.db.data, yd.dt.data, yd.dl.data, yd.tpl);
        yd.db.n = L.nb; yd.dt.n = L.nt; yd.dl.n = L.nl; upload(yd.db); upload(yd.dt); upload(yd.dl);
        HV[0] = -1e5;
        env(0.45, LAMP, 0, t, FLOODLIT);
        YARDO.db = yd.db; YARDO.dt = yd.dt; YARDO.clip = inHall ? (HALL.END + L.DEEP * 0.5 - top) * cam.px : 0;
        urban(yd, t, YARDO);
        lights(yd.dl, 2, 1, t);                          // the lamp over a rating plate whose contact has closed
        if (V.small) yardLines(yd, s, S);                // phones: the lines come out from under the building
        cam.y = cy;
      }
      if (V.small) { gl.enable(gl.BLEND); hallTrunk(s, top, hd, hwT); }
      // the roofs that stay on, and the shadow of their edge
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const u = use(PR.roof);
      view(u, t);
      gl.uniform4f(u.uRoof, HALL.END, HALL.END + L.DEEP, L.XW, V.small ? 1 : 0);
      gl.uniform4f(u.uCut, V.small ? 0.36 * H : (Math.min(0.05 * V.w, 96) + Math.min(0.34 * V.w, 880) + 28) * W / V.w, 6, 13, V.small ? 1e5 : 118);
      quad();
      if (inYard) {                                      // what stands on the building; wide: the line is carried over it in the open, and becomes five there
        cam.y = cy - OFF;
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); shapes(yd.roof, 1);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); shapes(yd.roof, 0);
        if (V.small) roofRun(yd, s, S, cy, OFF, hd, hwT); else yardLines(yd, s, S);
        cam.y = cy;
      }
      if (!V.small) hallTrunk(s, top, hd, hwT);
      return S;
    },
    (s, t) => {                                          // 4. THE COAST
      const U = V.small ? V.w / 390 : V.h / 1152, S = (V.small ? 0.62 : 1.15) * U, y = K.cY(s);
      posAt(coast.path, lenAtY(coast.path, y));
      // phones: the avenue in the middle of the screen, then the line well to the right, beside the text that lies on the water
      aim(P2[0], P2[1], K.cFx(s), V.small ? 0.30 : 0.36, S);
      COAST.glitX = P2[0] + 120; COAST.calm = V.small ? 0 : 0.68;
      const tr = A('trade'), wa = A('watch');
      LN.pulse = ss(s, tr + 1.0, tr + 1.35); LN.phase = t * 230; LN.gap = 170; LN.back = ss(s, wa - 0.1, wa + 0.3); LN.backPhase = t * 150;
      HD = lenAtY(coast.path, K.cHead(s)); HWD = lineHalf(S); HV[0] = -1e5; GLOW = 0.34;
      env(1, DARK, 0, t, MOONLIT);
      urban(coast, t, COAST);
      return S;
    },
    (s, t) => {                                          // closing: THE REGION
      // the pull back ends on the whole route: the roof where it began 7.5 % from the top, its end in the far quarter at END,
      // above the legal lines (span = metres from the top of the screen to the bottom)
      const e = clamp((s - K.r0) / (K.r1 - K.r0)), span = ROUTE / (END - 0.075);
      const S = Math.exp(mix(Math.log(0.105), Math.log(1152 / span), e)) * V.h / 1152, y = mix(13200, 0.425 * span, e);
      look(-((V.small ? 0.86 : 0.62) - 0.5) * V.w / S, y, S);
      const u = use(PR.region);
      gl.disable(gl.BLEND);
      view(u, t);
      gl.uniform4f(u.uReg, ROUTE, t * 900, 0, 0);
      gl.uniform1f(u.uLine, lineHalf(S) * 0.85);
      quad();
      gl.enable(gl.BLEND);
      GLOW = 0.34;
      return S;
    },
  ];

  const NICE = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const chart = (S, on) => {                             // the scale bar
    let L = NICE[0];
    for (const n of NICE) if (n * S <= 150) L = n;
    const wpx = Math.round(L * S);
    if (wpx !== chartW) { chartW = wpx; chartBar.style.width = wpx + 'px'; }
    if (L !== chartL) { chartL = L; chartLab.textContent = L >= 1000 ? L / 1000 + '\u00a0km' : L + '\u00a0m'; }
    if (on !== chartOn) { chartOn = on; chartEl.classList.toggle('on', on); }
    return L;
  };

  function frame(s, t) {
    if (!K || !RT) return;
    let k = 0, ci = 0;
    while (k < CLOUDS.length && s >= CLOUDS[k].at) k++;
    for (let i = 1; i < CLOUDS.length; i++) if (Math.abs(s - CLOUDS[i].at) < Math.abs(s - CLOUDS[ci].at)) ci = i;
    const C = CLOUDS[ci], dc = s - C.at, cloud = Math.abs(dc) * C.v < C.core + C.edge + 0.72;
    gl.bindFramebuffer(gl.FRAMEBUFFER, RT.scene.fb);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noise);
    const S = scenes[k](s, t);
    const L = chart(S, Math.abs(dc) * C.v > C.core + 0.5 && Math.abs(s - (K.d0 + K.d1) / 2) > (K.d1 - K.d0) / 2 && s < A('end') - 0.7);

    // glow: down to 1/16, back up
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1);
    let u = use(PR.down), src = RT.scene;
    gl.uniform1i(u.uTex, 1);
    for (let i = 0; i < RT.glow.length; i++) {
      const d = RT.glow[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform3f(u.uT, 1 / src.w, 1 / src.h, i === 0 ? 0.55 : 0);
      quad(); src = d;
    }
    u = use(PR.up);
    gl.uniform1i(u.uTex, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = RT.glow.length - 1; i > 0; i--) {
      const d = RT.glow[i - 1], sr = RT.glow[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, d.w, d.h);
      gl.bindTexture(gl.TEXTURE_2D, sr.tex);
      gl.uniform3f(u.uT, 1 / sr.w, 1 / sr.h, 1);
      quad();
    }
    gl.disable(gl.BLEND);

    // final pass to the screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    u = use(PR.final);
    gl.bindTexture(gl.TEXTURE_2D, RT.scene.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, RT.glow[0].tex);
    gl.uniform1i(u.uScene, 1); gl.uniform1i(u.uBloom, 2); gl.uniform1i(u.uSky, 4);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform4f(u.uCloud, -dc * C.v, t, cloud ? 1 : 0, 1.0);
    if (cloud) {                                         // the window this cloud takes out of the baked deck: forms of its own size, drawn out along the wind
      const q = C.size / (SKY > 1024 ? 2.5 : 1.25), cs = Math.cos(C.ang), sn = Math.sin(C.ang), g = 1 - 1 / C.stretch;
      CM[0] = q * (1 - g * cs * cs); CM[1] = CM[2] = -q * g * cs * sn; CM[3] = q * (1 - g * sn * sn);
      gl.uniformMatrix2fv(u.uCm, false, CM);
      gl.uniform2f(u.uCo, C.off[0], C.off[1]);
      gl.uniform4f(u.uCk, C.core, C.edge, C.soft, C.gain);
    }
    if (V.small) gl.uniform4f(u.uPlate, K.plate(s), 0.36, 0.58, 1); else gl.uniform4f(u.uPlate, K.plate(s), 0.27, 0.55, 0);
    gl.uniform4f(u.uTick, cam.y, cam.px, L / 5, k === 3 ? 0 : 0.8);
    gl.uniform4f(u.uFx, GLOW, 0.2, (V.small ? 5 : 9) * W / V.w, (V.small ? 0.93 : 0.72) * ss(s, A('end') - 0.5, A('end')));
    gl.uniform1f(u.uFoot, V.small ? 0.60 : 0.72);
    quad();
  }
  return { resize, frame, start, atlas, layout, timing };
}
