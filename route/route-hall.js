/* VMV Systematics — ROUTE, place 2: the hall.
   A long hall of cabinets seen from straight above, built like the town: instanced shapes with their cast shadows on a
   tiled floor. Rows run across the screen, back to back, in pairs around a cold aisle; the line comes down the central
   corridor on a cable ladder and a branch runs out along the ladder of every hot aisle, feeding the two rows that back
   onto it. The hall is far wider than the frame: its roof is only taken off as far as the picture needs (ROOF in
   route-glsl.js), so the rows run on under it.
   Which cabinets run is decided in the shaders (hallLit) from the scroll. Here every branch gets its fate: what the two
   tests leave of it, in metres from the corridor (0 = drawn back entirely, 1e3 = untouched).
   Three bays down the hall: before the first painted threshold nothing is tested; between the two, time has erased two
   branches in three; after the second, costs leave five short ones.
   World units are metres; x = 0 is the central corridor, y grows down the page. */
import { rng } from './core.js?v=6';
import { Buf, shape, KIND } from './route-map.js?v=6';

const { BOX, TUBE, DISC, TRAY, PAINT, CAB, BRANCH, DOOR } = KIND;
const SEG = 12, GAP = 1.2, NR = 16, NL = 11;         // twenty cabinets, then a cross aisle; blocks of cabinets to the right and to the left

export const HALL = {
  SP: 1.8,                                 // half width of the central corridor
  XL: -(1.8 + NL * (SEG + GAP) - GAP), XR: 1.8 + NR * (SEG + GAP) - GAP,     // where the rows end on each side
  WR: 1.8 + NR * (SEG + GAP) + 1.4,        // the right-hand wall (the left one is never under the open part of the roof)
  Y0: -3.4, END: 170.2,                    // first wall, end wall
  YC: 9, PITCH: 6,                         // y of the first cold aisle, distance between two cold aisles
  COOL: [35.1, 42.9],                      // a corridor of cooling units across the hall
  COR: [71.1, 78.9, 119.1, 126.9],         // the two painted thresholds across the hall
  SPLIT: 176.4,                            // where the line stops, on the building behind the end wall, before it goes on as five
};

export function makeHall() {
  const R = rng(9041), H = HALL;
  const under = new Buf(12), base = new Buf(12), tops = new Buf(12), hp = new Buf(8), beads = new Buf(8), pts = new Buf(8), far = new Buf(8);
  const fr = x => x - Math.floor(x);
  const h21 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  const segs = [];                                     // [x0, x1] of every block of cabinets, both sides
  for (let i = 0; i < NR; i++) segs.push([H.SP + i * (SEG + GAP), H.SP + i * (SEG + GAP) + SEG]);
  for (let i = 0; i < NL; i++) segs.push([-H.SP - i * (SEG + GAP) - SEG, -H.SP - i * (SEG + GAP)]);
  const LEN = [-H.XL - H.SP, H.XR - H.SP];             // length of a ladder, left and right
  const skip = k => k === 5 || k === 11 || k === 19;   // pairs of rows left out: the cooling corridor, the two thresholds
  const NP = 27;

  /* the ladders over the hot aisles (y = 6, 12, …) and the fate of the branch each one carries, on each side of the corridor */
  const KEEP = { 21: [1, 8.4], 22: [0, 12.6], 24: [1, 6.0], 25: [0, 16.2], 26: [1, 10.2] };     // the five that stay: ladder -> side, metres kept
  const lad = [];
  for (let j = 0; j <= NP; j++) {
    const yh = 6 + 6 * j, has = (j < NP && !skip(j)) || (j > 0 && !skip(j - 1));
    if (!has) { lad.push(null); continue; }
    const bay = yh < H.COR[0] + 2 ? 0 : yh < H.COR[2] + 2 ? 1 : 2, f = [];
    for (let side = 0; side < 2; side++) {
      let e1 = 1e3, e2 = 1e3;
      if (bay === 1) { if (R() < 0.62) e1 = e2 = 0; }
      else if (bay === 2) {
        const k = KEEP[j];
        if (k && k[0] === side) e2 = k[1];
        else { e2 = 0; if (R() < 0.3) e1 = 0; }
      }
      f.push({ e1, e2, delay: R() * 0.8 });
    }
    lad.push({ yh, f });
  }

  // the cabinets: runs of three to nine side by side; a point of light over every door; here and there a door that will be left open
  for (let k = 0; k < NP; k++) {
    if (skip(k)) continue;
    const yc = H.YC + H.PITCH * k;
    for (const rw of [-1, 1]) {
      const y = yc + rw * 1.5, ang = rw < 0 ? 0 : Math.PI, L = lad[rw < 0 ? k : k + 1];
      for (const [x0, x1] of segs) {
        const F = L.f[x0 < 0 ? 0 : 1], n = Math.round((x1 - x0) / 0.6);
        let c = 0;
        while (c < n) {
          let m = 3 + Math.floor(R() * 7);
          if (n - c - m < 3) m = n - c;
          const xa = x0 + c * 0.6, xm = xa + m * 0.3, seed = R();
          shape(base, xm, y, m * 0.3, 0.6, ang, 2.2, CAB, seed, R(), F.e1, F.e2, F.delay);
          hp.put([xm, y - rw * 0.6, m * 0.3, -rw, F.e1, F.e2, seed, F.delay]);
          for (let i = 0; i < m; i++) {                // the same hash as in the shaders says which cabinets are fitted
            const ci = rw < 0 ? i : m - 1 - i, hc = h21(ci + seed * 917, seed * 113 + 2), x = xa + (i + 0.5) * 0.6;
            if (hc >= 0.07) beads.put([x, y - rw * 0.57, F.e1, F.e2, L.yh, R(), 2.4 + 5.0 * hc * hc, F.delay]);
            if (F.e2 < 100 && Math.abs(x) < 46 && Math.abs(x) - H.SP > F.e2 + 0.6 && R() < 0.11) {
              const sd = R() < 0.5 ? -1 : 1, a = (R() - 0.5) * 0.7;     // hinged on one side of the cabinet, swung out into the aisle
              shape(base, x + sd * 0.29 + Math.sin(a) * 0.27, y - rw * (0.62 + Math.cos(a) * 0.27), 0.022, 0.28, a * rw, 2.0, DOOR, L.yh, R(), F.e1, F.e2, F.delay);
            }
          }
          c += m;
        }
      }
    }
  }
  // a cable ladder over every hot aisle, between the backs of two rows, and the branch of the line it carries
  for (const l of lad) if (l) for (const side of [0, 1]) {
    const Ls = LEN[side], dir = side ? 1 : -1, cx = dir * (H.SP + Ls / 2), a = side ? 0 : Math.PI, F = l.f[side];
    shape(base, cx, l.yh, Ls / 2, 0.26, a, 2.7, TRAY, R(), 0.55, 0.3, 0, 0.024);
    shape(tops, cx, l.yh, Ls / 2, 0.02, a, 0, BRANCH, F.delay, 0, F.e1, F.e2, H.SP);
    if (F.e2 > 0 && F.e2 < 100) {                      // what stays lit to the end is seen from high up as a pool of light on the line
      const x = dir * (H.SP + F.e2 * 0.5);
      far.put([x, l.yh, 8 + F.e2 * 0.3, 1.0, 1, R(), 0, 0]);
    }
  }

  // the central corridor: its cable ladder (the line rides on it), painted edges, the number of every cold aisle
  const len = H.END - H.Y0, words = [];
  shape(base, 0, H.Y0 + len / 2, len / 2 + 30, 0.46, Math.PI / 2, 2.9, TRAY, 0.3, 0.6, 0.3, 0, 0.028);
  for (const e of [-1, 1]) shape(under, e * 1.42, H.Y0 + len / 2, len / 2, 0.05, Math.PI / 2, 0, PAINT, R(), 1, 0, 0, 0.8);
  for (let k = 0, n = 1; k < NP; k++) {
    if (skip(k)) continue;
    words.push({ num: (n < 10 ? '0' : '') + n, x: 0.98, y: H.YC + H.PITCH * k, cap: [0.40, 0.40], tone: 0, layer: 0 });
    n++;
  }
  // the two thresholds: hatched borders across the hall, a riser for the cables on the far side of the corridor, a floor hatch
  for (let i = 0; i < 2; i++) {
    const mid = (H.COR[2 * i] + H.COR[2 * i + 1]) / 2;
    for (const e of [0, 1]) {
      const y = H.COR[2 * i + e] + (e ? -0.62 : 0.62);
      for (const [x0, x1] of [[H.XL, -H.SP], [H.SP, H.XR]]) shape(under, (x0 + x1) / 2, y, (x1 - x0) / 2, 0.27, 0, 0, PAINT, R(), 0.95, 2, 0.55, 0.8);
    }
    shape(under, -8.2, mid, 4.9, 2.3, 0, 0, PAINT, R(), 0.8, 2, 0.9, 0.5);         // a hatched bay kept clear,
    shape(under, -8.2, mid, 4.9, 2.3, 0, 0, PAINT, R(), 0.9, 3, 0.12, 0.8);
    shape(base, -4.6, mid - 2.2, 0.62, 0.62, 0, 3.4, BOX, R(), 0.6, 2, 0, 3);      // the riser,
    shape(base, -4.6, mid - 0.2, 1.45, 0.11, Math.PI / 2, 3.0, TUBE, R(), 0.5, 3);
    shape(under, -11.6, mid + 0.4, 0.42, 0.42, 0, 0.02, DISC, R(), 0.5, 5);        // the hatch
    /* the words painted on the floor beside the line, one over the other.
       cap = height of the capitals (m), max = longest a word may be; [wide and desk, phones] */
    const ks = i ? ['costsA', 'costsB'] : ['unseenA', 'unseenB'];
    ks.forEach((key, q) => words.push({ key, x: 3.5, y: mid + (q ? 1.62 : -1.62), align: -1, cap: [2.2, 1.08], max: [14.8, 7.6], tone: 0, layer: 0, group: 1 }));
  }
  // the cooling corridor: units back to back down its length, two mains on their brackets
  {
    const y0 = H.COOL[0], y1 = H.COOL[1], mid = (y0 + y1) / 2;
    for (const [xa, xb] of [[H.SP + 1.2, H.XR], [H.XL, -H.SP - 1.2]]) {
      for (let x = xa + 1.7; x < xb - 1.6; x += 3.6) for (const e of [-1, 1]) shape(base, x, mid + e * 2.55, 1.56, 0.8, 0, 2.1, BOX, R(), 0.9, 0, 0, 1);
      for (const e of [-1, 1]) shape(base, (xa + xb) / 2, mid + e * 0.62, (xb - xa) / 2, 0.15, 0, 0.9, TUBE, R(), 0.55, 3, Math.round((xb - xa) / 3));
      for (let x = xa + 2.4; x < xb; x += 6) shape(under, x, mid, 0.09, 1.0, 0, 0, BOX, R(), 0.4, 1);
    }
  }
  // two caged bays: wire walls on posts around a block of cabinets, a mesh over it
  for (const [k, x0, x1] of [[15, -H.SP - SEG - 0.5, -H.SP + 0.3], [23, H.SP + SEG + GAP - 0.5, H.SP + 2 * SEG + GAP + 0.5]]) {
    const yc = H.YC + H.PITCH * k, xm = (x0 + x1) / 2, hx = (x1 - x0) / 2, hy = 2.62;
    shape(tops, xm, yc, hx, hy, 0, 0, PAINT, R(), 0.42, 2, 0.19, 0.42);
    for (const e of [-1, 1]) {
      shape(base, xm, yc + e * hy, hx, 0.035, 0, 2.6, BOX, R(), 0.7, 1);
      shape(base, xm + e * hx, yc, 0.035, hy, 0, 2.6, BOX, R(), 0.7, 1);
      for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 5) shape(tops, x, yc + e * hy, 0.07, 0.07, 0, 0, BOX, R(), 0.9, 1);
    }
  }
  // columns where the cross aisles meet every other hot aisle; the walls; the cooling units that stand against them
  for (let y = H.YC + 3; y < H.END - 2; y += 12) {
    if (y > H.COOL[0] - 1 && y < H.COOL[1] + 1) continue;
    for (const [x0] of segs) if (x0 !== H.SP) shape(base, x0 - GAP / 2, y, 0.32, 0.32, 0, 4.4, BOX, R(), 0.55, 2);
  }
  const wall = (x, y, hx, hy) => shape(base, x, y, hx, hy, 0, 5.2, BOX, R(), 0.62, 2, Math.round(Math.max(hx, hy) / 3));
  wall((H.XL + H.WR) / 2, H.Y0 - 0.3, (H.WR - H.XL) / 2 + 0.6, 0.3);
  wall((H.XL + H.WR) / 2, H.END + 0.3, (H.WR - H.XL) / 2 + 0.6, 0.3);
  shape(base, H.WR + 0.3, H.Y0 + len / 2, len / 2, 0.3, Math.PI / 2, 5.2, BOX, R(), 0.62, 2, 60);
  for (let x = H.XL + 3; x < H.WR - 2; x += 4.4) {
    if (Math.abs(x) < 2.6) continue;
    shape(base, x, H.Y0 + 1.25, 1.55, 0.78, 0, 2.1, BOX, R(), 0.9, 0, 0, 1);
    shape(base, x, H.END - 1.25, 1.55, 0.78, 0, 2.1, BOX, R(), 0.9, 0, 0, 1);
  }

  const path = [];
  for (let y = H.Y0 - 60; y < H.SPLIT; y += 5) path.push(0, y);
  path.push(0, H.SPLIT);
  return { under: under.done(), base: base.done(), tops: tops.done(), hp: hp.done(), beads: beads.done(), pts: pts.done(), far: far.done(), path, words };
}
