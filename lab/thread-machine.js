/* THREAD — PL. I, the machine: an open compute server of today, modelled in millimetres
   (900 long, 447 wide, 175 high) and drawn by the engraving material of thread-ink.js.
   x runs along the chassis (drive cage at 0, power at 900), z across it (the near wall is z = 447), y is up. */
import { Ink } from './thread-ink.js';

export const SIZE = { x: 900, y: 175, z: 447 };
export const INLET = { x: 572, y: 175, z: 1.25, top: 27 };   // where the red thread enters, on the far wall (top = height of its bushing)
export const DIE = { x0: 24, x1: 880, y: 10.5, z: 453.6 };  // the row the threads leave by, on the near wall
export const CARDS = 8;

/* a polyline with its corners eased: every inner point becomes a short curve of radius r */
function eased(p, r) {
  const out = [p[0]], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], ra = Math.min(r, len(a, b) * 0.45) / len(a, b), rc = Math.min(r, len(b, c) * 0.45) / len(b, c);
    const p0 = b.map((v, k) => v + (a[k] - v) * ra), p1 = b.map((v, k) => v + (c[k] - v) * rc);
    out.push(p0, b.map((v, k) => 0.25 * p0[k] + 0.5 * v + 0.25 * p1[k]), p1);
  }
  out.push(p[p.length - 1]);
  return out;
}
/* the way of the red thread inside: down the far wall, along it to the place where it will leave, across the eight
   cards, over the low wall and plumb out by the die. Points in the space of the model (centred like the geometry);
   xr = where it leaves the die. Returns [points, index of the first card point]. */
export function redPath(xr) {
  const X = SIZE.x / 2, Z = SIZE.z / 2, xi = INLET.x, xc = Math.min(752, Math.max(500, xr)), d = xc < xi ? -1 : 1;
  const a = [[xi, SIZE.y + INLET.top, INLET.z], [xi, 158, 7]];
  if (Math.abs(xi - xc) > 30) a.push([xc - d * 14, 158, 7]);
  a.push([xc, 147, 24]);
  const cards = [];
  for (let j = 0; j < CARDS; j++) cards.push([xc, 147, 18 + j * 52.5 + 46]);
  const pts = eased(a, 9), first = pts.length - 1;
  pts.push(...cards, ...eased([cards[CARDS - 1], [xc, 147, 440], [xc, 67, 448.4], [xr, 25, 454.2], [xr, DIE.y, DIE.z]], 7).slice(1));
  return [pts.map(p => [p[0] - X, p[1], p[2] - Z]), first];
}

export function machine(inletX = 572) {
  INLET.x = inletX;
  const b = new Ink();
  b.move(-SIZE.x / 2, 0, -SIZE.z / 2);
  const fine = { hull: 0, lw: 0.55 }, dark = { kind: 2, hull: 0, lw: 0 }, bare = { kind: 1 };

  /* chassis: floor, far wall, end plates, the near wall cut low to show the inside */
  b.box(-1, -3, -1, 901, 0, 448, { tone: 0.02 });
  b.box(0, 0, 0, 900, 175, 2.5);
  b.box(0, 165, 2.5, 900, 167.5, 13, { hull: 0 });                       // top lip of the far wall
  b.box(0, 0, 2.5, 2.5, 175, 444.5);
  b.box(0, 0, 444.5, 152, 175, 447);
  b.box(152, 0, 444.5, 900, 64, 447);
  b.box(152, 61.5, 434, 897.5, 64, 444.5, { hull: 0 });                  // lip of the low wall
  for (let x = 30; x < 900; x += 70) b.cyl('z', 447, 448.6, x, 46, 2.6, { seg: 10, hull: 0, lw: 0.6 });   // rivets
  b.box(14, 5, 447, 890, 23, 453);                                        // the die bar: every thread leaves through it
  b.box(20, 9.2, 453, 884, 11.8, 453.4, dark);
  b.box(200, 30, 447, 852, 40, 449.5, { hull: 0 });                       // slide rail
  for (let x = 230; x < 840; x += 44) b.box(x, 33.4, 449.5, x + 22, 36.6, 449.8, dark);
  // rack ear and handle at the drive end
  b.box(0, 0, 447, 2.5, 175, 474);
  b.tube([[2.5, 42, 461], [20, 42, 461], [28, 52, 461], [28, 123, 461], [20, 133, 461], [2.5, 133, 461]], 4.2, { seg: 10 });

  /* A — drive cage: a closed box with a slotted lid (the calm corner of the plate) */
  b.box(6, 0, 6, 150, 171, 441);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) b.box(20 + i * 26, 171, 36 + j * 44, 40 + i * 26, 171.3, 41 + j * 44, dark);
  for (const [x, z] of [[14, 16], [142, 16], [14, 431], [142, 431], [78, 224]]) b.cyl('y', 171, 172.6, z, x, 3, { seg: 10, hull: 0, lw: 0.6 });

  /* B — fan wall: five modules, two fans each, facing the boards */
  for (let i = 0; i < 5; i++) {
    const z0 = 12 + i * 85, zc = z0 + 40;
    b.box(160, 2, z0, 204, 171, z0 + 80);
    b.box(168, 171, zc - 15, 196, 174.5, zc + 15, { hull: 0 });            // latch
    b.box(172, 174.5, zc - 9, 192, 175, zc + 9, dark);
    for (const yc of [45, 129]) {
      b.cyl('x', 204.2, 204.6, yc, zc, 36.5, { ...dark, seg: 36 });                                          // the opening
      b.ring('x', 209.6, yc, zc, 36.5, 39.5, { ...bare, lw: 0.8, seg: 36 });
      // the rotor turns with the scroll (channel 0)
      b.push().move(206.4, yc, zc); b.set({ spin: b.spinAt(0, 0, 0, 'x', 0) });
      b.cyl('x', -2.2, 2.6, 0, 0, 11.5, { ...bare, seg: 20, hull: 0, lw: 0.8 });
      for (let k = 0; k < 7; k++) { b.push().rot('x', k / 7 * Math.PI * 2).move(0, 23.5, 0).rot('y', 0.62); b.box(-0.5, -11.5, -7.4, 0.5, 11.5, 7.4, { tone: -0.12, hull: 0, lw: 0.55 }); b.pop(); }
      b.set({ spin: null }).pop();
      b.box(209.4, yc - 1, zc - 37, 209.8, yc + 1, zc + 37, { ...bare, hull: 0, lw: 0.45 });
      b.box(209.4, yc - 37, zc - 1, 209.8, yc + 37, zc + 1, { ...bare, hull: 0, lw: 0.45 });
    }
  }

  /* C — main board */
  b.box(210, 4, 8, 770, 6.5, 439, { tone: 0.07, hull: 0, lw: 0.7 });

  /* D — two processors under finned heat sinks, E — memory in three banks */
  for (const zc of [128, 318]) {
    b.box(272, 6.5, zc - 50, 388, 16, zc + 50);
    for (let k = 0; k < 15; k++) { const z = zc - 46.2 + k * 6.6; b.box(274, 16, z - 1.2, 386, 104, z + 1.2, fine); }
    b.box(274, 100, zc - 47.4, 386, 104.4, zc - 46.6, fine);
    for (const [dx, dz] of [[-52, -44], [52, -44], [-52, 44], [52, 44]]) b.cyl('y', 16, 27, zc + dz, 330 + dx, 3.6, { seg: 10, hull: 0, lw: 0.6 });
    // voltage regulators upstream of each socket
    for (let k = 0; k < 8; k++) b.cyl('y', 6.5, 21, zc - 42 + k * 12, 236, 4.4, { seg: 12, hull: 0, lw: 0.6 });
    b.box(216, 6.5, zc - 44, 228, 24, zc + 44, { hull: 0, lw: 0.7 });
    for (let k = 0; k < 11; k++) b.box(216, 24, zc - 43 + k * 8.6, 228, 31, zc - 41 + k * 8.6, fine);
  }
  for (const [za, n] of [[26, 5], [190, 8], [380, 6]]) for (let k = 0; k < n; k++) {
    const z = za + k * 9.4;
    b.box(258, 6.5, z - 3, 402, 10.5, z + 3, { hull: 0, lw: 0.5 });
    b.box(262, 10.5, z - 1.3, 398, 41, z + 1.3, fine);
    b.box(255, 10.5, z - 2.6, 259.5, 24, z + 2.6, fine);
    b.box(400.5, 10.5, z - 2.6, 405, 24, z + 2.6, fine);
  }

  /* G — between the processors and the cards: controller under a low heat sink, small parts, power bar */
  b.box(414, 6.5, 196, 452, 12, 250);
  for (let k = 0; k < 7; k++) b.box(416, 12, 199 + k * 7.6, 450, 22, 201.4 + k * 7.6, fine);
  b.box(416, 6.5, 30, 446, 9, 60, { hull: 0, lw: 0.7 });
  b.box(420, 9, 34, 442, 9.3, 56, { ...bare, hull: 0, lw: 0.5 });
  for (let k = 0; k < 8; k++) b.box(418, 6.5, 76 + k * 11, 432, 14, 84 + k * 11, { hull: 0, lw: 0.6 });
  for (let k = 0; k < 5; k++) b.cyl('y', 6.5, 17, 268 + k * 11, 424, 3.8, { seg: 10, hull: 0, lw: 0.6 });
  b.box(412, 6.5, 330, 446, 8.4, 352, { hull: 0, lw: 0.6 });
  b.box(456, 6.5, 14, 472, 20, 433);                                       // power bar feeding the eight cards

  /* H — eight accelerator cards on their backplane, each with an exposed fin stack and its feed cables */
  b.box(478, 6.5, 12, 768, 15, 435, { hull: 0, lw: 0.7 });
  for (let j = 0; j < 8; j++) {
    const z0 = 18 + j * 52.5, z1 = z0 + 40, zc = z0 + 20;
    b.box(566, 16, z0, 762, 142, z1);                                       // shroud
    b.box(484, 16, z0 + 2, 566, 30, z1 - 2, { hull: 0 });                   // fin stack base
    for (let k = 0; k < 11; k++) { const x = 487 + k * 7.2; b.box(x, 30, z0 + 1, x + 2.5, 139, z1 - 1, fine); }
    b.box(484, 136, z0 + 18.6, 566, 139.6, z0 + 21.4, fine);                // tie bar over the fins
    b.box(572, 142, z0 + 9, 594, 150, z1 - 9, { hull: 0, lw: 0.8 });        // power socket
    b.box(606, 142, z0 + 5, 720, 142.3, z0 + 8, dark);
    b.box(612, 142, z0 + 14, 700, 142.7, z1 - 6, { ...bare, hull: 0, lw: 0.55 });
    for (const x of [600, 728, 754]) b.cyl('y', 142, 143.4, zc + (x === 728 ? 12 : -13), x, 2.4, { seg: 8, hull: 0, lw: 0.5 });
    b.box(762, 8, z0 - 3, 764.6, 150, z1 + 3, { lw: 0.8 });                 // bracket
    for (let k = 0; k < 9; k++) for (const dz of [8, 24]) b.box(764.6, 26 + k * 12.5, z0 + dz, 764.9, 34 + k * 12.5, z0 + dz + 8, dark);
    for (const dz of [-5.2, 5.2]) b.tube([[464, 20, zc + dz], [464, 60, zc + dz], [486, 152 + dz * 0.4, zc + dz], [540, 166 + dz * 0.4, zc + dz], [576, 160, zc + dz], [583, 150, zc + dz]], 3.5, { seg: 10, lw: 0 });
    b.box(459, 20, zc - 10, 469, 26, zc + 10, { hull: 0, lw: 0.6 });
  }

  /* I — power: four supplies stacked two by two, their rear faces on the end plate; network card beside them */
  b.box(897.5, 0, 0, 900, 175, 228);
  b.box(897.5, 92, 228, 900, 175, 447);
  for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) b.box(900, 104 + r * 13, 238 + k * 15.6, 900.3, 110 + r * 13, 248 + k * 15.6, dark);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const z0 = 232 + i * 106, y0 = 2 + j * 44;
    b.box(776, y0, z0, 900.5, y0 + 42, z0 + 103);
    b.cyl('x', 900.5, 900.9, y0 + 21, z0 + 26, 17.5, { ...dark, seg: 28 });
    b.ring('x', 901.1, y0 + 21, z0 + 26, 17.5, 19.6, { ...bare, lw: 0.6, seg: 28 });
    b.ring('x', 901.1, y0 + 21, z0 + 26, 8.5, 10, { ...bare, lw: 0.5, seg: 20 });
    b.cyl('x', 900.9, 902, y0 + 21, z0 + 26, 4.6, { ...bare, seg: 14, hull: 0, lw: 0.6 });
    b.box(900.5, y0 + 11, z0 + 54, 901, y0 + 31, z0 + 78, dark);
    b.tube([[900.5, y0 + 9, z0 + 86], [912, y0 + 9, z0 + 86], [915, y0 + 13, z0 + 86], [915, y0 + 29, z0 + 86], [912, y0 + 33, z0 + 86], [900.5, y0 + 33, z0 + 86]], 2.4, { seg: 8 });
  }
  for (let i = 0; i < 6; i++) for (let k = 0; k < 9; k++) b.box(786 + i * 18, 90, 246 + k * 21, 798 + i * 18, 90.3, 250.5 + k * 21, dark);
  b.box(790, 6.5, 30, 892, 22, 204, { hull: 0, lw: 0.7 });                 // network card and its cages
  b.box(806, 22, 70, 862, 30, 150);
  for (let k = 0; k < 9; k++) b.box(808, 30, 73 + k * 8.4, 860, 46, 75.4 + k * 8.4, fine);
  for (const [y, z, w, h] of [[30, 40, 34, 14], [30, 84, 34, 14], [30, 128, 34, 14], [30, 172, 34, 14], [66, 44, 16, 13], [66, 68, 16, 13], [66, 110, 7, 14], [66, 124, 7, 14]]) b.box(900, y, z, 900.3, y + h, z + w, dark);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 12; k++) b.box(900, 104 + r * 14, 22 + k * 16, 900.3, 110 + r * 14, 32 + k * 16, dark);
  // feed from the supplies to the power bar, along the near wall
  for (let k = 0; k < 3; k++) b.tube([[776, 24 + k * 22, 420 - k * 9], [752, 22 + k * 20, 439 - k * 2], [700, 12 + k * 9, 441 - k * 9], [600, 11, 441 - k * 9], [500, 11, 441 - k * 9], [474, 13, 430 - k * 9], [472, 14, 424 - k * 9]], 4.4, { seg: 10, lw: 0 });

  /* where the thread goes in: a turned bushing on the far wall */
  b.lathe('y', INLET.z + 3, INLET.x, [[175, 0], [175, 17], [180, 17], [180, 11.5], [194, 11.5], [194, 13.5], [175 + INLET.top, 13.5], [175 + INLET.top, 0]], { seg: 24, hatch: 'ring', lw: 0.8 });
  b.cyl('y', 175 + INLET.top, 175 + INLET.top + 0.4, INLET.z + 3, INLET.x, 5.2, { ...dark, seg: 16 });

  /* its shadow on the paper, beyond the power end */
  b.box(800, -3.4, -40, 1040, -3.2, 560, { kind: 3, tone: 0.5, lw: 0, hull: 0, skip: 'x+x-y-z+z-' });
  return b.geometry();
}
