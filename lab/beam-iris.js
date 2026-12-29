/* BEAM — the iris: the wall that carries it seen from above, and its face seen along the axis.
   The blades themselves are drawn by the shader (beam-shaders.js, IRIS_FS); here are the wall, the housing and the ring. */
import { bigWord } from './beam-parts.js';

export const FACE_H = 1.44;                 // height of the face in world units
export const RING = { scale: 1.135, out: 1.36 };   // radii of the turning ring and of the housing, in blade-field radii
export const SLOT = 0.14, MARK = 0.06, TRAVEL = 0.25;   // the control: height of its slot, where its long mark sits, how far it travels

/* the wall seen from above: two blocks across the frame, the channel the swollen beam needs, the firm's word */
export function wall(K, L, tr) {
  const U = K.U, y0 = L.wallY, y1 = y0 + L.wallD, c = L.beamR1 + 0.03;
  const S = K.sheet(L.xl - 0.02, y0 - 0.03, L.wu + 0.04, L.wallD + 0.1), g = S.g;
  for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1);
    const p = new Path2D();
    p.moveTo(-9 * U, y0 * U); p.lineTo(-(c + 0.03) * U, y0 * U); p.lineTo(-c * U, (y0 + 0.03) * U); p.lineTo(-c * U, (y1 - 0.03) * U);
    p.lineTo(-(c + 0.03) * U, y1 * U); p.lineTo(-9 * U, y1 * U); p.closePath();
    K.metal(g, p, y0 * U, y1 * U);
    for (let x = c + 0.3; x < 4; x += 0.5) { K.screw(g, -x * U, (y0 + 0.055) * U, 0.015 * U); K.screw(g, -x * U, (y1 - 0.055) * U, 0.015 * U); }
    g.restore();
  }
  if (!L.small) S.words = [bigWord(K, L, tr('EXPOSURE LIMIT', 'LIMITE D’EXPOSITION'), (y0 + y1) / 2, -c - 0.12)];
  return S;
}
/* the blades seen from above, once they have closed: two thin bars across the channel, as far as the aperture */
export function blade(K, L) {
  const U = K.U, c = L.beamR1 + 0.034, ym = L.wallY + L.wallD * 0.5;
  const S = K.sheet(-c, ym - 0.016, 2 * c, 0.036), g = S.g;
  for (const m of [-1, 1]) {
    const b = new Path2D(); b.rect((m > 0 ? L.apR : -c) * U, (ym - 0.009) * U, (c - L.apR) * U, 0.018 * U);
    K.metal(g, b, (ym - 0.009) * U, (ym + 0.009) * U, { tone: ['#7b828b', '#666d76', '#525961', '#444a52', '#33383e'], grain: 0.2, shadow: false });
  }
  return S;
}

/* the face of the wall: a dark anodised plate that fills the frame, with the housing of the iris let into it */
export function face(K, L, tr) {
  const U = K.U, R = L.irisR, Ro = R * RING.out;
  const S = K.sheet(L.xl, -FACE_H / 2, L.wu, FACE_H), g = S.g;
  const all = new Path2D(); all.rect(-9 * U, -9 * U, 18 * U, 18 * U);
  K.metal(g, all, -FACE_H / 2 * U, FACE_H / 2 * U, { tone: ['#262a30', '#202429', '#1b1e23', '#16191d', '#111316'], grain: 0.42, shadow: false, rim: 'rgba(255,255,255,0)' });
  // a broad pool of soft light around the housing, falling off towards the edges of the frame
  const rg = g.createRadialGradient(0, 0, Ro * U, 0, 0, Ro * 3.6 * U);
  rg.addColorStop(0, 'rgba(150,164,180,.16)'); rg.addColorStop(1, 'rgba(0,0,0,.30)');
  g.fillStyle = rg; g.fillRect(-9 * U, -9 * U, 18 * U, 18 * U);
  // a square plate proud of the wall carries the housing (desktop), with the slot of the control to its right
  const Hs = L.small ? 0 : Ro + 0.055;
  // alignment lines engraved right across the wall
  g.strokeStyle = 'rgba(232,238,245,.34)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-9 * U, 0); g.lineTo(9 * U, 0); g.moveTo(0, -9 * U); g.lineTo(0, 9 * U); g.stroke();
  if (Hs) {
    const sq = new Path2D(); sq.roundRect(-Hs * U, -Hs * U, 2 * Hs * U, 2 * Hs * U, 0.03 * U);
    K.metal(g, sq, -Hs * U, Hs * U, { tone: ['#434951', '#373c44', '#2e3238', '#26292e', '#1e2125'], grain: 0.45, rim: 'rgba(255,255,255,.5)' });
    for (const mx of [-1, 1]) for (const my of [-1, 1]) K.screw(g, mx * (Hs - 0.05) * U, my * (Hs - 0.05) * U, 0.014 * U);
    // the slot the control slides in, the mark it stops at, and the firm's word for it
    const x0 = (Hs + 0.03) * U, h = SLOT * U;
    g.fillStyle = '#090b0d'; g.fillRect(x0, -h / 2, 9 * U, h);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x0, -h / 2 - 2, 9 * U, 2);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x0, h / 2, 9 * U, 1.5);
    const xi = (Hs + 0.05 + MARK) * U;
    g.fillStyle = '#ff5a30';
    g.beginPath(); g.moveTo(xi, -h / 2 - 4); g.lineTo(xi - 0.015 * U, -h / 2 - 4 - 0.03 * U); g.lineTo(xi + 0.015 * U, -h / 2 - 4 - 0.03 * U); g.closePath(); g.fill();
    // the word stays in the frame: where there is no room beside the index it moves over it. Narrow screens: above the grip
    const s = tr('LIMIT', 'LIMITE'), px = Math.max(14, 0.021 * U), tw = K.textW(s, px) - 0.18 * px;
    const lx = Math.min(xi + 0.032 * U, Math.max(xi - tw / 2, L.xr * U - 12 - tw));
    K.engrave(g, s, lx, -h / 2 - 4 - (L.narrow || L.tight || lx < xi + 0.032 * U ? 0.047 : 0.016) * U, px);
    g.strokeStyle = 'rgba(232,238,245,.5)'; g.lineWidth = 1.5; g.beginPath();
    for (let i = 0; i < 60; i++) { const x = x0 + 0.02 * U + i * 0.02 * U, l = (i % 5 === 0 ? 0.016 : 0.008) * U; g.moveTo(x, h / 2 + 0.012 * U); g.lineTo(x, h / 2 + 0.012 * U + l); }
    g.stroke();
  }
  // housing: a light ring proud of the plate
  const h = new Path2D();
  h.arc(0, 0, Ro * U, 0, Math.PI * 2); h.moveTo(R * RING.scale * U, 0); h.arc(0, 0, R * RING.scale * U, 0, Math.PI * 2);
  K.metal(g, h, -Ro * U, Ro * U, { grain: 0.5 });
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; K.screw(g, Math.cos(a) * R * 1.292 * U, Math.sin(a) * R * 1.292 * U, 0.0095 * U); }
  // the firm's word, engraved along the housing
  const txt = tr('EXPOSURE LIMIT', 'LIMITE D’EXPOSITION'), px = Math.max(13, R * 0.056 * U), rt = R * 1.2 * U;
  g.save();
  g.font = `500 ${px}px "IBM Plex Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = px * 0.86 / rt, a0 = -Math.PI / 2 - 0.30 - step * (txt.length - 1);
  for (let i = 0; i < txt.length; i++) {
    g.save(); g.rotate(a0 + i * step + Math.PI / 2); g.translate(0, -rt);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(txt[i], 0, -1.1);
    g.fillStyle = 'rgba(252,253,255,.97)'; g.fillText(txt[i], 0, 0);
    g.restore();
  }
  g.restore();
  // the single index: red-orange, at the top of the housing, pointing at the ring
  g.fillStyle = '#ff5a30';
  g.beginPath(); g.moveTo(0, -(R * RING.scale + 0.004) * U); g.lineTo(-R * 0.034 * U, -R * 1.215 * U); g.lineTo(R * 0.034 * U, -R * 1.215 * U); g.closePath(); g.fill();
  // clear the blade field: the shader draws it
  g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, R * RING.scale * U - 1, 0, Math.PI * 2); g.fill(); g.restore();
  return S;
}

/* the ring that turns with the blades: dark, with a white scale and one long mark for the limit */
export function ring(K, L, tr) {
  const U = K.U, R = L.irisR, Rs = R * RING.scale + 0.004;
  const S = K.sheet(-Rs, -Rs, Rs * 2, Rs * 2), g = S.g;
  const p = new Path2D();
  p.arc(0, 0, R * RING.scale * U + 1.5, 0, Math.PI * 2); p.moveTo(R * 0.985 * U, 0); p.arc(0, 0, R * 0.985 * U, 0, Math.PI * 2);
  K.metal(g, p, -Rs * U, Rs * U, { tone: ['#5a616a', '#4a5159', '#3c4249', '#30353b', '#25292e'], grain: 0.4, shadow: false, rim: 'rgba(255,255,255,.5)' });
  g.strokeStyle = 'rgba(250,252,255,.92)';
  for (let i = 0; i < 120; i++) {
    const a = i * Math.PI / 60, long = i % 5 === 0;
    g.lineWidth = i === 0 ? 3 : 1.5;
    const r0 = R * (i === 0 ? 1.012 : long ? 1.062 : 1.085) * U, r1 = R * 1.118 * U;
    g.beginPath(); g.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0); g.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); g.stroke();
  }
  return S;
}

/* the control of the iris: a rack that slides in its slot as the blades close, and stops at the limit */
export function rack(K, L) {
  const U = K.U, h = SLOT - 0.016, len = 1.5, S = K.sheet(-0.01, -h / 2 - 0.045, len + 0.02, h + 0.1), g = S.g;
  const p = new Path2D(); p.roundRect(0, -h / 2 * U, len * U, h * U, 4);
  K.metal(g, p, -h / 2 * U, h / 2 * U, { grain: 0.4, shadow: false });
  g.fillStyle = 'rgba(8,10,13,.8)';                              // teeth along its upper edge
  for (let x = 0.012; x < len; x += 0.02) g.fillRect(x * U, -h / 2 * U, 0.01 * U, 0.022 * U);
  g.strokeStyle = 'rgba(20,24,28,.85)'; g.lineWidth = 1.5; g.beginPath();
  for (let i = 1; i < 140; i++) { const x = i * 0.01 * U, l = (i % 5 === 0 ? 0.034 : 0.018) * U; g.moveTo(x, h / 2 * U - 2); g.lineTo(x, h / 2 * U - 2 - l); }
  g.stroke();
  g.fillStyle = '#fbfcfd'; g.fillRect(MARK * U - 2, -h / 2 * U + 0.025 * U, 4, h * U - 0.027 * U);
  // the grip: a knurled block bolted to the rack (closer to the mark on narrow screens, and shorter where the window is
  // nearly square, so that it stays in the frame once the rack has stopped)
  const room = L.xr - L.irisR * RING.out - 0.105 - 0.012;
  const gx = L.tight ? 0.075 : L.narrow ? 0.105 : 0.17, gw = L.tight ? Math.min(0.12, Math.max(0.07, room - gx)) : L.narrow ? 0.12 : 0.14, q = new Path2D(); q.roundRect(gx * U, (-h / 2 - 0.028) * U, gw * U, (h + 0.056) * U, 0.012 * U);
  K.metal(g, q, (-h / 2 - 0.028) * U, (h / 2 + 0.028) * U, { tone: ['#eef1f4', '#d9dee3', '#c3c9d0', '#aeb5bd', '#8d949c'], grain: 0.3 });
  g.lineWidth = 1.5;
  for (let i = 0; gx + 0.011 + i * 0.0056 < gx + gw - 0.008; i++) { const x = (gx + 0.011 + i * 0.0056) * U; g.strokeStyle = i % 2 ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(x, (-h / 2 - 0.018) * U); g.lineTo(x, (h / 2 + 0.018) * U); g.stroke(); }
  return S;
}
