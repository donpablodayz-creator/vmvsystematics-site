/* THREAD — PL. II, the load frame: plate girders as wide as the screen carried on two lead screws, modelled in
   millimetres (1000 mm = one screen). A beam is centred on its own origin with the front of its web at z = 0:
   the web carries a bare panel where the headline is set and a riveted plate with the firm's words.
   Threads run in the plane z = ZT, arrive through the top flange and leave under the bottom one, held by clamps. */
import { Ink, slot, slotAspect } from './thread-ink.js';

export const ZT = -70, SCREW_Z = -95, BACK = -230;

/* width of the riveted name plate for a given height (its letters keep the proportions of their slot in the atlas) */
export const plateW = (name, h) => slotAspect(name) * (h - 28) + 28;

/* W length, h height, ft flange thickness, fl how far the flanges stand out; xs thread positions (mm);
   into / out: which threads arrive on top / leave below; boss {x, w, r}: the blocks the lead screws run in;
   panel [x0, x1]; plate {x1, h, name}; flange {x0, x1, name}: words on the bottom flange instead (narrow screens); stiff [x] */
export function beam({ W, h, ft = 36, fl = 70, xs = [], into = null, out = null, boss = null, panel = null, plate = null, flange = null, stiff = [] }) {
  const b = new Ink(), X = W / 2, hy = h / 2;
  const dome = (x, y, z, r) => b.lathe('z', x, y, [[z, r], [z + r * 0.36, r * 0.86], [z + r * 0.6, r * 0.5], [z + r * 0.68, 0]], { seg: 12, hull: 0, lw: 0.6, edges: 'first' });
  // web: lightly hatched along its length; the bare panel is the calm face the headline is set on
  b.box(-X, -hy + ft, BACK + 40, X, hy - ft, 0, { tone: 0.13, den: 0.8, lw: 0, skip: 'x+x-y+y-z-' });
  if (panel) b.box(panel[0], -hy + ft + 12, 0, panel[1], hy - ft - 12, 2.5, { kind: 1, lw: 0.9, hull: 0, skip: 'z-' });
  b.box(-X, hy - ft, BACK, X, hy, fl);
  b.box(-X, -hy, BACK, X, -hy + ft, fl);
  const lim = boss ? boss.x - boss.w - 16 : X;
  for (let x = -Math.floor(lim / 62) * 62; x < lim; x += 62) {
    dome(x, hy - ft / 2, fl, 7.5);
    if (!flange || x < flange.x0 - 10 || x > flange.x1 + 10) dome(x, -hy + ft / 2, fl, 7.5);
  }
  for (const x of stiff) b.box(x - 6, -hy + ft, 0, x + 6, hy - ft, fl - 12, { lw: 0.8 });
  if (boss) for (const sx of [-1, 1]) {
    const x = sx * boss.x, w = boss.w, r = boss.r;
    b.box(x - w, -hy - 12, BACK + 30, x + w, hy + 12, fl + 16, { tone: 0.04 });
    b.lathe('y', SCREW_Z, x, [[hy + 12, 0], [hy + 12, r + 28], [hy + 46, r + 28], [hy + 46, r + 13], [hy + 60, r + 13], [hy + 60, 0]], { seg: 20, hatch: 'ring' });
    b.lathe('y', SCREW_Z, x, [[-hy - 60, 0], [-hy - 60, r + 13], [-hy - 46, r + 13], [-hy - 46, r + 28], [-hy - 12, r + 28], [-hy - 12, 0]], { seg: 20, hatch: 'ring' });
    for (const [dx, dy] of [[-0.62, -0.72], [0.62, -0.72], [-0.62, 0.72], [0.62, 0.72]]) dome(x + dx * w, dy * hy, fl + 16, 10);
  }
  // the clamp bar under the bottom flange, in bolted lengths, and one jaw per thread that goes on
  if (out) {
    const seg = 150;
    for (let x0 = -Math.ceil(lim / seg) * seg; x0 < lim; x0 += seg) {
      if (x0 < -lim || x0 + seg > lim + 60 || !xs.some((x, i) => out[i] && x >= x0 && x < x0 + seg)) continue;
      b.box(x0 + 4, -hy - 30, ZT - 26, x0 + seg - 4, -hy, ZT + 26, { lw: 0.8 });
      for (const x of [x0 + 28, x0 + seg - 28]) {
        b.cyl('z', ZT + 26, ZT + 34, x, -hy - 15, 9, { seg: 14, hull: 0, lw: 0.7 });
        b.box(x - 6.5, -hy - 16.3, ZT + 34, x + 6.5, -hy - 13.7, ZT + 34.4, { kind: 2, hull: 0, lw: 0 });
      }
    }
    for (let i = 0; i < xs.length; i++) if (out[i]) b.box(xs[i] - 2.7, -hy - 44, ZT - 7, xs[i] + 2.7, -hy - 30, ZT + 7, { kind: 1, hull: 0, lw: 0.6 });
  }
  // guide pins on the top flange, one behind every thread that arrives
  if (into) {
    for (let i = 0; i < xs.length; i++) if (into[i]) b.box(xs[i] - 1.2, hy, ZT - 6, xs[i] + 1.2, hy + 9, ZT + 6, { hull: 0, lw: 0.45 });
    b.box(-lim, hy, ZT - 34, lim, hy + 0.3, fl - 6, { tone: 0.13, den: 0.9, lw: 0, hull: 0, skip: 'x+x-y-z+z-' });      // where the broken ends come to lie
  }
  if (plate) {
    const ph = plate.h, x1 = plate.x1, x0 = x1 - plateW(plate.name, ph);
    b.box(x0, -ph / 2, 0, x1, ph / 2, 7, { kind: 1, lw: 1.1, skip: 'z-' });
    b.label(x0 + 14, -ph / 2 + 14, x1 - 14, ph / 2 - 14, 7.4, slot(plate.name), { kind: 1, lw: 0 });
    for (const [dx, dy] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) dome(dx > 0 ? x0 + dx : x1 + dx, dy > 0 ? -ph / 2 + dy : ph / 2 + dy, 7, 4.2);
  }
  if (flange) b.label(flange.x0, -hy + 3, flange.x1, -hy + ft - 3, fl + 0.5, slot(flange.name), { kind: 1, lw: 0 });
  return b.geometry();
}

/* the two lead screws: they turn with the scroll (channel 0) and drive the crossheads down */
export function screws({ x, top, bot, r = 30 }) {
  const b = new Ink();
  for (const sx of [-1, 1]) {
    b.cyl('y', top, bot, SCREW_Z, sx * x, r, { seg: 22, hatch: 'thread', tone: 0.1, den: 1.25, spin: [sx * x, 0, SCREW_Z, 'y', 0] });
    b.lathe('y', SCREW_Z, sx * x, [[top, 0], [top, r + 16], [top + 30, r + 16], [top + 30, 0]], { seg: 20, hatch: 'ring' });
  }
  return b.geometry();
}

/* the separator bar under the machine: it spreads the sheet to the full width of the frame */
export function reed({ W, xs }) {
  const b = new Ink(), X = W / 2;
  b.cyl('x', -X, X, 0, ZT, 22, { seg: 20, caps: false, tone: 0.05 });
  for (let x = -Math.floor(X / 330) * 330; x < X; x += 330) b.lathe('x', 0, ZT, [[x - 16, 0], [x - 16, 30], [x + 16, 30], [x + 16, 0]], { seg: 20, hatch: 'ring' });
  for (const x of xs) b.box(x - 1.2, -40, ZT - 5, x + 1.2, -22, ZT + 5, { hull: 0, lw: 0.45 });
  b.box(-X, -46, ZT - 9, X, -40, ZT + 9, { hull: 0, lw: 0.7 });
  return b.geometry();
}
