/* THREAD — PL. III to PL. V: what the survivors go through after the load frame. Modelled in millimetres
   (1000 mm = one screen at zoom 1) and drawn by the engraving material of thread-ink.js.
   PL. III  the sealing beam (a roller carriage crimps a lead seal on every strand), the closing head (a die bolted
            into a beam as wide as the screen) and the rope;
   PL. IV   the ring dynamometer, its needle and the stop it meets;
   PL. V    the armouring head (a planetary cage of bobbins), the cable and its cut section, the stripped end. */
import { Ink, slot, slotAspect } from './thread-ink.js';

export const ROPE = { core: 27, R: 40.5, r: 13.5, pitch: 520, out: 54 };
export const CABLE = { R: 82, r: 14.2, n: 18, pitch: 740, out: 96.2, bed: 67.8 };
export const SEAL_Z = 19;

const hex = (b, x, y, z0, z1, r, o) => b.cyl('z', z0, z1, x, y, r, { seg: 6, hull: 0, lw: 0.7, ...o });
const hexY = (b, x, z, y0, y1, r, o) => b.cyl('y', y0, y1, z, x, r, { seg: 6, hull: 0, lw: 0.7, ...o });
const dome = (b, x, y, z, r) => b.lathe('z', x, y, [[z, r], [z + r * 0.36, r * 0.86], [z + r * 0.6, r * 0.5], [z + r * 0.68, 0]], { seg: 12, hull: 0, lw: 0.6, edges: 'first' });

/* ---------- PL. III: the sealing beam, from X0 to X1. xs = where the strands cross it (mm, origin on the axis of the thread) ---------- */
export function sealBeam({ x0: X0, x1: X1, xs, panel = null, cover = null }) {
  const b = new Ink(), x0 = xs[0] - 96, x1 = xs[xs.length - 1] + 96;
  b.box(X0, -150, -200, X1, 150, 0, { tone: 0.13, den: 0.8, lw: 0, skip: 'x+x-y+y-z-' });
  if (panel) b.box(panel[0], -104, 0, panel[1], 104, 2.5, { kind: 1, lw: 0.9, hull: 0, skip: 'z-' });
  b.box(X0, 118, -200, X1, 150, 58); b.box(X0, -150, -200, X1, -118, 58);                 // the two rails the carriage runs on
  b.box(X0, 150, -44, X1, 163, 30, { hull: 0, lw: 0.8 }); b.box(X0, -163, -44, X1, -150, 30, { hull: 0, lw: 0.8 });
  for (let x = Math.ceil(X0 / 70) * 70; x < X1; x += 70) for (const y of [134, -134]) b.lathe('z', x, y, [[58, 7], [60.6, 6], [62.2, 3.5], [62.8, 0]], { seg: 12, hull: 0, lw: 0.6, edges: 'first' });
  if (cover) {                                                                           // a plate over the strands, above the rail: it carries the text
    b.box(cover[0], cover[2], 0, cover[1], cover[3], 34, { kind: 1, lw: 1 });
    for (const x of [cover[0] + 16, cover[1] - 16]) for (const y of [cover[2] + 16, cover[3] - 16]) hex(b, x, y, 34, 41, 7);
  }
  b.box(x0, -48, 0, x1, 48, 16, { tone: 0.08, lw: 0.9 });                                // the anvil the seals are pressed on
  for (const x of [x0 + 12, x1 - 12]) for (const y of [-34, 34]) hex(b, x, y, 16, 22, 7);
  // the feed screw that carries the carriage along (channel 1)
  b.cyl('x', X0, X1, 184, 74, 10, { seg: 16, hatch: 'thread', tone: 0.1, den: 1.3, caps: false, spin: [0, 184, 74, 'x', 1] });
  xs.forEach((x, j) => {
    for (const y of [96, -96]) b.box(x - 12, y - 13, 0, x + 12, y + 13, 40, { lw: 0.8 });    // guides above and below
    // the seal: a blank bead until the roller has passed (gate 0 = position of the carriage), then a flattened disc of lead
    // with a struck mark. No two are crushed quite alike
    b.lathe('y', SEAL_Z, x, [[-21, 0], [-21, 11], [-13, 18], [13, 18], [21, 11], [21, 0]], { seg: 32, hatch: 'ring', tone: -0.05, gate: [0, x, -1] });
    const g = { gate: [0, x, 1] }, ri = 27 + ((j * 5) % 4) * 1.3, th = 20.4 + ((j * 3) % 3) * 0.9;
    b.lathe('z', x, 0, [[16, 0], [16, ri], [th, ri], [th, ri - 5], [th + 1.5, ri - 6.4]], { seg: 48, tone: -0.08, lw: 0.8, ...g });
    b.lathe('z', x, 0, [[th + 1.5, ri - 6.4], [th + 1.5, 0]], { seg: 48, kind: 1, lw: 0.8, hull: 0, edges: 'first', ...g });      // its face stays bare: the mark is all it carries
    b.push().move(x, 0, th + 1.6).rot('z', ((j * 7) % 5 - 2) * 0.06);
    const k2 = { kind: 2, hull: 0, lw: 0, ...g };                 // the mark: a ruled cartouche with one bar in it
    for (const y of [-6.2, 5]) b.box(-10.5, y, 0, 10.5, y + 1.2, 0.4, k2);
    for (const x2 of [-10.5, 9.3]) b.box(x2, -6.2, 0, x2 + 1.2, 6.2, 0.4, k2);
    b.box(-6, -1.5, 0, 6, 1.5, 0.4, k2);
    b.pop();
  });
  return b.geometry();
}

/* the carriage: two cheeks on the rails and the roller between them (channel 0). Origin = axis of the roller on the beam face */
export function carriage() {
  const b = new Ink();
  for (const sx of [-1, 1]) b.box(sx * 64 - 13, -214, 22, sx * 64 + 13, 214, 108, { tone: 0.14 });
  for (const sy of [-1, 1]) {
    b.box(-96, sy > 0 ? 163 : -228, -30, 96, sy > 0 ? 228 : -163, 116, { tone: 0.14 });
    for (const sx of [-1, 1]) { b.cyl('z', 116, 124, sx * 58, sy * 196, 18, { seg: 20, hull: 0, lw: 0.8 }); hex(b, sx * 58, sy * 196, 124, 130, 8); }
  }
  b.lathe('y', 62, 0, [[-70, 0], [-70, 40], [70, 40], [70, 0]], { seg: 30, tone: 0.04, spin: [0, 0, 62, 'y', 0] });
  b.cyl('y', -92, 92, 62, 0, 9, { seg: 12, hull: 0, lw: 0.6 });
  return b.geometry();
}

/* ---------- PL. III: the closing head. A beam from x0 to x1 with a bare panel; the die sits in a housing bolted
   through it. The seven strands go down its bell mouth, the rope leaves below through a collar that turns with it
   (channel 0). Origin = where the rope leaves the collar, on the axis. ---------- */
export const HEAD = { y0: 90, y1: 280, ft: 28, hx: 190, hz: 128, throat: 236, inset: 8 };
export function head({ x0, x1, panel = null }) {
  const b = new Ink(), { y0, y1, ft, hx, hz, inset } = HEAD, fl = 78, back = -230, turn = { seg: 64, hatch: 'ring' }, ym = (y0 + y1) / 2;
  b.box(x0, y0 + ft, back + 40, x1, y1 - ft, 0, { tone: 0.13, den: 0.8, lw: 0, skip: 'x+x-y+y-z-' });
  if (panel) b.box(panel[0], y0 + ft + inset, 0, panel[1], y1 - ft - inset, 2.5, { kind: 1, lw: 0.9, hull: 0, skip: 'z-' });
  b.box(x0, y1 - ft, back, x1, y1, fl); b.box(x0, y0, back, x1, y0 + ft, fl);
  for (let x = Math.ceil(x0 / 62) * 62; x < x1; x += 62) if (Math.abs(x) > hx + 24) { dome(b, x, y1 - ft / 2, fl, 7.5); dome(b, x, y0 + ft / 2, fl, 7.5); }
  for (const x of [-hx - 42, hx + 42]) b.box(x - 6, y0 + ft, 0, x + 6, y1 - ft, fl - 12, { lw: 0.8 });
  // the housing: two halves bolted round the die
  b.box(-hx, y0 - 8, -hz, hx, y1 + 8, hz, { tone: 0.2, den: 0.9, skip: 'y+' });
  b.box(-hx, y1 + 7, -hz, hx, y1 + 8, hz, { tone: 0.16, den: 0.8, dir: 1, skip: 'x+x-y-z+z-' });      // its top is ruled across, so the lines never close up
  b.box(-hx, ym - 1.6, hz, hx, ym + 1.6, hz + 0.4, { kind: 2, hull: 0, lw: 0 });
  for (const sx of [-1, 1]) for (const y of [y0 + 36, y1 - 36]) {
    b.cyl('z', hz, hz + 9, sx * (hx - 40), y, 24, { seg: 32, hull: 0, lw: 0.8 }); hex(b, sx * (hx - 40), y, hz + 9, hz + 26, 14.5, { hull: 1 });
  }
  // on its face, the cover of the die seat: a turned cap held by six screws
  b.lathe('z', 0, ym, [[hz, 84], [hz + 8, 84], [hz + 8, 66], [hz + 14, 62], [hz + 14, 0]], { seg: 64, hatch: 'ring', tone: 0.08, lw: 0.8 });
  for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * Math.PI * 2; hex(b, Math.sin(a) * 75, ym + Math.cos(a) * 75, hz + 8, hz + 14, 5.5); }
  // the bell mouth on top: a flange, a lip, the flare, and the dark bore the strands go down
  const yt = y1 + 8;
  b.lathe('y', 0, 0, [[yt, 124], [yt + 10, 124], [yt + 10, 110], [yt + 40, 110], [yt + 46, 104], [yt + 46, 98]], { ...turn, tone: 0.05 });
  b.lathe('y', 0, 0, [[yt + 46, 98], [yt + 22, 80]], { ...turn, tone: 0.34, edges: false });
  b.lathe('y', 0, 0, [[yt + 22, 80], [yt + 0.5, 78]], { ...turn, tone: 0.9, den: 1.2, lw: 0.8 });
  b.cyl('y', yt, yt + 0.5, 0, 0, 78, { kind: 2, hull: 0, lw: 0, seg: 64 });
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; hexY(b, Math.sin(a) * 117, Math.cos(a) * 117, yt + 10, yt + 16, 5.5); }
  // under the beam: the body of the die and its set screws, then the collar
  b.lathe('y', 0, 0, [[60, 0], [60, 124], [y0 - 8, 124]], { ...turn, tone: 0.08 });
  for (const a of [-1.1, 0, 1.1]) { b.push().rot('y', a); b.cyl('z', 122, 132, 0, 71, 9.5, { seg: 16, hull: 0, lw: 0.7 }); hex(b, 0, 71, 132, 143, 7, { hull: 1 }); b.pop(); }
  const sp = { spin: [0, 0, 0, 'y', 0] };
  b.lathe('y', 0, 0, [[0, 0], [0, 72], [24, 72], [24, 94], [60, 94], [60, 0]], { ...turn, tone: 0.1, ...sp });
  b.lathe('y', 0, 0, [[27, 94.6], [57, 94.6]], { seg: 64, tone: 0.3, hull: 0, lw: 0, den: 1.4, ...sp });                  // knurled band
  for (let k = 0; k < 4; k++) { b.push().rot('y', k * Math.PI / 2 + 0.4); b.cyl('z', 94.4, 95.3, 0, 42, 6, { kind: 2, hull: 0, lw: 0, seg: 20, ...sp }); b.pop(); }
  return b.geometry();
}

/* the rope: six strands laid round the red heart, which shows between them all the way down. It turns with the
   scroll (channel 0), so the lay travels down it. part = { i, a, b }: one strand is parted between a and b; the rope holds. */
export function rope({ y0, y1, part = null }) {
  const b = new Ink(), h = { y0, y1, R: ROPE.R, r: ROPE.r, n: 6, pitch: ROPE.pitch, hand: 1, twist: -0.6, seg: 12, per: 32 };
  b.set({ spin: [0, 0, 0, 'y', 0] });
  b.cyl('y', y0, y1, 0, 0, ROPE.core, { seg: 28, red: 1, hatch: 'lay', lw: 0, tone: -0.06 });
  b.helix({ ...h, each: part ? i => (i === part.i ? { y1: part.a } : null) : null }, { tone: 0.02, lw: 0 });
  if (part) {
    b.helix({ ...h, each: i => (i === part.i ? { y0: part.b } : false) }, { tone: 0.02, lw: 0 });
    const w = 2 * Math.PI / ROPE.pitch, at = y => { const th = part.i / 6 * Math.PI * 2 + w * (y0 - y); return [Math.cos(th), Math.sin(th)]; };
    for (const [y, s] of [[part.a, -1], [part.b, 1]]) {
      const [cx, cz] = at(y);
      for (let k = 0; k < 5; k++) {                              // the frayed yarns of the parted strand
        const o = 0.5 + k * 0.42, l = 38 + 13 * ((k * 7) % 4), sw = (k - 2) * 0.33, tx = -cz * sw, tz = cx * sw;
        b.tube([[cx * ROPE.R, y, cz * ROPE.R], [(cx * (1 + 0.25 * o) + tx * 0.4) * ROPE.R, y + s * l * 0.5, (cz * (1 + 0.25 * o) + tz * 0.4) * ROPE.R], [(cx * (1 + 0.7 * o) + tx) * ROPE.R, y + s * l, (cz * (1 + 0.7 * o) + tz) * ROPE.R]], 3.3, { seg: 8, steps: 8, lw: 0, tone: 0.1 });
      }
    }
  }
  return b.geometry();
}

/* ---------- a dial: case, face, scale, needle (spin channel ch) ---------- */
function dial(b, { x, y, z, R, a0, a1, n, ch = 0 }) {
  b.lathe('z', x, y, [[z, 0], [z, R + 22], [z + 48, R + 22], [z + 48, R + 7], [z + 38, R], [z + 38, R - 1]], { seg: 96, hatch: 'ring', tone: 0.03 });
  b.lathe('z', x, y, [[z + 38, R], [z + 38, 0]], { seg: 96, tone: -0.22, lw: 0.9, hull: 0, edges: 'first' });        // the face: bare, but for the shadow of its rim
  b.push().move(x, y, z + 38);
  for (let k = 0; k <= n; k++) {
    const a = a0 + (a1 - a0) * k / n, major = k % 5 === 0, w = major ? 1.5 : 0.8;
    b.push().rot('z', a); b.box(-w, R * (major ? 0.8 : 0.86), 0.2, w, R * 0.95, 0.6, { kind: 2, hull: 0, lw: 0 }); b.pop();
  }
  // the needle: solid black, turned by the scroll
  const sp = { spin: b.spinAt(0, 0, 0, 'z', ch) };
  b.box(-2.6, -R * 0.24, 10, 2.6, R * 0.5, 13, { kind: 2, hull: 0, lw: 0, ...sp });
  b.box(-1.5, R * 0.5, 10, 1.5, R * 0.9, 13, { kind: 2, hull: 0, lw: 0, ...sp });
  b.cyl('z', 10, 13.4, 0, -R * 0.24, R * 0.058, { kind: 2, hull: 0, lw: 0, seg: 24, ...sp });
  b.lathe('z', 0, 0, [[2, 0], [2, R * 0.085], [18, R * 0.085], [18, R * 0.05], [21, R * 0.05], [21, 0]], { seg: 32, hatch: 'ring', tone: -0.1, ...sp });
  b.pop();
}
const polar = (a, r) => [-Math.sin(a) * r, Math.cos(a) * r];

/* ---------- PL. IV: the ring dynamometer. The rope is made fast above and below; the ring takes the load ---------- */
export const DYN = { R: 310, a0: 2.27, aL: 0.36, sock: 320 };          // radius of the ring, zero of the scale, the limit; DYN.R + sock = where the rope enters
export function dyn() {
  const b = new Ink(), Ro = DYN.R, Ri = 254;
  b.lathe('z', 0, 0, [[-34, Ri], [-34, Ro], [34, Ro], [34, Ri], [-34, Ri]], { seg: 128, hatch: 'ring', tone: 0.2 });
  for (const s of [1, -1]) {
    const yp = s * (Ro + 52), lo = (a, c) => Math.min(a, c), hi = (a, c) => Math.max(a, c);
    b.box(-50, lo(s * (Ro - 12), s * (Ro + 84)), -30, 50, hi(s * (Ro - 12), s * (Ro + 84)), 30, { tone: 0.03 });      // the lug of the ring
    for (const z of [-60, 36]) b.box(-36, lo(yp - s * 44, yp + s * 100), z, 36, hi(yp - s * 44, yp + s * 100), z + 24, { tone: 0.02 });   // the cheeks of the clevis
    b.cyl('z', -70, 70, 0, yp, 17, { seg: 28 });
    hex(b, 0, yp, 60, 74, 27, { hull: 1 });
    // the socket the rope is made fast in: turned, with two beads, a cross pin and its cotter
    const y = d => yp + s * d;
    const p = [[y(96), 0], [y(96), 92], [y(122), 92], [y(134), 84], [y(146), 88], [y(158), 82], [y(238), 70], [y(246), 76], [y(260), 76], [y(268), 68], [y(268), 0]];
    b.lathe('y', 0, 0, s > 0 ? p : p.reverse(), { seg: 56, hatch: 'ring', tone: 0.14, lw: 0.8 });
    b.cyl('z', -98, 98, 0, y(109), 9, { seg: 20, tone: 0.1 });
    b.box(-3, lo(y(98), y(120)), 92, 3, hi(y(98), y(120)), 96, { lw: 0.7, hull: 0 });
  }
  b.box(-Ri + 6, -30, -28, Ri - 6, 30, -6, { tone: 0.05 });                                   // the bridge that carries the dial
  dial(b, { x: 0, y: 0, z: -6, R: 196, a0: DYN.a0, a1: -DYN.a0, n: 100 });
  // the stop: a pin and a bold index on the scale; the needle goes no further
  const zf = 32, [px, py] = polar(DYN.aL - 0.034, 150);
  b.cyl('z', zf, zf + 26, px, py, 6.5, { seg: 20, tone: 0.1 });
  b.push().move(0, 0, zf).rot('z', DYN.aL - 0.034); b.box(-2.6, 152, 0.2, 2.6, 190, 0.7, { kind: 2, hull: 0, lw: 0 }); b.pop();
  const lx = 52, ly = 78, lh = 40, lw = slotAspect('limit') * lh;                             // the word stands clear of the needle at rest against the stop
  b.label(lx - lw / 2, ly - lh / 2, lx + lw / 2, ly + lh / 2, zf + 0.4, slot('limit'), { kind: 1, lw: 0 });
  const eh = 40, ew = slotAspect('expo') * eh;
  b.label(-ew / 2, -118 - eh / 2, ew / 2, -118 + eh / 2, zf + 0.4, slot('expo'), { kind: 1, lw: 0 });
  return b.geometry();
}

/* ---------- PL. V: the armouring head, a planetary cage. Two discs tied by six bars turn on a hollow spindle
   (channel 0); between them eighteen bobbins, each in a forked cradle; every wire goes down through the lower disc
   and the lay plate to the closing die, which is held by an arm and does not turn. Origin = centre of the upper disc. ---------- */
export const CAGE = { R: 470, gap: 250, Rb: 386, hole: 300, lay: 500, layR: 150, drop: 770, top: 120 };
const fillOf = i => 28 + 9 * ((i * 7) % 5) / 4;                       // how much wire is left on bobbin i
export function cage() {
  const b = new Ink(), N = CABLE.n, { R, gap: g, Rb, hole, lay, layR, drop, top } = CAGE, turn = { seg: 96, hatch: 'ring' };
  b.set({ spin: b.spinAt(0, 0, 0, 'y', 0) });
  for (const y of [0, -g]) b.lathe('y', 0, 0, [[y - 13, 112], [y - 13, R], [y + 13, R], [y + 13, 112], [y - 13, 112]], { ...turn, tone: 0.03 });
  b.lathe('y', 0, 0, [[13, 152], [36, 152], [36, 130], [top, 130], [top, 106]], { ...turn, seg: 64, tone: 0.06 });      // the spindle the rope comes down through
  b.lathe('y', 0, 0, [[top, 106], [-13, 106]], { ...turn, seg: 64, tone: 0.8, lw: 0.8 });
  for (let k = 0; k < 6; k++) {
    const a = (k + 0.5) / 6 * Math.PI * 2, x = Math.sin(a) * (R - 26), z = Math.cos(a) * (R - 26);
    b.cyl('y', -g + 13, -13, z, x, 12, { seg: 24, tone: 0.06 });
    hexY(b, x, z, 13, 25, 17, { hull: 1 });
    // the upper disc is a wheel: a rib over every tie bar, a lightening hole between two ribs
    b.push().rot('y', a); b.box(-9, 13, 160, 9, 24, R - 52, { tone: 0.08, lw: 0.8 }); b.pop();
    const ah = k / 6 * Math.PI * 2;
    b.lathe('y', Math.cos(ah) * 300, Math.sin(ah) * 300, [[13.3, 60], [13.3, 52]], { seg: 48, kind: 1, lw: 0.8, hull: 0 });
    b.lathe('y', Math.cos(ah) * 300, Math.sin(ah) * 300, [[13.3, 52], [13.3, 0]], { seg: 48, tone: 0.95, lw: 0, hull: 0, edges: false });
  }
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, f = fillOf(i), yb = -g / 2 + 19;
    b.cyl('y', -g + 13, -g + 13.6, Math.cos(a) * hole, Math.sin(a) * hole, 7.5, { kind: 2, hull: 0, lw: 0, seg: 16 });    // the hole its wire goes down by
    b.cyl('y', -lay + 9, -lay + 9.6, Math.cos(a) * layR, Math.sin(a) * layR, 5.5, { kind: 2, hull: 0, lw: 0, seg: 14 });
    b.push().rot('y', a).move(0, -g / 2 - 6, Rb);                      // here x runs along the bobbin and z outwards
    b.box(-66, yb, -32, 66, yb + 9, 32, { tone: 0.06, lw: 0.8 });                                    // the cradle: a foot, two cheeks, the pin
    for (const sx of [-1, 1]) {
      b.box(sx > 0 ? 52 : -61, yb + 9, -20, sx > 0 ? 61 : -52, 24, 20, { tone: 0.1, lw: 0.8 });
      b.cyl('x', sx * 61, sx * 70, 0, 0, 10.5, { seg: 6, hull: 0, lw: 0.7 });
    }
    b.cyl('x', -74, 74, 0, 0, 5.5, { seg: 16, hull: 0, lw: 0.6 });
    // the bobbin: a barrel wound with wire between two flanges, and the band of its brake
    b.lathe('x', 0, 0, [[-48, 0], [-48, 46], [-43, 46], [-43, f], [43, f], [43, 46], [48, 46], [48, 0]], { seg: 48, hatch: 'ring', den: 1.55, tone: 0.12, lw: 0.8 });
    b.lathe('x', 0, 0, [[-47.2, 46.8], [-43.8, 46.8]], { seg: 48, tone: 0.75, hull: 0, lw: 0 });
    b.box(-47, yb + 9, -34, -44, -30, -30, { hull: 0, lw: 0.6 });
    b.pop();
  }
  // the lay plate under the lower disc, on a sleeve
  b.lathe('y', 0, 0, [[-lay - 9, 70], [-lay - 9, 180], [-lay + 9, 180], [-lay + 9, 88], [-g - 13, 88]], { ...turn, seg: 72, tone: 0.06 });
  b.set({ spin: null });
  // the closing die: the wires come together on the rope and leave as the armour of the cable
  const y = -drop;
  b.lathe('y', 0, 0, [[y - 130, 0], [y - 130, 106], [y - 108, 130], [y - 96, 130]], { seg: 72, hatch: 'ring', tone: 0.05 });
  b.lathe('y', 0, 0, [[y - 26, 130], [y - 14, 130], [y + 6, 112], [y + 34, 112], [y + 34, 98]], { seg: 72, hatch: 'ring', tone: 0.05 });
  b.lathe('y', 0, 0, [[y + 34, 98], [y - 4, 86], [y - 40, 84]], { seg: 72, hatch: 'ring', tone: 0.85, lw: 0.8 });
  // the arm that holds it: a strap round the die, a box girder running off to the right
  b.lathe('y', 0, 0, [[y - 96, 130], [y - 96, 146], [y - 26, 146], [y - 26, 130]], { seg: 72, hatch: 'ring', tone: 0.14 });
  b.box(128, y - 92, -34, 1100, y - 30, 34, { tone: 0.1 });
  b.box(128, y - 100, -48, 1100, y - 92, 48, { tone: 0.04 }); b.box(128, y - 30, -48, 1100, y - 22, 48, { tone: 0.04 });
  for (let x = 190; x < 1100; x += 66) dome(b, x, y - 61, 34, 6.5);
  b.box(-184, y - 86, -24, -140, y - 36, 24, { tone: 0.08 });                                 // the ears of the strap and their bolt
  b.box(-184, y - 62.4, 24, -144, y - 59.6, 24.4, { kind: 2, hull: 0, lw: 0 });
  b.cyl('y', y - 94, y - 28, 0, -165, 7, { seg: 16 }); hexY(b, -165, 0, y - 28, y - 16, 12.5, { hull: 1 });
  return b.geometry();
}
/* the wires of the cage, as taut lines in the space of the model: [from, to] */
export function cageWires() {
  const out = [], N = CABLE.n, { gap: g, Rb, hole, lay, layR, drop } = CAGE;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), f = fillOf(i), lx = ((i * 5) % 7 - 3) * 9, r0 = Rb - f * 0.8;
    const P = (r, y, t = 0) => [r * sa + t * ca, y, r * ca - t * sa];
    out.push([P(r0, -g / 2 - 6 + f * 0.6, lx), P(hole, -g + 13)], [P(hole, -g - 13), P(layR, -lay + 9)], [P(layR, -lay - 9), P(CABLE.R + 6, -drop + 30)]);
  }
  return out;
}

/* a binding of wire round the cable: it rides on the last turn of the armour while it is laid, and stays above the cut */
export function binding() {
  const b = new Ink(), r = CABLE.out;
  b.lathe('y', 0, 0, [[-24, r - 3], [-24, r + 4.5], [24, r + 4.5], [24, r - 3]], { seg: 72, hatch: 'ring', den: 1.5, tone: 0.3, lw: 0.8 });
  return b.geometry();
}

/* the cut face of the cable, seen down its axis: the red heart, six strands, the bedding, eighteen armour wires */
function section(b, y, s, arm = null) {
  const o = { hull: 0, lw: 0 };
  for (let i = 0; i < CABLE.n; i++) {
    const a = i / CABLE.n * Math.PI * 2;
    b.cyl('y', y - s * 16, y, Math.sin(a) * CABLE.R, Math.cos(a) * CABLE.R, CABLE.r, { seg: 40, tone: 0.24, dir: 2, lw: 0.9, hull: 0, ...arm });
  }
  b.ring('y', y - s * 1.4, 0, 0, 0, CABLE.out + 1, { kind: 2, ...o, seg: 96, ...arm });
  b.lathe('y', 0, 0, s > 0 ? [[y, CABLE.bed], [y, ROPE.out + 1.5]] : [[y, ROPE.out + 1.5], [y, CABLE.bed]], { seg: 96, hatch: 'ring', tone: 0.13, den: 0.8, lw: 0.9, hull: 0, ...arm });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    b.cyl('y', y - s * 5, y, Math.sin(a) * ROPE.R, Math.cos(a) * ROPE.R, ROPE.r - 1.2, { seg: 36, tone: 0.2, dir: 1, lw: 0.9, hull: 0 });
  }
  b.cyl('y', y - s * 5, y + s * 0.3, 0, 0, ROPE.core - 2.4, { seg: 48, red: 1, tone: 0.16, dir: 2, lw: 1.1, hull: 0 });
}

/* the cable: armour wires laid against the rope inside. cut = 1: its upper end shows the section;
   strip = [a, b, c, d]: its lower end is stripped back in steps, down to the red heart;
   lead = 1: the rope runs inside and the armour is drawn only above the height uCut, so it can be laid on with the scroll */
export function cable({ y0, y1, cut = 0, strip = null, lead = 0 }) {
  const b = new Ink(), ya = strip ? strip[0] : y1, arm = lead ? { clip: 1 } : null;
  b.set({ spin: [0, 0, 0, 'y', 0] });                    // it turns with the scroll: the lay travels, the section turns
  if (lead) {
    b.cyl('y', y0, y1, 0, 0, ROPE.core, { seg: 28, red: 1, hatch: 'lay', lw: 0, tone: -0.06 });
    b.helix({ y0, y1, R: ROPE.R, r: ROPE.r, n: 6, pitch: ROPE.pitch, hand: 1, twist: -0.6, seg: 12, per: 32 }, { tone: 0.02, lw: 0, cap: { tone: 0.2, dir: 1 } });
  }
  b.helix({ y0: y0 - (cut ? 15 : 0), y1: ya, R: CABLE.R, r: CABLE.r, n: CABLE.n, pitch: CABLE.pitch, hand: -1, seg: 10, per: 36,
    each: strip ? i => ({ y1: ya - 26 + ((i * 5) % 4) * 17 }) : null }, { tone: 0.02, lw: 0, cap: { tone: 0.22, dir: 2, lw: 0.9 }, ...arm });
  if (cut) section(b, y0, 1);
  if (strip) {
    // a binding of wire where the armour stops, the bedding, the six strands, and the red heart alone
    b.lathe('y', 0, 0, [[ya + 54, CABLE.out - 2], [ya + 54, CABLE.out + 4.5], [ya + 104, CABLE.out + 4.5], [ya + 104, CABLE.out - 2]], { seg: 72, hatch: 'ring', den: 1.5, tone: 0.3, lw: 0.8 });
    b.cyl('y', ya + 60, strip[1], 0, 0, CABLE.bed, { seg: 56, hatch: 'lay', tone: 0.1, lw: 0.9 });
    b.cyl('y', strip[1] + 30, strip[3], 0, 0, ROPE.core, { seg: 28, red: 1, hatch: 'lay', lw: 0.8, tone: 0.3 });
    b.helix({ y0: strip[1] + 30, y1: strip[2], R: ROPE.R, r: ROPE.r, n: 6, pitch: ROPE.pitch, hand: 1, twist: -0.6, seg: 12, per: 32, each: i => ({ y1: strip[2] - 18 + ((i * 3) % 4) * 13 }) }, { tone: 0.02, lw: 0, cap: { tone: 0.2, dir: 1 } });
  } else if (!cut) section(b, y1, -1, arm);
  return b.geometry();
}
