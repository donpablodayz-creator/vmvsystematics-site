/* VMV Systematics — ROUTE, place 3: the yard.
   It lies behind the building that closes the hall: the line stops on that building and goes on as five, side by side
   in five bays. Each one stops at an open isolator (a blade on two insulators): the scroll swings the blades shut one
   after the other and a plate drops beside each (humans). Further down one line trips alone (together), the others join
   into one trunk, and the trunk crosses three breakers whose setting dial, spring and moving contact are operated by the
   scroll (risk).
   Everything here is static geometry (instances for the shape shader of route-glsl.js) except pose(), which writes
   the moving parts for one frame from a handful of numbers between 0 and 1.
   Two layouts: wide (desk and ultrawide) and compact (phones). World units are metres, y grows down the page;
   y = 0 is the row of isolators, x = 0 the middle bay and the trunk. */
import { rng } from './core.js?v=6';
import { Buf, shape, KIND } from './route-map.js?v=6';

const { BOX, TUBE, DISC, TRAY, SHADE, CAR, TREE } = KIND;
const sm = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

export function makeYard(compact) {
  const R = rng(compact ? 7313 : 7309);
  const under = new Buf(12), base = new Buf(12), tops = new Buf(12), over = new Buf(12), roof = new Buf(12), pts = new Buf(8), pools = new Buf(8);
  const BAY = compact ? 2.6 : 3.8, X = k => (k - 2) * BAY;
  const L = {
    compact, BAY, X, open: compact ? 0.64 : 1.0,      // how far a blade swings open (radians)
    JAW: -1.75, HINGE: 1.75,                          // the isolators: fixed contact, hinge
    YG: compact ? 8.9 : 7.4, YD: compact ? 13.6 : 12.2, YJ0: compact ? 19.5 : 18.5, YJ1: compact ? 27.5 : 26.5,     // gantry, the row where one line trips, where the lines join
    YB: compact ? [35.5, 44.5, 53.5] : [33.4, 37.7, 42.0],     // the three breakers
    YR: compact ? -8.6 : -9.5, DEEP: 24,              // the building behind the hall: where it ends, how deep it is
    XW: -17.2, XF: compact ? 8.3 : 12.6,              // wide: the roof that runs along the yard ; the fence
    YEND: 150, YF: 63, CR: compact ? 0.045 : 0.036, CT: 0.05,     // end of the trunk, the far fence; radius of a conductor, of the trunk
    MX: BAY / 2, MY: compact ? 4.75 : 2.95,           // the operating box beside each isolator
    SX: compact ? 1.3 : 1.9,                          // the plate beside the line that trips
    // a breaker: travel of the moving contact, contact to carriage, where the crosshead rests, its stroke, end of the rails, the end block, the frame
    M: compact ? { go: 1.6, rod: 2.6, xr: 7.3, st: 1.5, rail: 8.2, blk: 7.85, x0: -3.55, x1: 8.4 } : { go: 3.0, rod: 3.2, xr: 9.3, st: 1.7, rail: 10.15, blk: 9.75, x0: -8.95, x1: 10.35 },
  };
  L.YS = L.YR - L.DEEP + 6.2;                         // where the line becomes five, on that building
  const M = L.M;
  const box = (B, x, y, hx, hy, z, mat, tone = 0.5, joints = 0, feat = 0, ang = 0) => shape(B, x, y, hx, hy, ang, z, BOX, R(), tone, mat, joints, feat);
  const tube = (B, x0, y0, x1, y1, r, z, mat, tone = 0.5, turns = 0, round = 0) => {
    const dx = x1 - x0, dy = y1 - y0;
    shape(B, (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(dx, dy) / 2, r, Math.atan2(dy, dx), z, TUBE, R(), tone, mat, turns, round);
  };
  const disc = (B, x, y, r, z, type, tone = 0.5, p2 = 0) => shape(B, x, y, r, r, 0, z, DISC, R(), tone, type, p2);
  const post = (x, y, r = 0.33) => {                   // a post insulator on its bolted plinth; the clamp that holds the conductor on it
    box(under, x, y, r + 0.27, r + 0.27, 0, 2, 0.5 + 0.2 * R(), 0, 3);
    disc(base, x, y, r, 1.7, 0, 0.45 + 0.3 * R(), r > 0.4 ? 6 : 5);
    box(over, x, y, r * 0.62, 0.075, 0, 1, 0.85);
  };
  const fanX = (k, y) => X(k) * sm((y - L.YS - 0.8) / (L.YR - 4.2 - L.YS - 0.8));
  const curveX = (k, y) => X(k) * (1 - sm((y - L.YJ0) / (L.YJ1 - L.YJ0)));

  /* ---- ground: an apron of concrete at the foot of the building, the strip under the operating boxes, the covers of the cable trenches ---- */
  const wB = 2 * BAY + (compact ? 1.3 : 2.4);
  box(under, 0.4, compact ? -4.9 : -4.2, wB, 0.8, 0, 2, 0.46, Math.round(wB / 0.7));
  if (compact) for (let k = 0; k < 5; k++) box(under, X(k) + L.MX, L.MY, 0.74, 2.7, 0, 2, 0.5, 2);
  else box(under, (X(0) - 0.9 + X(4) + L.MX + 2.2) / 2, L.MY, (X(4) + L.MX + 2.2 - X(0) + 0.9) / 2, 0.68, 0, 2, 0.5, Math.round((X(4) - X(0) + 5) / 0.9));
  for (let k = 0; k < 5; k++) box(under, X(k), (L.YR + L.YJ0) / 2, (L.YJ0 - L.YR) / 2, 0.40, 0, 4, 0.5, Math.round((L.YJ0 - L.YR) / 0.9), 0, Math.PI / 2);   // a trench runs under each line
  {
    const xt = X(4) + (compact ? 2.0 : 3.3), y0 = L.MY + 1.1, y1 = L.YJ1 + 2;      // and one down the side, to the breakers
    box(under, xt, (y0 + y1) / 2, (y1 - y0) / 2, 0.42, 0, 4, 0.46, Math.round((y1 - y0) / 0.9), 0, Math.PI / 2);
    for (let y = y0 + 3; y < y1; y += 6.3) disc(under, xt - 0.9, y, 0.2, 0, 5);
    for (let k = 0; k < 5; k++) R();                  // (keeps every seed below where it was)
  }

  /* ---- the five lines ---- */
  for (let k = 0; k < 5; k++) {
    const x = X(k);
    disc(base, x, L.YR + 0.34, 0.3, 2.4, 0, 0.5, 5);  // out through the wall of the building
    box(base, x, L.YR + 0.2, 0.46, 0.2, 2.6, 1, 0.5);
    post(x, -6.2);
    // the isolator: two insulators on a steel frame, the fixed contact above, the hinge below
    box(base, x, 0, 0.19, 2.3, 0.6, 1, 0.42);
    post(x, L.JAW, 0.44); post(x, L.HINGE, 0.44);
    tube(base, x, L.YR, x, L.JAW, L.CR, 1.8, 0, 0.5);
    box(tops, x, L.JAW - 0.03, 0.27, 0.19, 0, 1, 0.75);
    for (const e of [-1, 1]) box(tops, x + e * 0.215, L.JAW + 0.31, 0.05, 0.19, 0, 1, 0.9);
    disc(tops, x, L.HINGE, 0.25, 0, 1, 0.6);
    // its operating box on the concrete, the rod that turns the blade
    if (compact) {
      box(base, x + L.MX, L.MY, 0.5, 2.45, 1.0, 0, 0.72, 0, 3);
      tube(base, x + 0.32, L.HINGE + 0.2, x + L.MX - 0.3, L.MY - 2.3, 0.042, 0.9, 1, 0.5);
    } else {
      box(base, x + L.MX, L.MY, 1.52, 0.43, 1.1, 0, 0.72, 4, 3);
      tube(base, x + 0.34, L.HINGE + 0.22, x + L.MX - 1.38, L.MY - 0.12, 0.042, 0.9, 1, 0.5);
    }
    // down to the row where a line can trip
    for (const y of compact ? [10.9] : [5.0, 9.6]) post(x, y);
    tube(base, x, L.HINGE, x, L.YD - 0.85, L.CR, 1.8, 0, 0.5);
    box(base, x, L.YD, 0.14, 1.25, 0.6, 1, 0.4);
    post(x, L.YD - 0.85, 0.27); post(x, L.YD + 0.85, 0.27);
    box(tops, x, L.YD - 0.87, 0.17, 0.12, 0, 1, 0.75);
    disc(tops, x, L.YD + 0.85, 0.15, 0, 1, 0.6);
    // and on to where the lines join
    post(x, L.YJ0 - 1.2);
    tube(base, x, L.YD + 0.85, x, L.YJ0, L.CR, 1.8, 0, 0.5);
    if (k === 2) tube(base, x, L.YJ0, x, L.YJ1, L.CR, 1.8, 0, 0.5);
    else {
      const N = 40, sd = R();
      for (let i = 1; i < 10; i++) R();                // (keeps every seed below where it was)
      for (let i = 0; i < N; i++) {
        const y0 = L.YJ0 + (L.YJ1 - L.YJ0) * i / N, y1 = L.YJ0 + (L.YJ1 - L.YJ0) * (i + 1) / N, xa = curveX(k, y0), xb = curveX(k, y1);
        shape(base, (xa + xb) / 2, (y0 + y1) / 2, Math.hypot(xb - xa, y1 - y0) / 2 + 0.01, L.CR, Math.atan2(y1 - y0, xb - xa), 1.8, TUBE, sd, 0.5, 0, 0, 1);
      }
      const ym = (L.YJ0 + L.YJ1) / 2;
      post(curveX(k, ym), ym);
    }
  }
  // the gantry that crosses the bays above the lines: two lattice beams braced together, on lattice columns bolted to their footings
  {
    const hl = 2 * BAY + (compact ? 1.0 : 1.25);
    for (const e of [-1, 1]) {
      shape(over, 0, L.YG + e * 0.56, hl, 0.3, 0, 6.5, TRAY, R(), 0.62, 1.12, 1, 0.045);
      box(under, e * hl, L.YG, 0.92, 1.25, 0, 2, 0.52, 0, 3);
      box(over, e * hl, L.YG, 0.4, 0.86, 6.6, 1, 0.5, 0, 3);
      for (const q of [-1, 1]) box(over, e * hl, L.YG + q * 0.56, 0.47, 0.11, 6.6, 1, 0.74);
    }
    for (let x = -hl + 0.56; x < hl; x += 1.12) tube(over, x, L.YG - 0.56, x + 0.56, L.YG + 0.56, 0.03, 6.5, 3, 0.45);
    for (let k = 0; k < 5; k++) disc(over, X(k), L.YG, 0.2, 0, 0, 0.6, 4);       // the insulators the lines hang from
  }

  /* ---- the trunk and its three breakers ---- */
  post(0, L.YJ1 + 0.45, 0.46);
  box(tops, 0, L.YJ1 + 0.45, 0.42, 0.3, 0, 1, 0.75);
  const tr = [L.YJ1, ...L.YB.flatMap(y => [y - 1.12, y + 1.12]), L.YEND];
  for (let i = 0; i < tr.length; i += 2) {
    tube(base, 0, tr[i], 0, tr[i + 1], L.CT, 1.8, 0, 0.5);
    for (let y = tr[i] + 3.4; y < tr[i + 1] - 2.2; y += 4.6) post(0, y, 0.36);
  }
  L.YB.forEach(yb => {
    const x0 = M.x0, x1 = M.x1, yt = compact ? yb - 3.74 : yb - 1.52;          // on phones the rating plate stands in the same frame, above the mechanism
    box(under, (x0 + x1) / 2, (yt + yb + 1.52) / 2, (x1 - x0) / 2, (yb + 1.52 - yt) / 2 + 0.26, 0, 2, 0.5, Math.round((x1 - x0) / 1.2));
    for (const y of compact ? [yt, yb - 1.62, yb + 1.52] : [yt, yb + 1.52]) box(base, (x0 + x1) / 2, y, (x1 - x0) / 2 - 0.15, 0.1, 0.5, 1, 0.5);
    for (const x of [x0 + 0.2, x1 - 0.2]) box(base, x, (yt + yb + 1.52) / 2, 0.1, (yb + 1.52 - yt) / 2, 0.5, 1, 0.5);
    for (const x of [-0.95, 0.95]) box(base, x, yb, 0.1, 1.52, 0.5, 1, 0.5);
    // the fixed contacts on the trunk, above and below the gap
    for (const e of [-1, 1]) {
      post(0, yb + e * 1.12, 0.47);
      box(tops, 0, yb + e * 1.14, 0.3, 0.2, 0, 1, 0.8);
      for (const q of [-1, 1]) box(tops, q * 0.255, yb + e * 0.8, 0.055, 0.17, 0, 1, 0.92);
    }
    // the housing with the setting dial, and the rating plate
    if (compact) {
      box(base, -2.2, yb, 1.15, 1.22, 1.5, 0, 0.72, 2);
      box(base, 4.45, yb - 2.68, 3.72, 0.8, 1.2, 0, 0.72, 5);
      box(tops, 4.45, yb - 2.68, 3.56, 0.63, 0, 3, 0.4, 0, 3);
    } else {
      box(base, -4.95, yb, 3.85, 1.22, 1.5, 0, 0.72, 5);
      box(tops, -5.75, yb, 2.8, 0.68, 0, 3, 0.4, 0, 3);
    }
    disc(tops, -2.05, yb, 0.82, 0, 2);
    // the mechanism on the other side: two guide rails, the end block with its handwheel
    for (const e of [-1, 1]) tube(base, 1.1, yb + e * 0.84, M.rail, yb + e * 0.84, 0.062, 1.0, 1, 0.6);
    box(base, M.blk, yb, 0.42, 0.98, 1.5, 0, 0.8, 0, 3);
    disc(tops, M.blk, yb, 0.36, 0, 1, 0.5);
  });

  /* ---- around the compound: the fence, and (wide) a kerbed service road along the roof of the building's wing ---- */
  {
    const fence = (x0, y0, x1, y1) => {
      const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
      shape(base, (x0 + x1) / 2, (y0 + y1) / 2, l / 2, 0.03, a, 2.3, TRAY, R(), 0.7, 1, 2, 0.022);
      for (let s = 0; s <= l + 0.01; s += l / Math.max(1, Math.round(l / 2.6))) disc(base, x0 + (x1 - x0) * s / l, y0 + (y1 - y0) * s / l, 0.055, 2.3, 6, 0.6);
    };
    const xl = compact ? -L.XF : -10.2;
    fence(xl, L.YR + 0.3, xl, L.YF); fence(L.XF, L.YR + 0.3, L.XF, L.YF);
    fence(xl, L.YF, -1.7, L.YF); fence(1.7, L.YF, L.XF, L.YF);
    if (!compact) {
      const y0 = L.YR, y1 = L.YF + 6, ym = (y0 + y1) / 2, hl = (y1 - y0) / 2;
      box(under, -14.6, ym, hl, 2.0, 0, 5, 0.5, 0, 0, Math.PI / 2);
      for (const x of [-16.72, -12.48]) box(under, x, ym, hl, 0.09, 0, 2, 0.6, Math.round(hl * 2), 0, Math.PI / 2);
      for (let y = y0 + 5; y < y1; y += 13.5) disc(under, -15.95, y, 0.2, 0, 5);
    }
  }
  /* ---- beyond the fence, seen only from high up: the cooling plant of the hall on its gravel, a road with its lamps, parked cars, trees ---- */
  for (let x = L.XF + 11; x < 214; x += 11.5) for (const y of [L.YR + 7, L.YR + 16.5, L.YR + 26, L.YR + 35.5]) {
    shape(base, x, y, 4.3, 2.3, 0, 3.2, BOX, R(), 0.8, 0, 0, 1);
    shape(base, x + 5.6, y + 0.4, 2.6, 0.14, Math.PI / 2, 0.6, TUBE, R(), 0.6, 3);
  }
  {
    const yr = L.YR + 46, x0 = L.XF + 4;
    box(under, (x0 + 220) / 2, yr, (220 - x0) / 2, 3.3, 0, 5, 0.5);
    for (let x = x0 + 9; x < 215; x += 27) { pools.put([x, yr - 4, 20, 0.5, -0.9, R(), 0, 0]); pts.put([x, yr - 4, 0.2, 4.2, -0.9, R(), 1.8, 0.04]); }
    for (let x = x0 + 4; x < 150; x += 2.9) if (R() < 0.42) shape(base, x, yr + 7.2 + (R() - 0.5) * 0.3, 2.0 + R() * 0.3, 0.88, Math.PI / 2 + (R() - 0.5) * 0.06, 1.4, CAR, R(), R());
    for (let k = 0; k < 150; k++) {
      const x = (compact ? -60 : L.XW + 4) + R() * (compact ? 280 : 230), y = L.YF + 12 + R() * 84, r = 2.6 + R() * 3.2;
      if (Math.abs(x) > 6 && !(y < yr + 13 && x > x0)) shape(base, x, y, r * (0.9 + 0.2 * R()), r * (0.9 + 0.2 * R()), R() * 6.28, 9, TREE, R(), R());
    }
  }
  /* ---- wide: on the roof of the building the line is carried in the open: its ladder from the hall, the box where it becomes five, five ladders fanning out ---- */
  for (const y of [L.YR - L.DEEP + 8.5, L.YR - L.DEEP + 15.5]) for (let x = compact ? 1.7 : 5.2; x < 60; x += 3.4) for (const e of [-1, 1]) {      // roof lights on the building, in two rows (wide: clear of the line)
    if (compact || Math.abs(fanX(e > 0 ? 4 : 0, y)) + 2.6 < x) shape(roof, e * x, y, 1.05, 0.62, 0, 0, KIND.DORMER, R(), R());
  }
  if (!compact) {
    const y0 = L.YR - L.DEEP;
    shape(roof, 0, (y0 + L.YS) / 2, (L.YS - y0) / 2, 0.4, Math.PI / 2, 0.5, TRAY, R(), 0.6, 0.3, 0, 0.028);
    box(roof, 0, L.YS + 0.1, 0.95, 0.62, 0.9, 1, 0.62, 0, 3);
    for (let k = 0; k < 5; k++) for (let i = 0, N = 9; i < N; i++) {
      const ya = L.YS + 0.7 + (L.YR - 0.4 - L.YS - 0.7) * i / N, yb = L.YS + 0.7 + (L.YR - 0.4 - L.YS - 0.7) * (i + 1) / N, xa = fanX(k, ya), xb = fanX(k, yb);
      shape(roof, (xa + xb) / 2, (ya + yb) / 2, Math.hypot(xb - xa, yb - ya) / 2 + 0.05, 0.21, Math.atan2(yb - ya, xb - xa), 0.5, TRAY, R(), 0.6, 0.3, 0, 0.022);
      box(roof, xa, ya, 0.34, 0.1, 0.12, 2, 0.55, 0, 0, Math.atan2(yb - ya, xb - xa) + Math.PI / 2);      // the block it stands on
    }
  }

  /* the words: plates and tags. cap = height of the capitals (m), max = longest the word may be; [wide and desk, phones].
     dyn: the word belongs to a moving part and is drawn by pose(). num: figures painted on the ground. */
  const words = [];
  L.YB.forEach((yb, i) => words.push(compact
    ? { key: ['exposure', 'loss', 'size'][i], x: 4.45, y: yb - 2.68, align: 0, cap: [0.56, 0.56], max: [6.7, 6.7], tone: 1, layer: 1, group: 1 }
    : { key: ['exposure', 'loss', 'size'][i], x: -5.75, y: yb, align: 0, cap: [0.50, 0.50], max: [5.0, 5.0], tone: 1, layer: 1, group: 1 }));
  words.push({ key: 'release', x: 0, y: 0, align: 0, cap: [0.335, 0.52], max: [2.72, 4.5], tone: 1, layer: 1, dyn: true });
  words.push({ key: 'stop', x: 0, y: 0, align: 0, cap: [0.335, 0.52], max: [1.6, 2.1], tone: 1, layer: 1, dyn: true });
  for (let k = 0; k < 5; k++) words.push({ num: '0' + (k + 1), x: X(k) + (compact ? 0.72 : 0.98), y: compact ? -4.9 : -4.2, cap: [0.5, 0.36], tone: 0, layer: 0 });
  // floodlights: x, y, radius, intensity (they light the ground and everything that stands on it)
  L.lamps = [
    [-1.4 * BAY, -6.4, 13, 1.25], [1.6 * BAY, -6.0, 13, 1.4], [-1.1 * BAY, L.YG + 2.0, 12, 0.8], [1.5 * BAY, L.YG + 1.4, 12, 1.0], [0.5 * BAY, L.YJ0 + 3.4, 12, 1.0],
    [compact ? -2 : -5, L.YB[0] - 3.4, 13, 1.25], [compact ? 5 : 6.5, L.YB[1] + 0.4, 13, 1.35], [compact ? 0 : -3, L.YB[2] + 3.8, 13, 1.2], [2, L.YB[2] + 19, 12, 0.8],
  ];
  if (compact) for (const q of L.lamps) q[3] *= 0.6;
  // the paths of the line: five branches from the box on the building down to the junction, then the trunk
  L.paths = [];
  for (let k = 0; k < 5; k++) {
    const p = [];
    for (let y = L.YS; y < L.YR; y += 0.25) p.push(fanX(k, y), y);
    for (let y = L.YR; y < L.YJ0; y += 1) p.push(X(k), y);
    for (let y = L.YJ0; y <= L.YJ1 + 1e-6; y += 0.25) p.push(curveX(k, y), y);
    L.paths.push(p);
  }
  L.trunk = [];
  for (let y = L.YJ1; y <= L.YEND + 20; y += 1) L.trunk.push(0, y);

  /* ---- the moving parts. P: blade[5], seal[5], trip, stop, dial[3], lock[3], charge[3], close[3] (all 0…1).
          db / dt: Float32Arrays of base and top instances; dl: lights; tpl: word instances laid out by route.js.
          Leaves the counts in L.nb, L.nt, L.nl. ---- */
  const put = (a, n, x, y, hx, hy, ang, z, kind, seed, tone, p1 = 0, p2 = 0, p3 = 0) => {
    const i = n * 12;
    a[i] = x; a[i + 1] = y; a[i + 2] = hx; a[i + 3] = hy; a[i + 4] = ang; a[i + 5] = z; a[i + 6] = kind; a[i + 7] = seed; a[i + 8] = tone; a[i + 9] = p1; a[i + 10] = p2; a[i + 11] = p3;
    return n + 1;
  };
  const rod = (a, n, x0, y0, x1, y1, r, z, mat, tone, turns, round, seed) =>
    put(a, n, (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2, r, Math.atan2(y1 - y0, x1 - x0), z, TUBE, seed, tone, mat, turns, round);
  // a plate that drops onto something: its shadow closes up under it, then the plate (as long as its word), then the word engraved in it.
  // w: { i: the word laid out at the origin, ox, oy: where its strip sits }; ang: the plate reads across (0) or down (PI / 2)
  const tag = (a, n, x, y, f, w, ang) => {
    if (f <= 0.001 || !w) return n;
    const al = Math.min(1, f * 3), up = (1 - f) * (1 - f), s = 1 + 0.45 * up, c = Math.cos(ang), sn = Math.sin(ang);
    const hx = w.i[2] + 0.13, hy = w.i[3];
    n = put(a, n, x + 0.9 * up + 0.05, y + 1.05 * up + 0.06, hx * s, hy * s, ang, 0, SHADE, 0.5, 0.55 * al);
    n = put(a, n, x, y, hx * s, hy * s, ang, 0, BOX, 0.37, 0.5, 3, 0, 4 + 0.99 * al);
    return put(a, n, x + (c * w.ox - sn * w.oy) * s, y + (sn * w.ox + c * w.oy) * s, w.i[2] * s, w.i[3] * s, ang, 0, KIND.WORD, al, 1, w.i[9], w.i[10], w.i[11]);
  };
  L.pose = (P, db, dt, dl, tpl) => {
    let nb = 0, nt = 0, nl = 0;
    const LB = L.HINGE - L.JAW;
    for (let k = 0; k < 5; k++) {                      // the blades of the isolators, and the plate that drops beside each when it is shut
      const th = L.open * (1 - P.blade[k]), dx = Math.sin(th), dy = -Math.cos(th), x = X(k);
      nb = rod(db, nb, x - dx * 0.3, L.HINGE - dy * 0.3, x + dx * (LB + 0.12), L.HINGE + dy * (LB + 0.12), 0.15, 1.9, 0, 0.55, 0, 1, 0.11 + k * 0.1);
      nt = tag(dt, nt, x + L.MX, L.MY, P.seal[k], tpl.release, compact ? Math.PI / 2 : 0);
    }
    for (let k = 0; k < 5; k++) {                      // the links further down: one of them opens
      const th = k === 3 ? 1.12 * P.trip : 0, dx = Math.sin(th), dy = -Math.cos(th), x = X(k), y = L.YD + 0.85;
      nb = rod(db, nb, x - dx * 0.12, y - dy * 0.12, x + dx * 1.78, y + dy * 1.78, 0.085, 1.9, 0, 0.55, 0, 1, 0.63 + k * 0.05);
    }
    nt = tag(dt, nt, X(3) + L.SX, L.YD + (compact ? 0.3 : 0), P.stop, tpl.stop, 0);
    for (let i = 0; i < 3; i++) {                      // the breakers
      const yb = L.YB[i], xb = M.go * (1 - P.close[i]), xc = xb + M.rod, xr = M.xr - M.st * P.charge[i];
      nb = rod(db, nb, xr + 0.18, yb, M.blk - 0.41, yb, 0.058, 1.2, 3, 0.6, Math.round((M.blk - 0.41 - xr - 0.18) / 0.075), 0, 0.21 + i * 0.1);   // the charging screw
      nb = rod(db, nb, xb + 0.19, yb, xc - 0.5, yb, 0.10, 1.9, 2, 0.6, 14, 0, 0.27 + i * 0.1);                                      // the insulating rod
      nb = rod(db, nb, xc + 0.5, yb, xr - 0.18, yb, 0.45, 1.25, 4, 0.62, 13, 0, 0.33 + i * 0.1);                                   // the closing spring
      nb = put(db, nb, xc, yb, 0.5, 1.0, 0, 1.3, BOX, 0.41 + i * 0.1, 0.9, 0, 0, 3);                                               // the carriage on its rails
      nb = put(db, nb, xr, yb, 0.18, 1.0, 0, 1.3, BOX, 0.47 + i * 0.1, 0.7, 1);                                                    // the crosshead that charges the spring
      nb = put(db, nb, xb, yb, 0.19, 0.86, 0, 2.2, BOX, 0.53 + i * 0.1, 0.92, 1);                                                  // the moving contact
      const ph = -Math.PI / 2 - 3.9 * (1 - P.dial[i]);                                                                             // the pointer on the knob of the dial,
      nt = put(dt, nt, -2.05 + Math.cos(ph) * 0.46, yb + Math.sin(ph) * 0.46, 0.27, 0.04, ph, 0, BOX, 0.59, 0.25, 0);
      const pr = 1.11 - 0.25 * P.lock[i];                                                                                          // the pin that drops into its rim and holds it
      nt = put(dt, nt, -2.05 + 0.7071 * pr + 0.05 * (1 - P.lock[i]), yb - 0.7071 * pr + 0.06 * (1 - P.lock[i]), 0.17, 0.085, -0.7854, 0, SHADE, 0.5, 0.5);
      nt = put(dt, nt, -2.05 + 0.7071 * pr, yb - 0.7071 * pr, 0.15, 0.062, -0.7854, 0, BOX, 0.61, 0.95, 1);
      // when its contact has closed a lamp comes on over the rating plate
      const px = compact ? 4.45 : -5.75, py = compact ? yb - 2.68 : yb;
      nl = light(dl, nl, px, py, 4.6, 0.16 * P.close[i] * P.close[i]);
      nl = light(dl, nl, compact ? 8.06 : -8.2, py - (compact ? 0 : 0.92), 0.32, 2.2 * P.close[i] * P.close[i]);
    }
    L.nb = nb; L.nt = nt; L.nl = nl;
  };
  const light = (a, n, x, y, r, I) => { const i = n * 8; a[i] = x; a[i + 1] = y; a[i + 2] = r; a[i + 3] = I; a[i + 4] = 1; a[i + 5] = 0.3 + n * 0.1; a[i + 6] = 0; a[i + 7] = 0; return n + 1; };
  return { under: under.done(), base: base.done(), tops: tops.done(), over: over.done(), roof: roof.done(), pts: pts.done(), pools: pools.done(), words, L };
}
