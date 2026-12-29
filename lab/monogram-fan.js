/* MONOGRAM — the fan of the first V, baked once per layout into a few image tiles (device pixels, never resampled).
   A constant set of straight rays leaves the node. Each one tapers from nothing at the source to its full width where
   a wall stops it, so the tone of the fan is even everywhere and no inner contour can appear. Where the rays are
   closer together than the screen can resolve, the tile holds that even tone instead of lines; the lines then come up
   as a soft ripple (one harmonic, nothing to alias) and sharpen as they part: no band, no moiré. */
import { clamp } from './core.js';

export const FAN = { tiles: [], n: 0, pad: 2, rows: 0, dpr: 1 };      // rows: where the tiles end; dpr: the resolution they were baked at
const M = 8192, TH = 1024;                          // directions in the look-up table; rows per tile
const P0 = 2.5, P1 = 3.9, P2 = 6.2;                  // pitch (device px): under P0 an even tone, at P1 a full ripple, at P2 sharp lines

// a side of the fan: its rays, from the widest angle to the axis (th: angle from the vertical; sn, cs; tl: where it ends; pk: pitch there; wk: width there)
export function side(th, tl, pk, wk) {
  const n = th.length, S = { n, th: Float32Array.from(th), sn: new Float32Array(n), cs: new Float32Array(n), tl: Float32Array.from(tl), pk: Float32Array.from(pk), wk: Float32Array.from(wk), T: new Uint16Array(M) };
  for (let i = 0; i < n; i++) { S.sn[i] = Math.sin(th[i]); S.cs[i] = Math.cos(th[i]); }
  for (let m = M - 1, i = 0; m >= 0; m--) {        // which ray owns each direction (u = x / (x + y))
    const u = (m + 0.5) / M, a = Math.atan2(u, 1 - u);
    while (i < n - 1 && a < (th[i] + th[i + 1]) / 2) i++;
    S.T[m] = i;
  }
  return S;
}

// sides: [left, right]; ext(side, y): half width of the counter y px under the node; ch: half width of the channel kept clear for the red line.
// The first bake is immediate. Later ones (a resize, a change of resolution) wait until the size has settled, then go a few milliseconds
// at a time between frames, and the old tiles serve until the new set is whole.
let job = 0, timer = 0, last = null;
export function bake(dpr, ch, sides, ext, yEnd, now) {
  const id = ++job, rows = Math.round(yEnd * dpr) + FAN.pad, hp = 0.5 / dpr, out = [];     // the tiles end on a device row: the lines of the channel take over there
  let r0 = 0, r = 0, nr = 0, hw = 0, tw = 0, img = null, d = null;
  last = [dpr, ch, sides, ext, yEnd];
  clearTimeout(timer);
  const step = () => {
    if (id !== job) return;
    const t0 = now ? 0 : performance.now(), late = ms => !now && performance.now() - t0 > ms;
    while (r0 < rows) {
      if (!img) {
        nr = Math.min(TH, rows - r0);
        let hm = 0;
        for (let i = 0; i < nr; i += 8) { const y = (r0 + i + 0.5 - FAN.pad) / dpr; hm = Math.max(hm, ext(0, y), ext(1, y)); }
        hw = Math.ceil((hm + 3) * dpr) + 2; tw = 2 * hw + 1; img = new ImageData(tw, nr); d = img.data; r = 0;
      }
      for (; r < nr; r++) {
        if ((r & 15) === 15 && late(5)) { timer = setTimeout(step, 0); return; }
        const y = (r0 + r + 0.5 - FAN.pad) / dpr;
        if (y <= 0) continue;
        for (let sd = 0; sd < 2; sd++) {
          const S = sides[sd], T = S.T, sn = S.sn, cs = S.cs, tl = S.tl, pk = S.pk, wk = S.wk;
          const c1 = Math.min(hw, Math.ceil((ext(sd, y) + 1.5) * dpr)), o = r * tw + hw;
          for (let c = Math.max(1, Math.floor((ch - 1) * dpr)); c <= c1; c++) {
            const x = c / dpr, i = T[(x / (x + y) * M) | 0], par = x * sn[i] + y * cs[i], t = tl[i];
            if (par > t + 3) continue;                                  // the wall has it (3 px of overlap, under the ink)
            const ds = x * cs[i] - y * sn[i], dd = Math.abs(ds), rho = par < t ? par / t : 1, p = pk[i] * rho, h = 0.5 * wk[i] * rho;
            let cov = (Math.min(dd + hp, h) - Math.max(dd - hp, -h)) * dpr;   // the line, exactly anti-aliased
            if (cov < 0) cov = 0;
            const pd = p * dpr;
            let k = clamp((pd - P1) / (P2 - P1)), a = cov;
            if (k < 1) {
              let m = clamp((pd - P0) / (P1 - P0));
              m = m * m * (3 - 2 * m); k = k * k * (3 - 2 * k);
              a = wk[i] / pk[i] * (1 + (m > 0 ? m * Math.cos(6.2832 * dd / p) : 0)) * (i ? 1 : clamp((0.5 * p - ds) * dpr + 0.5)) * (1 - k) + cov * k;   // (the first ray is the edge of the fan)
            }
            a *= clamp((x - ch) * dpr + 0.5);
            if (a > 0.004) { const q = (o + (sd ? c : -c)) * 4; d[q] = 11; d[q + 1] = 11; d[q + 2] = 12; d[q + 3] = a * 255 + 0.5; }
          }
        }
      }
      if (late(2)) { timer = setTimeout(step, 0); return; }             // the tile is whole: it becomes an image in a turn of its own
      const cv = document.createElement('canvas');
      cv.width = tw; cv.height = nr; cv.getContext('2d').putImageData(img, 0, 0);
      out.push({ cv, hw, w: tw, r0, nr });
      r0 += TH; img = d = null;
      if (!now && r0 < rows) { timer = setTimeout(step, 0); return; }
    }
    FAN.tiles = out; FAN.n = out.length; FAN.rows = rows; FAN.dpr = dpr;
  };
  if (now) step(); else timer = setTimeout(step, 120);
}
// the tiles are images made once: if the browser loses its drawing surfaces (a driver reset), they are made again at once
export const rebake = () => { if (last) bake(...last, true); };
