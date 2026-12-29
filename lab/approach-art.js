/* APPROACH — things drawn once: the aircraft planform and its soft shadow, the runway designator, the layout of the
   lights, the release strip.
   All dimensions in metres. Aircraft frame: origin at mid-length, x to the right of the screen, y down the screen,
   nose at y = +7.8 (the aircraft flies down the screen). Runway frame: x across (0 = centre line), y along
   (0 = threshold, negative = approach side). */

export const AC = { len: 15.6, span: 15.9, m: 20, px: 1024 };   // m = side of the square the texture covers

const MX = -0.7593, MY = -0.6508;             // towards the moon on screen (same as LD in the cloud shader)
const Y = t => 7.8 - t;                       // station (metres from the nose) -> y

/* Catmull-Rom through points, sampled densely: gives a polyline */
function spline(pts, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const mirror = half => half.concat(half.slice().reverse().map(p => [-p[0], p[1]]));
const flip = pts => pts.map(p => [-p[0], p[1]]);

export function aircraftCanvas() {
  const S = AC.px, K = S / AC.m;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.setTransform(K, 0, 0, K, S / 2, S / 2);
  g.lineJoin = 'round';

  const path = pts => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
  // light or shade that creeps in from one side of a shape (an inner shadow, offset towards or away from the moon)
  const inner = (pts, color, dist, blur, sx, sy) => {
    g.save();
    path(pts); g.clip();
    g.shadowColor = color; g.shadowBlur = blur * K; g.shadowOffsetX = sx * dist * K; g.shadowOffsetY = sy * dist * K;
    g.beginPath(); g.rect(-40, -40, 80, 80);
    g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
    g.fillStyle = '#000'; g.fill('evenodd');
    g.restore();
  };
  const part = (pts, fill, o = {}) => {
    path(pts); g.fillStyle = fill; g.fill();
    inner(pts, `rgba(4,6,9,${o.dark ?? 0.85})`, o.dd ?? 0.16, o.db ?? 0.22, MX, MY);          // side away from the moon
    inner(pts, `rgba(168,184,206,${o.rim ?? 0.80})`, o.rd ?? 0.085, o.rb ?? 0.10, -MX, -MY);  // thin moonlit edge
  };
  const line = (x0, y0, x1, y1, w, col) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const lin = (x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr; };

  /* ---- outlines ---- */
  const fus = mirror(spline([[0, Y(0)], [0.14, Y(0.10)], [0.40, Y(0.45)], [0.60, Y(1.0)], [0.76, Y(1.8)], [0.85, Y(2.8)], [0.88, Y(3.8)],
    [0.88, Y(6.6)], [0.88, Y(9.4)], [0.84, Y(10.4)], [0.70, Y(11.6)], [0.50, Y(12.8)], [0.31, Y(13.9)], [0.15, Y(14.8)], [0, Y(15.25)]], 12));
  const wingR = [[0.5, Y(5.25)], [1.0, Y(5.72)], [1.5, Y(6.12)], [7.52, Y(8.84)], [7.74, Y(9.0)], [7.9, Y(9.3)], [7.96, Y(9.96)], [7.6, Y(9.9)],
    [3.0, Y(8.96)], [0.5, Y(8.92)]];
  const stabR = [[0, Y(13.62)], [0.22, Y(13.70)], [3.16, Y(14.98)], [3.30, Y(15.12)], [3.33, Y(15.60)], [3.05, Y(15.58)], [0.3, Y(15.30)], [0, Y(15.30)]];
  const nacR = spline([[1.25, Y(9.56)], [1.21, Y(9.62)], [1.13, Y(9.85)], [1.10, Y(10.5)], [1.12, Y(11.4)], [1.24, Y(12.2)], [1.33, Y(12.5)], [1.93, Y(12.5)],
    [2.02, Y(12.2)], [2.14, Y(11.4)], [2.16, Y(10.5)], [2.13, Y(9.85)], [2.05, Y(9.62)], [2.01, Y(9.56)], [1.25, Y(9.56)]], 8);
  const pylR = [[0.70, Y(10.25)], [1.2, Y(10.40)], [1.2, Y(12.0)], [0.6, Y(12.15)]];
  const bullet = mirror(spline([[0, Y(13.35)], [0.10, Y(13.5)], [0.17, Y(14.0)], [0.17, Y(15.0)], [0.10, Y(15.5)], [0, Y(15.68)]], 8));

  /* ---- wings ---- */
  for (const w of [wingR, flip(wingR)]) {
    part(w, lin(0, Y(6), 0, Y(10), [[0, '#0d1116'], [1, '#161b23']]), { rim: 0.72, rd: 0.07, rb: 0.08, dd: 0.10, db: 0.16, dark: 0.6 });
  }
  // bare-metal leading edges, flap and aileron lines, spoiler panels, static wicks
  g.save();
  for (const sgn of [1, -1]) {
    g.save(); g.scale(sgn, 1);
    path(wingR); g.clip();
    line(1.5, Y(6.12), 7.52, Y(8.84), 0.22, 'rgba(92,104,122,0.85)');
    line(1.5, Y(6.12) - 0.045, 7.52, Y(8.84) - 0.045, 0.03, 'rgba(180,194,214,0.5)');
    g.restore();
    g.save(); g.scale(sgn, 1);
    const seam = 'rgba(2,3,5,0.75)', seamL = 'rgba(86,98,116,0.35)';
    line(1.0, Y(8.25), 4.95, Y(8.72), 0.030, seam); line(1.0, Y(8.25) - 0.035, 4.95, Y(8.72) - 0.035, 0.022, seamL);   // flap
    line(5.05, Y(8.98), 7.35, Y(9.46), 0.030, seam); line(5.05, Y(8.98) - 0.035, 7.35, Y(9.46) - 0.035, 0.022, seamL); // aileron
    line(3.0, Y(8.50), 3.0, Y(8.96), 0.028, seam); line(4.95, Y(8.72), 5.0, Y(9.37), 0.028, seam); line(7.35, Y(9.46), 7.36, Y(9.86), 0.028, seam);
    for (const [a, b] of [[2.1, 3.2], [3.3, 4.5]]) {                                           // spoiler panels
      g.beginPath(); g.moveTo(a, Y(7.72 + (a - 2.1) * 0.12)); g.lineTo(b, Y(7.72 + (b - 2.1) * 0.12)); g.lineTo(b, Y(8.12 + (b - 2.1) * 0.12)); g.lineTo(a, Y(8.12 + (a - 2.1) * 0.12)); g.closePath();
      g.lineWidth = 0.024; g.strokeStyle = seam; g.stroke();
    }
    g.beginPath(); g.arc(3.9, Y(7.3), 0.075, 0, 7); g.fillStyle = 'rgba(3,4,6,0.8)'; g.fill();  // filler cap
    for (const x of [5.6, 6.3, 7.0]) line(x, Y(8.96 + (x - 3) * 0.204), x + 0.02, Y(8.96 + (x - 3) * 0.204) - 0.26, 0.022, 'rgba(20,25,32,0.95)');
    line(7.9, Y(9.3), 7.96, Y(9.96), 0.05, 'rgba(120,134,154,0.5)');                           // winglet seen edge-on
    g.restore();
  }
  g.restore();

  /* ---- fin (edge-on), engines and pylons ---- */
  for (const p of [pylR, flip(pylR)]) part(p, '#0b0e13', { rim: 0.35, dark: 0.5 });
  for (const sgn of [1, -1]) {
    const n = sgn > 0 ? nacR : flip(nacR);
    part(n, lin(sgn * 1.10, 0, sgn * 2.16, 0, sgn > 0 ? [[0, '#1d232c'], [0.35, '#141920'], [1, '#07090c']] : [[0, '#06080b'], [0.55, '#11151b'], [1, '#232a34']]),
      { rim: 0.9, rd: 0.07, rb: 0.09, dd: 0.14, db: 0.2 });
    g.save(); g.scale(sgn, 1);
    line(1.26, Y(9.60), 2.0, Y(9.60), 0.075, 'rgba(120,134,154,0.75)');      // polished intake lip
    line(1.36, Y(12.42), 1.90, Y(12.42), 0.13, 'rgba(52,58,66,0.9)');        // exhaust
    line(1.13, Y(11.25), 2.13, Y(11.25), 0.022, 'rgba(2,3,5,0.7)');
    g.restore();
  }

  /* ---- fuselage ---- */
  part(fus, lin(-0.88, 0, 0.88, 0, [[0, '#2b333f'], [0.16, '#222932'], [0.40, '#171c23'], [0.72, '#0c0f14'], [1, '#05070a']]),
    { rim: 0.95, rd: 0.075, rb: 0.085, dd: 0.20, db: 0.26 });
  g.save(); path(fus); g.clip();
  // crown highlight, on the moon side of the centre line
  g.fillStyle = lin(-0.62, 0, -0.02, 0, [[0, 'rgba(120,136,160,0)'], [0.5, 'rgba(120,136,160,0.20)'], [1, 'rgba(120,136,160,0)']]);
  g.fillRect(-0.62, Y(14.6), 0.6, 13.6);
  // nose falls away from the light
  g.fillStyle = lin(0, Y(3.2), 0, Y(0), [[0, 'rgba(3,4,6,0)'], [1, 'rgba(3,4,6,0.55)']]);
  g.fillRect(-1, Y(3.2), 2, 3.2);
  // frames and seams
  for (const t of [2.75, 4.35, 9.55, 11.2]) line(-1, Y(t), 1, Y(t), 0.02, 'rgba(1,2,3,0.55)');
  g.restore();
  // windshield: two dark panes with a cold glint
  for (const sgn of [1, -1]) {
    g.save(); g.scale(sgn, 1);
    g.beginPath(); g.moveTo(0.045, Y(1.02)); g.lineTo(0.47, Y(1.30)); g.lineTo(0.66, Y(2.12)); g.lineTo(0.40, Y(2.02)); g.lineTo(0.045, Y(1.78)); g.closePath();
    g.fillStyle = '#030406'; g.fill();
    g.lineWidth = 0.02; g.strokeStyle = 'rgba(70,80,96,0.6)'; g.stroke();
    g.restore();
  }
  g.beginPath(); g.moveTo(-0.40, Y(1.36)); g.lineTo(-0.14, Y(1.20)); g.lineTo(-0.14, Y(1.72)); g.lineTo(-0.50, Y(1.90)); g.closePath();
  g.fillStyle = 'rgba(126,144,170,0.30)'; g.fill();
  // antennas, beacon base
  for (const t of [4.9, 6.2]) line(0, Y(t), 0, Y(t + 0.34), 0.05, 'rgba(92,104,122,0.9)');
  g.beginPath(); g.arc(0, 0.55, 0.085, 0, 7); g.fillStyle = '#3a130a'; g.fill();

  /* ---- fin seen edge-on, then the T-tail on top of everything ---- */
  line(0, Y(11.55), 0, Y(13.6), 0.10, 'rgba(60,70,84,0.95)');
  line(-0.03, Y(11.55), -0.03, Y(13.6), 0.03, 'rgba(160,176,198,0.7)');
  part(mirror(stabR), lin(0, Y(13.6), 0, Y(15.6), [[0, '#10141a'], [1, '#1a2029']]), { rim: 0.85, rd: 0.06, rb: 0.07, dd: 0.09, db: 0.14, dark: 0.6 });
  for (const sgn of [1, -1]) {
    g.save(); g.scale(sgn, 1);
    g.save(); path(stabR); g.clip();
    line(0.22, Y(13.70), 3.16, Y(14.98), 0.15, 'rgba(92,104,122,0.85)');
    g.restore();
    line(0.35, Y(15.02), 3.1, Y(15.36), 0.026, 'rgba(2,3,5,0.75)');                           // elevator
    for (const x of [2.2, 2.9]) line(x, Y(15.30 + (x - 0.3) * 0.102), x + 0.01, Y(15.30 + (x - 0.3) * 0.102) - 0.2, 0.02, 'rgba(20,25,32,0.95)');
    g.restore();
  }
  part(bullet, lin(-0.17, 0, 0.17, 0, [[0, '#2b333f'], [0.5, '#141920'], [1, '#06080b']]), { rim: 0.9, rd: 0.04, rb: 0.05, dd: 0.06, db: 0.08 });
  return c;
}

/* The aircraft's shadow, soft. Parallel moonlight keeps it the size of the aircraft; height shows as softness.
   One 256 px image covering 40 m: r, g, b = the silhouette blurred by about 0.6, 1.6 and 4 m. */
export function shadowAtlas(ac) {
  const S = 256, k = S / 40, d = AC.m * k;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(ac, (S - d) / 2, (S - d) / 2, d, d);
  const src = g.getImageData(0, 0, S, S).data, a = new Float32Array(S * S), tmp = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) a[i] = src[i * 4 + 3] / 255;
  const box = (inp, out, r, dx, dy) => {          // one box pass along x or y
    const n = 2 * r + 1;
    for (let j = 0; j < S; j++) {
      let acc = 0;
      const at = i => (i < 0 || i >= S ? 0 : inp[dx ? j * S + i : i * S + j]);
      for (let i = -r; i <= r; i++) acc += at(i);
      for (let i = 0; i < S; i++) { out[dx ? j * S + i : i * S + j] = acc / n; acc += at(i + r + 1) - at(i - r); }
    }
  };
  const blur = r => {                              // three box passes are close to a gaussian
    const o = Float32Array.from(a);
    for (let p = 0; p < 3; p++) { box(o, tmp, r, 1, 0); box(tmp, o, r, 0, 1); }
    return o;
  };
  const b1 = blur(2), b2 = blur(6), b3 = blur(15);
  const img = new ImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    img.data[i * 4] = Math.round(b1[i] * 255); img.data[i * 4 + 1] = Math.round(b2[i] * 255);
    img.data[i * 4 + 2] = Math.round(b3[i] * 255); img.data[i * 4 + 3] = 255;
  }
  return img;
}

/* Runway designator, drawn upright; the ground shader turns it to face the arriving aircraft. 16 x 19 m.
   11 reads the same from both ends, so the visitor reads it too. */
export function designatorCanvas() {
  const K = 32, c = document.createElement('canvas');
  c.width = 16 * K; c.height = 19 * K;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(K, 0, 0, K, 0, 0);
  g.fillStyle = '#fff';
  for (const x of [4.35, 9.75]) g.fillRect(x, 2.0, 1.9, 15.0);        // two plain strokes, shorter and heavier than the threshold stripes
  return c;
}

/* Lights. Six floats each: x, y, size, phase, colour (0 white, 1 red-orange), flasher order (0 = steady). */
export function lightData() {
  const a = [];
  let seed = 7;
  const ph = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const add = (x, y, size, col = 0, fl = 0) => a.push(x, y, size, ph(), col, fl);
  // approach: centre-line barrettes every 30 m, a running flash on the outer part
  for (let k = 1; k <= 24; k++) {
    const y = -30 * k;
    for (let i = -2; i <= 2; i++) add(i * 1.05, y, 1.0);
    if (k >= 11) add(0, y - 2.2, 1.5, 0, 25 - k);
  }
  // red-orange side rows on the inner 270 m
  for (let k = 1; k <= 9; k++) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (9.0 + i * 1.25), -30 * k, 0.95, 1);
  // crossbars, wider with distance
  const bar = (y, from, to, n) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) add(s * (from + (to - from) * i / (n - 1)), y, 1.0); };
  bar(-150, 13.5, 24.0, 6); bar(-300, 3.6, 34.0, 15); bar(-450, 3.6, 44.0, 19); bar(-600, 3.6, 54.0, 23);
  // threshold and wing bars
  for (let i = 0; i <= 30; i++) add(-22.5 + i * 1.5, -1.5, 0.72);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(s * (25.0 + i * 2.0), -1.5, 0.72);
  // runway: edges, centre line, touchdown zone
  for (let y = 45; y <= 780; y += 60) for (const s of [-1, 1]) add(s * 23.4, y, 0.95);
  for (let y = 15; y <= 780; y += 15) add(0, y, 0.42);
  for (let y = 45; y <= 420; y += 30) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (9.8 + i * 1.25), y, 0.46);
  // path lights, on the side away from the type: two red-orange nearest the runway, two white
  for (let i = 0; i < 4; i++) add(38 + i * 9, 96, 1.9, i < 2 ? 1 : 0);
  // stop bars where the two taxiways meet the runway (ROAD_Y and TAXI in the ground shader)
  for (const yc of [18, 260]) for (let i = -3; i <= 3; i++) add(-42.6, yc + i * 3, 0.5, 1);
  // ... and a few edge lights along them
  for (const yc of [18, 260]) for (const x of [-36, -55, -74]) for (const s of [-1, 1]) add(x, yc + s * 12.4, 0.40);
  // a few lamps along the perimeter road
  for (let x = -520; x <= 520; x += 65) add(x, -196 - 14 * Math.sin(x * 0.0105 + 0.6) - 5.2, 0.8);
  return new Float32Array(a);
}

/* The release strip: a paper form. Two canvases of the same size:
   paper = the sheet with its print; ink = what the scroll adds, packed in four channels
   (r: pen strokes, g: when each part of a stroke is written, 0..1, b: the stamp, a: the shadow of the stamp coming down). */
export function stripCanvas(lang, small) {
  const fr = lang === 'fr';
  const W = small ? 1040 : 2100, H = small ? 672 : 500;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const paper = mk(), g = paper.getContext('2d');
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  /* ---- the sheet ---- */
  g.fillStyle = '#d9dce0'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {                 // fibres
    const x = rnd() * W, y = rnd() * H, l = 6 + rnd() * 26, an = (rnd() - 0.5) * 0.9;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(90,98,110,0.10)';
    g.lineWidth = 0.7 + rnd() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke();
  }
  const edge = g.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(255,255,255,0.10)'); edge.addColorStop(0.5, 'rgba(255,255,255,0)'); edge.addColorStop(1, 'rgba(40,48,60,0.14)');
  g.fillStyle = edge; g.fillRect(0, 0, W, H);

  const INKC = '#1c222b', FAINT = 'rgba(28,34,43,0.55)';
  const text = (s, x, y, font, color = INKC, ls = 0, align = 'left') => {
    g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
    try { g.letterSpacing = ls + 'px'; } catch (e) { /* older browsers */ }
    try { g.fontStretch = /Archivo/.test(font) ? 'expanded' : 'normal'; } catch (e) { /* older browsers */ }
    g.fillText(s, x, y);
  };
  const rule = (x0, y0, x1, y1, w = 2, color = FAINT) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const MONO = px => `500 ${px}px "IBM Plex Mono", ui-monospace, monospace`;
  const DISP = (px, wt = 600) => `${wt} ${px}px Archivo, Arial, sans-serif`;

  const L = small
    ? { m: 34, head: [34, 70], sub: [34, 104], hr: 128, chk: { x: 34, y: 176, dy: 62, box: 34, f: 21 }, sig: { x: 34, y: 372, w: 972, h: 262, f: 17 }, stamp: { x: 742, y: 232, w: 470, h: 150, f: fr ? 36 : 62, r: -0.11 } }
    : { m: 40, head: [44, 92], sub: [44, 132], hr: 0, chk: { x: 640, y: 96, dy: 124, box: 46, f: 25 }, sig: { x: 1214, y: 40, w: 846, h: 420, f: 19 }, stamp: { x: 1746, y: 196, w: 560, h: 176, f: fr ? 46 : 78, r: -0.105 } };

  // frame and columns
  g.strokeStyle = FAINT; g.lineWidth = 2;
  g.strokeRect(L.m * 0.45, L.m * 0.45, W - L.m * 0.9, H - L.m * 0.9);
  text('VMV SYSTEMATICS', L.head[0], L.head[1], DISP(small ? 34 : 44, 700), INKC, 1);
  text(fr ? 'TRADING POUR COMPTE PROPRE' : 'PROPRIETARY TRADING', L.sub[0], L.sub[1], MONO(small ? 17 : 20), INKC, 2.5);
  if (small) rule(L.m, L.hr, W - L.m, L.hr);
  else {
    rule(586, L.m, 586, H - L.m); rule(1168, L.m, 1168, H - L.m);
    rule(44, 168, 540, 168);
    text(fr ? 'MODÈLE' : 'MODEL', 44, 404, DISP(fr ? 88 : 96, 600), INKC, 0);
    rule(44, 430, 540, 430);
  }
  // what the model went through: three boxes to tick
  const labels = fr ? ['LA QUESTION', 'HISTORIQUE JAMAIS VU', 'COÛTS COMPLETS'] : ['THE QUESTION', 'UNSEEN HISTORY', 'FULL COSTS'];
  labels.forEach((s, i) => {
    const y = L.chk.y + i * L.chk.dy;
    g.strokeStyle = INKC; g.lineWidth = 2.5; g.strokeRect(L.chk.x, y - L.chk.box * 0.5, L.chk.box, L.chk.box);
    text(s, L.chk.x + L.chk.box + 22, y + L.chk.f * 0.36, MONO(L.chk.f), INKC, 2.5);
    if (!small && i < 2) rule(L.chk.x, y + L.chk.dy * 0.5, 1120, y + L.chk.dy * 0.5, 1.5);
  });
  // who answers for it
  text(fr ? 'RESPONSABLE' : 'ANSWERABLE', L.sig.x, L.sig.y + L.sig.f + 6, MONO(L.sig.f), INKC, 2.5);
  const base = L.sig.y + L.sig.h * 0.86;
  rule(L.sig.x, base, L.sig.x + L.sig.w, base, 2, INKC);
  if (small) rule(L.m, L.sig.y - 22, W - L.m, L.sig.y - 22);

  /* ---- the ink ---- */
  const cov = mk(), when = mk(), stamp = mk(), fall = mk();
  const gc = cov.getContext('2d'), gw = when.getContext('2d'), gs = stamp.getContext('2d'), gf = fall.getContext('2d');
  for (const c of [gc, gw, gs, gf]) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.lineCap = 'round'; c.lineJoin = 'round'; }
  const stroke = (pts, t0, t1, w) => {              // a pen stroke written between t0 and t1
    let len = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
    for (let i = 1; i < pts.length; i++) {
      const v = Math.round(255 * (t0 + (t1 - t0) * cum[i] / len)), sp = (cum[i] - cum[i - 1]);
      const ww = w * (1.25 - Math.min(0.6, sp / (len / pts.length) * 0.32));          // the pen is lighter where it runs fast
      gw.strokeStyle = `rgb(${v},${v},${v})`; gw.lineWidth = ww + 5;
      gw.beginPath(); gw.moveTo(pts[i - 1][0], pts[i - 1][1]); gw.lineTo(pts[i][0], pts[i][1]); gw.stroke();
      gc.strokeStyle = '#fff'; gc.lineWidth = ww;
      gc.beginPath(); gc.moveTo(pts[i - 1][0], pts[i - 1][1]); gc.lineTo(pts[i][0], pts[i][1]); gc.stroke();
    }
  };
  labels.forEach((s, i) => {                         // three ticks
    const x = L.chk.x, y = L.chk.y + i * L.chk.dy, b = L.chk.box;
    stroke(spline([[x + b * 0.16, y - b * 0.02], [x + b * 0.34, y + b * 0.24], [x + b * 0.46, y + b * 0.34], [x + b * 0.70, y - b * 0.20], [x + b * 1.18, y - b * 0.78]], 8),
      0.02 + i * 0.115, 0.10 + i * 0.115, small ? 4.6 : 5.6);
  });
  // a signature: no name, only the mark
  const sx = L.sig.x + L.sig.w * 0.06, sw = L.sig.w * (small ? 0.72 : 0.58), sy = L.sig.y + L.sig.h * 0.20, sh = L.sig.h * 0.66;
  const P = pts => pts.map(p => [sx + p[0] * sw, sy + p[1] * sh]);
  stroke(spline(P([[0.02, 0.66], [0.05, 0.36], [0.085, 0.06], [0.125, 0.30], [0.105, 0.72], [0.14, 0.93], [0.20, 0.62], [0.235, 0.46], [0.262, 0.70],
    [0.295, 0.48], [0.33, 0.72], [0.365, 0.50], [0.40, 0.72], [0.45, 0.56], [0.505, 0.30], [0.538, 0.04], [0.552, 0.36], [0.54, 0.76], [0.59, 0.64],
    [0.645, 0.50], [0.69, 0.68], [0.735, 0.50], [0.78, 0.66], [0.84, 0.56], [0.93, 0.50], [1.0, 0.42]]), 9), 0.40, 0.88, small ? 4.4 : 5.4);
  stroke(spline(P([[-0.03, 1.02], [0.30, 0.95], [0.66, 0.90], [1.06, 0.84]]), 10), 0.90, 0.985, small ? 3.6 : 4.4);

  // the stamp: a frame and one word, a little worn
  const S = L.stamp;
  gs.save();
  gs.translate(S.x, S.y); gs.rotate(S.r);
  gs.strokeStyle = '#fff'; gs.fillStyle = '#fff'; gs.lineJoin = 'miter';
  gs.lineWidth = small ? 7 : 9; gs.strokeRect(-S.w / 2, -S.h / 2, S.w, S.h);
  gs.lineWidth = small ? 2.5 : 3; gs.strokeRect(-S.w / 2 + (small ? 11 : 14), -S.h / 2 + (small ? 11 : 14), S.w - (small ? 22 : 28), S.h - (small ? 22 : 28));
  gs.font = DISP(S.f, 800); gs.textAlign = 'center'; gs.textBaseline = 'middle';
  try { gs.fontStretch = 'expanded'; gs.letterSpacing = '2px'; } catch (e) { /* older browsers */ }
  gs.fillText(fr ? 'AUTORISATION' : 'RELEASE', 0, S.f * 0.04);
  gs.restore();
  gs.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {                   // where the rubber did not take
    const x = S.x + (rnd() - 0.5) * S.w * 1.1, y = S.y + (rnd() - 0.5) * S.h * 1.5, r = 0.8 + rnd() * rnd() * 5;
    gs.fillStyle = `rgba(0,0,0,${0.35 + rnd() * 0.6})`;
    gs.beginPath(); gs.arc(x, y, r, 0, 7); gs.fill();
  }
  gs.globalCompositeOperation = 'source-over';
  // the shadow of the stamp on its way down: a soft block
  gf.save();
  gf.translate(S.x, S.y); gf.rotate(S.r);
  gf.shadowColor = '#fff'; gf.shadowBlur = small ? 46 : 60; gf.shadowOffsetX = 4000;
  gf.fillStyle = '#fff'; gf.fillRect(-S.w * 0.54 - 4000 * Math.cos(S.r), -S.h * 0.60 + 4000 * Math.sin(S.r), S.w * 1.08, S.h * 1.2);
  gf.restore();

  const d0 = gc.getImageData(0, 0, W, H).data, d1 = gw.getImageData(0, 0, W, H).data, d2 = gs.getImageData(0, 0, W, H).data, d3 = gf.getImageData(0, 0, W, H).data;
  const ink = new ImageData(W, H);
  for (let i = 0; i < W * H * 4; i += 4) { ink.data[i] = d0[i]; ink.data[i + 1] = d1[i]; ink.data[i + 2] = Math.round(d2[i] * d2[i + 3] / 255); ink.data[i + 3] = d3[i]; }
  return { paper, ink, aspect: W / H };
}
