/* BEAM — the hardware, drawn once in 2D at device resolution and used as textures.
   Everything is drawn in CSS px on a canvas scaled by dpr; U = px per world unit. Each part returns
   { cv, x, y, w, h } with its rectangle in world units (x from the axis). On desktop the large engraved words are
   sheets of their own (S.words): beam.js fades them out when they pass under the fixed header. */
import { rng } from './core.js';

export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

export function kit(v) {
  const U = v.h, dpr = v.dpr, pad = Math.min(96, Math.max(22, 0.05 * v.w)) / v.h;   // pad: the page margin, in world units
  // bead-blasted surface: fine neutral speckle, tiled
  const sp = document.createElement('canvas');
  sp.width = sp.height = 192;
  const sg = sp.getContext('2d'), id = sg.createImageData(192, 192), r = rng(5);
  for (let i = 0; i < id.data.length; i += 4) {
    const a = r(), b = a > 0.5 ? 255 : 0;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = b;
    id.data[i + 3] = Math.abs(a - 0.5) * 2 * 46;
  }
  sg.putImageData(id, 0, 0);

  const sheet = (x, y, w, h, k = 1) => {               // canvas for the world rectangle (x, y, w, h), k times finer
    const cv = document.createElement('canvas'), d = dpr * k;
    cv.width = Math.max(2, Math.ceil(w * U * d)); cv.height = Math.max(2, Math.ceil(h * U * d));
    const g = cv.getContext('2d');
    g.setTransform(d, 0, 0, d, -x * U * d, -y * U * d);
    return { cv, g, x, y, w: cv.width / (U * d), h: cv.height / (U * d) };
  };
  const grain = (g, alpha) => {                        // call inside a clip
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = alpha;
    g.fillStyle = g.createPattern(sp, 'repeat');
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.restore();
  };
  // a machined piece: body gradient, speckle, one hard rim light from above, a dark lower edge
  const metal = (g, path, y0, y1, o = {}) => {
    const tone = o.tone || ['#d3d8de', '#b4bbc3', '#959da6', '#7e868f', '#666d76'];
    g.save();
    if (o.shadow !== false) { g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 26; g.shadowOffsetY = 12 * dpr; }
    g.fillStyle = '#8b929a';
    g.fill(path, 'evenodd');
    g.restore();
    g.save();
    g.clip(path, 'evenodd');
    const lg = g.createLinearGradient(0, y0, 0, y1);
    [0, 0.06, 0.5, 0.93, 1].forEach((t, i) => lg.addColorStop(t, tone[i]));
    g.fillStyle = lg;
    g.fillRect(-1e4, y0 - 50, 2e4, y1 - y0 + 100);
    grain(g, o.grain ?? 0.55);
    g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeStyle = 'rgba(255,255,255,.07)'; g.save(); g.translate(0, 4); g.stroke(path); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.10)'; g.save(); g.translate(0, -4); g.stroke(path); g.restore();
    g.lineWidth = 3.2; g.strokeStyle = o.rim || 'rgba(255,255,255,.82)'; g.save(); g.translate(0, 1.3); g.stroke(path); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.save(); g.translate(0, -1.3); g.stroke(path); g.restore();
    g.restore();
  };
  const screw = (g, x, y, r) => {                      // black socket-head screw in its counterbore
    let rg = g.createRadialGradient(x, y - r * 0.4, r * 0.2, x, y, r * 1.5);
    rg.addColorStop(0, '#30343a'); rg.addColorStop(1, '#5d646c');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r * 1.42, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, r * 1.42, 3.5, 6); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x, y, r * 1.42, 0.4, 2.8); g.stroke();
    rg = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
    rg.addColorStop(0, '#3b3f45'); rg.addColorStop(0.7, '#17191c'); rg.addColorStop(1, '#0b0c0e');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r * 0.93, 3.6, 5.4); g.stroke();
    g.fillStyle = '#040506'; g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos(i * 1.0472) * r * 0.5, y + Math.sin(i * 1.0472) * r * 0.5);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath();
    g.moveTo(x + r * 0.5, y); g.lineTo(x + r * 0.25, y + r * 0.433); g.lineTo(x - r * 0.25, y + r * 0.433); g.stroke();
  };
  // white-filled engraving
  const engrave = (g, s, x, y, px, o = {}) => {
    g.save();
    g.font = `500 ${px}px ${MONO}`;
    g.textAlign = o.align || 'left'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = (o.track ?? 0.18) + 'em';
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(s, x, y - 1.1);
    g.fillStyle = o.color || 'rgba(252,253,255,.97)'; g.fillText(s, x, y);
    g.restore();
  };
  const mg = document.createElement('canvas').getContext('2d');
  const textW = (s, px, track = 0.18) => {             // width of an engraved word
    mg.font = `500 ${px}px ${MONO}`;
    if ('letterSpacing' in mg) mg.letterSpacing = track + 'em';
    return mg.measureText(s).width;
  };
  const fit = (s, px, max, track) => Math.min(px, px * max / textW(s, px, track));   // the size at which it fits in max
  // an engraved word as a sheet of its own (x, y, px in CSS px like engrave)
  const word = (s, x, y, px, o = {}) => {
    const w = textW(s, px, o.track), x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
    const S = sheet((x0 - 6) / U, (y - px) / U, (w + 12) / U, 2 * px / U);
    engrave(S.g, s, x, y, px, o);
    return S;
  };
  // a milled pocket, dark, so that a small engraved word stays legible on bright metal
  const pocket = (g, x, y, w, h) => {
    g.save();
    g.fillStyle = 'rgba(16,19,24,.9)'; g.beginPath(); g.roundRect(x, y, w, h, 3); g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(0,0,0,.65)'; g.beginPath(); g.moveTo(x + 2, y + 0.75); g.lineTo(x + w - 2, y + 0.75); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(x + 2, y + h + 0.75); g.lineTo(x + w - 2, y + h + 0.75); g.stroke();
    g.restore();
  };
  const ticks = (g, x0, y, n, step, len, down = 1, color = 'rgba(250,252,255,.9)') => {
    g.save(); g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath();
    for (let i = 0; i <= n; i++) { const l = i % 10 === 0 ? len * 1.9 : i % 5 === 0 ? len * 1.4 : len; g.moveTo(x0 + i * step, y); g.lineTo(x0 + i * step, y + down * l); }
    g.stroke(); g.restore();
  };
  // glass in section: pale body, bright edges (the rod)
  const glass = (g, path, y0, y1, o = {}) => {
    g.save();
    g.clip(path);
    const lg = g.createLinearGradient(0, y0, 0, y1);
    lg.addColorStop(0, `rgba(214,230,242,${o.a0 ?? 0.30})`); lg.addColorStop(0.5, `rgba(190,210,226,${o.a1 ?? 0.15})`); lg.addColorStop(1, `rgba(214,230,242,${o.a2 ?? 0.24})`);
    g.fillStyle = lg; g.fillRect(-1e4, y0 - 50, 2e4, y1 - y0 + 100);
    g.lineJoin = 'round';
    g.lineWidth = 26; g.strokeStyle = 'rgba(225,240,250,.07)'; g.stroke(path);
    g.lineWidth = 9; g.strokeStyle = 'rgba(232,244,252,.14)'; g.stroke(path);
    g.restore();
    g.save(); g.lineJoin = 'round'; g.lineWidth = o.edge ?? 2; g.strokeStyle = 'rgba(240,248,255,.9)'; g.stroke(path); g.restore();
  };
  // a piece of glass lying on the table (the lenses): a dark body, the bench seen through it at another scale,
  // dark edges, a soft reflection under the upper face. No outline: only a dim rim.
  const crystal = (g, path, y0, y1, xm, mag) => {
    const cy = (y0 + y1) / 2, gs = 0.05, rh = 0.0062 * mag * U;
    g.save();
    g.clip(path);
    let lg = g.createLinearGradient(0, y0 * U, 0, y1 * U);
    lg.addColorStop(0, 'rgba(32,42,54,.92)'); lg.addColorStop(0.5, 'rgba(10,14,19,.94)'); lg.addColorStop(1, 'rgba(24,32,42,.92)');
    g.fillStyle = lg; g.fillRect(-1e4, (y0 - 1) * U, 2e4, (y1 - y0 + 2) * U);
    for (let j = Math.floor(((y0 - cy) / mag + cy) / gs) - 1; (j + 0.5) * gs < (y1 - cy) / mag + cy + gs; j++) {
      for (let i = Math.floor(-xm / mag / gs) - 1; (i + 0.5) * gs < xm / mag + gs; i++) {
        const x = (i + 0.5) * gs * mag * U, y = (cy + ((j + 0.5) * gs - cy) * mag) * U;
        g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); g.arc(x, y, rh, 0, 7); g.fill();
        g.strokeStyle = 'rgba(176,196,216,.3)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, rh * 1.3, 0.3, 1.9); g.stroke();
      }
    }
    lg = g.createLinearGradient(0, y0 * U, 0, (y0 + (y1 - y0) * 0.46) * U);
    lg.addColorStop(0, 'rgba(198,218,238,.26)'); lg.addColorStop(1, 'rgba(198,218,238,0)');
    g.fillStyle = lg; g.fillRect(-1e4, (y0 - 1) * U, 2e4, (y1 - y0 + 2) * U);
    lg = g.createLinearGradient(0, (y1 - (y1 - y0) * 0.22) * U, 0, y1 * U);
    lg.addColorStop(0, 'rgba(198,218,238,0)'); lg.addColorStop(1, 'rgba(198,218,238,.11)');
    g.fillStyle = lg; g.fillRect(-1e4, (y0 - 1) * U, 2e4, (y1 - y0 + 2) * U);
    g.lineJoin = 'round';
    g.lineWidth = 0.05 * U; g.strokeStyle = 'rgba(0,0,0,.26)'; g.stroke(path);
    g.lineWidth = 0.018 * U; g.strokeStyle = 'rgba(0,0,0,.42)'; g.stroke(path);
    g.restore();
    g.save(); g.lineJoin = 'round'; g.lineWidth = 1.5; g.strokeStyle = 'rgba(150,176,200,.5)'; g.stroke(path); g.restore();
  };
  return { U, dpr, pad, sheet, grain, metal, screw, engrave, textW, fit, word, pocket, ticks, glass, crystal };
}

/* ---- entrance plate: two heavy jaws, a hardened insert on each, the opening on the axis ---- */
export function plate(K, L, D, tr) {
  const U = K.U, a = D.shaft + 0.004, y0 = L.plate0, y1 = L.plate1;
  const S = K.sheet(L.xl - 0.02, y0 - 0.03, L.wu + 0.04, y1 - y0 + 0.09), g = S.g;
  for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1);
    const p = new Path2D();
    p.moveTo(-9 * U, y0 * U); p.lineTo(-(a + 0.075) * U, y0 * U); p.lineTo(-a * U, (y0 + 0.075) * U); p.lineTo(-a * U, (y0 + 0.125) * U);
    p.lineTo(-(a + 0.04) * U, y1 * U); p.lineTo(-9 * U, y1 * U); p.closePath();
    K.metal(g, p, y0 * U, y1 * U);
    // the ground-steel insert that makes the edge
    const q = new Path2D();
    q.moveTo(-(a + 0.24) * U, (y0 + 0.052) * U); q.lineTo(-(a + 0.026) * U, (y0 + 0.052) * U); q.lineTo(-(a + 0.0015) * U, (y0 + 0.077) * U);
    q.lineTo(-(a + 0.0015) * U, (y0 + 0.123) * U); q.lineTo(-(a + 0.012) * U, (y0 + 0.136) * U); q.lineTo(-(a + 0.24) * U, (y0 + 0.136) * U); q.closePath();
    K.metal(g, q, (y0 + 0.052) * U, (y0 + 0.136) * U, { tone: ['#eef1f4', '#d9dee3', '#c3c9d0', '#aeb5bd', '#8d949c'], grain: 0.25, shadow: false });
    K.screw(g, -(a + 0.085) * U, (y0 + 0.094) * U, 0.0105 * U);
    K.screw(g, -(a + 0.195) * U, (y0 + 0.094) * U, 0.0105 * U);
    for (let x = a + 0.42; x < 4; x += 0.5) { K.screw(g, -x * U, (y0 + 0.06) * U, 0.015 * U); K.screw(g, -x * U, (y1 - 0.06) * U, 0.015 * U); }
    g.restore();
  }
  K.ticks(g, (a + 0.05) * U, (y1 - 0.012) * U, 30, 0.008 * U, -0.012 * U);
  K.ticks(g, -(a + 0.05 + 0.24) * U, (y1 - 0.012) * U, 30, 0.008 * U, -0.012 * U);
  if (!L.small) {
    // the firm's name, as on the exit plate at the other end: between two columns of screws. Where the window is too
    // narrow for that, it starts at the page margin like the other large words and runs between the two rows of screws
    const lines = [['VMV SYSTEMATICS', y0 + 0.108, Math.max(16, 0.026 * U)], [tr('PROPRIETARY TRADING', 'TRADING POUR COMPTE PROPRE'), y0 + 0.157, Math.max(13, 0.0165 * U)]];
    const x = -(a + 0.475) * U, x0 = (L.xl + K.pad) * U, room = -(a + 0.285) * U - x0;
    if (lines.every(([s, , px]) => x - K.textW(s, px) >= x0)) S.words = lines.map(([s, y, px]) => K.word(s, x, y * U, px, { align: 'right' }));
    else S.words = lines.map(([s, y, px]) => [s, y, K.fit(s, px, room)]).filter(q => q[2] >= 12).map(([s, y, px]) => K.word(s, x0, y * U, px));
  }
  return S;
}

/* ---- the glass rod and the arm that carries it in from the right edge ---- */
export function rod(K, L, D, tr) {
  const U = K.U, R = L.rodR, cy = L.rodY, a = D.shaft + 0.006;
  const top = cy - 0.165, bot = cy + 0.152, lx = -0.30;
  const S = K.sheet(lx - 0.05, top - 0.03, L.xr - lx + 0.09, bot - top + 0.1), g = S.g;
  const p = new Path2D();
  p.roundRect(lx * U, top * U, 9 * U, (bot - top) * U, 0.05 * U);
  p.moveTo((R + 0.013) * U, cy * U); p.arc(0, cy * U, (R + 0.013) * U, 0, Math.PI * 2);
  const hole = new Path2D();                               // entrance channel and exit throat, cut out of the body
  hole.rect(-a * U, (top - 0.05) * U, 2 * a * U, (cy - top + 0.05) * U);
  hole.moveTo(-0.04 * U, (cy + 0.085) * U); hole.lineTo(-0.125 * U, (bot + 0.02) * U); hole.lineTo(0.125 * U, (bot + 0.02) * U); hole.lineTo(0.04 * U, (cy + 0.085) * U); hole.closePath();
  K.metal(g, p, top * U, bot * U);
  // a recessed track along the arm, its screws, the engraving
  g.save();
  g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0.2 * U, (cy - 0.062) * U); g.lineTo(9 * U, (cy - 0.062) * U); g.moveTo(0.2 * U, (cy + 0.062) * U); g.lineTo(9 * U, (cy + 0.062) * U); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(0.2 * U, (cy - 0.062) * U + 2); g.lineTo(9 * U, (cy - 0.062) * U + 2); g.moveTo(0.2 * U, (cy + 0.062) * U + 2); g.lineTo(9 * U, (cy + 0.062) * U + 2); g.stroke();
  g.restore();
  for (let x = 0.32; x < 4; x += 0.42) K.screw(g, x * U, cy * U, 0.016 * U);
  for (const [sx, sy] of [[-0.215, -0.105], [-0.215, 0.095], [0.165, -0.115], [0.165, 0.105]]) K.screw(g, sx * U, (cy + sy) * U, 0.0125 * U);
  if (!L.small) {
    const s = tr('ONE QUESTION', 'UNE QUESTION');
    S.words = [K.word(s, 0.225 * U, (cy - 0.112) * U, K.fit(s, 0.03 * U, (L.xr - K.pad - 0.225) * U))];
  }
  K.ticks(g, -0.27 * U, (cy + 0.01) * U, 10, 0.008 * U, 0.011 * U);
  // cut the light path, then give the cut its edges
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(hole); g.restore();
  g.save(); g.clip(p, 'evenodd');
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.75)'; g.save(); g.translate(1.4, 0); g.stroke(hole); g.restore();
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.save(); g.translate(-1.4, 0); g.stroke(hole); g.restore();
  g.restore();
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(hole); g.restore();
  // the rod, seen end-on
  const c = new Path2D(); c.arc(0, cy * U, R * U, 0, Math.PI * 2);
  K.glass(g, c, (cy - R) * U, (cy + R) * U, { a0: 0.34, a1: 0.10, a2: 0.26, edge: 2.4 });
  g.save();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.011 * U; g.lineCap = 'round';
  g.beginPath(); g.arc(0, cy * U, R * U * 0.86, 3.5, 4.5); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 0.006 * U;
  g.beginPath(); g.arc(0, cy * U, R * U * 0.9, 0.5, 1.5); g.stroke();
  g.restore();
  return S;
}

const STEEL = ['#eef1f4', '#d9dee3', '#c3c9d0', '#aeb5bd', '#8d949c'];
const GRAPHITE = { tone: ['#5a616a', '#474d55', '#3a3f46', '#2f3339', '#25282d'], grain: 0.4, rim: 'rgba(255,255,255,.55)' };

/* a machined bar across the frame: openings cut right through it (with a chamfered mouth towards the light),
   windows, and on desktop an optional left end (the bar then comes in from the right edge) */
function crossbar(K, L, y0, y1, o = {}) {
  const U = K.U, x0 = o.x0 ?? -9, ch = o.chamfer ?? 0.022, c = 0.03;
  const S = K.sheet(L.xl - 0.02, y0 - 0.03, L.wu + 0.04, y1 - y0 + 0.09), g = S.g;
  const p = new Path2D();
  if (x0 > -8) { p.moveTo((x0 + c) * U, y0 * U); p.lineTo(9 * U, y0 * U); p.lineTo(9 * U, y1 * U); p.lineTo((x0 + c) * U, y1 * U); p.lineTo(x0 * U, (y1 - c) * U); p.lineTo(x0 * U, (y0 + c) * U); p.closePath(); }
  else p.rect(-9 * U, y0 * U, 18 * U, (y1 - y0) * U);
  for (const [a, b] of o.cuts || []) {
    p.moveTo((a - ch) * U, y0 * U); p.lineTo(a * U, (y0 + ch) * U); p.lineTo(a * U, y1 * U); p.lineTo(b * U, y1 * U); p.lineTo(b * U, (y0 + ch) * U); p.lineTo((b + ch) * U, y0 * U); p.closePath();
  }
  for (const w of o.windows || []) p.rect(w[0] * U, w[1] * U, w[2] * U, w[3] * U);
  K.metal(g, p, y0 * U, y1 * U, o.metal);
  return S;
}
// the firm's word, engraved large in the solid left part of a piece (desktop): a sheet of its own
export function bigWord(K, L, s, yc, right, px = 0.062) {
  const x = (L.xl + K.pad) * K.U;
  return K.word(s, x, yc * K.U, K.fit(s, px * K.U, right * K.U - x));
}
// on phones: a small word in a milled pocket, centred on (x, y), at most max wide
function smallWord(K, g, s, x, y, max) {
  const U = K.U, track = K.textW(s, 14, 0.16) > max * U ? 0.06 : 0.16, w = K.textW(s, 14, track);
  const x0 = x * U - w / 2 + track * 7;                    // the trailing space of the last letter does not count
  K.pocket(g, x0 - 7, y * U - 12, w - track * 14 + 14, 24);
  K.engrave(g, s, x0, y * U, 14, { track });
  return (w / 2 + 7) / U;                                  // half-width of the pocket
}
export const fibreX = L => Array.from({ length: L.NF }, (_, i) => (i / (L.NF - 1) - 0.5) * 2 * L.fibW);
const barX0 = L => (L.small ? -9 : -L.fibW - (L.narrow ? 0.05 : 0.11));
// a word on one of the bars of the ribbon: to the right of the fibres on desktop, in a pocket on phones
function barWord(K, L, S, s, y) {
  if (L.small) { smallWord(K, S.g, s, 0, y, 0.4); return; }
  const U = K.U, x = L.fibW + 0.085, max = (L.xr - K.pad - x) * U, px = K.fit(s, 0.03 * U, max), cut = s.indexOf(' ', s.length / 2 - 2);
  if (px >= 18 || cut < 0) { S.words = [K.word(s, x * U, y * U, px)]; return; }
  const a = s.slice(0, cut), b = s.slice(cut + 1), p2 = Math.min(K.fit(a, 0.03 * U, max), K.fit(b, 0.03 * U, max));   // too long for one line at a legible size: two
  S.words = [K.word(a, x * U, y * U - p2 * 0.68, p2), K.word(b, x * U, y * U + p2 * 0.68, p2)];
}

/* ---- the long glass bar: flat face towards the fan, large facets towards the curtain. Each facet is a block of
        glass: dark behind its riser, lighter towards the face the rays leave by, and only that face is drawn bright ---- */
export function bar(K, L, D) {
  const U = K.U, y0 = L.barY, yM = y0 + D.tMax, sp = L.sp;
  const S = K.sheet(L.xl - 0.02, y0 - 0.02, L.wu + 0.04, D.tMax + 0.07), g = S.g;
  // the teeth, left to right: left of the axis a tooth ends with its tip, right of it a tooth begins with it
  const teeth = [];
  let cur = [];
  D.rays.forEach((r, i) => {
    const left = i < D.m;
    if (!left && r.tip && cur.length) { teeth.push(cur); cur = []; }
    cur.push([r.x4, r.y4]);
    if (left && r.tip) { teeth.push(cur); cur = []; }
  });
  if (cur.length) teeth.push(cur);
  const n = teeth.length, edge = [teeth[0][0][0] - 8 * sp];
  for (let k = 1; k < n; k++) {
    const a = teeth[k - 1], tip = a[a.length - 1];
    edge.push(tip[0] < 0 ? tip[0] + 0.4 * sp : teeth[k][0][0] - 0.4 * sp);          // a riser stands just behind each tip
  }
  edge.push(teeth[n - 1][teeth[n - 1].length - 1][0] + 8 * sp);
  const face = (t, x) => {
    if (t.length < 2) return t[0][1];
    let i = 0;
    while (i < t.length - 2 && x > t[i + 1][0]) i++;
    return Math.max(y0 + 0.012, t[i][1] + (t[i + 1][1] - t[i][1]) * (x - t[i][0]) / (t[i + 1][0] - t[i][0]));
  };
  teeth.forEach((t, k) => {
    const xa = edge[k], xb = edge[k + 1], mid = (xa + xb) / 2, cap = xa < 0 && xb > 0;
    const p = new Path2D(), f = new Path2D();
    p.moveTo(xa * U, y0 * U); p.lineTo(xb * U, y0 * U); p.lineTo(xb * U, face(t, xb) * U);
    f.moveTo(xb * U, face(t, xb) * U);
    for (let i = t.length - 1; i >= 0; i--) if (t[i][0] > xa && t[i][0] < xb) { p.lineTo(t[i][0] * U, t[i][1] * U); f.lineTo(t[i][0] * U, t[i][1] * U); }
    p.lineTo(xa * U, face(t, xa) * U); f.lineTo(xa * U, face(t, xa) * U);
    p.closePath();
    g.save(); g.clip(p);
    let lg = g.createLinearGradient(0, y0 * U, 0, yM * U);
    lg.addColorStop(0, 'rgba(120,140,158,.72)'); lg.addColorStop(0.14, 'rgba(42,52,64,.86)'); lg.addColorStop(0.6, 'rgba(20,26,34,.9)'); lg.addColorStop(1, 'rgba(30,39,50,.88)');
    g.fillStyle = lg; g.fillRect(xa * U - 2, (y0 - 1) * U, (xb - xa) * U + 4, (D.tMax + 2) * U);
    // dark behind the riser
    const w = Math.min((xb - xa) * 0.6, 0.11);
    for (const [x, d] of cap ? [[xa, 1], [xb, -1]] : [[mid < 0 ? xb : xa, mid < 0 ? -1 : 1]]) {
      lg = g.createLinearGradient(x * U, 0, (x + d * w) * U, 0);
      lg.addColorStop(0, `rgba(2,4,7,${cap ? 0.4 : 0.82})`); lg.addColorStop(1, 'rgba(2,4,7,0)');
      g.fillStyle = lg; g.fillRect(Math.min(x, x + d * w) * U, (y0 + 0.03) * U, w * U, (D.tMax + 2) * U);   // from under the strap down
    }
    // lighter towards the face the rays leave by
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,244,224,.012)';
    for (let lw = 0.12; lw > 0.004; lw *= 0.87) { g.lineWidth = lw * U; g.stroke(f); }
    g.restore();
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 1.8; g.strokeStyle = 'rgba(255,250,238,.82)';
    g.beginPath(); t.forEach((q, i) => (i ? g.lineTo(q[0] * U, q[1] * U) : g.moveTo(q[0] * U, q[1] * U))); g.stroke();
    g.restore();
  });
  // the flat face catches the fan: a soft band, not a line
  const lg = g.createLinearGradient(0, y0 * U, 0, (y0 + 0.014) * U);
  lg.addColorStop(0, 'rgba(222,236,248,.42)'); lg.addColorStop(1, 'rgba(222,236,248,0)');
  g.fillStyle = lg; g.fillRect(-9 * U, y0 * U, 18 * U, 0.014 * U);
  return S;
}
/* the strap that holds the bar down: it lies over the glass, so the light passes beneath it */
export function strap(K, L, tr) {
  const U = K.U, y0 = L.barY + 0.022, y1 = y0 + 0.082, ym = (y0 + y1) / 2, S = crossbar(K, L, y0, y1), g = S.g;
  const s = tr('HUNDREDS OF CANDIDATES', 'DES CENTAINES DE CANDIDATS');
  if (L.small) {
    const hw = smallWord(K, g, s, 0, ym, 0.33);
    for (const m of [-1, 1]) K.screw(g, m * (hw + 0.028) * U, ym * U, 0.012 * U);
    return S;
  }
  const x = 0.17, px = K.fit(s, 0.034 * U, (L.xr - K.pad - x) * U), end = x + K.textW(s, px) / U;
  for (let sx = L.xl + 0.12; sx < L.xr; sx += 0.46) if (sx < x - 0.05 || sx > end + 0.04) K.screw(g, sx * U, ym * U, 0.013 * U);
  S.words = [K.word(s, x * U, ym * U, px)];
  return S;
}

/* ---- the stack. First slab: light aluminium, a few openings; what does not meet one ends on it ---- */
export function slab1(K, L, F, tr) {
  const U = K.U, y0 = L.s1, y1 = L.s1b, S = crossbar(K, L, y0, y1, { cuts: F.bands }), g = S.g;
  const s = tr('UNSEEN HISTORY', 'HISTORIQUE JAMAIS VU'), xw = (F.xs[0] + F.xs[1]) / 2;
  const clear = x => F.bands.every(b => x < b[0] - 0.05 || x > b[1] + 0.05) && (!L.small || Math.abs(x - xw) > 0.04);
  for (let x = L.xl + (L.small ? 0.04 : 0.1); x < L.xr; x += L.small ? 0.075 : 0.3) if (clear(x)) { K.screw(g, x * U, (y0 + 0.06) * U, 0.014 * U); K.screw(g, x * U, (y1 - 0.06) * U, 0.014 * U); }
  if (L.small) {                                            // upright, between two openings
    g.save(); g.translate(xw * U, (y0 + y1) / 2 * U); g.rotate(-Math.PI / 2);
    smallWord({ ...K, U: 1 }, g, s, 0, 0, (y1 - y0 - 0.03) * U);
    g.restore();
  } else S.words = [bigWord(K, L, s, (y0 + y1) / 2, -L.S - 0.11)];
  K.ticks(g, (L.small ? F.xs[1] + 0.05 : L.xr - 0.36) * U, (y1 - 0.014) * U, L.small ? 10 : 40, 0.008 * U, -0.012 * U);
  return S;
}
/* second slab: a block of dark glass (drawn under the light), strapped down by a frame (drawn over it) */
export function slab2g(K, L) {
  const U = K.U, y0 = L.s2 + 0.02, y1 = L.s2b - 0.02, xg = L.small ? L.xl - 0.02 : -L.S - 0.1;
  const S = K.sheet(xg, y0, L.xr + 0.02 - xg, y1 - y0), g = S.g;
  const lg = g.createLinearGradient(0, y0 * U, 0, y1 * U);
  lg.addColorStop(0, 'rgba(98,114,132,.60)'); lg.addColorStop(0.2, 'rgba(50,61,74,.74)'); lg.addColorStop(1, 'rgba(20,25,32,.88)');
  g.fillStyle = lg; g.fillRect(xg * U, y0 * U, 9 * U, (y1 - y0) * U);
  g.fillStyle = 'rgba(206,224,242,.07)';
  for (const f of [0.34, 0.37, 0.7]) g.fillRect(xg * U, (y0 + (y1 - y0) * f) * U, 9 * U, 1.5);
  return S;
}
export function slab2(K, L, F, tr) {
  const U = K.U, y0 = L.s2, y1 = L.s2b, r = 0.058, rt = L.small ? 0.086 : r, xg = L.small ? -9 : -L.S - 0.09;   // phones: the upper rail has body, it carries the word
  const S = K.sheet(L.xl - 0.02, y0 - 0.03, L.wu + 0.04, y1 - y0 + 0.09), g = S.g;
  const p = new Path2D();
  p.moveTo(-9 * U, y0 * U); p.lineTo(9 * U, y0 * U); p.lineTo(9 * U, (y0 + rt) * U); p.lineTo(xg * U, (y0 + rt) * U);
  p.lineTo(xg * U, (y1 - r) * U); p.lineTo(9 * U, (y1 - r) * U); p.lineTo(9 * U, y1 * U); p.lineTo(-9 * U, y1 * U); p.closePath();
  K.metal(g, p, y0 * U, y1 * U);
  const s = tr('FULL COSTS', 'COÛTS COMPLETS');
  if (L.small) {
    const hw = smallWord(K, g, s, 0, y0 + rt / 2, 0.33);
    for (const m of [-1, 1]) K.screw(g, m * (hw + 0.03) * U, (y0 + rt / 2) * U, 0.012 * U);
    for (let x = L.xl + 0.04; x < L.xr; x += 0.19) K.screw(g, x * U, (y1 - r / 2) * U, 0.012 * U);
  } else {
    for (let x = L.xl + 0.1; x < L.xr; x += 0.3) for (const y of [y0 + r / 2, y1 - r / 2]) K.screw(g, x * U, y * U, 0.012 * U);
    S.words = [bigWord(K, L, s, (y0 + y1) / 2, -L.S - 0.11)];
  }
  return S;
}

/* ---- the gates. The last plate (dark anodised: it also carries type), one exact opening per survivor ---- */
export function gate(K, L, F, tr) {
  const U = K.U, y0 = L.g0, y1 = L.g1, cw = L.cw;
  const S = crossbar(K, L, y0, y1, { cuts: F.xs.map(x => [x - cw, x + cw]), chamfer: 0.034, metal: GRAPHITE }), g = S.g;
  for (const x of F.xs) for (const m of [-1, 1]) {            // a hardened insert on each side of every mouth
    g.save(); g.translate(x * U, 0); g.scale(m, 1);
    const q = new Path2D();
    q.moveTo((cw + 0.058) * U, (y0 + 0.012) * U); q.lineTo((cw + 0.026) * U, (y0 + 0.012) * U); q.lineTo((cw + 0.0012) * U, (y0 + 0.037) * U);
    q.lineTo((cw + 0.0012) * U, (y0 + 0.105) * U); q.lineTo((cw + 0.058) * U, (y0 + 0.105) * U); q.closePath();
    K.metal(g, q, (y0 + 0.012) * U, (y0 + 0.105) * U, { tone: STEEL, grain: 0.25, shadow: false });
    K.screw(g, (cw + 0.036) * U, (y0 + 0.068) * U, 0.0085 * U);
    g.restore();
  }
  const xg = (F.xs[0] - L.d / 2) * U;                      // right of the type, the lower half is a separate, finer-finished face
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(xg, (y0 + 0.2) * U - 1.5, 18 * U, 1.5);
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(xg, (y0 + 0.2) * U, 18 * U, 1.2);
  if (!L.small) {
    const x = F.xs[F.K - 1] + 0.105, s = tr('WHAT SURVIVES', 'CE QUI RESTE');
    S.words = [K.word(s, x * U, (y0 + 0.058) * U, K.fit(s, 0.022 * U, (L.xr - K.pad - x) * U))];
    K.ticks(g, x * U, (y0 + 0.108) * U, 30, 0.008 * U, -0.012 * U);
  }
  return S;
}
/* one bay of the lower half of that plate, drawn fine enough for the close view: the opening, the glass the released
   light passes through (dark until then), the seat of the selector and its two positions */
export function gtile(K, L, live) {
  const U = K.U, y0 = L.g0, y1 = L.g1, d = L.d, cw = L.cw, rk = L.rk;
  const S = K.sheet(-d / 2 - 0.006, y0 + 0.2, d + 0.012, y1 - y0 - 0.2 + 0.06, L.Z), g = S.g;
  const p = new Path2D();
  p.rect(-9 * U, (y0 - 1) * U, 18 * U, (y1 - y0 + 1) * U);
  if (live) p.rect(-cw * U, (y0 - 1) * U, 2 * cw * U, (y1 - y0 + 1) * U);
  K.metal(g, p, y0 * U, y1 * U, GRAPHITE);
  if (!live) return S;
  const fy = L.filtY, fh = rk * 0.5, fw = cw + 0.011;
  for (const m of [-1, 1]) {
    const q = new Path2D(); q.rect(m > 0 ? fw * U : -(fw + 0.014) * U, (fy - 0.004) * U, 0.014 * U, (fh + 0.008) * U);
    K.metal(g, q, (fy - 0.004) * U, (fy + fh + 0.004) * U, { tone: STEEL, grain: 0.25, shadow: false });
  }
  const lg = g.createLinearGradient(0, fy * U, 0, (fy + fh) * U);
  lg.addColorStop(0, 'rgba(126,138,152,.50)'); lg.addColorStop(0.5, 'rgba(34,40,48,.66)'); lg.addColorStop(1, 'rgba(104,116,130,.46)');
  g.fillStyle = lg; g.fillRect(-fw * U, fy * U, 2 * fw * U, fh * U);
  g.strokeStyle = 'rgba(206,218,230,.7)'; g.lineWidth = 1; g.strokeRect(-fw * U, fy * U, 2 * fw * U, fh * U);
  return S;
}
/* the seat of a selector and its two positions (a sheet of its own: it reaches across the edge of a bay) */
export function gmark(K, L, tr) {
  const U = K.U, rk = L.rk;
  const S = K.sheet(-rk * 1.3, -rk * 1.3, rk * 2.6 + rk * 1.45, rk * 3.05, L.Z), g = S.g;
  const rg = g.createRadialGradient(0, 0, rk * 0.9 * U, 0, 0, rk * 1.13 * U);
  rg.addColorStop(0, 'rgba(0,0,0,.75)'); rg.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rk * 1.13 * U, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, rk * 1.13 * U, 0.5, 2.6); g.stroke();
  g.strokeStyle = 'rgba(250,252,255,.9)'; g.lineWidth = Math.max(1, 0.0016 * U);
  for (let i = 0; i <= 7; i++) {
    const a = (20 + i * 10) * Math.PI / 180, r0 = rk * 1.19, r1 = rk * (i % 7 === 0 ? 1.34 : 1.27);
    g.beginPath(); g.moveTo(Math.cos(a) * r0 * U, Math.sin(a) * r0 * U); g.lineTo(Math.cos(a) * r1 * U, Math.sin(a) * r1 * U); g.stroke();
  }
  const px = rk * 0.18 * U;
  K.engrave(g, tr('STOP', 'ARRÊT'), rk * 1.33 * U, rk * 0.5 * U, px, { track: 0.12 });
  K.engrave(g, tr('RELEASE', 'AUTORISATION'), 0, rk * 1.53 * U, px, { align: 'center', track: 0.12 });
  return S;
}
/* what a selector lights when it reaches RELEASE: the glass in its opening and the word, in the firm's colour.
   Nothing is red-orange on the plate before that. Placed like gmark, from the centre of the selector */
export function glit(K, L, tr) {
  const U = K.U, rk = L.rk, gk = L.gk, fw = L.cw + 0.011, fy = rk * 0.74, fh = rk * 0.5;
  const S = K.sheet(-gk - fw - 0.004, fy - 0.004, gk + fw + 0.008 + rk * 1.25, rk * 1.75 - fy + 0.008, L.Z), g = S.g;
  const lg = g.createLinearGradient(0, fy * U, 0, (fy + fh) * U);
  lg.addColorStop(0, 'rgba(255,128,84,.62)'); lg.addColorStop(0.5, 'rgba(224,52,15,.46)'); lg.addColorStop(1, 'rgba(255,110,66,.58)');
  g.fillStyle = lg; g.fillRect((-gk - fw) * U, fy * U, 2 * fw * U, fh * U);
  g.strokeStyle = 'rgba(255,190,160,.9)'; g.lineWidth = 1; g.strokeRect((-gk - fw) * U, fy * U, 2 * fw * U, fh * U);
  K.engrave(g, tr('RELEASE', 'AUTORISATION'), 0, rk * 1.53 * U, rk * 0.18 * U, { align: 'center', track: 0.12, color: '#ff5a30' });
  return S;
}
/* the selector itself: a knurled knob with an index, and the arm whose blade stands across the opening */
export function knob(K, L) {
  const U = K.U, rk = L.rk, gk = L.gk, hs = gk + rk * 0.62, bw = rk * 0.46, bh = rk * 0.29, ah = rk * 0.16;
  const S = K.sheet(-hs, -hs, 2 * hs, 2 * hs, L.Z), g = S.g;
  const a = new Path2D();
  a.moveTo((-gk - bw) * U, -bh * U); a.lineTo((-gk + bw) * U, -bh * U); a.lineTo((-gk + bw) * U, -ah * U); a.lineTo(0, -ah * U);
  a.lineTo(0, ah * U); a.lineTo((-gk + bw) * U, ah * U); a.lineTo((-gk + bw) * U, bh * U); a.lineTo((-gk - bw) * U, bh * U); a.closePath();
  K.metal(g, a, -bh * U, bh * U, { tone: STEEL, grain: 0.25 });
  const c = new Path2D(); c.arc(0, 0, rk * U, 0, Math.PI * 2);
  K.metal(g, c, -rk * U, rk * U, { grain: 0.3 });
  g.lineWidth = Math.max(1, rk * 0.02 * U);                     // knurling
  for (let i = 0; i < 96; i++) {
    const t = i * Math.PI / 48, cs = Math.cos(t), sn = Math.sin(t);
    g.strokeStyle = i % 2 ? 'rgba(0,0,0,.42)' : 'rgba(255,255,255,.34)';
    g.beginPath(); g.moveTo(cs * rk * 0.83 * U, sn * rk * 0.83 * U); g.lineTo(cs * rk * 0.985 * U, sn * rk * 0.985 * U); g.stroke();
  }
  const top = new Path2D(); top.arc(0, 0, rk * 0.8 * U, 0, Math.PI * 2);
  K.metal(g, top, -rk * 0.8 * U, rk * 0.8 * U, { tone: ['#e6eaee', '#cfd5db', '#b6bdc5', '#a0a8b0', '#868d96'], grain: 0.5, shadow: false });
  g.save(); g.rotate(Math.PI / 9); g.lineCap = 'round';
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = rk * 0.075 * U; g.beginPath(); g.moveTo(rk * 0.34 * U, 1); g.lineTo(rk * 0.72 * U, 1); g.stroke();
  g.strokeStyle = '#fbfcfd'; g.lineWidth = rk * 0.055 * U; g.beginPath(); g.moveTo(rk * 0.34 * U, 0); g.lineTo(rk * 0.72 * U, 0); g.stroke();
  g.restore();
  K.screw(g, 0, 0, rk * 0.17 * U);
  return S;
}

/* ---- the big lens, gripped at its edges by two jaws that cross the frame, and the small one on its arm ---- */
export function lens1(K, L, O, tr) {
  const U = K.U, a = L.lensA, R = L.lensR, y0 = L.lens0, y1 = y0 + L.lensT, ym = L.lensY, hb = L.jawH;
  const S = K.sheet(L.xl - 0.02, y0 - 0.06, L.wu + 0.04, L.lensT + 0.17), g = S.g;
  for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1);
    const p = new Path2D();
    p.moveTo(9 * U, (ym - hb) * U); p.lineTo((a + 0.055) * U, (ym - hb) * U); p.lineTo((a - 0.014) * U, (ym - 0.042) * U);
    p.lineTo((a - 0.014) * U, (ym + 0.042) * U); p.lineTo((a + 0.055) * U, (ym + hb) * U); p.lineTo(9 * U, (ym + hb) * U); p.closePath();
    K.metal(g, p, (ym - hb) * U, (ym + hb) * U);
    const q = new Path2D();                                 // the hardened seat that grips the edge of the glass
    q.moveTo((a + 0.19) * U, (ym - 0.036) * U); q.lineTo((a + 0.012) * U, (ym - 0.036) * U); q.lineTo((a - 0.012) * U, (ym - 0.022) * U);
    q.lineTo((a - 0.012) * U, (ym + 0.022) * U); q.lineTo((a + 0.012) * U, (ym + 0.036) * U); q.lineTo((a + 0.19) * U, (ym + 0.036) * U); q.closePath();
    K.metal(g, q, (ym - 0.036) * U, (ym + 0.036) * U, { tone: STEEL, grain: 0.25, shadow: false });
    K.screw(g, (a + 0.07) * U, ym * U, 0.0105 * U); K.screw(g, (a + 0.15) * U, ym * U, 0.0105 * U);
    for (let x = a + 0.36; x < 4; x += 0.5) for (const y of [ym - hb + 0.042, ym + hb - 0.042]) K.screw(g, x * U, y * U, 0.014 * U);
    g.restore();
  }
  if (!L.small) {
    K.ticks(g, (a + 0.26) * U, (ym + hb - 0.012) * U, 30, 0.008 * U, -0.012 * U);
    S.words = [bigWord(K, L, tr('THE WHOLE', 'L’ENSEMBLE'), ym, -a - 0.27)];
  }
  const q = new Path2D();
  for (let i = 0; i <= 48; i++) { const x = -a + 2 * a * i / 48; q.lineTo(x * U, (O.c1 - Math.sqrt(R * R - x * x)) * U); }
  for (let i = 48; i >= 0; i--) { const x = -a + 2 * a * i / 48; q.lineTo(x * U, (O.c2 + Math.sqrt(R * R - x * x)) * U); }
  q.closePath();
  K.crystal(g, q, y0, y1, a, 1.32);
  return S;
}
export function lens2(K, L, O) {
  const U = K.U, P = O.prof, yt = O.y2t, yb = O.y2b, w = -P[0][0], ym = (yt + yb) / 2, hh = 0.056;
  const S = K.sheet(-w - 0.13, ym - hh - 0.04, L.xr + 0.15 + w, 2 * hh + 0.12), g = S.g;
  const arm = new Path2D(); arm.roundRect((w - 0.012) * U, (ym - hh) * U, 9 * U, 2 * hh * U, 0.018 * U);
  K.metal(g, arm, (ym - hh) * U, (ym + hh) * U);
  const blk = new Path2D(); blk.roundRect((-w - 0.09) * U, (ym - hh) * U, 0.102 * U, 2 * hh * U, 0.018 * U);
  K.metal(g, blk, (ym - hh) * U, (ym + hh) * U);
  K.screw(g, (-w - 0.05) * U, ym * U, 0.011 * U);
  for (let x = w + 0.07; x < 4; x += 0.42) K.screw(g, x * U, ym * U, 0.012 * U);
  const q = new Path2D();
  P.forEach(pt => q.lineTo(pt[0] * U, pt[1] * U));
  q.lineTo(w * U, yb * U); q.lineTo(-w * U, yb * U); q.closePath();
  K.crystal(g, q, yt, yb, w, 0.8);
  return S;
}

/* ---- the ribbon: the block the beam is launched from, the bed the fibres lie in, the bars they pass under,
        the exit plate they end in ---- */
export function launch(K, L, tr) {
  const U = K.U, y0 = L.fib0, y1 = y0 + 0.26, c = L.apR + 0.008;
  const S = crossbar(K, L, y0, y1, { x0: barX0(L), cuts: [[-c, c]], chamfer: 0.03 }), g = S.g;
  const s = tr('SYSTEMATIC EXECUTION', 'EXÉCUTION SYSTÉMATIQUE'), x = c + 0.2, px = L.small ? 0 : K.fit(s, 0.03 * U, (L.xr - K.pad - x) * U);
  const end = x + (L.small ? 0 : K.textW(s, px) / U);
  for (let sx = c + 0.12; sx < L.xr; sx += 0.4) {
    for (const y of [y0 + 0.06, y1 - 0.06]) if (-sx > barX0(L) + 0.05) K.screw(g, -sx * U, y * U, 0.014 * U);
    if (L.small || sx < x - 0.05 || sx > end + 0.04) for (const y of [y0 + 0.06, y1 - 0.06]) K.screw(g, sx * U, y * U, 0.014 * U);
  }
  if (!L.small) S.words = [K.word(s, x * U, (y0 + 0.13) * U, px)];
  return S;
}
export function ferrule(K, L) {
  const U = K.U, y0 = L.fib0 + 0.12, y1 = L.fib0 + 0.31, w = L.apR + 0.034;
  const S = K.sheet(-w - 0.03, y0 - 0.03, 2 * w + 0.06, y1 - y0 + 0.09), g = S.g;
  const p = new Path2D(); p.roundRect(-w * U, y0 * U, 2 * w * U, (y1 - y0) * U, 0.014 * U);
  K.metal(g, p, y0 * U, y1 * U, { tone: STEEL, grain: 0.3 });
  for (const m of [-1, 1]) K.screw(g, m * (w - 0.02) * U, (y0 + 0.035) * U, 0.0095 * U);
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect((-w + 0.012) * U, (y1 - 0.03) * U, (2 * w - 0.024) * U, 2);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect((-w + 0.012) * U, (y1 - 0.03) * U + 2, (2 * w - 0.024) * U, 1.4);
  return S;
}
/* one length of the bed: dark anodised, a V groove for every fibre and the glass strand lying in it. It repeats */
export function bed(K, L) {
  const U = K.U, w = L.fibW + 0.05, h = L.bedH, S = K.sheet(-w - 0.01, 0, 2 * w + 0.02, h), g = S.g;
  const p = new Path2D(); p.rect(-w * U, -U, 2 * w * U, (h + 2) * U);
  K.metal(g, p, -U, (h + 1) * U, { tone: ['#2d3238', '#2d3238', '#2b3036', '#292e33', '#292e33'], grain: 0.34, shadow: false, rim: 'rgba(255,255,255,0)' });
  for (const m of [-1, 1]) {                                // its long edges: a chamfer that catches the light
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect((m * w - (m > 0 ? 0.004 : 0)) * U, 0, 0.004 * U, h * U);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect((m * (w - 0.006) - (m > 0 ? 0.002 : 0)) * U, 0, 0.002 * U, h * U);
  }
  for (const x of fibreX(L)) {
    g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect((x - 0.0065) * U, 0, 0.013 * U, h * U);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect((x + 0.0065) * U, 0, 1.5, h * U);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect((x - 0.0065) * U - 1.5, 0, 1.5, h * U);
    g.fillStyle = 'rgba(132,152,170,.34)'; g.fillRect((x - 0.0026) * U, 0, 0.0052 * U, h * U);        // the strand
    g.fillStyle = 'rgba(226,238,248,.5)'; g.fillRect((x - 0.0014) * U, 0, Math.max(1.5, 0.0011 * U), h * U);
  }
  // where two lengths meet: a fine joint, a screw at each side
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(-w * U, 0, 2 * w * U, 1.5);
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(-w * U, 1.5, 2 * w * U, 1.2);
  for (const m of [-1, 1]) K.screw(g, m * (w - 0.021) * U, h / 2 * U, 0.0085 * U);
  return S;
}
export function modbar(K, L, tr) {
  const U = K.U, y0 = L.mod0, y1 = L.mod1, S = crossbar(K, L, y0, y1, { x0: barX0(L) }), g = S.g;
  for (const x of fibreX(L)) {                                 // one small cover per fibre
    const q = new Path2D(); q.roundRect((x - 0.012) * U, (y0 + 0.045) * U, 0.024 * U, (y1 - y0 - 0.09) * U, 3);
    K.metal(g, q, (y0 + 0.045) * U, (y1 - 0.045) * U, { tone: STEEL, grain: 0.25, shadow: false });
  }
  barWord(K, L, S, tr('POSITION SIZE', 'TAILLE DE POSITION'), L.small ? y0 + 0.024 : (y0 + y1) / 2);
  return S;
}
export function comb(K, L, tr) {
  const U = K.U, y0 = L.cmb0, y1 = L.cmb1, S = crossbar(K, L, y0, y1, { x0: barX0(L) }), g = S.g, dx = L.fibW / (L.NF - 1);
  if (L.small) { for (const x of fibreX(L)) for (const y of [y0 + 0.022, y1 - 0.022]) K.screw(g, (x + dx) * U, y * U, 0.007 * U); }
  else for (const x of fibreX(L)) K.screw(g, (x + dx) * U, (y0 + y1) / 2 * U, 0.0085 * U);
  barWord(K, L, S, tr('LOSS LIMIT', 'LIMITE DE PERTE'), (y0 + y1) / 2);
  return S;
}
/* the bar that watches: a dark plate across the frame (it carries type on desktop), a window on every fibre.
   detail(): what is drawn on it, fine enough for the close view: a slide above each window, a small level between
   two engraved marks */
const DET = { win: 0.084, wh: 0.042, slide: 0.032, slot: 0.215, sh: 0.135, lo: 0.2575, hi: 0.3075 };
export function detector(K, L) {
  const U = K.U, y0 = L.det0, y1 = L.det1, w = L.fibW + 0.07;
  const S = crossbar(K, L, y0, y1, { windows: fibreX(L).map(x => [x - 0.0085, y0 + DET.win, 0.017, DET.wh]), metal: GRAPHITE }), g = S.g;
  for (let x = w + 0.1; x < 4; x += 0.5) for (const y of [y0 + 0.045, y1 - 0.045]) for (const m of [-1, 1]) K.screw(g, m * x * U, y * U, 0.014 * U);
  return S;
}
export function slide(K, g, x, y) {
  const U = K.U, q = new Path2D(); q.roundRect((x - 0.0105) * U, y * U, 0.021 * U, 0.044 * U, 2);
  K.metal(g, q, y * U, (y + 0.044) * U, { tone: STEEL, grain: 0.25, shadow: false });
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect((x - 0.006) * U, (y + 0.021) * U, 0.012 * U, 1.5);
}
export function detail(K, L, tr) {
  const U = K.U, y0 = L.det0, xs = fibreX(L), w = L.fibW + 0.03;
  const S = K.sheet(-w, y0, 2 * w, L.det1 - y0, L.small ? 1 : 1.7), g = S.g;
  xs.forEach((x, i) => {
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.5; g.strokeRect((x - 0.0135) * U, (y0 + DET.slide - 0.005) * U, 0.027 * U, 0.113 * U);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect((x - 0.0135) * U + 1.2, (y0 + DET.slide - 0.005) * U + 1.2, 0.027 * U, 0.113 * U);
    g.strokeStyle = 'rgba(236,242,248,.6)'; g.lineWidth = 1.2; g.strokeRect((x - 0.0085) * U, (y0 + DET.win) * U, 0.017 * U, DET.wh * U);
    if (i !== L.drift) slide(K, g, x, y0 + DET.slide);
    g.fillStyle = '#07090b'; g.fillRect((x - 0.0045) * U, (y0 + DET.slot) * U, 0.009 * U, DET.sh * U);
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect((x - 0.0045) * U, (y0 + DET.slot + DET.sh) * U, 0.009 * U, 1.2);
    g.fillStyle = 'rgba(250,252,255,.94)';
    for (const y of [y0 + DET.lo, y0 + DET.hi]) for (const m of [-1, 1]) g.fillRect((m > 0 ? x + 0.0065 : x - 0.0145) * U, y * U - 0.75, 0.008 * U, 1.5);
  });
  const px = L.small ? 14 : Math.max(16 / 1.4, 0.02 * U), x = (xs[0] - 0.0145) * U;
  K.engrave(g, tr('STOP', 'ARRÊT'), x, (y0 + 0.166) * U, px);
  K.engrave(g, tr('EXPECTED', 'ATTENDU'), x, (y0 + 0.392) * U, px);
  return S;
}
export const LEVEL = (DET.lo + DET.hi) / 2, SLIDE = DET.slide, SHUT = DET.win - DET.slide - 0.001;   // where a level rests, and how far a slide travels to close
export function needle(K) {
  const U = K.U, S = K.sheet(-0.014, -0.006, 0.028, 0.012, 2), g = S.g;
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(-0.0125 * U, -0.0018 * U + 1.2, 0.025 * U, 0.0036 * U);
  g.fillStyle = '#f4f6f8'; g.fillRect(-0.0125 * U, -0.0018 * U, 0.025 * U, Math.max(2, 0.0036 * U));
  return S;
}
export function shutter(K) {
  const S = K.sheet(-0.014, -0.004, 0.028, 0.056, 2);
  slide(K, S.g, 0, 0);
  return S;
}
/* the exit plate, the twin of the entrance plate: the firm's name, and a port for every fibre */
export function exit(K, L, tr) {
  const U = K.U, y0 = L.xp0, y1 = L.xp1, xs = fibreX(L), w = L.fibW + 0.05;
  const S = K.sheet(L.xl - 0.02, y0 - 0.03, L.wu + 0.04, y1 - y0 + 0.09), g = S.g;
  const p = new Path2D();
  p.rect(-9 * U, y0 * U, 18 * U, (y1 - y0) * U);
  for (const x of xs) {                                     // a chamfered mouth, then the bore
    p.moveTo((x - 0.012) * U, (y0 - 0.002) * U); p.lineTo((x - 0.0046) * U, (y0 + 0.014) * U); p.lineTo((x - 0.0046) * U, (y0 + 0.048) * U);
    p.lineTo((x + 0.0046) * U, (y0 + 0.048) * U); p.lineTo((x + 0.0046) * U, (y0 + 0.014) * U); p.lineTo((x + 0.012) * U, (y0 - 0.002) * U); p.closePath();
  }
  K.metal(g, p, y0 * U, y1 * U);
  const name = 'VMV SYSTEMATICS', sub = tr('PROPRIETARY TRADING', 'TRADING POUR COMPTE PROPRE');
  if (L.small) {
    smallWord(K, g, name, 0, y0 + 0.098, 0.4);
    for (const m of [-1, 1]) K.screw(g, m * (L.wu / 2 - 0.035) * U, (y0 + 0.098) * U, 0.012 * U);
    return S;
  }
  const q = new Path2D(); q.roundRect(-w * U, (y0 + 0.064) * U, 2 * w * U, 0.04 * U, 3);   // the ground-steel strip that clamps the ports
  K.metal(g, q, (y0 + 0.064) * U, (y0 + 0.104) * U, { tone: STEEL, grain: 0.25, shadow: false });
  for (const m of [-1, 1]) K.screw(g, m * (w - 0.024) * U, (y0 + 0.084) * U, 0.0095 * U);
  for (let x = w + 0.14; x < 4; x += 0.5) for (const y of [y0 + 0.034, y1 - 0.034]) for (const m of [-1, 1]) K.screw(g, m * x * U, y * U, 0.014 * U);
  K.ticks(g, (w + 0.2) * U, (y1 - 0.012) * U, 30, 0.008 * U, -0.012 * U);
  const x = (L.xl + K.pad) * U, max = (-w - 0.09) * U - x;
  K.engrave(g, name, x, (y0 + 0.107) * U, K.fit(name, 0.062 * U, max));
  K.engrave(g, sub, x, (y0 + 0.178) * U, K.fit(sub, 0.024 * U, max));
  return S;
}
/* a small engraved word on its own (the graticule carries one) */
export function label(K, s, px) {
  const S = K.sheet(0, 0, (s.length * 0.79 + 0.4) * px / K.U, 2 * px / K.U);
  K.engrave(S.g, s, 0, px, px);
  return S;
}
