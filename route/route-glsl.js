/* VMV Systematics — ROUTE, the shaders (WebGL2, GLSL ES 3.00).
   Light is accumulated in a half-float target and tone-mapped once, in FINAL.
   Conventions: world metres, y down the page; "px" is always device pixels per metre.
   Every place is drawn with the same method: a ground pass, then instanced flat shapes with their cast shadows
   (SHAPE, one program, kinds listed in route-map.js), pools of light, points of light, and the line on top. */

const HEAD = `#version 300 es
precision highp float;
`;

const COMMON = `
const vec3 MOON = vec3(-0.5194, -0.5993, 0.6092);   // direction to the moon: upper left, 37 degrees up
const vec3 MOONC = vec3(0.20, 0.32, 0.62);
const vec3 AMB = vec3(0.012, 0.020, 0.040);
const vec3 WARM = vec3(1.0, 0.69, 0.38);            // warm white: windows, the avenues of the city
const vec3 SODIUM = vec3(1.0, 0.50, 0.17);          // old street lamps
const vec3 COOL = vec3(0.72, 0.85, 1.0);            // machine lights
const vec3 LINE = vec3(3.2, 0.13, 0.04);            // the line: tone-maps to #ff5a30
const vec3 HALO = vec3(1.0, 0.13, 0.04);
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec4 nz(sampler2D t, vec2 p){ p *= 256.0; vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return texture(t, (i + f + 0.5) / 256.0); }
float aa(float d, float px){ return clamp(0.5 - d * px, 0.0, 1.0); }
// cobbled ground, setts laid in arcs: albedo multiplier, fades out when the setts get smaller than a few pixels
float setts(vec2 w, float px){
  float lod = smoothstep(1.6, 5.0, 0.115 * px);
  if (lod <= 0.0) return 1.0;
  vec2 c = vec2(w.x / 0.125, (w.y + 0.36 * abs(sin(w.x * 2.4166))) / 0.115);
  float r = floor(c.y);
  c.x = c.x * (0.86 + 0.28 * h11(r * 1.7 + 3.0)) + h11(r) * 7.0;       // every course has its own stones
  vec2 f = fract(c);
  float e = min(min(f.x, 1.0 - f.x) * 0.125, min(f.y, 1.0 - f.y) * 0.115);
  float j = smoothstep(0.0, 0.024 + 0.8 / px, e);
  float t = h21(vec2(floor(c.x), r));
  return mix(1.0, (0.78 + 0.40 * t) * mix(0.58, 1.0, j), lod);
}
// the line: d = device pixels from its centre, hw = half width of the core; returns premultiplied colour and coverage.
// "wide" is the light it throws on what lies around it. "rod" = 1 where the line is a conductor held on its supports under
// floodlights: a round bar with a tight glow, so that five of them side by side do not read as tubes of neon.
vec4 lineCol(float d, float hw, float boost, float wide, float rod){
  float c = clamp(hw + 0.5 - d, 0.0, 1.0);
  float g = exp(-d * d / (hw * hw * mix(22.0, 5.0, rod) + 1.0)) * mix(0.40, 0.22, rod) * (1.0 + boost) + wide * exp(-d * d / (hw * hw * 300.0 + 1.0)) * 0.105;
  float body = mix(1.0, 0.52 + 0.48 * sqrt(max(1.0 - d * d / (hw * hw), 0.0)), rod);
  return vec4(LINE * c * body * (1.0 + boost) + HALO * g, c);
}
`;

/* floodlights of the yard: they light the ground and every shape (the other places leave them dark) */
const LAMPS = `
uniform vec4 uLamp[6];             // x, y, radius (m), intensity
vec3 lamps(vec2 w){
  vec3 s = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec2 d = w - uLamp[i].xy;
    float q = dot(d, d) / (uLamp[i].z * uLamp[i].z);
    if (q < 1.0) { float f = 1.0 - q; s += COOL * (uLamp[i].w * f * f / (1.0 + 7.0 * q)); }
  }
  return s;
}
`;

/* the hall: which cabinets run. One definition, used by the cabinets, by the light they throw, by their doors and by the
   branches. A branch of the line runs out along a cable ladder and feeds the two rows that back onto it; each test draws
   it back towards the spine (or leaves it alone), and the cabinets beyond its end go dark. */
const HALLFN = `
uniform vec4 uHall;                // head of the line (y), how fast the light runs out along a row (m per m), "time" front y, "costs" front y
const float SPINE = 1.8;           // half width of the central corridor
// how far along its ladder a branch is alive (m from the corridor). yh: y of the ladder ; e1, e2: what each test leaves of it ; delay 0..1
float hallExt(float yh, float e1, float e2, float delay){
  float k1 = clamp((uHall.z - yh) / 6.0 - delay, 0.0, 1.0), k2 = clamp((uHall.w - yh) / 6.0 - delay, 0.0, 1.0);
  float ext = k1 > 0.0 ? max(e1, 90.0 * (1.0 - k1)) : 1e3;
  return k2 > 0.0 ? max(e2, min(ext, 90.0 * (1.0 - k2))) : ext;
}
// the cabinet ax metres from the spine, on the ladder at yh. x: it runs ; y: its branch still reaches it
vec2 hallLit(float ax, float yh, float e1, float e2, float delay){
  float on = smoothstep(0.0, 1.5, (uHall.x - yh) * uHall.y - ax);
  float alive = smoothstep(-0.2, 0.2, hallExt(yh, e1, e2, delay) + SPINE - ax);
  return vec2(on * alive, alive);
}
`;

/* full-screen triangle strip */
export const QUAD_VS = HEAD + `
layout(location=0) in vec2 aQ;
out vec2 vUv;
void main(){ vUv = aQ * 0.5 + 0.5; gl_Position = vec4(aQ, 0.0, 1.0); }
`;

/* ---------- instanced flat shapes: roofs, trees, cabinets, steelwork, words… (one program, kinds in route-map.js) ---------- */
export const SHAPE_VS = HEAD + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aA;     // centre x, y, half size x, y
layout(location=2) in vec4 aB;     // angle, height, kind, seed
layout(location=3) in vec4 aC;     // tone, three free parameters
uniform vec4 uCam;                 // camera x, y, clip units per metre x, y
uniform float uPx;
uniform vec3 uPass;                // x: 0 colour, 1 cast shadow ; y,z: shadow offset per metre of height
uniform float uSoft;               // softness of the cast shadows (1 from far, less in close views)
out vec2 vP;
flat out vec4 vA, vB, vC;
flat out vec2 vRot;
void main(){
  bool sh = uPass.x > 0.5;
  float m = 1.5 / uPx + (sh ? (0.5 + 0.06 * aB.y) * uSoft : 0.0);
  if (aB.z > 17.5 && aB.z < 18.5) m += 34.0 / uPx;          // a branch of the line carries its glow
  float c = cos(aB.x), s = sin(aB.x);
  // a shadow runs from the foot of the thing to where its top falls: the quad covers that whole sweep
  vec2 off = sh ? uPass.yz * aB.y : vec2(0.0);
  vec2 l = aQ * (aA.zw + m + 0.5 * abs(vec2(c * off.x + s * off.y, -s * off.x + c * off.y)));
  vec2 w = aA.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y) + 0.5 * off;
  vP = l; vA = aA; vB = aB; vC = aC; vRot = vec2(c, s);
  gl_Position = vec4((w - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0);
  if (sh && aB.y < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;
export const SHAPE_FS = HEAD + `
in vec2 vP;
flat in vec4 vA, vB, vC;
flat in vec2 vRot;
uniform float uPx;
uniform vec3 uPass;
uniform float uSoft;
uniform vec4 uAmb;                 // light without a direction (the hall), opacity of the cast shadows
uniform float uLineW;              // half width of a branch of the line, device px
uniform float uT;
uniform sampler2D uNoise;
uniform sampler2D uWords;
out vec4 o;
` + COMMON + LAMPS + HALLFN + `
vec3 LE;                                    // light of the floodlights at this point
vec2 toW(vec2 v){ return vec2(vRot.x * v.x - vRot.y * v.y, vRot.y * v.x + vRot.x * v.y); }
vec3 moon(vec2 nl, float pitch){            // moonlight on a slope whose horizontal normal (local axes) is nl
  vec3 n = normalize(vec3(toW(nl) * pitch, 1.0));
  return MOONC * max(dot(n, MOON), 0.0) + AMB + LE;
}
// distance to a box of half size h swept from -hv to +hv (the shadow of a block): along the sweep the distance is convex and
// piecewise linear, so its minimum lies at an end, where one axis is centred, or where the two axes are equally far
float sweep(vec2 p, vec2 hv, vec2 h){
  vec2 a = vec2(abs(hv.x) < 1e-4 ? 1e-4 : hv.x, abs(hv.y) < 1e-4 ? 1e-4 : hv.y);
  float k = h.x - h.y, m = a.x - a.y, n = a.x + a.y, d = 1e9;
  m = abs(m) < 1e-4 ? 1e-4 : m; n = abs(n) < 1e-4 ? 1e-4 : n;
  float t[8] = float[8](-1.0, 1.0, p.x / a.x, p.y / a.y, (p.x - p.y - k) / m, (p.x - p.y + k) / m, (p.x + p.y - k) / n, (p.x + p.y + k) / n);
  for (int i = 0; i < 8; i++) { vec2 e = abs(p - a * clamp(t[i], -1.0, 1.0)) - h; d = min(d, max(e.x, e.y)); }
  return d;
}
// the edge of a box catches the moon on one side and loses it on the other
float bevel(vec2 p, vec2 d2, float de, float ew){
  vec2 nl = d2.x > d2.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
  return mix(1.0, clamp(1.0 + 1.7 * dot(toW(nl), MOON.xy), 0.22, 2.5), 1.0 - smoothstep(ew * 0.5, ew, de));
}
// open steelwork along local x: two rails joined by rungs (type 0) or by a zigzag web (type 1). sp: spacing ; rw: half width of the members
float steel(vec2 p, vec2 h, float sp, float type, float rw, float px){
  float hy = h.y - rw;
  float rail = aa(abs(abs(p.y) - hy) - rw, px);
  float u = (p.x + h.x) / sp, web;
  if (type < 0.5) web = aa(abs(fract(u) - 0.5) * sp - rw * 0.8, px);
  else {
    float z = abs(fract(u * 0.5) * 2.0 - 1.0), sl = 2.0 * hy / sp;
    web = aa(abs(p.y - (z * 2.0 - 1.0) * hy) / sqrt(1.0 + sl * sl) - rw * 0.8, px);
  }
  web = mix(0.34, web, smoothstep(2.0, 4.5, sp * px)) * step(abs(p.y), hy);
  return max(rail, web * 0.9);
}
void main(){
  vec2 p = vP, h = vA.zw;
  float kind = vB.z, seed = vB.w, tone = vC.x, px = uPx;
  vec2 d2 = abs(p) - h;
  float dbox = max(d2.x, d2.y);
  if (uPass.x > 0.5) {                       // the shadow this thing casts on the ground
    float soft = (0.3 + 0.05 * vB.y) * uSoft + 1.0 / px;
    vec2 off = uPass.yz * vB.y, hv = 0.5 * vec2(vRot.x * off.x + vRot.y * off.y, -vRot.y * off.x + vRot.x * off.y);   // half of the sweep, in the axes of the shape
    vec2 q = p - hv, e = abs(q) - h;                                    // q: seen from where the top of the thing falls
    float d = max(e.x, e.y), k = uAmb.w;
    if (kind > 2.5 && kind < 3.5) d = (length(q / h) - 1.0) * min(h.x, h.y);                    // a crown on its trunk
    else if (kind > 12.5 && kind < 13.5) d = length(p + hv - 2.0 * hv * clamp(dot(p + hv, hv) / max(2.0 * dot(hv, hv), 1e-6), 0.0, 1.0)) - min(h.x, h.y);   // a post
    else if (kind > 13.5 && kind < 14.5) {
      if (vC.z > 1.5) { d = sweep(p, hv, h); k *= 0.17 + 0.15 * step(0.5, fract((q.x + q.y) / 0.11)) * smoothstep(3.0, 6.0, 0.11 * px); }   // a wire fence: its mesh greys the ground
      else k *= 0.22 + 0.78 * steel(q, h, vC.y, vC.z, max(vC.w, 0.4 * soft), 1.0 / soft);       // open steelwork up in the air: the shadow of every member
    }
    else if (kind > 11.5 && kind < 12.5) k *= vC.y > 3.5 && vC.y < 4.5 ? 0.7 : 1.0;             // a tube or a blade held above the ground
    else {
      d = sweep(p, hv, h);                                              // a solid block: everything between its foot and its top
      if (kind > 19.5) k *= 1.0 - hallLit(abs(vA.x), seed, vC.y, vC.z, vC.w).y;                 // a door stands open only where the row has been switched off
    }
    o = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(-soft, soft, d)) * k);
    return;
  }
  vec2 wp = vA.xy + toW(p);
  LE = lamps(wp) + uAmb.rgb;
  vec3 flatE = MOONC * MOON.z + AMB + LE;
  vec3 col = vec3(0.0);
  float a = aa(dbox, px);
  if (kind < 1.5) {                          // pitched roof: gable (0) or hip (1), ridge along local x; p2 = 0 tiles, 1 slate, 2 zinc
    float e = abs(p.x) - (h.x - h.y);
    bool endp = kind > 0.5 && e > abs(p.y);
    vec2 nl = endp ? vec2(sign(p.x), 0.0) : vec2(0.0, p.y < 0.0 ? -1.0 : 1.0);
    float down = endp ? e : abs(p.y);        // plan distance from the ridge
    float alng = endp ? p.y : p.x;
    vec3 E = moon(nl, vC.y);
    float m1 = texture(uNoise, (p + seed * 37.0) * 0.0043).r, m2 = texture(uNoise, vec2(alng * 0.031, down * 0.0048) + seed * 3.0).g;
    vec2 axw = toW(endp ? vec2(0.0, 1.0) : vec2(1.0, 0.0));
    float ml = dot(axw, MOON.xy);
    vec3 alb;
    if (vC.z < 0.5) {                        // half-round clay tiles
      float tw = 0.21, tl = 0.36;
      float lodS = smoothstep(2.2, 6.0, tw * px), lodC = smoothstep(2.5, 7.0, tl * px);
      float si = floor(alng / tw), sf = fract(alng / tw);
      float co = down / tl + h11(si + seed * 91.0) * 0.7;
      float ci = floor(co), cf = fract(co);
      float canal = 0.72 + 0.28 * cos(sf * 6.2832) + 0.62 * sin(sf * 6.2832) * ml;      // lit from one side
      float course = mix(0.5, 1.0, smoothstep(0.0, 0.16, cf)) * (1.0 - 0.25 * smoothstep(0.7, 1.0, cf));
      float tt = 0.80 + 0.40 * h21(vec2(si, ci) + seed * 57.0);
      alb = mix(vec3(0.34, 0.265, 0.23), vec3(0.19, 0.205, 0.24), smoothstep(0.58, 0.8, tone)) * (0.62 + 0.76 * fract(tone * 7.31));
      alb *= (0.74 + 0.52 * m1) * (0.86 + 0.28 * m2);
      col = alb * E * mix(1.0, canal, lodS) * mix(1.0, course * tt, lodC);
    } else if (vC.z < 1.5) {                 // slate: small flat pieces in straight courses, darker, a little sheen
      float tw = 0.26, tl = 0.20;
      float lodC = smoothstep(2.2, 6.0, tl * px), lodS = smoothstep(2.5, 7.0, tw * px);
      float co = down / tl, ci = floor(co), cf = fract(co);
      float sx = alng / tw + 0.5 * mod(ci, 2.0), si = floor(sx), sf = fract(sx);
      float course = mix(0.58, 1.0, smoothstep(0.0, 0.14, cf));
      float joint = mix(1.0, mix(0.70, 1.0, smoothstep(0.0, 0.10, min(sf, 1.0 - sf))), lodS);
      float tt = 0.84 + 0.32 * h21(vec2(si, ci) + seed * 57.0);
      alb = vec3(0.135, 0.150, 0.185) * (0.70 + 0.60 * fract(tone * 7.31)) * (0.80 + 0.40 * m1) * (0.90 + 0.20 * m2);
      col = alb * (E * 1.12 + MOONC * 0.05) * mix(1.0, course * tt, lodC) * joint;
    } else {                                 // zinc: long sheets with standing seams down the slope
      float sw = 0.62;
      float lodS = smoothstep(2.0, 5.0, sw * px);
      float sf = fract(alng / sw + seed);
      float seam = (1.0 - smoothstep(0.0, max(0.05, 1.0 / (sw * px)), min(sf, 1.0 - sf))) * lodS;
      alb = vec3(0.30, 0.33, 0.375) * (0.74 + 0.40 * fract(tone * 7.31)) * (0.78 + 0.44 * m1) * (0.92 + 0.16 * m2);
      col = alb * E * (1.0 + seam * (0.55 * ml + 0.30));
    }
    // ridge and hips: a line catching the light; the gutter along the eaves
    float rw = max(0.17, 0.8 / px);
    float rl = endp ? 1.0 - smoothstep(rw * 0.5, rw, abs(e - abs(p.y)))
                    : max(1.0 - smoothstep(rw * 0.5, rw, down), kind > 0.5 ? (1.0 - smoothstep(rw * 0.5, rw, abs(e - abs(p.y)))) * step(-rw, e) : 0.0);
    float seg = mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.1, abs(fract(alng / 0.42) - 0.5)), smoothstep(2.5, 7.0, 0.36 * px));
    col = mix(col, alb * 1.5 * flatE * seg, rl * 0.85);
    float gw = max(0.13, 0.65 / px);
    float gut = 1.0 - smoothstep(gw * 0.6, gw, kind > 0.5 ? -dbox : h.y - abs(p.y));
    col = mix(col, vec3(0.30, 0.33, 0.38) * flatE * 0.9, gut * 0.7);
  } else if (kind < 2.5) {                   // flat roof: parapet, gravel, plant
    float de = -dbox, pw = max(0.4, 1.2 / px);
    float n1 = texture(uNoise, (p + seed * 51.0) * 0.006).r;
    vec3 alb = vec3(0.115, 0.122, 0.135) * (0.7 + 0.7 * tone) * (0.8 + 0.4 * n1);
    vec2 g = p / 3.2 + seed * 13.0, gi = floor(g), gf = fract(g) - 0.5;
    float hh = h21(gi);
    float unit = hh > 0.66 ? aa(max(abs(gf.x) - 0.2 - 0.12 * hh, abs(gf.y) - 0.17) * 3.2, px) * step(pw + 1.4, de) : 0.0;
    col = alb * flatE;
    col = mix(col, vec3(0.27, 0.29, 0.33) * flatE, unit);
    col = mix(col, vec3(0.24, 0.26, 0.30) * flatE * bevel(p, d2, de, pw), 1.0 - smoothstep(pw * 0.6, pw, de));
  } else if (kind < 3.5) {                   // tree crown: a few rounded masses, lit from the moon side
    vec2 q = p / h;
    float best = -1.0, dmin = 9.0, bz = 0.0;
    vec2 bn = vec2(0.0);
    for (int k = 0; k < 5; k++) {
      float fk = float(k);
      vec2 c = k == 0 ? vec2(0.0) : (vec2(h21(vec2(seed * 91.0 + fk, 1.3)), h21(vec2(seed * 57.0 + fk, 7.1))) - 0.5) * 1.08;
      float rr = k == 0 ? 0.70 : 0.34 + 0.24 * h21(vec2(seed * 31.0 + fk, 3.7));
      vec2 dq = q - c;
      float dl = length(dq);
      dmin = min(dmin, dl - rr);
      float z2 = rr * rr - dl * dl;
      if (z2 > 0.0) { float z = sqrt(z2) + (k == 0 ? 0.0 : 0.16); if (z > best) { best = z; bn = dq / rr; bz = sqrt(z2) / rr; } }
    }
    float lump = texture(uNoise, (p + seed * 31.0) * 0.019).r, l2 = texture(uNoise, (p + seed * 17.0) * 0.07).g;
    a = aa((dmin + (lump - 0.5) * 0.10) * min(h.x, h.y), px);
    vec3 n = normalize(vec3(toW(bn) * 1.1, bz + 0.3));
    vec3 alb = vec3(0.060, 0.092, 0.068) * (0.7 + 0.6 * tone) * (0.62 + 0.6 * lump) * (0.8 + 0.4 * l2);
    col = alb * (MOONC * (0.12 + max(dot(n, MOON), 0.0) * 1.5) + AMB + LE);
  } else if (kind < 4.5) {                   // chimney stack with two pots
    vec3 alb = vec3(0.36, 0.32, 0.30) * (0.75 + 0.5 * tone);
    float pot = min(length(p - vec2(-h.x * 0.45, 0.0)), length(p - vec2(h.x * 0.45, 0.0)));
    float rim = dot(toW(p / h), MOON.xy) * smoothstep(0.45, 1.0, max(abs(p.x) / h.x, abs(p.y) / h.y));
    col = alb * flatE * 1.25 * (1.0 + 0.55 * rim);
    col *= 1.0 - 0.85 * (1.0 - smoothstep(0.075, 0.075 + 1.0 / px, pot)) * smoothstep(2.5, 6.0, 0.15 * px);
  } else if (kind < 5.5) {                   // field: plough lines, a hedge around it
    float n1 = texture(uNoise, (p + seed * 211.0) * 0.0023).r, n2 = texture(uNoise, (p + seed * 97.0) * 0.021).g;
    float lod = smoothstep(1.5, 4.0, vC.y * px);
    vec3 alb = mix(vec3(0.040, 0.054, 0.038), vec3(0.085, 0.082, 0.062), tone) * (0.75 + 0.5 * n1);
    alb *= 1.0 + 0.2 * sin(p.y / vC.y * 6.2832) * lod;
    float hedge = (1.0 - smoothstep(1.4, 2.6 + 2.4 * n2, -dbox)) * vC.z;
    col = mix(alb, vec3(0.026, 0.04, 0.03) * (0.6 + 0.8 * n2), hedge) * flatE;
  } else if (kind < 6.5) {                   // the lit skylight: zinc frame, glazing bars, warm glass
    float de = -dbox, fw = 0.085;
    float pw = (2.0 * (h.x - fw)) / vC.y;
    float bx = abs(fract((p.x + h.x - fw) / pw + 0.5) - 0.5) * pw;      // distance to the nearest glazing bar
    float bar = max(aa(bx - 0.03, px), aa(abs(p.y + 0.05) - 0.03, px)) * smoothstep(0.7, 1.6, 0.06 * px);
    vec2 hp = p - vec2(-0.75, 0.3);
    float hot = exp(-dot(hp, hp) / 0.9);
    float dust = texture(uNoise, p * 0.012 + 0.3).r, d2n = texture(uNoise, p * 0.09).g;
    float desk = aa(max(abs(p.x - 0.5) - 1.15, abs(p.y - 0.3) - 0.5), px * 0.1) * (1.0 - hot);     // something to work at, out of focus
    vec3 glass = vec3(1.0, 0.66, 0.34) * vC.x * (1.0 + 0.85 * hot) * (0.80 + 0.34 * dust) * (0.93 + 0.14 * d2n) * (1.0 - 0.34 * desk);
    glass *= 0.62 + 0.38 * smoothstep(0.0, 0.6, de);
    col = mix(glass * 3.0, vec3(0.05, 0.03, 0.014), bar);
    col = mix(col, vec3(0.11, 0.115, 0.125) * flatE + WARM * 0.07, 1.0 - smoothstep(fw - 1.0 / px, fw, de));
  } else if (kind < 7.5) {                   // stone or concrete slab: bridge deck, pier, breakwater, kerb, wall
    float n1 = texture(uNoise, (p + seed * 71.0) * 0.008).r;
    float de = -dbox, ew = max(0.55, 1.3 / px) * (vC.z > 0.5 ? vC.z : 1.0);
    vec3 alb = vec3(0.150, 0.155, 0.165) * (0.6 + 0.8 * tone) * (0.8 + 0.4 * n1);
    col = alb * flatE;
    col = mix(col, col * 2.1, (1.0 - smoothstep(ew * 0.6, ew, de)) * vC.y);
  } else if (kind < 8.5) {                   // a dark roof window
    float de = -dbox;
    vec3 gl = vec3(0.006, 0.009, 0.016) + MOONC * 0.10 * smoothstep(0.3, 0.9, 0.5 + 0.5 * dot(normalize(p + 0.001), vec2(-0.7, -0.7)));
    col = mix(vec3(0.14, 0.15, 0.17) * flatE, gl, smoothstep(0.05, 0.05 + 1.2 / px, de));
  } else if (kind < 9.5) {                   // a soft shadow lying on a roof, on a cabinet, on a housing
    o = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(-0.22 * uSoft, 0.22 * uSoft + 1.0 / px, dbox)) * (tone > 0.0 ? tone : 0.62));
    return;
  } else if (kind < 10.5) {                  // hull: a ship, a boat, the cutwater of a bridge pier
    float taper = 1.0 - pow(abs(p.x) / h.x, p.x > 0.0 ? 2.6 : 7.0);       // a pointed bow, a blunt stern
    float d = abs(p.y) - h.y * max(taper, 0.0);
    a = aa(max(d, abs(p.x) - h.x), px);
    float rim = 1.0 - smoothstep(0.0, max(0.5, 1.4 / px), -d);
    vec3 alb = vec3(0.085, 0.092, 0.105) * (0.6 + 0.9 * tone);
    float lod = smoothstep(4.0, 9.0, h.y * px);
    float hatch = aa(max(abs(fract((p.x / h.x * 0.5 + 0.56) * 5.0) - 0.5) / 5.0 * 2.0 * h.x - 0.34 * 0.4 * h.x, abs(p.y) - h.y * 0.5), px)
                * step(abs(p.x / h.x + 0.02), 0.6) * step(20.0, h.x) * lod;
    float house = aa(max(abs(p.x + h.x * 0.76) - h.x * 0.09, abs(p.y) - h.y * 0.62), px) * step(20.0, h.x);
    col = mix(alb, alb * 2.0, rim);
    col = mix(col, alb * 1.7, hatch);
    col = mix(col, vec3(0.30, 0.32, 0.36), house) * flatE;
  } else if (kind < 11.5) {                  // a box seen from above. p1: 0 painted steel, 1 galvanised, 2 concrete, 3 enamel plate, 4 chequer plate, 5 asphalt ; p2: joints along x ; p3: 1 two fans, 2 slats, 3 bolts
    float de = -dbox, ew = max(0.03, 1.3 / px);
    float n1 = texture(uNoise, (p + seed * 43.0) * 0.012).r, n2 = texture(uNoise, (p + seed * 7.0) * 0.11).g;
    vec3 alb = vC.y < 0.5 ? vec3(0.052, 0.056, 0.066) : vC.y < 1.5 ? vec3(0.29, 0.305, 0.33) : vC.y < 2.5 ? vec3(0.215, 0.213, 0.207) : vC.y < 3.5 ? vec3(0.44, 0.45, 0.46) : vC.y < 4.5 ? vec3(0.150, 0.158, 0.172) : vec3(0.070, 0.072, 0.078);
    alb *= (0.6 + 0.8 * tone) * (0.84 + 0.32 * n1) * (0.93 + 0.14 * n2);
    if (vC.y > 3.5 && vC.y < 4.5) {          // the raised pattern of a steel cover plate, catching the light
      vec2 tq = toW(p) / 0.075;
      float td = min(abs(fract(tq.x + tq.y) - 0.5), abs(fract(tq.x - tq.y) - 0.5));
      alb *= 1.0 + 0.62 * (1.0 - smoothstep(0.05, 0.15, td)) * smoothstep(2.5, 5.5, 0.075 * px);
    } else if (vC.y > 4.5) ew = 0.0;         // a road has no edge to catch the light
    if (vC.z > 0.5) {                        // joints between panels or slabs
      float cw = 2.0 * h.x / vC.z, sd = abs(fract((p.x + h.x) / cw + 0.5) - 0.5) * cw;
      alb *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, max(0.012, 0.9 / px), sd)) * smoothstep(3.0, 7.0, cw * px);
      alb *= 0.93 + 0.14 * h11(floor((p.x + h.x) / cw) + seed * 51.0);
    }
    if (vC.w > 0.5 && vC.w < 1.5) {          // a cooling unit: two fans under their grilles
      float fr = min(h.y * 0.74, h.x * 0.40);
      vec2 fq = vec2(abs(p.x) - h.x * 0.47, p.y);
      float r = length(fq) / fr;
      alb = mix(alb, vec3(0.012, 0.013, 0.016), aa((r - 1.0) * fr, px));
      alb = mix(alb, vec3(0.16, 0.17, 0.19), max(aa(abs(r - 1.0) * fr - 0.035, px), aa((r - 0.22) * fr, px)));
      alb = mix(alb, vec3(0.07, 0.075, 0.085), aa(abs(fract(r * 4.0) - 0.5) * fr * 0.25 - 0.014, px) * step(r, 1.0) * smoothstep(3.0, 7.0, fr * 0.25 * px));
    } else if (vC.w > 1.5 && vC.w < 2.5) {   // slats
      alb *= 0.72 + 0.28 * cos(p.y * 6.2832 / 0.09) * smoothstep(2.5, 5.0, 0.09 * px);
    } else if (vC.w > 2.5) {                 // a bolt in every corner
      vec2 bq = abs(p) - h + min(h.y * 0.42, 0.16);
      float br = min(h.y * 0.16, 0.055);
      alb = mix(alb, alb * 0.3, aa(length(bq) - br, px) * smoothstep(1.5, 3.5, br * px));
    }
    col = alb * flatE * (ew > 0.0 ? bevel(p, d2, de, ew) : 1.0);
    if (vC.w >= 4.0) a *= clamp((vC.w - 4.0) / 0.99, 0.0, 1.0);          // a plate that fades in as it drops
  } else if (kind < 12.5) {                  // a tube or a rod along local x. p1: 0 aluminium, 1 steel, 2 dark rod, 3 galvanised, 4 spring ; p2: turns ; p3: round ends
    float rr = abs(p.y), ex = abs(p.x) - h.x;
    if (vC.w > 0.5) { rr = length(vec2(max(abs(p.x) - (h.x - h.y), 0.0), p.y)); ex = -1.0; }
    float v = clamp(rr / h.y, 0.0, 1.0) * sign(p.y);
    a = aa(max(rr - h.y, ex), px);
    vec3 n = normalize(vec3(toW(vec2(0.0, v)), sqrt(max(1.0 - v * v, 0.0)) + 0.06));
    float dif = max(dot(n, MOON), 0.0);
    float spec = pow(max(dot(n, normalize(MOON + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
    float mt = vC.y;
    vec3 alb = mt < 0.5 ? vec3(0.46, 0.48, 0.51) : mt < 1.5 ? vec3(0.15, 0.16, 0.18) : mt < 2.5 ? vec3(0.050, 0.044, 0.042) : mt < 3.5 ? vec3(0.30, 0.315, 0.34) : vec3(0.13, 0.14, 0.16);
    float gloss = mt < 0.5 ? 1.1 : mt < 1.5 ? 0.6 : mt < 2.5 ? 0.9 : mt < 3.5 ? 0.45 : 1.0;
    alb *= 0.7 + 0.6 * tone;
    if (vC.z > 0.5) {                        // coils of a spring (with gaps), threads or ribs (without)
      float pitch = 2.0 * h.x / vC.z, lod = smoothstep(1.6, 3.6, pitch * px);
      float st = abs(fract((p.x + h.x) / pitch + v * 0.20) - 0.5) * 2.0;        // 0 on the middle of a turn
      if (mt > 3.5) {
        a *= mix(0.78, 1.0 - smoothstep(0.50, 0.50 + 2.0 / (pitch * px), st), lod);
        alb *= mix(1.0, 0.55 + 0.75 * cos(st * 2.6), lod);
      } else alb *= mix(1.0, 0.62 + 0.5 * cos(st * 3.1416), lod);
    }
    col = alb * (MOONC * (dif * 1.3 + spec * gloss) + AMB + LE * (0.55 + 0.6 * dif + spec * gloss));
  } else if (kind < 13.5) {                  // a round thing seen from above. p1: 0 insulator, 1 cap, 2 dial, 3 fan, 4 basin, 5 cover, 6 post, 7 seal
    float mn = min(h.x, h.y), r = length(p) / mn;
    a = aa((r - 1.0) * mn, px);
    vec2 dir = toW(p / max(length(p), 1e-4));
    float ml = dot(dir, MOON.xy), ty = vC.y;
    float rim = 1.0 - smoothstep(0.0, max(0.04, 1.4 / px), (1.0 - r) * mn);
    if (ty < 0.5) {                          // glazed sheds, one under the other, a metal cap
      float k = vC.z > 0.5 ? vC.z : 4.0, f = fract(r * k);
      float groove = smoothstep(0.0, 0.22, f) * (1.0 - smoothstep(0.82, 1.0, f));
      float lod = smoothstep(1.5, 4.0, mn / k * px);
      vec3 alb = vec3(0.235, 0.215, 0.20) * (0.7 + 0.6 * tone);
      float sh = 0.50 + 0.85 * max(ml, -0.45) * (0.45 + 0.55 * f) + 0.5 * pow(max(ml, 0.0), 6.0) * f;
      col = alb * (MOONC * MOON.z * 1.6 * sh + AMB + LE * (0.6 + 0.5 * ml)) * mix(1.0, 0.35 + 0.65 * groove, lod);
      float cap = aa((r - 0.30) * mn, px);
      col = mix(col, vec3(0.30, 0.315, 0.34) * flatE * (1.0 + 0.5 * ml * smoothstep(0.16, 0.30, r)), cap);
    } else if (ty < 1.5) {                   // a metal cap, a drum, a handwheel
      vec3 alb = vec3(0.27, 0.285, 0.31) * (0.6 + 0.8 * tone);
      col = alb * flatE * (1.0 + rim * 1.1 * ml);
      col = mix(col, alb * 0.35 * flatE, aa(abs(r - 0.62) * mn - max(0.02, 0.6 / px), px) * 0.7);
      col = mix(col, alb * 1.5 * flatE, aa((r - 0.2) * mn, px));
    } else if (ty < 2.5) {                   // a setting dial: enamel face, engraved scale, one index at the top, a knurled knob in the middle
      float ang = atan(p.y, p.x), N = 48.0;
      float ta = abs(fract(ang / 6.2832 * N + 0.5) - 0.5) / N * 6.2832 * r * mn;       // metres to the nearest tick
      float major = step(abs(fract(ang / 6.2832 * N / 6.0 + 0.5) - 0.5), 0.5 / 6.0 + 0.01);
      float tick = aa(ta - max(0.011, 0.6 / px), px) * step(mix(0.74, 0.62, major), r) * step(r, 0.86) * smoothstep(2.0, 5.0, 6.2832 * mn / N * px);
      tick *= step(-1.25, ang) + step(ang, -1.89);                                     // nothing engraved beside the index
      float idx = aa(abs(p.x) - (0.90 - r) * mn * 0.5, px) * step(0.60, r) * step(r, 0.90) * step(p.y, 0.0);
      vec3 face = vec3(0.40, 0.41, 0.42) * (0.92 + 0.16 * texture(uNoise, p * 0.08 + seed).r);
      face = mix(face, vec3(0.03, 0.032, 0.036), max(tick, idx));
      col = face * flatE;
      col = mix(col, vec3(0.20, 0.21, 0.23) * flatE * (1.0 + 1.2 * ml), step(0.90, r));
      float knurl = 0.62 + 0.38 * step(0.5, fract(ang / 6.2832 * 30.0)) * smoothstep(1.5, 3.5, 6.2832 * 0.3 * mn / 30.0 * px);
      vec3 knob = vec3(0.115, 0.12, 0.132) * mix(1.0, knurl, smoothstep(0.21, 0.24, r)) * (1.0 + 0.9 * ml * smoothstep(0.1, 0.3, r));
      col = mix(col, vec3(0.0), aa((r - 0.345) * mn, px) * 0.45);                      // its shadow on the face
      col = mix(col, knob * flatE, aa((r - 0.30) * mn, px));
    } else if (ty < 3.5) {                   // a fan under its grille
      vec3 alb = vec3(0.014, 0.015, 0.019);
      alb = mix(alb, vec3(0.085, 0.09, 0.10), aa(abs(fract(r * 5.0) - 0.5) * mn * 0.2 - max(0.012, 0.5 / px), px) * smoothstep(2.5, 6.0, mn * 0.2 * px));
      alb = mix(alb, vec3(0.17, 0.18, 0.20), max(rim, aa((r - 0.2) * mn, px)));
      col = alb * flatE;
    } else if (ty < 4.5) {                   // a stone basin with still water
      float wn = texture(uNoise, p * 0.05 + uT * 0.01).r;
      vec3 wat = vec3(0.006, 0.010, 0.02) + MOONC * 0.05 * wn;
      col = mix(wat, vec3(0.24, 0.245, 0.255) * flatE * (1.0 + 0.6 * ml), step(0.80, r));
      col = mix(col, vec3(0.22, 0.225, 0.235) * flatE, aa((r - 0.2) * mn, px));
    } else if (ty < 5.5) {                   // an iron cover in the paving
      vec3 alb = vec3(0.055, 0.057, 0.062);
      alb *= 0.7 + 0.3 * step(0.5, fract((p.x + p.y) / (mn * 0.36))) * smoothstep(2.0, 5.0, mn * 0.18 * px);
      col = mix(alb, vec3(0.10, 0.105, 0.115), step(0.84, r)) * flatE;
    } else if (ty < 6.5) {                   // a post, a bollard
      col = vec3(0.21, 0.215, 0.225) * (0.6 + 0.8 * tone) * flatE * (0.85 + 0.75 * ml * smoothstep(0.2, 1.0, r));
    } else {                                 // a lead seal
      vec3 alb = vec3(0.33, 0.34, 0.36);
      col = alb * flatE * (1.0 + rim * 0.9 * ml);
      col = mix(col, alb * 0.4 * flatE, aa(abs(r - 0.55) * mn - max(0.018, 0.6 / px), px));
      col = mix(col, alb * 0.4 * flatE, aa(min(abs(p.x), abs(p.y)) - max(0.014, 0.5 / px), px) * step(r, 0.5));
      a *= vC.z;
    }
  } else if (kind < 14.5) {                  // open steelwork along local x: a cable ladder (p2 = 0), a lattice beam (p2 = 1), the top of a wire fence (p2 = 2); p1 = spacing ; p3 = half width of the members
    float rw = max(vC.w, 0.8 / px);
    float m = vC.z > 1.5 ? aa(abs(p.y) - rw, px) : steel(p, h, vC.y, vC.z, rw, px);
    vec3 alb = vec3(0.27, 0.285, 0.31) * (0.6 + 0.8 * tone);
    col = alb * flatE * (0.8 + 0.5 * aa(abs(abs(p.y) - h.y + rw) - rw, px));
    a *= m;
  } else if (kind < 15.5) {                  // a word: painted on the ground (tone 0…), engraved in a plate (tone 1). seed = opacity ; the fraction of tone = where its strip starts in the texture
    vec2 uv = vec2(fract(tone) * 2.0 + (p.x / h.x * 0.5 + 0.5) * vC.y, vC.z + (p.y / h.y * 0.5 + 0.5) * vC.w);
    float inb = step(abs(p.x), h.x) * step(abs(p.y), h.y);
    float tw = clamp(fwidth(uv.x) * 2048.0, 0.02, 1.0);                 // texels of the word texture per pixel: under 1 the letters are enlarged, and their edge is drawn sharp again
    float t0 = smoothstep(0.5 - 0.5 * tw, 0.5 + 0.5 * tw, texture(uWords, uv).r) * inb;
    if (tone < 0.75) {
      float wear = texture(uNoise, wp * 0.021).r, w2 = texture(uNoise, wp * 0.17).g;
      float m = t0 * (0.56 + 0.44 * smoothstep(0.20, 0.58, wear)) * (0.82 + 0.18 * w2) * seed;
      o = vec4(vec3(0.80, 0.81, 0.82) * flatE * m, m * 0.92);
    } else {
      vec2 ld = vec2(vRot.x * MOON.x + vRot.y * MOON.y, -vRot.y * MOON.x + vRot.x * MOON.y) * (0.085 * h.y);
      float t1 = smoothstep(0.5 - 0.5 * tw, 0.5 + 0.5 * tw, texture(uWords, uv + vec2(ld.x / (2.0 * h.x) * vC.y, ld.y / (2.0 * h.y) * vC.w)).r) * inb;
      float hl = clamp(t1 - t0, 0.0, 1.0), m = max(t0, hl);
      o = vec4(mix(vec3(0.016, 0.018, 0.022), vec3(0.9, 0.92, 0.96), hl / max(m, 1e-3)) * flatE * m * seed, m * seed);
    }
    return;
  } else if (kind < 16.5) {                  // paint on the ground. p1: 0 solid, 1 dashes, 2 hatching, 3 outline ; p2: their size ; p3: opacity
    float m = 1.0;
    if (vC.y > 2.5) m = aa(-dbox - vC.z, px);
    else if (vC.y > 1.5) m = aa(abs(fract((p.x + p.y) / vC.z) - 0.5) * vC.z * 0.707 - vC.z * 0.17, px);
    else if (vC.y > 0.5) m = step(fract(p.x / vC.z * 0.5 + 0.25), 0.5);
    float wear = texture(uNoise, wp * 0.027).r;
    a *= m * (0.45 + 0.55 * smoothstep(0.2, 0.55, wear)) * vC.w;
    col = vec3(0.62, 0.63, 0.64) * tone * flatE;
  } else if (kind < 17.5) {                  // a run of cabinets seen from above; local +y is their front, on the cold aisle. p1, p2: what each test leaves of their branch ; p3: delay
    float cf = (p.x + h.x) / 0.6, ci = floor(cf), rx = (fract(cf) - 0.5) * 0.6, ry = p.y;
    float hc = h21(vec2(ci + seed * 917.0, seed * 113.0 + 2.0));
    float lit = hallLit(abs(vA.x + vRot.x * ((ci + 0.5) * 0.6 - h.x)), vA.y - 1.5 * vRot.x, vC.y, vC.z, vC.w).x * step(0.07, hc);     // a cabinet goes dark as one piece
    float lodC = smoothstep(2.5, 6.0, 0.6 * px), lodD = smoothstep(14.0, 34.0, 0.6 * px);
    vec3 alb = vec3(0.098, 0.103, 0.115) * (0.78 + 0.44 * tone) * mix(1.0, 0.80 + 0.40 * hc, lodC);
    float panel = aa(max(abs(rx) - 0.245, abs(ry + 0.03) - 0.49), px);                 // the top of one cabinet: a raised panel,
    alb *= mix(1.0, 0.80 + 0.42 * panel, lodD);
    float vent = aa(max(abs(rx) - 0.19, abs(ry + 0.27) - 0.17), px);                   // a slatted vent at the back,
    alb *= 1.0 - vent * lodD * (0.34 + 0.36 * cos(ry * 6.2832 / 0.075));
    float port = aa(max(abs(abs(rx) - 0.12) - 0.07, abs(ry - 0.16) - 0.035), px);      // two cable entries,
    alb *= 1.0 - 0.82 * port * lodD;
    float lab = aa(max(abs(rx + 0.11) - 0.08, abs(ry - 0.39) - 0.028), px);            // a label
    alb = mix(alb, vec3(0.30, 0.31, 0.32) * (0.6 + 0.6 * hc), lab * lodD * step(0.3, hc));
    alb *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, max(0.014, 0.9 / px), 0.3 - abs(rx))) * lodC;
    float de = -dbox, front = smoothstep(0.36, 0.6, ry);
    col = alb * (flatE + COOL * lit * (0.03 + 0.42 * front * front)) * bevel(p, d2, de, max(0.035, 1.25 / px));
    float sg = max(0.016, 0.8 / px), led = 0.0;                                        // status lights along the top of the door
    for (int k = 0; k < 4; k++) {
      float hk = h21(vec2(ci * 4.0 + float(k) + seed * 57.0, seed * 29.0));
      vec2 dl = vec2(rx - (float(k) - 1.5) * 0.125 - (hk - 0.5) * 0.04, ry - 0.555);
      led += step(0.38, hk) * (0.35 + 0.65 * fract(hk * 9.0)) * exp(-dot(dl, dl) / (2.0 * sg * sg));
    }
    col += COOL * led * lit * (0.85 + 0.15 * sin(uT * (1.0 + 3.0 * hc) + hc * 40.0)) * 3.6 * lodD;
  } else if (kind < 18.5) {                  // a branch of the line running out along one cable ladder of the hall. p1, p2: what each test leaves of it ; p3: where the row starts ; seed: delay
    float along = p.x + h.x, d = abs(p.y) * px;
    float end = min((uHall.x - vA.y) * uHall.y - vC.w, hallExt(vA.y, vC.y, vC.z, seed));      // it runs out with the light, a test draws it back
    float vis = clamp((end - along) * px / 1.5 + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.8, end);
    float tip = exp(-max(end - along, 0.0) / 1.3);
    // a thread with a bright bead where it stops; no red at all on a ladder whose branch is gone
    o = lineCol(d, uLineW, 0.0, 0.0, 0.0) * vis * (mix(0.17, 0.26, smoothstep(6.0, 40.0, px)) + 1.7 * tip);
    return;
  } else if (kind < 19.5) {                  // a parked car: dark paint, glass, the moon on one flank
    vec2 q = abs(p) - h + 0.44;
    a = aa(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.44, px);
    float u = p.x / h.x, v = p.y / h.y;
    vec3 alb = mix(vec3(0.020, 0.022, 0.027), vec3(0.105, 0.110, 0.122), tone * tone * tone);
    float cabin = aa(max((abs(u + 0.10) - 0.47) * h.x, (abs(v) - 0.84 + 0.14 * abs(u + 0.10)) * h.y), px);
    float top = aa(max((abs(u + 0.14) - 0.23) * h.x, (abs(v) - 0.70) * h.y), px);
    float rim = dot(toW(normalize(vec2(u, v) + 1e-4)), MOON.xy) * smoothstep(0.5, 1.0, max(abs(u), abs(v)));
    col = alb * flatE * (1.0 + 1.1 * rim);
    col = mix(col, alb * flatE * 0.55, aa(abs(u - 0.60) * h.x - max(0.02, 0.5 / px), px) * step(abs(v), 0.8) * smoothstep(2.0, 5.0, 0.3 * px));   // the line of the bonnet
    col = mix(col, vec3(0.005, 0.007, 0.013) + MOONC * 0.045 * smoothstep(-0.2, 0.6, -u - v), cabin);
    col = mix(col, alb * flatE * (1.2 + 0.5 * rim), top);
  } else {                                   // a cabinet door left standing open in the aisle of a row that has been switched off. seed: y of its ladder
    float de = -dbox;
    a *= 1.0 - hallLit(abs(vA.x), seed, vC.y, vC.z, vC.w).y;
    col = vec3(0.115, 0.12, 0.135) * (0.75 + 0.5 * tone) * flatE * bevel(p, d2, de, max(0.012, 1.0 / px));
  }
  o = vec4(col * a, a);
}
`;

/* ---------- flat ground polygons: pavements, courtyards, squares, parks ---------- */
export const POLY_VS = HEAD + `
layout(location=0) in vec2 aP;
layout(location=1) in vec2 aD;
uniform vec4 uCam;
out vec2 vW;
flat out vec2 vD;
void main(){ vW = aP; vD = aD; gl_Position = vec4((aP - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0); }
`;
export const POLY_FS = HEAD + `
in vec2 vW;
flat in vec2 vD;
uniform float uPx;
uniform sampler2D uNoise;
out vec4 o;
` + COMMON + `
void main(){
  vec3 E = MOONC * MOON.z + AMB;
  float n1 = texture(uNoise, vW * 0.0031).r, n2 = texture(uNoise, vW * 0.03).g;
  vec3 a;
  if (vD.x < 0.5) {                          // pavement: stone flags
    float lod = smoothstep(2.5, 7.0, 0.5 * uPx);
    vec2 c = vW / vec2(0.8, 0.5); c.x += 0.5 * mod(floor(c.y), 2.0);
    vec2 f = fract(c);
    float e = min(min(f.x, 1.0 - f.x) * 0.8, min(f.y, 1.0 - f.y) * 0.5);
    a = vec3(0.150, 0.155, 0.168) * (0.8 + 0.3 * vD.y) * mix(1.0, mix(0.5, 1.0, smoothstep(0.0, 0.02 + 0.7 / uPx, e)) * (0.88 + 0.24 * h21(floor(c))), lod);
  } else if (vD.x < 1.5) a = vec3(0.036, 0.050, 0.038) * (0.7 + 0.6 * vD.y);
  else if (vD.x < 2.5) a = vec3(0.172, 0.176, 0.185) * setts(vW * 0.8, uPx);
  else a = vec3(0.040, 0.062, 0.040) * (0.8 + 0.4 * vD.y);
  o = vec4(a * (0.75 + 0.5 * n1) * (0.85 + 0.3 * n2) * E, 1.0);
}
`;

/* ---------- lights: pools on the ground (mode 0) and the bright points themselves (mode 1), additive ---------- */
export const LIGHT_VS = HEAD + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aA;     // x, y, radius (m), intensity
layout(location=2) in vec4 aB;     // -1 sodium … 0 warm … 1 cool (2 the line, 3 its hot head), seed, minimum radius (device px), twinkle
uniform vec4 uCam;
uniform float uPx;
uniform vec4 uL;                   // mode, gain, time, minimum-size factor
out vec2 vQ, vW;
flat out vec2 vD;
void main(){
  float r = max(aA.z, aB.z * uL.w / uPx) * (uL.x > 0.5 && uL.x < 1.5 ? 3.4 : 1.0);     // a point carries a small halo
  vec2 w = aA.xy + aQ * r;
  vQ = aQ; vW = w;
  vD = vec2(aA.w * uL.y * (1.0 + aB.w * sin(uL.z * (0.6 + 2.2 * aB.y) + aB.y * 61.0)), aB.x);
  gl_Position = vec4((w - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0);
}
`;
export const LIGHT_FS = HEAD + `
in vec2 vQ, vW;
flat in vec2 vD;
uniform float uPx;
uniform vec4 uL;
out vec4 o;
` + COMMON + `
void main(){
  float d2 = dot(vQ, vQ);
  if (d2 > 1.0) discard;
  float f;
  if (uL.x < 0.5 || uL.x > 1.5) {            // light on the ground: bright under the lamp, a long faint tail, no visible edge
    f = 1.0 - d2; f = f * f / (1.0 + 16.0 * d2);
    if (uL.x < 0.5) f *= setts(vW, uPx);
  } else f = exp(-d2 * 63.6) + 0.085 * exp(-d2 * 4.2) - 0.0013;
  vec3 c = vD.y > 2.5 ? vec3(1.0, 0.50, 0.30) : vD.y > 1.5 ? vec3(1.0, 0.16, 0.05) : vD.y < 0.0 ? mix(WARM, SODIUM, -vD.y) : mix(WARM, COOL, vD.y);
  o = vec4(c * vD.x * f, 0.0);
}
`;

/* ---------- the light the running cabinets of the hall throw on the floor of their cold aisle, additive ---------- */
export const HPOOL_VS = HEAD + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aA;     // x of the middle of the run, y of its doors, half length, +1 / -1: which way the aisle lies
layout(location=2) in vec4 aB;     // what each test leaves of the branch (m), seed, delay
uniform vec4 uCam;
out vec2 vL, vW;                   // vL: along the run from its middle, into the aisle from the doors (m)
flat out vec4 vA, vB;
void main(){
  vec2 l = vec2(aQ.x * (aA.z + 0.6), (aQ.y * 0.5 + 0.5) * 2.3 - 0.1);
  vec2 w = vec2(aA.x + l.x, aA.y + l.y * aA.w);
  vL = l; vW = w; vA = aA; vB = aB;
  gl_Position = vec4((w - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0);
}
`;
export const HPOOL_FS = HEAD + `
in vec2 vL, vW;
flat in vec4 vA, vB;
uniform float uPx;
out vec4 o;
` + COMMON + HALLFN + `
void main(){
  float dy = max(vL.y, 0.0);
  float cf = (vL.x * vA.w + vA.z) / 0.6, ci = floor(cf), cu = fract(cf) - 0.5;
  float lit = hallLit(abs(vA.x + vA.w * ((ci + 0.5) * 0.6 - vA.z)), vA.y - vA.w * 2.1, vB.x, vB.y, vB.w).x;     // the light of a cabinet dies with it
  if (lit < 0.003) discard;
  float hc = h21(vec2(ci + vB.z * 917.0, vB.z * 113.0 + 2.0));                    // the same cabinet as in the shape shader
  float lod = smoothstep(2.5, 6.0, 0.6 * uPx);
  float sc = exp(-dy / 0.22);                                                     // close to the doors each one throws its own light; further out they merge
  float door = mix(0.62, mix(0.62, (0.30 + 0.70 * (0.5 + 0.5 * cos(cu * 6.2832))) * (0.45 + 1.0 * hc), sc) * step(0.07, hc), lod);
  float f = (0.9 * exp(-dy / 0.30) * door + 0.20 * exp(-dy * dy / 1.1)) * smoothstep(-0.1, 0.0, vL.y) * (1.0 - smoothstep(1.5, 2.2, dy));
  f *= smoothstep(0.0, 0.5, vA.z + 0.15 - abs(vL.x));
  vec2 tf = fract(vW / 0.6);
  float tj = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y)) * 0.6;
  float tile = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.012 + 0.9 / uPx, tj), smoothstep(4.0, 9.0, 0.6 * uPx));
  tile *= mix(1.0, 0.55 + 0.45 * smoothstep(0.20, 0.32, length(fract(vW / 0.075) - 0.5)), smoothstep(3.0, 6.0, 0.075 * uPx));
  o = vec4(vec3(0.55, 0.74, 1.0) * (0.24 * lit * f * tile * mix(1.0, 1.7, smoothstep(14.0, 60.0, 0.6 * uPx))), 0.0);
}
`;

/* ---------- one point of cool light over the door of every running cabinet (the hall seen from higher up is made of these) ---------- */
export const HBEAD_VS = HEAD + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aA;     // x, y of the door, what each test leaves of the branch (m)
layout(location=2) in vec4 aB;     // y of the ladder, seed, intensity, delay
uniform vec4 uCam;
uniform float uPx;
uniform float uT;
uniform float uFarB;               // 1 in the highest view of the hall: a lit row is then a thread of light, not a row of points
out vec2 vQ;
flat out float vI;
` + HALLFN + `
void main(){
  float lit = hallLit(abs(aA.x), aB.x, aA.z, aA.w, aB.w).x, far = uFarB;
  vec2 w = aA.xy + aQ * max(0.05, mix(1.2, 0.8, far) / uPx) * 3.4;
  vQ = aQ;
  vI = aB.z * lit * (0.86 + 0.14 * sin(uT * (0.7 + 2.4 * aB.y) + aB.y * 61.0)) * mix(1.0, 0.27, far);
  gl_Position = lit > 0.004 ? vec4((w - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
export const HBEAD_FS = HEAD + `
in vec2 vQ;
flat in float vI;
out vec4 o;
` + COMMON + `
void main(){
  float d2 = dot(vQ, vQ);
  if (d2 > 1.0) discard;
  o = vec4(COOL * vI * (exp(-d2 * 63.6) + 0.11 * exp(-d2 * 4.2) - 0.0017), 0.0);
}
`;

/* ---------- ribbons along a path: the line (style 0) and a country road (style 1) ---------- */
export const RIBBON_VS = HEAD + `
layout(location=0) in vec2 aP;
layout(location=1) in vec2 aN;
layout(location=2) in vec3 aS;     // side -1/+1, length along the path (m), _
uniform vec4 uCam;
uniform float uPx;
uniform vec4 uR;                   // half width in device px, half width in metres, head (m), style
out vec3 vS;
void main(){
  float hw = uR.y + uR.x / uPx;
  vec2 w = aP + aN * aS.x * hw;
  vS = vec3(aS.x * hw * uPx, aS.y, aS.z);
  gl_Position = vec4((w - uCam.xy) * uCam.zw * vec2(1.0, -1.0), 0.0, 1.0);
}
`;
export const RIBBON_FS = HEAD + `
in vec3 vS;
uniform float uPx;
uniform vec4 uR;
uniform vec4 uR2;                  // core half width (device px), pulse amount, pulse phase (m), pulse spacing (m)
uniform vec4 uR3;                  // tail: the line is drawn from here (m); second pulse train: amount, phase ; gain
uniform float uWide;               // how much light the line throws around it (less where several lines run side by side)
uniform float uRod;                // 1 in the yard: the line is a round conductor on its supports, its glow tight
uniform sampler2D uNoise;
out vec4 o;
` + COMMON + `
void main(){
  float d = abs(vS.x);
  if (uR.w > 0.5) {                           // road: asphalt, a worn centre line
    float n = texture(uNoise, vec2(vS.x / uPx * 0.02, vS.y * 0.004)).r;
    vec3 c = vec3(0.105, 0.108, 0.115) * (0.75 + 0.5 * n) * (MOONC * MOON.z + AMB);
    c = mix(c, c * 2.2, aa(d / uPx - 0.09, uPx) * step(fract(vS.y / 9.0), 0.45) * smoothstep(1.0, 3.0, 0.18 * uPx));
    float a = aa(d / uPx - uR.y, uPx) * clamp((vS.y - uR3.x) * 0.2, 0.0, 1.0);
    o = vec4(c * a, a);
    return;
  }
  float hw = uR2.x;
  float tail = clamp((vS.y - uR3.x) * uPx / max(-uR.w, 1.5) + 0.5, 0.0, 1.0);     // -uR.w: over how many px it begins
  float vis = clamp((uR.z - vS.y) * uPx / 1.5 + 0.5, 0.0, 1.0) * tail;
  float pl = max(4.0 / uPx, uR2.w * 0.05);
  float ph = abs(fract((vS.y - uR2.z) / uR2.w) - 0.5) * uR2.w;          // metres to the nearest pulse
  float pulse = exp(-ph * ph / (pl * pl)) * uR2.y;
  float ph2 = abs(fract((vS.y + uR3.z) / uR2.w + 0.5) - 0.5) * uR2.w;
  float back = exp(-ph2 * ph2 / (pl * pl)) * uR3.y;                       // cool pulses coming back up
  vec4 c = lineCol(d, hw, pulse * 1.5, uWide, uRod);                       // a pulse is brighter, not wider
  c.rgb += HALO * pulse * 0.8 * exp(-d * d / (hw * hw * 9.0 + 1.0));
  c.rgb += COOL * back * 2.6 * exp(-d * d / (hw * hw * 3.0 + 1.0));
  c *= vis;
  // ahead of the head: a short gradient, the light it throws forward
  float ah = max(vS.y - uR.z, 0.0) * uPx;
  c.rgb += HALO * (0.55 * exp(-d * d / (hw * hw * mix(14.0, 5.0, uRod) + 1.0)) * exp(-ah / (hw * 7.0)) * (1.0 - vis) * tail);
  float edge = 1.0 - smoothstep(0.34, 1.0, d / uR.x);                     // the light it throws dies away well inside the strip,
  edge *= edge * edge;                                                    // and so gently that nothing shows on black water once the picture is tone-mapped
  o = vec4(c.rgb * edge, c.a) * uR3.w;
}
`;

/* ---------- 1 and 4: open ground and water under the town and the coast ---------- */
export const GROUND_FS = HEAD + `
uniform vec4 uView;                // camera x, y, device px per metre, time
uniform vec2 uRes;
uniform sampler2D uNoise;
uniform float uRiv[8];             // river: x0, amp, k, phase, amp2, k2, phase2, half width
uniform float uShore[7];           // near shore y(x): y0, amp, k, phase, amp2, k2, phase2
uniform float uFar[10];            // far shore y(x): y0, amp, k, phase ; an inlet: depth, from x, to x ; a dock basin cut into the quay: depth, from x, to x
uniform vec4 uWat;                 // sea on/off, contour spacing (m), town edge y (fields beyond), size of a glitter cell (m)
uniform vec3 uGlit;                // moon glitter: centre x, half width, strength
uniform vec2 uCalm;                // the headline lies on the water left of this fraction of the screen ; how much the contours fade there
out vec4 o;
` + COMMON + `
float farY(float x){
  return uFar[0] + uFar[1] * sin(x * uFar[2] + uFar[3]) + uFar[4] * (1.0 - smoothstep(uFar[5], uFar[6], x))
       + uFar[7] * smoothstep(uFar[8], uFar[8] + 22.0, x) * (1.0 - smoothstep(uFar[9] - 22.0, uFar[9], x));
}
// the far shore as the sea bed knows it: the inlet opens gently and the dock does not count, so the depth contours stay unbroken curves
float farC(float x){ return uFar[0] + uFar[1] * sin(x * uFar[2] + uFar[3]) + uFar[4] * (1.0 - smoothstep(uFar[5] - 520.0, uFar[6] + 420.0, x)); }
void main(){
  float px = uView.z, t = uView.w;
  vec2 w = uView.xy + (gl_FragCoord.xy - 0.5 * uRes) * vec2(1.0, -1.0) / px;
  vec3 E = MOONC * MOON.z + AMB;
  float n1 = texture(uNoise, w * 0.0021).r, n2 = texture(uNoise, w * 0.019).g, n3 = texture(uNoise, w * 0.11).b;
  float town = 1.0 - smoothstep(-26.0, 26.0, w.y - uWat.z + 50.0 * (n1 - 0.5));
  vec3 pave = vec3(0.100, 0.103, 0.112) * (0.72 + 0.5 * n1) * (0.84 + 0.32 * n2) * (0.9 + 0.2 * n3) * setts(w, px);
  vec3 earth = vec3(0.046, 0.058, 0.042) * (0.7 + 0.6 * n1) * (0.8 + 0.4 * n2);
  vec3 col = mix(earth, pave, town) * E;
  float dw = 1e5, open = 0.0, bed = 0.0, bs = 1.0, bk = 1.0;     // signed distance to the water's edge (negative in the water)
  if (uRiv[7] > 0.0) {
    float rx = uRiv[0] + uRiv[1] * sin(w.y * uRiv[2] + uRiv[3]) + uRiv[4] * sin(w.y * uRiv[5] + uRiv[6]);
    float rd = uRiv[1] * uRiv[2] * cos(w.y * uRiv[2] + uRiv[3]) + uRiv[4] * uRiv[5] * cos(w.y * uRiv[5] + uRiv[6]);
    dw = abs(w.x - rx) / sqrt(1.0 + rd * rd) - uRiv[7];
  }
  if (uWat.x > 0.5) {
    float sy = uShore[0] + uShore[1] * sin(w.x * uShore[2] + uShore[3]) + uShore[4] * sin(w.x * uShore[5] + uShore[6]);
    float fy = farY(w.x), fd = farY(w.x + 0.5) - farY(w.x - 0.5);
    float ds = max(sy - w.y, (w.y - fy) * mix(inversesqrt(1.0 + fd * fd), 1.0, smoothstep(30.0, 170.0, fy - w.y)));     // true distance near the quay of the inlet
    open = step(ds, dw);
    float ba = w.y - sy, bb = farC(w.x) - w.y, bh = clamp(0.5 + (bb - ba) / 480.0, 0.0, 1.0), bg = 0.5 * (farC(w.x + 1.0) - farC(w.x - 1.0));
    bed = mix(bb, ba, bh) - 240.0 * bh * (1.0 - bh);                          // depth for the contours: smooth from shore to shore
    bk = abs(1.0 - 2.0 * bh);                                                 // the bed is flat halfway across: no line there
    bs = inversesqrt(1.0 + bg * bg * (1.0 - bh) * (1.0 - bh));
    dw = min(dw, ds);
  }
  float wm = aa(dw, px);
  if (wm > 0.0) {
    float dep = -dw;
    vec3 wc = vec3(0.0026, 0.0046, 0.0092) + vec3(0.0035, 0.007, 0.013) * exp(-dep / 28.0);
    float r1 = texture(uNoise, w * vec2(0.0013, 0.0031) + vec2(t * 0.004, t * 0.002)).r;
    float r2 = texture(uNoise, w * vec2(0.0047, 0.0105) - vec2(t * 0.006, 0.0)).g;
    wc += MOONC * 0.030 * r1 * r2;
    // moon glitter: sparse points of light that come and go, one candidate per cell of uWat.w metres
    vec2 gc = w / uWat.w, gi = floor(gc);
    float gh = h21(gi), gx = (w.x - uGlit.x) / uGlit.y;
    float gm = exp(-gx * gx) * uGlit.z * smoothstep(6.0, 60.0, dep) * (0.25 + 0.75 * r1);
    vec2 gp = (fract(gc) - 0.5 - (vec2(h21(gi + 7.3), h21(gi + 3.1)) - 0.5) * 0.6) * uWat.w * px;
    float tw = max(0.0, sin(t * (0.5 + 1.6 * gh) + gh * 60.0));
    wc += vec3(0.80, 0.89, 1.0) * step(1.0 - 0.075 * gm, gh) * exp(-dot(gp, gp) / 1.7) * tw * tw * 2.4;
    if (open > 0.5) {                        // depth contours, as on a chart
      float sp = uWat.y;
      float dd = bed + 90.0 * (nz(uNoise, w * 0.000011).r - 0.5) + 34.0 * (nz(uNoise, w * 0.000034 + 0.5).g - 0.5);
      float f = abs(fract(dd / sp + 0.5) - 0.5) * sp * px * bs / max(bk, 0.25);
      float ln = (1.0 - smoothstep(0.7, 1.5, f)) * smoothstep(sp * 0.5, sp * 1.1, dep) * smoothstep(0.18, 0.5, bk);
      float major = step(mod(floor(dd / sp + 0.5), 5.0), 0.5);
      float calm = 1.0 - uCalm.y * (1.0 - smoothstep(uCalm.x - 0.07, uCalm.x + 0.03, gl_FragCoord.x / uRes.x));
      wc += vec3(0.030, 0.050, 0.088) * ln * (0.5 + 0.9 * major) * calm;
    }
    col = mix(col, wc, wm);
  }
  float qe = max(1.1, 1.5 / px);             // the quay wall: a pale stone edge along the water
  col = mix(col, vec3(0.33, 0.35, 0.39) * E, aa(dw - qe, px) * (1.0 - wm) * 0.8);
  o = vec4(col, 1.0);
}
`;

/* ---------- 2: the floor of the hall (raised floor tiles, perforated in the cold aisles), the roof outside its walls ---------- */
export const HFLOOR_FS = HEAD + `
uniform vec4 uView;
uniform vec2 uRes;
uniform sampler2D uNoise;
uniform vec4 uGeo;                 // walls: x left, x right, y top, y end
uniform vec4 uRows;                // rows: x where they end on the left, on the right, half width of the central corridor, y of the first cold aisle
uniform vec4 uCor;                 // the two painted thresholds across the hall: y0, y1, y0, y1
uniform vec2 uCool;                // the cooling corridor across the hall: y0, y1
uniform vec4 uAmb;
out vec4 o;
` + COMMON + `
void main(){
  float px = uView.z;
  vec2 w = uView.xy + (gl_FragCoord.xy - 0.5 * uRes) * vec2(1.0, -1.0) / px;
  float n1 = texture(uNoise, w * 0.0037).r, n2 = texture(uNoise, w * 0.041).g;
  if (max(max(uGeo.x - w.x, w.x - uGeo.y), max(uGeo.z - w.y, w.y - uGeo.w)) > 0.0) {       // outside the walls: asphalt under the moon
    float n3 = texture(uNoise, w * 0.19).b;
    o = vec4(vec3(0.060, 0.062, 0.068) * (0.66 + 0.6 * n1) * (0.8 + 0.4 * n2) * (0.85 + 0.3 * n3) * (MOONC * MOON.z + AMB), 1.0);
    return;
  }
  vec3 E = MOONC * MOON.z + AMB + uAmb.rgb;
  vec3 alb;
  if (w.y > uCool.x && w.y < uCool.y) {      // the cooling corridor: a sealed concrete floor, sawn joints, a drain down the middle
    vec2 jf = abs(fract(vec2(w.x, w.y - uCool.x) / vec2(4.2, 3.9) + 0.5) - 0.5) * vec2(4.2, 3.9);
    float joint = smoothstep(0.0, 0.02 + 1.0 / px, min(jf.x, jf.y));
    alb = vec3(0.150, 0.153, 0.160) * (0.74 + 0.5 * n1) * (0.9 + 0.2 * n2) * mix(1.0, 0.62 + 0.38 * joint, smoothstep(3.0, 7.0, 0.5 * px));
    float dm = abs(w.y - 0.5 * (uCool.x + uCool.y));
    alb = mix(alb, vec3(0.03, 0.032, 0.036) * (0.6 + 0.4 * step(0.5, fract(w.x / 0.09))), aa(dm - 0.16, px) * smoothstep(1.2, 3.0, 0.32 * px));
  } else {
    vec2 tf = fract(w / 0.6);
    float tj = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y)) * 0.6;
    float tl = smoothstep(4.0, 9.0, 0.6 * px);
    float tile = mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.012 + 0.9 / px, tj), tl) * mix(1.0, 0.91 + 0.18 * h21(floor(w / 0.6)), tl);
    alb = vec3(0.225, 0.23, 0.24) * tile * (0.82 + 0.36 * n1) * (0.94 + 0.12 * n2);
    bool rx = (w.x < -uRows.z && w.x > uRows.x) || (w.x > uRows.z && w.x < uRows.y);
    bool ry = w.y > uRows.w - 3.0 && w.y < uGeo.w - 2.0 && !(w.y > uCor.x && w.y < uCor.y) && !(w.y > uCor.z && w.y < uCor.w);
    if (rx && ry) {                          // cold aisles: perforated tiles
      float fy = mod(w.y - uRows.w + 3.0, 6.0) - 3.0;
      float cold = aa(abs(fy) - 0.9, px);
      float hole = 1.0 - smoothstep(0.20, 0.32, length(fract(w / 0.075) - 0.5));
      alb *= 1.0 - cold * (0.14 + 0.34 * hole * smoothstep(3.0, 6.0, 0.075 * px));
    }
  }
  o = vec4(alb * E, 1.0);
}
`;

/* ---------- 3: the ground of the yard: crushed stone under the moon and the floodlights ---------- */
export const YGROUND_FS = HEAD + `
uniform vec4 uView;
uniform vec2 uRes;
uniform sampler2D uNoise;
out vec4 o;
` + COMMON + LAMPS + `
void main(){
  float px = uView.z;
  vec2 w = uView.xy + (gl_FragCoord.xy - 0.5 * uRes) * vec2(1.0, -1.0) / px;
  vec3 E = MOONC * MOON.z + AMB + lamps(w);
  float n1 = texture(uNoise, w * 0.0019).r, n2 = texture(uNoise, w * 0.013).g, n3 = texture(uNoise, w * 0.09).b;
  // crushed stone: every stone has its own tone and catches the moon on one side; a few bigger ones lie on top
  float lod = smoothstep(2.0, 4.8, 0.085 * px);
  vec2 c = w / 0.085;
  c.x += 0.5 * mod(floor(c.y), 2.0);
  vec2 id = floor(c), f = fract(c) - 0.5 + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.46;
  float body = 1.0 - smoothstep(0.22, 0.50, length(f * vec2(1.0, 0.78 + 0.5 * h21(id + 1.9))));
  float g = mix(0.93 + 0.14 * n3, mix(0.42, (0.64 + 0.66 * h21(id)) * (0.62 + 0.62 * clamp(0.55 - dot(f, MOON.xy) * 1.5, 0.0, 1.2)), body), lod);
  vec2 cb = w / 0.41, ib = floor(cb), fb = fract(cb) - 0.5 - (vec2(h21(ib + 5.3), h21(ib + 9.1)) - 0.5) * 0.62;
  float big = step(0.70, h21(ib + 2.7)) * (1.0 - smoothstep(0.10, 0.17, length(fb * vec2(1.0, 1.25)))) * smoothstep(2.5, 6.0, 0.12 * px);
  g = mix(g, 0.80 + 0.75 * clamp(0.5 - dot(fb, MOON.xy) * 4.0, 0.0, 1.0), big);
  vec3 alb = vec3(0.150, 0.150, 0.148) * g * (0.62 + 0.62 * n1) * (0.80 + 0.40 * n2);
  o = vec4(alb * E, 1.0);
}
`;

/* ---------- 2 and 3: the roofs that stay on. Over the part of the hall that is not opened up (the roof is taken off only as far
   as the picture needs: its edge follows the frame, its surface belongs to the ground), over the building that stands between
   the hall and the yard, and along the yard. Drawn over the finished place; it also lays the shadow of its edge on what is below. ---------- */
export const ROOF_FS = HEAD + `
uniform vec4 uView;                // camera x, y, device px per metre, time
uniform vec2 uRes;
uniform sampler2D uNoise;
uniform vec4 uRoof;                // y of the end wall of the hall, y where the building behind it ends, x of the roof along the yard (wide screens), 1 on phones
uniform vec4 uCut;                 // the edge up to which the roof of the hall is taken off: device px from the left (wide) or from the top (phones) ; height of the roofs (m) ; plant on the roof from this far from the line, and no further left than this
out vec4 o;
` + COMMON + `
// signed distance (m) to the roofs, negative on them. f: the pixel, from the left and from the top. n: which way the nearest edge looks ; part: 0 the hall, 1 the building behind it, 2 along the yard
float roofD(vec2 w, vec2 f, out vec2 n, out float part){
  float px = uView.z, d;
  part = 0.0;
  if (uRoof.w > 0.5) { d = (f.y - uCut.x) / px; n = vec2(0.0, 1.0); }                   // phones: it stays over the top of the frame
  else {
    float dx = (f.x - uCut.x) / px, dy = w.y - uRoof.x;
    d = max(dx, dy); n = dx > dy ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    float cx = w.x - uRoof.z, cy = uRoof.y - w.y, dC = max(cx, cy);
    if (dC < d) { d = dC; n = cx > cy ? vec2(1.0, 0.0) : vec2(0.0, -1.0); part = 2.0; }
  }
  float b0 = uRoof.x - w.y, b1 = w.y - uRoof.y, dB = max(b0, b1);
  if (dB < d) { d = dB; n = b0 > b1 ? vec2(0.0, -1.0) : vec2(0.0, 1.0); part = 1.0; }
  return d;
}
void main(){
  float px = uView.z;
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 w = uView.xy + (gl_FragCoord.xy - 0.5 * uRes) * vec2(1.0, -1.0) / px;
  vec2 n, ns;
  float part, ps, d = roofD(w, f, n, part);
  float a = clamp(0.5 - d * px, 0.0, 1.0), sh = 0.0;
  if (a < 1.0) {                             // beside a roof: the shadow of its edge on what is below
    vec2 off = vec2(0.50, 0.58) * uCut.y;    // the same moon as the cast shadows of the shapes (SHADOW in route-map.js)
    sh = (1.0 - smoothstep(-0.4, 0.6, roofD(w - off, f - off * px, ns, ps))) * 0.74;
    if (a <= 0.0 && sh <= 0.003) discard;
  }
  vec3 col = vec3(0.0);
  if (a > 0.0) {
    float n1 = texture(uNoise, w * 0.0023).r, n2 = texture(uNoise, w * 0.027).g, n3 = texture(uNoise, w * 0.23).b;
    // dark mineral felt on shallow slopes: a valley every 24 m, and each slope takes the moon its own way
    float sx = w.x / 24.0, tri = abs(fract(sx) - 0.5) * 24.0;                            // metres from the nearest valley
    vec3 E = MOONC * max(dot(normalize(vec3(fract(sx) < 0.5 ? -0.22 : 0.22, 0.0, 1.0)), MOON), 0.0) + AMB, flatE = MOONC * MOON.z + AMB;
    vec3 alb = vec3(0.066, 0.070, 0.080) * (0.70 + 0.55 * n1) * (0.86 + 0.28 * n2) * mix(1.0, 0.78 + 0.44 * n3, smoothstep(10.0, 40.0, px));
    float ly = w.y + 0.3 * sin(floor(sx * 2.0) * 2.7), lod = smoothstep(5.0, 12.0, px);  // strips of felt across the slope, lapped every metre
    alb *= mix(1.0, (0.86 + 0.28 * h11(floor(ly) + floor(sx * 2.0) * 7.0)) * (1.0 - 0.50 * (1.0 - smoothstep(0.0, 0.03 + 1.2 / px, fract(ly)))), lod);
    float vw = max(0.17, 1.0 / px), fat = smoothstep(0.5, 1.6, 0.34 * px);
    alb = mix(alb, alb * 0.42, (1.0 - smoothstep(vw * 0.5, vw, tri)) * fat);            // the gutter in every valley
    alb = mix(alb, alb * 1.55, (1.0 - smoothstep(vw * 0.4, vw * 0.8, 12.0 - tri)) * fat);       // the cap on every ridge
    col = alb * E;
    float wy = (fract(w.y / 18.0 + 0.5) - 0.5) * 18.0, ww = max(0.2, 0.9 / px);         // a low wall across the roof every 18 m: lit on the side of the moon,
    col = mix(col, vec3(0.15, 0.16, 0.18) * flatE * (wy < 0.0 ? 1.7 : 0.5), (1.0 - smoothstep(ww * 0.6, ww, abs(wy))) * fat);
    col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.7, wy - ww)) * step(ww, wy) * fat;      // its shadow on the other
    float e = -d;                            // metres in from the edge
    if (part < 0.5 || part > 1.5) {          // down the middle of every slope a row of roof lights: dark glass in a zinc frame; a vent on the ridge between them
      vec2 lq = vec2((fract(sx * 2.0) - 0.5) * 12.0, (fract(w.y / 6.0) - 0.5) * 6.0), dl = abs(lq) - vec2(0.62, 1.4);
      float lb = max(dl.x, dl.y), fw = max(0.08, 1.0 / px), on = smoothstep(0.5, 1.5, 1.24 * px) * smoothstep(3.1, 3.5, e);
      vec2 ds = abs(lq - vec2(0.16, 0.19)) - vec2(0.62, 1.4);
      col *= 1.0 - 0.42 * (1.0 - smoothstep(-0.05, 0.14, max(ds.x, ds.y))) * on;         // the shadow of its upstand
      vec2 ln = dl.x > dl.y ? vec2(sign(lq.x), 0.0) : vec2(0.0, sign(lq.y));
      vec3 lf = vec3(0.105, 0.112, 0.128) * flatE * clamp(1.0 + 1.5 * dot(ln, MOON.xy), 0.3, 2.3);
      vec3 lg = vec3(0.007, 0.010, 0.018) + MOONC * 0.05 * smoothstep(0.5, -0.9, lq.x + lq.y * 0.5);
      col = mix(col, mix(lf, lg, aa(lb + fw, px)), aa(lb, px) * on);
      vec2 vq = vec2(12.0 - tri, (fract(w.y / 6.0 + 0.5) - 0.5) * 6.0);
      float vr = length(vq), von = smoothstep(1.2, 3.0, 0.5 * px) * smoothstep(3.1, 3.5, e);
      col *= 1.0 - 0.4 * (1.0 - smoothstep(0.2, 0.34, length(vq - vec2(0.1, 0.12)))) * von;
      col = mix(col, vec3(0.12, 0.128, 0.145) * flatE, aa(vr - 0.24, px) * von);
      col = mix(col, vec3(0.03, 0.033, 0.04), aa(vr - 0.11, px) * von);
    }
    if (part > 0.5 && part < 1.5 && abs(w.x) > uCut.z && w.x > -uCut.w) {                                 // plant on the building behind the hall: cooling units in a row, each with two fans
      float ax = abs(w.x) - uCut.z, ci = floor(ax / 9.0);
      vec2 q = vec2(fract(ax / 9.0) * 9.0 - 4.5, w.y - mix(uRoof.x, uRoof.y, 0.36 + 0.3 * h11(ci * 3.1 + 1.0)));
      vec2 du = abs(q) - vec2(1.6, 0.85);
      float box = max(du.x, du.y);
      vec2 dq = abs(q - vec2(0.50, 0.58) * 1.5) - vec2(1.6, 0.85);
      col *= 1.0 - 0.6 * (1.0 - smoothstep(-0.15, 0.25, max(dq.x, dq.y)));              // its shadow on the felt
      vec2 un = du.x > du.y ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y));
      vec3 uc = vec3(0.060, 0.064, 0.074) * flatE * mix(1.0, clamp(1.0 + 1.7 * dot(un, MOON.xy), 0.25, 2.4), 1.0 - smoothstep(0.03, 0.03 + 1.6 / px, -box));
      float fr = length(vec2(abs(q.x) - 0.76, q.y)) / 0.60;
      uc = mix(uc, vec3(0.010, 0.011, 0.014), aa((fr - 1.0) * 0.6, px));
      uc = mix(uc, vec3(0.13, 0.14, 0.16) * flatE, max(aa(abs(fr - 1.0) * 0.6 - 0.035, px), aa((fr - 0.22) * 0.6, px)));
      col = mix(col, uc, aa(box, px));
    }
    if (part < 0.5 && (uRoof.w > 0.5 || n.x > 0.5)) {    // along the edge where the roof was taken off: slabs to walk on, a conduit on its brackets
      float s = dot(w, vec2(-n.y, n.x));
      vec2 pf = abs(fract(vec2(s, e - 0.75) / 0.6 + 0.5) - 0.5) * 0.6;
      float slab = aa(abs(e - 1.35) - 0.6, px), joint = smoothstep(0.0, 0.016 + 1.0 / px, min(pf.x, pf.y));
      vec3 sc = vec3(0.128, 0.130, 0.136) * (0.82 + 0.36 * h21(floor(vec2(s, e - 0.75) / 0.6))) * mix(1.0, 0.5 + 0.5 * joint, smoothstep(4.0, 9.0, 0.6 * px));
      col = mix(col, sc * flatE, slab * fat);
      float v = (e - 2.55) / max(0.085, 0.8 / px);
      vec3 pn = normalize(vec3(n * -v, sqrt(max(1.0 - v * v, 0.0)) + 0.06));
      vec3 pc = vec3(0.27, 0.285, 0.31) * (MOONC * (max(dot(pn, MOON), 0.0) * 1.3 + 0.5 * pow(max(dot(pn, normalize(MOON + vec3(0.0, 0.0, 1.0))), 0.0), 26.0)) + AMB);
      col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.16, abs(e - 2.55 + 0.11) - 0.085)) * fat;       // its shadow
      col = mix(col, pc, step(abs(v), 1.0) * fat);
      col = mix(col, vec3(0.085, 0.09, 0.10) * flatE, aa(max(abs(fract(s / 2.4) - 0.5) * 2.4 - 0.07, abs(e - 2.55) - 0.2), px) * fat);
    }
    // the coping along every edge: a strip of zinc, bright on the arris that faces the moon
    float cw = max(0.34, 1.6 / px), arris = max(0.05, 1.0 / px);
    float ml = dot(n, MOON.xy);
    vec3 cop = vec3(0.150, 0.158, 0.176) * flatE * (1.0 + 1.5 * max(ml, 0.0) * step(e, arris) + 1.5 * max(-ml, 0.0) * step(cw - arris, e));
    col = mix(col, cop, 1.0 - smoothstep(cw - 0.5 / px, cw + 0.5 / px, e));
  }
  o = vec4(col * a, a + (1.0 - a) * sh);
}
`;

/* ---------- closing: the whole route on a dark region, with the places of the film where they are ---------- */
export const REGION_FS = HEAD + `
uniform vec4 uView;                // centre x, y (m), device px per metre, time
uniform vec2 uRes;
uniform sampler2D uNoise;
uniform vec4 uReg;                 // head y of the route (m), pulse phase, _, _
uniform float uLine;
out vec4 o;
` + COMMON + `
float sq(float x){ return x * x; }
float hgt(vec2 p){ return nz(uNoise, p * 0.0000011).r * 0.58 + nz(uNoise, p * 0.0000031 + 0.31).g * 0.30 + nz(uNoise, p * 0.0000083 + 0.6).b * 0.12; }
float routeX(float y){ return 150.0 * sin(y / 3900.0 + 0.5) + 55.0 * sin(y / 1500.0 + 2.0); }      // as in the film: straight, with gentle bends
float nearY(float x){ return 14000.0 + 1300.0 * (nz(uNoise, vec2(x * 0.0000021, 0.21)).r - 0.5) + 300.0 * (nz(uNoise, vec2(x * 0.000009, 0.6)).g - 0.5); }
float farY(float x){ return 15500.0 + 900.0 * (nz(uNoise, vec2(x * 0.0000017, 0.77)).r - 0.5); }
void main(){
  float px = uView.z, t = uView.w;
  vec2 p = uView.xy + (gl_FragCoord.xy - 0.5 * uRes) * vec2(1.0, -1.0) / px;
  float hh = hgt(p), hl = hgt(p + vec2(-520.0, -600.0));
  float ds = max(nearY(p.x) - p.y, p.y - farY(p.x));           // negative in the water
  float land = 1.0 - aa(ds, px);
  vec3 col = vec3(0.012, 0.017, 0.028) * (0.7 + 0.9 * hh) + MOONC * 0.05 * clamp((hh - hl) * 7.0, -0.2, 0.7);
  float sp = 0.035;
  float f = abs(fract(hh / sp + 0.5) - 0.5) * sp / max(fwidth(hh), 1e-6);
  col += vec3(0.010, 0.016, 0.028) * (1.0 - smoothstep(0.7, 1.5, f));
  vec3 sea = vec3(0.0026, 0.0046, 0.0092);
  float fc = abs(fract(-ds / 380.0 + 0.5) - 0.5) * 380.0 * px;
  sea += vec3(0.010, 0.017, 0.030) * (1.0 - smoothstep(0.7, 1.5, fc)) * step(ds, -150.0);
  col = mix(sea, col, land);
  col = mix(col, vec3(0.16, 0.18, 0.21), aa(abs(ds) - 1.2 / px, px) * 0.45);
  float rx = routeX(p.y);
  // the hall and its yard: one cool point of light on the line
  vec2 qy = p - vec2(routeX(5010.0), 5010.0);
  col += COOL * (0.16 * exp(-dot(qy, qy) / 14000.0) + 1.6 * exp(-dot(qy, qy) * px * px / 9.0));
  // lights: the town where it began, the star of avenues on the near shore, the quarter across the water, a few villages
  float xs = routeX(14000.0), cy = nearY(xs) - 640.0, fy = farY(xs) + 420.0;
  vec2 qc = p - vec2(xs, cy), qt = p - vec2(routeX(0.0) - 40.0, -90.0);
  float rc = length(qc), ac = atan(qc.y, qc.x);
  float star = max(1.0 - smoothstep(16.0, 44.0, abs(fract(ac / 6.2832 * 12.0 + 0.5) - 0.5) * 0.5236 * rc), 1.0 - smoothstep(0.0, 0.16, abs(fract(rc / 172.0 + 0.5) - 0.5)));
  float dens = 0.85 * exp(-dot(qt, qt) / 2.2e5)
             + (0.30 + 0.85 * star) * (1.0 - smoothstep(520.0, 680.0, rc)) + 0.5 * exp(-(sq(qc.x) * 0.2 + sq(qc.y)) / 9.0e5)
             + 0.95 * exp(-(sq(p.x - xs) * 0.35 + sq(p.y - fy) * 2.4) / 5.0e5)
             + 0.5 * exp(-(sq(p.x + 5200.0) + sq(p.y - 3100.0)) / 1.6e5) + 0.5 * exp(-(sq(p.x - 6100.0) + sq(p.y - 9300.0)) / 2.2e5) + 0.4 * exp(-(sq(p.x + 7800.0) + sq(p.y - 11200.0)) / 1.2e5)
             + 0.005 * smoothstep(0.55, 0.8, nz(uNoise, p * 0.000006 + 0.4).b);
  vec2 cc = p / 64.0, ci = floor(cc), cf = (fract(cc) - 0.5 - (vec2(h21(ci + 1.7), h21(ci + 5.3)) - 0.5) * 0.7) * 64.0 * px;
  float hr = h21(ci);
  float lightp = step(1.0 - dens * 0.6, hr) * land * exp(-dot(cf, cf) / 1.6);
  col += mix(WARM, COOL, step(farY(p.x), p.y) * 0.6) * lightp * (0.6 + 1.8 * fract(hr * 13.0)) * (0.9 + 0.1 * sin(t * 1.3 + hr * 90.0));
  // the route
  float dl = abs(p.x - rx) * px, on = clamp((uReg.x - p.y) * px / 1.5 + 0.5, 0.0, 1.0) * clamp(p.y * px / 1.5 + 0.5, 0.0, 1.0);
  on *= 1.0 - smoothstep(-1100.0, 0.0, p.y - uReg.x) * smoothstep(15700.0, 16700.0, uReg.x);      // it leaves for the dark at the foot of the last screen
  float ph = abs(fract((p.y + uReg.y) / 2600.0) - 0.5) * 2600.0;
  vec4 lc = lineCol(dl, uLine, 0.0, 1.0, 0.0);
  col = col * (1.0 - lc.a * on) + lc.rgb * on;
  col += COOL * 2.2 * exp(-ph * ph * px * px / 25.0) * exp(-dl * dl / (uLine * uLine * 3.0 + 1.0)) * on;
  vec2 q = p - vec2(routeX(0.0), 0.0);
  col += vec3(1.0, 0.74, 0.44) * 3.4 * exp(-dot(q, q) * px * px / 16.0);       // where it began
  o = vec4(col, 1.0);
}
`;

/* ---------- glow: box down-sampling with a soft threshold, tent up-sampling ---------- */
export const DOWN_FS = HEAD + `
in vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uT;                   // source texel x, y ; threshold (0 = none)
out vec4 o;
vec3 s(vec2 uv){
  vec3 c = texture(uTex, uv).rgb;
  if (uT.z > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uT.z, 0.0) / max(l, 1e-4); c = min(c, vec3(14.0)); }
  return c;
}
void main(){ o = vec4((s(vUv + uT.xy * vec2(-1.0, -1.0)) + s(vUv + uT.xy * vec2(1.0, -1.0)) + s(vUv + uT.xy * vec2(-1.0, 1.0)) + s(vUv + uT.xy)) * 0.25, 1.0); }
`;
export const UP_FS = HEAD + `
in vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uT;                   // source texel x, y ; weight
out vec4 o;
void main(){
  vec2 d = uT.xy;
  vec3 c = texture(uTex, vUv + vec2(-d.x, -d.y)).rgb + texture(uTex, vUv + vec2(d.x, -d.y)).rgb + texture(uTex, vUv + vec2(-d.x, d.y)).rgb + texture(uTex, vUv + d).rgb;
  c += 2.0 * (texture(uTex, vUv + vec2(-d.x, 0.0)).rgb + texture(uTex, vUv + vec2(d.x, 0.0)).rgb + texture(uTex, vUv + vec2(0.0, -d.y)).rgb + texture(uTex, vUv + vec2(0.0, d.y)).rgb);
  c += 4.0 * texture(uTex, vUv).rgb;
  o = vec4(c / 16.0 * uT.z, 1.0);
}
`;

/* ---------- once, at load: the cloud. A tileable atlas of noise, then one tileable deck of moonlit cloud seen from straight
   above, baked from it: a relief of rounded heads, lit from the side of the moon, with the shadows the heads throw on each
   other. The film only ever slides a window over this deck (FINAL), so the cloud costs two texture reads per pixel. ---------- */
export const NOISE_FS = HEAD + `
precision highp int;
uniform float uSize;
out vec4 o;
uint hsh(uint x){ x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
vec2 rnd(ivec2 c, int per, uint seed){                 // two random numbers for a cell of a lattice that repeats every "per" cells
  c = ((c % per) + per) % per;
  uint a = hsh(uint(c.x) * 0x9e3779b1U + hsh(uint(c.y) + seed)), b = hsh(a ^ 0x68bc21ebU);
  return vec2(float(a >> 8), float(b >> 8)) / 16777216.0;
}
// rounded heads of unequal size on scattered points, joined by soft valleys (a smooth minimum of the distances: no crease)
float heads(vec2 p, int per, uint seed){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  float acc = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 g = ivec2(x, y);
    vec2 r = vec2(g) + 0.06 + 0.88 * rnd(i + g, per, seed) - f;
    acc += exp(-8.0 * length(r) / (0.70 + 0.60 * rnd(i + g, per, seed + 7U).x));
  }
  float d = -log(acc) / 8.0, x = 1.0 - d * d * 1.85;
  return 0.5 * (x + sqrt(x * x + 0.012));
}
float grad(vec2 p, int per, uint seed){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(rnd(i, per, seed) * 2.0 - 1.0, f), b = dot(rnd(i + ivec2(1, 0), per, seed) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(rnd(i + ivec2(0, 1), per, seed) * 2.0 - 1.0, f - vec2(0.0, 1.0)), d = dot(rnd(i + ivec2(1, 1), per, seed) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float smooth4(vec2 uv, int per, uint seed){
  float s = 0.0, a = 0.5; int q = per;
  for (int k = 0; k < 4; k++) { s += a * grad(uv * float(q), q, seed + uint(k) * 17U); a *= 0.5; q *= 2; }
  return clamp(0.5 + s * 1.05, 0.0, 1.0);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  o = vec4(heads(uv * 10.0, 10, 11U), heads(uv * 23.0, 23, 47U), smooth4(uv, 5, 101U), smooth4(uv, 7, 211U));
}
`;
export const SKY_FS = HEAD + `
uniform sampler2D uN;              // the atlas: r, g rounded heads of two sizes ; b, a smooth noise
uniform float uSize;
out vec4 o;
const float TAU = 6.2831853;
const vec2 LD = vec2(-0.655, -0.756);                  // towards the moon in the picture (y down), as MOON
const float TANE = 0.44, RELIEF = 0.50, UNIT = 0.1;    // how high the moon stands ; height of h = 1 ; one head, in tiles
float ease(float a, float b, float x){ x = clamp((x - a) / (b - a), 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }     // no crease where a form meets the flat
// the largest forms are warped sines whose waves fit the tile, so that it repeats without a seam
float sn(float a, float b){ return sin(a + 1.7 * sin(b + 0.9)) * sin(b + 1.5 * sin(a + 2.1)); }
vec2 hLow(vec2 u){                                     // x: height of the large forms ; y: how open the surface is (0 in a crevice)
  vec2 w = texture(uN, u + vec2(0.11, 0.53)).ba - 0.5, v = u + w * 0.05;
  float big = ease(-0.6, 0.6, 0.62 * sn(TAU * (v.x + v.y) + 1.3, TAU * (v.y - v.x) + 4.1) + 0.38 * sn(TAU * (2.0 * v.x + v.y) + 7.7, TAU * (2.0 * v.y - v.x) + 2.9));
  float tw = ease(-0.05, 0.72, 0.60 * sn(TAU * (v.x - 2.0 * v.y) + 5.2, TAU * (2.0 * v.x + v.y) + 0.7) + 0.40 * sn(TAU * (3.0 * v.x + v.y) + 2.4, TAU * (3.0 * v.y - v.x) + 8.3));
  float mid = texture(uN, u + w * 0.03).r;
  return vec2(0.16 + big * 0.32 + tw * 0.50 + mid * (0.15 + 0.17 * big + 0.24 * tw), mix(1.0, smoothstep(0.0, 0.60, mid), 0.30 + 0.35 * tw));
}
vec2 hDet(vec2 u, float base){                         // smaller heads on the large ones: more of them where the cloud stands high
  vec4 w4 = texture(uN, mat2(1.0, 1.0, -1.0, 1.0) * u + vec2(0.4, 0.8));
  vec2 w = w4.ba - 0.5;
  float reg = smoothstep(-0.25, 0.35, sn(TAU * (u.x + 2.0 * u.y) + 3.3, TAU * (u.y - 2.0 * u.x) + 6.1));
  float d1 = texture(uN, mat2(2.0, 1.0, -1.0, 2.0) * (u + w * 0.012) + vec2(0.7, 0.3)).r;
  float d2 = texture(uN, mat2(1.0, -1.0, 1.0, 1.0) * (u + w * 0.007) + vec2(0.3, 0.9)).g;
  float d3 = texture(uN, mat2(3.0, 1.0, -1.0, 3.0) * (u + w * 0.003) + vec2(0.1, 0.5)).g;
  float amp = (0.45 + 0.70 * min(base, 1.9)) * (0.62 + 0.38 * reg);
  return vec2((d1 * 0.20 + d2 * 0.06 + d3 * 0.016 + (w4.b - 0.5) * 0.07) * amp,
              mix(1.0, smoothstep(0.0, 0.75, d1), 0.30 * amp) * mix(1.0, smoothstep(0.0, 0.8, d2), 0.06 * amp));
}
float H(vec2 u){ float b = hLow(u).x; return b + hDet(u, b).x; }
void main(){
  vec2 u = gl_FragCoord.xy / uSize;
  float e = 2.2 / uSize;
  vec2 lw = hLow(u), dt = hDet(u, lw.x);
  float b0 = lw.x, h = b0 + dt.x, open = lw.y * dt.y;
  vec3 n = normalize(vec3(-vec2(H(u + vec2(e, 0.0)) - h, H(u + vec2(0.0, e)) - h) / (e / UNIT) * RELIEF, 1.0));
  float lit = smoothstep(-0.28, mix(0.82, 1.12, smoothstep(0.95, 1.5, b0)), dot(n, vec3(LD * 0.9285, 0.3714)));
  float sh = 1.0;                                      // the shadow of the heads that stand between this point and the moon
  sh = min(sh, 1.0 - clamp(((hLow(u + LD * 0.22 * UNIT).x - b0) * RELIEF - 0.22 * TANE) * 3.0, 0.0, 1.0));
  sh = min(sh, 1.0 - clamp(((hLow(u + LD * 0.55 * UNIT).x - b0) * RELIEF - 0.55 * TANE) * 2.4, 0.0, 1.0));
  sh = min(sh, 1.0 - clamp(((hLow(u + LD * 1.10 * UNIT).x - b0) * RELIEF - 1.10 * TANE) * 2.0, 0.0, 1.0));
  sh = min(sh, 1.0 - clamp(((hLow(u + LD * 2.00 * UNIT).x - b0) * RELIEF - 2.00 * TANE) * 1.6, 0.0, 1.0));
  float wisp = texture(uN, mat2(2.0, -1.0, 1.0, 2.0) * u + vec2(0.9, 0.2)).a * 0.6 + texture(uN, mat2(3.0, 2.0, -2.0, 3.0) * u + vec2(0.2, 0.6)).r * 0.4;
  // height, light (crevices are dark, tops are bright: cloud scatters), how open, fine wisps for its edges
  o = vec4(clamp((h - 0.16) / 1.25, 0.0, 1.0), lit * mix(0.20, 1.0, sh) * (0.35 + 0.65 * open), smoothstep(0.16, 1.05, h) * open, wisp);
}
`;

/* ---------- final: glow, the cloud that crosses the frame at a change of place, the shade under the text, chart ticks, tone-mapping ---------- */
export const FINAL_FS = HEAD + `
in vec2 vUv;
uniform sampler2D uScene, uBloom, uSky;
uniform vec2 uRes;
uniform vec4 uCloud;               // the cloud: where its middle is (screens below the middle of the frame), time, on / off, exposure
uniform vec4 uCk;                  // half the depth of its solid part (screens), the width of its broken edge, how soft its forms are, how bright
uniform mat2 uCm;                  // frame -> the baked deck: size and stretch of the forms
uniform vec2 uCo;                  // which part of the deck
uniform vec4 uPlate;               // a soft shade under the text: strength, from, to (fractions of the screen), 0 = from the left / 1 = from the top
uniform vec4 uTick;                // world y at the centre of the screen, device px per metre, tick spacing (m), opacity
uniform vec4 uFx;                  // glow, haze, tick length (device px), darker band at the bottom
uniform float uFoot;               // where the dark band of the last screen starts
out vec4 o;
` + COMMON + `
void main(){
  vec3 bl = texture(uBloom, vUv).rgb;
  vec3 c = texture(uScene, vUv).rgb + bl * uFx.x;
  float yf = 1.0 - vUv.y;
  c += vec3(0.010, 0.016, 0.028) * uFx.y;
  // cloud crosses the frame at a change of place: it comes up from the bottom edge, heads first, closes for a moment, and leaves by the top
  float yc = yf - 0.5 - uCloud.x;
  if (uCloud.z > 0.5 && abs(yc) < uCk.x + uCk.y + 0.2) {
    vec2 q = vec2((vUv.x - 0.5) * uRes.x / uRes.y, yc), dr = vec2(uCloud.y * 0.0006, 0.0);
    vec4 T = texture(uSky, uCm * q + uCo + dr);
    float low = texture(uSky, (uCm * q + uCo) * 0.21 + 0.37).r - 0.5;                     // its front is never a straight line
    float th = mix(1.04, -0.5, 1.0 - smoothstep(uCk.x, uCk.x + uCk.y, abs(yc) + low * 0.6 * uCk.y));
    float a = smoothstep(th, th + uCk.z, T.r + (T.a - 0.5) * 0.22);                        // at its edge only thin heads stand; further in they close up
    vec2 so = vec2(0.030, 0.035);                                                          // its shadow goes before it over the ground
    float ths = mix(1.04, -0.5, 1.0 - smoothstep(uCk.x, uCk.x + uCk.y, abs(yc - so.y) + low * 0.6 * uCk.y));
    c *= 1.0 - 0.6 * smoothstep(ths, ths + uCk.z + 0.12, texture(uSky, uCm * (q - so) + uCo + dr).r);
    float light = mix(T.g, 0.36, clamp((uCk.z - 0.3) * 1.6, 0.0, 0.7));                    // a veil is flatter than a bank
    vec3 cc = mix(vec3(0.012, 0.017, 0.030) * (0.5 + 0.8 * T.b), vec3(0.50, 0.57, 0.72) * (0.60 + 0.40 * T.b), light) * uCk.w;
    float red = max(bl.r - 1.6 * max(bl.g, bl.b), 0.0);                                    // the line is the thread: its light comes up through the cloud all the way
    cc += vec3(1.0, 0.17, 0.05) * 0.5 * (1.0 - exp(-red * 0.9)) * (0.4 + 0.6 * (1.0 - T.r));
    c = mix(c, cc, a);
  }
  float pl = uPlate.w < 0.5 ? 1.0 - smoothstep(uPlate.y, uPlate.z, vUv.x) : 1.0 - smoothstep(uPlate.y, uPlate.z, yf);
  c *= 1.0 - uPlate.x * pl;
  c = 1.0 - exp(-c * uCloud.w);
  c = pow(c, vec3(1.0 / 2.2));
  vec2 v = vUv - 0.5;
  c *= 1.0 - 0.34 * smoothstep(0.35, 0.95, length(v * vec2(1.25, 1.0)) * 1.25);
  // chart manners: fine ticks along both edges, moving with the ground
  float wy = uTick.x + (yf - 0.5) * uRes.y / uTick.y;
  float fy = abs(fract(wy / uTick.z + 0.5) - 0.5) * uTick.z * uTick.y;
  float major = step(mod(floor(wy / uTick.z + 0.5), 5.0), 0.5);
  float ex = min(gl_FragCoord.x, uRes.x - gl_FragCoord.x);
  float tk = (1.0 - smoothstep(0.75, 1.5, fy)) * step(ex, uFx.z * (1.0 + major)) * uTick.w;
  c = mix(c, vec3(0.78, 0.83, 0.92), tk * 0.55);
  c *= 1.0 - uFx.w * smoothstep(uFoot, uFoot + 0.2, yf);       // the legal lines at the very end sit on a darker band
  o = vec4(c + (h21(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
`;
