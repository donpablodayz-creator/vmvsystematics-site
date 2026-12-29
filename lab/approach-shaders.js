/* APPROACH — GLSL sources (WebGL2). Four passes per frame, see approach.js:
   CLOUD (half resolution) -> LIGHT sprites (full resolution, high range) -> COMP (to the screen) -> LINE (vector work). */

export const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aP;
void main(){ gl_Position = vec4(aP, 0., 1.); }`;

/* ---- one-time: tileable noise atlas. r, g = "pillow" cells (two sizes), b, a = smooth fbm (two seeds) ---- */
export const NOISE_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform float uSize;
uint h32(uint x){ x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
vec2 r2(ivec2 c, int per, uint seed){
  c = ((c % per) + per) % per;
  uint a = h32(uint(c.x) * 0x9e3779b1U + h32(uint(c.y) + seed));
  uint b = h32(a ^ 0x68bc21ebU);
  return vec2(float(a >> 8), float(b >> 8)) / 16777216.0;
}
// soft cells: domes on jittered points of unequal size, joined by rounded valleys (a smooth minimum of the distances,
// so there is no hard crease and the borders are curved)
float cells(vec2 p, int per, uint seed){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  float acc = 0.0;
  for(int y = -2; y <= 2; y++) for(int x = -2; x <= 2; x++){
    ivec2 g = ivec2(x, y);
    vec2 h = r2(i + g, per, seed), k = r2(i + g, per, seed + 7U);
    vec2 r = vec2(g) + 0.06 + 0.88 * h - f;
    acc += exp(-8.0 * length(r) / (0.70 + 0.60 * k.x));
  }
  float d = -log(acc) / 8.0;
  float x = 1.0 - d * d * 1.85;
  return 0.5 * (x + sqrt(x * x + 0.012));          // no kink where the dome meets the floor
}
float grad(vec2 p, int per, uint seed){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(r2(i, per, seed) * 2.0 - 1.0, f);
  float b = dot(r2(i + ivec2(1, 0), per, seed) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(r2(i + ivec2(0, 1), per, seed) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(r2(i + ivec2(1, 1), per, seed) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 uv, int per, uint seed){
  float s = 0.0, a = 0.5; int q = per;
  for(int k = 0; k < 4; k++){ s += a * grad(uv * float(q), q, seed + uint(k) * 17U); a *= 0.5; q *= 2; }
  return clamp(0.5 + s * 1.05, 0.0, 1.0);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  o = vec4(cells(uv * 10.0, 10, 11U), cells(uv * 23.0, 23, 47U), fbm(uv, 5, 101U), fbm(uv, 7, 211U));
}`;

/* ---- the cloud. Three states: 0 the moonlit deck seen from straight above (with the weather that rises through it),
        1 the inside of the cloud and the veil it thins to over the lights, 2 the same deck torn open over the ground.
        Premultiplied output. ---- */
export const CLOUD_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform sampler2D uN, uAc, uShA;
uniform vec2 uRes, uAnchor, uOff;
uniform float uSpan, uFog, uMode, uAcH, uVeil, uFlow;
uniform vec3 uLane;               // the rift over the runway: width factor, from y, to y (screen heights from the aircraft)
uniform vec4 uSh;                 // our shadow on the deck: offset (screen heights), softness (0..3), density
uniform vec4 uG;                  // the ground below: metres per screen height, metres past the threshold, glow, spread of the glow
uniform vec4 uTw[6];              // storm towers: centre (deck units), radius, height
uniform float uTwG[6];            // the light inside each of them
uniform int uTwN;
uniform vec3 uFront;              // the front: where its wall stands (deck y), how far it has built (0..1); z: size of the heads (phones see smaller ones)
uniform vec4 uDest;               // the lights of the destination under the deck: centre (screen heights from the aircraft), radius, strength
uniform vec4 uOth[4];             // the other flights: position (screen heights from ours), size ratio, heading
uniform vec4 uOsh[4];             // their shadows: offset (screen heights), softness, density
uniform int uOthN;
const vec2 LD = vec2(-0.7593, -0.6508);          // towards the moon, on screen (y down)
const vec2 AW = vec2(-0.5547, 0.8321);           // the wind that draws the anvils out
const float TANE = 0.40;                         // tangent of the moon's elevation
const float RELIEF = 0.60;                       // height of h = 1, in cloud units
const mat2 R1 = mat2(0.7648, -0.6442, 0.6442, 0.7648);
const mat2 R2 = mat2(0.8776, 0.4794, -0.4794, 0.8776);

// the largest forms come from warped sines, not from the texture: at this size a texture shows its texels in the light
float sn(vec2 p){ return sin(p.x + 1.7 * sin(p.y * 0.63 + 0.9)) * sin(p.y * 0.87 + 1.5 * sin(p.x * 0.71 + 2.1)); }
// the line of the front across the track (the same function places the ends of the tracks in approach.js)
float meander(float x, float k){ return 0.30 * sin(x * 0.55 + 1.3 + k) + 0.18 * sin(x * 1.27 + 4.0 + 1.7 * k); }

// the deck without the towers. x: height of the large forms, y: how open the surface is (0 in a crevice).
// w (slow warp) and mid (mid-size cells) are handed on to the towers
vec2 hBase(vec2 p, out vec2 w, out float mid){
  w = texture(uN, p * 0.031 + vec2(0.11, 0.53)).ba - 0.5;
  vec2 q = p + w * 1.4;
  vec2 r = R1 * (p + w * 2.2);
  float big = smoothstep(-0.50, 0.50, 0.62 * sn(r * 0.66 + vec2(1.3, 4.1)) + 0.38 * sn(R2 * r * 1.45 + vec2(7.7, 2.9)));
  // further along the flight the deck is more worked up: the towering fields spread, no flat stretch under the aircraft
  float far = smoothstep(2.8, 5.2, p.y);
  float brk = smoothstep(2.4, 4.4, p.y);
  float tw = smoothstep(0.05 - 0.22 * far, 0.62, 0.60 * sn(r * 0.50 + vec2(5.2, 0.7)) + 0.40 * sn(R1 * r * 1.20 + vec2(2.4, 8.3)));
  mid = texture(uN, q * 0.1).r;
  float h = 0.16 + big * 0.32 + tw * 0.50 + mid * (0.15 + 0.05 * far + 0.17 * big + 0.24 * tw)
          + far * (0.20 * sn(R2 * r * 0.93 + vec2(3.7, 1.2)) + 0.13 * sn(r * 1.71 + vec2(8.2, 5.5)));      // long swells, so that light and shade never run out
  float open = mix(1., smoothstep(0.0, 0.60, mid), (0.30 + 0.35 * tw) * (1. - 0.5 * smoothstep(2.4, 1.6, uSpan)) * (1. - 0.7 * brk));
  return vec2(h, open);
}
// the weather that stands on the deck: storm towers (heaps of rounded heads, a thin veil drawn out by the wind) and
// the front (a wall of the same heads, with broken lines of them behind). x: height added, y: how much of it is weather
vec2 hWx(vec2 p, vec2 w, float mid){
  vec2 pt = (p + w * 0.30) * uFront.z;
  float b1 = sqrt(texture(uN, pt * 0.26 + vec2(0.31, 0.77)).r);        // sqrt: the domes become hemispheres, with deep creases between
  float b2 = sqrt(texture(uN, R1 * pt * 0.31 + vec2(0.13, 0.49)).g);
  float b3 = texture(uN, R2 * pt * 0.83 + vec2(0.71, 0.05)).g;
  float bil = 0.12 + 0.64 * b1 + 0.15 * b2 * (0.3 + 0.7 * b1) + 0.07 * b3 * b1 * smoothstep(3.6, 2.4, uSpan);      // heads, heads on them, and a fine grain on the tops
  float hh = 0., m = 0.;
  for(int i = 0; i < 6; i++){
    if(i >= uTwN) break;
    vec4 T = uTw[i];
    vec2 d = (p - T.xy) / T.z;
    d.x *= 1. + 0.3 * sin(float(i) * 2.1);                             // no two alike
    float r = length(d);
    if(T.w > 0. && r < 2.4){
      float rr = r / (0.55 + 0.55 * b1 + 0.10 * b2);                   // the outline is made of heads, not a circle
      float body = sqrt(clamp(1. - rr * rr, 0., 1.)) * bil;
      vec2 da = vec2(dot(d, AW), dot(d, vec2(-AW.y, AW.x)));
      float ra = length((da - vec2(0.55, 0.)) / vec2(1.35, 0.85)) + 0.4 * w.y;
      float an = 0.20 * pow(1. - smoothstep(0.20, 1.0, ra), 1.5) * (0.85 + 0.3 * mid);
      hh += T.w * max(body, an);
      m = max(m, smoothstep(0.0, 0.12, body) * smoothstep(0.0, 0.3, T.w));
    }
  }
  if(uFront.y > 0.){
    float t0 = p.y - uFront.x - 0.3 * w.x;
    float t1 = t0 - meander(p.x, 0.);
    float t2 = t0 - 0.62 - meander(p.x * 1.3, 2.1);
    float t3 = t0 - 1.30 - meander(p.x * 0.8, 4.4);
    float lb = 0.25 * (b1 - 0.6);                                      // the heads bulge out of the wall
    float f = smoothstep(-0.12, 0.10, t1 + lb) * (1. - smoothstep(0.25, 1.05, t1));
    f = max(f, 0.80 * smoothstep(-0.12, 0.10, t2 + lb) * (1. - smoothstep(0.25, 0.95, t2)) * smoothstep(-0.12, 0.10, w.y + 0.08));
    f = max(f, 0.66 * smoothstep(-0.12, 0.10, t3 + lb) * (1. - smoothstep(0.25, 0.90, t3)) * smoothstep(-0.10, 0.12, 0.05 - w.y));
    hh += uFront.y * 1.30 * f * bil;
    m = max(m, smoothstep(0.02, 0.25, f) * uFront.y);
  }
  return vec2(hh, m);
}
// x: height, y: openness, z: weather
vec3 hLow(vec2 p){
  vec2 w; float mid;
  vec3 b = vec3(hBase(p, w, mid), 0.);
  if(uTwN > 0 || uFront.y > 0.){ vec2 wx = hWx(p, w, mid); b.x += wx.x; b.z = wx.y; }
  return b;
}
float hSh(vec2 p){ vec2 w; float mid; return hBase(p, w, mid).x; }      // what casts the deck's own shadows (the towers cast theirs apart)

vec2 hDet(vec2 p, float base, float wm){
  float brk = smoothstep(2.4, 4.4, p.y);                 // past the opening frame the cells are broken up: no pattern to recognise
  vec4 w4 = texture(uN, p * 0.13 + vec2(0.4, 0.8));
  vec2 w = w4.ba - 0.5;
  vec2 fl = (textureLod(uN, R1 * p * 0.043 + vec2(0.62, 0.18), 4.5).ba - 0.5) * 1.0 * brk;      // a slow flow: cells stretch, shrink and run into each other
  float reg = smoothstep(-0.25, 0.35, sn(R2 * p * 0.43 + vec2(3.3, 6.1)));     // calm sheets and worked-up fields
  float d1 = texture(uN, R2 * (p + w * 0.45 + fl) * 0.23 + vec2(0.7, 0.3)).r;
  float d2 = texture(uN, R1 * (p + w * 0.25 + fl * 0.55) * 0.26 + vec2(0.3, 0.9)).g;
  float d3 = texture(uN, R2 * (p + w * 0.12) * 0.61 + vec2(0.1, 0.5)).g;
  float sb = texture(uN, (R2 * (p + fl * 0.4)) * vec2(0.35, 0.27) + vec2(0.83, 0.41)).a - 0.5;   // soft billows and wisps, no cells
  float near = smoothstep(2.4, 1.6, uSpan);                                    // closer: softer billows, finer heads on them
  float high = smoothstep(3.3, 4.8, uSpan);                                    // from high up
  if(high > 0.) d1 = mix(d1, texture(uN, R2 * (p + w * 0.45 + fl) * 0.125 + vec2(0.2, 0.6)).r, 0.75 * high);      // the cells keep their size on screen
  float amp = (0.30 + 0.80 * min(base, 1.05)) * (mix(0.50, 0.26, near) + mix(0.50, 0.74, near) * reg) * (1. - 0.85 * wm);      // the towers carry their own heads      // heads in some fields, smooth sheets between
  float ring = 1. - 0.85 * brk;                                                // no dark ring round each cell
  float open = mix(1., smoothstep(0.0, 0.75, d1), 0.30 * amp * (1. - 0.5 * near) * ring) * mix(1., smoothstep(0.0, 0.8, d2), 0.06 * amp * (1. - near) * ring);
  float cell = d1 * (0.165 - 0.045 * near) * (1. - 0.50 * brk) + d2 * 0.028 * (1. - 0.55 * brk * near) + d3 * (0.006 + 0.008 * near) * (1. - 0.5 * brk);
  return vec2((cell + sb * 0.30 * brk + (w4.b - 0.5) * (0.07 + 0.07 * near) + (w4.a - 0.5) * 0.05 * near) * amp
              + (w4.b - 0.5) * 0.05 * near, open);
}
float H(vec2 p){ vec3 b = hLow(p); return b.x + hDet(p, b.x, b.z).x; }

// a soft silhouette of the aircraft: k = 0 sharp, 3 softest
float sil(vec2 uv, float k){
  vec3 b = textureLod(uShA, uv, 0.).rgb;
  float a0 = textureLod(uAc, (uv - 0.5) * 2. + 0.5, 2.).a;
  return k < 1. ? mix(a0, b.r, k) : k < 2. ? mix(b.r, b.g, k - 1.) : mix(b.g, b.b, min(k - 2., 1.));
}

// what the lights below do to the cloud above them (g in metres, runway frame; s >= 1 spreads each lamp).
// Two clean hues: a warm white that spreads wide, and the red-orange of the side rows, which stays where they are
vec3 glow(vec2 g, float s){
  float ax = abs(g.x), k = 1. / (s * s), amp = 1. / s;
  float sr = 1. + 0.40 * (s - 1.), kr = 1. / (sr * sr), ar = 1. / sr;
  vec3 W = vec3(1.0, 0.91, 0.76), R = vec3(1.0, 0.27, 0.085);
  float along = smoothstep(-760., -690., g.y) * (1. - smoothstep(-20., 10., g.y));
  float ry = mod(g.y + 15., 30.) - 15.;
  vec3 c = W * along * amp * (0.12 * exp(-g.x * g.x * k / 700.) + 0.46 * exp(-(ry * ry + g.x * g.x) * k / 70.) + 0.20 * (s - 1.) * exp(-g.x * g.x / 9000.));
  // crossbars
  c += W * amp * 0.34 * (exp(-(g.y + 150.) * (g.y + 150.) * k / 60.) * (1. - smoothstep(24., 24. + 9. * s, ax)) * smoothstep(8., 14., ax)
                       + exp(-(g.y + 300.) * (g.y + 300.) * k / 60.) * (1. - smoothstep(34., 34. + 9. * s, ax))
                       + exp(-(g.y + 450.) * (g.y + 450.) * k / 60.) * (1. - smoothstep(44., 44. + 9. * s, ax))
                       + exp(-(g.y + 600.) * (g.y + 600.) * k / 60.) * (1. - smoothstep(54., 54. + 9. * s, ax)));
  // threshold and wing bars
  c += W * amp * exp(-(g.y + 1.5) * (g.y + 1.5) * k / 90.) * (0.40 * (1. - smoothstep(22., 22. + 9. * s, ax)) + 0.22 * (1. - smoothstep(33., 33. + 9. * s, ax)));
  // runway edges, centre line, touchdown zone
  float rw = smoothstep(-10., 30., g.y);
  float ey = mod(g.y - 15., 60.) - 30.;
  c += W * rw * amp * (0.30 * exp(-(ey * ey + (ax - 23.4) * (ax - 23.4)) * k / 50.) + 0.07 * exp(-(ax - 23.4) * (ax - 23.4) * k / 80.) + 0.12 * exp(-g.x * g.x * k / 240.));
  // the side rows take the place of the white where they stand, they are not added to it
  float red = smoothstep(-300., -270., g.y) * (1. - smoothstep(-25., -5., g.y));
  float rv = red * ar * (0.16 * exp(-(ax - 10.2) * (ax - 10.2) * kr / 60.) + 0.40 * exp(-(ry * ry + (ax - 10.2) * (ax - 10.2)) * kr / 40.));
  c = c * (1. - clamp(rv * 1.6, 0., 0.85)) + R * rv;
  // path lights
  vec2 p1 = g - vec2(42.5, 96.), p2 = g - vec2(60.5, 96.);
  c += amp * W * 0.26 * (exp(-dot(p1, p1) * kr / 90.) + exp(-dot(p2, p2) * kr / 90.));
  return c;
}

// the inside of the cloud: slow masses, and filaments that stream past as the aircraft sinks.
// The samples are jittered, so that the magnified texture never shows its grid in the gradients
float hsh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 mist(vec2 sp){
  vec2 j = (vec2(hsh(gl_FragCoord.xy), hsh(gl_FragCoord.yx + 17.3)) - 0.5) * 0.0016;
  vec2 a = sp * vec2(0.21, 0.15) + vec2(0.2, uFlow * 0.045) + j;
  vec2 b = sp * vec2(0.55, 0.36) + vec2(0.7, 0.4 + uFlow * 0.11) + j;
  float fil = texture(uN, vec2(sp.x * 0.85 + 0.2, sp.y * 0.15 + uFlow * 0.21) + j).a;
  return vec3(texture(uN, a).b, texture(uN, b).a, mix(texture(uN, b * 2.3 + vec2(0.3, uFlow * 0.07)).b, fil, 0.45));
}
float mistM(vec3 f){ return f.x * 0.44 + f.y * 0.28 + f.z * 0.28; }

// its colour: denser and paler masses, a little more light on the moon's side
vec3 fogc(float m, vec2 sp){
  return mix(vec3(0.205, 0.235, 0.285), vec3(0.56, 0.60, 0.66), smoothstep(0.30, 0.74, m)) * (1. + 0.16 * dot(sp, LD));
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 sp = (px - uAnchor) / uRes.y;
  vec3 col = vec3(0.); float al = 0., hgt = 0.6;
  vec3 gl = uG.z > 0. ? glow(sp * uG.x + vec2(0., uG.y), uG.w) * uG.z : vec3(0.);

  if(uMode > 0.5 && uMode < 1.5){
    // in the cloud, then under it: an even, cool grey veil that thins smoothly, lit from below by every lamp
    vec3 f = mist(sp);
    float m = mistM(f);
    vec3 fc = fogc(m, sp);
    float n = smoothstep(0.26, 0.74, m);
    float a = mix(uVeil * (0.84 + 0.16 * n), 1., smoothstep(0.80, 1., uVeil));
    vec3 vc = mix(vec3(0.27, 0.30, 0.355) * (0.90 + 0.20 * n), fc, smoothstep(0.55, 1., uVeil));
    o = vec4(vc * a + gl * (0.08 + 0.92 * a), a);
    return;
  }

  if(uFog < 1.){
    vec2 p = sp * uSpan + uOff;
    float e = max(uSpan / uRes.y * 2.0, 0.011);          // wider than a texel of the noise: no facets when the deck is close
    vec2 w; float mid;
    vec2 lw = hBase(p, w, mid);
    float wm = 0.;
    if(uTwN > 0 || uFront.y > 0.){ vec2 wx = hWx(p, w, mid); lw.x += wx.x; wm = wx.y; }
    float b0 = lw.x;
    vec2 dt = hDet(p, b0, wm);
    float h = b0 + dt.x, open = mix(lw.y * dt.y, 1., wm);
    hgt = h;
    float hx = H(p + vec2(e, 0.)), hy = H(p + vec2(0., e));
    vec2 gr = vec2(hx - h, hy - h) / e * RELIEF;
    vec3 n = normalize(vec3(-gr, 1.));
    float dn = dot(n, vec3(LD * 0.9285, 0.3714));
    float high = smoothstep(3.3, 4.8, uSpan);
    float lit = smoothstep(-0.28 - 0.16 * high, mix(0.82, 1.12, smoothstep(0.95, 1.5, b0)), dn);      // the towers keep their modelling in full moonlight
    lit = mix(lit, smoothstep(-0.55, 0.72, dn), wm);          // towering cloud is bright all over: a softer terminator
    float sh = 1.0;
    sh = min(sh, 1. - clamp(((hSh(p + LD * 0.22) - b0) * RELIEF - 0.22 * TANE) * 5., 0., 1.));
    sh = min(sh, 1. - clamp(((hSh(p + LD * 0.55) - b0) * RELIEF - 0.55 * TANE) * 4., 0., 1.));
    sh = min(sh, 1. - clamp(((hSh(p + LD * 1.10) - b0) * RELIEF - 1.10 * TANE) * 3.2, 0., 1.));
    sh = min(sh, 1. - clamp(((hSh(p + LD * 2.00) - b0) * RELIEF - 2.00 * TANE) * 2.6, 0., 1.));
    // each tower casts one long, soft shadow across the deck, and carries a faint light inside
    float tgl = 0.;
    for(int i = 0; i < 6; i++){
      if(i >= uTwN) break;
      vec4 T = uTw[i];
      if(T.w > 0.02){
        vec2 d = p - T.xy;
        float dl = -dot(d, LD), dc = abs(d.x * LD.y - d.y * LD.x), L = T.w * 1.55 + T.z, u = clamp(dl / L, 0., 1.);
        float s1 = smoothstep(0.10 * T.z, 0.85 * T.z, dl) * (1. - smoothstep(0.50 * L, L, dl))
                 * (1. - smoothstep(T.z * (0.70 - 0.45 * u), T.z * (1.00 + 0.30 * u), dc));
        sh = min(sh, 1. - 0.86 * s1 * smoothstep(0.02, 0.4, T.w) * (1. - smoothstep(0.9, 1.6, b0)));
        tgl += uTwG[i] * exp(-dot(d, d) / (T.z * T.z) * 2.4);
      }
    }
    if(uFront.y > 0.){                                         // behind its crest the front lies in its own shadow
      float t1 = p.y - uFront.x - 0.3 * w.x - meander(p.x, 0.);
      sh = min(sh, 1. - 0.7 * uFront.y * smoothstep(0.30, 0.65, t1) * (1. - smoothstep(1.0, 1.9, t1)) * (1. - wm));
    }
    // the aircraft's own shadow, the size of the aircraft, draped over the relief; and those of the other flights
    float drape = 1. - 0.30 * (min(h, 1.3) - 0.7);
    float ash = sil((sp - uSh.xy * drape) / uAcH + 0.5, uSh.z) * uSh.w;
    for(int i = 0; i < 4; i++){
      if(i >= uOthN) break;
      vec4 O = uOth[i], S = uOsh[i];
      vec2 d = sp - O.xy - S.xy * drape;
      float c = cos(O.w), s = sin(O.w);
      ash = max(ash, sil(vec2(d.x * c - d.y * s, d.x * s + d.y * c) / (uAcH * O.z) + 0.5, S.z) * S.w);
    }
    ash = min(ash, 0.84);
    float occ = smoothstep(0.16, 1.05, h) * open;          // crevices are dark, tops are bright: cloud scatters
    float light = lit * mix(0.20, 1.0, sh) * (1. - ash) * (0.35 + 0.65 * open);
    light = mix(light, 0.14 + 0.86 * light, wm);
    vec3 dark = vec3(0.105, 0.130, 0.175) * (0.40 + 0.60 * occ) * (1. - 0.35 * ash);
    vec3 c = mix(dark, vec3(1.02, 1.06, 1.12) * (0.62 + 0.38 * occ), light);
    c += vec3(0.62, 0.72, 0.95) * tgl * (0.30 + 0.70 * (1. - light));
    // above the deck the gaps show a lower, dimmer layer
    float a = smoothstep(0.17, 0.34, h);
    float lo = texture(uN, (p * 0.83 + vec2(3.1, 1.7) - uOff * 0.14) * 0.1).r;
    vec3 under = mix(vec3(0.030, 0.038, 0.054), vec3(0.20, 0.235, 0.29), smoothstep(0.15, 0.9, lo));
    col = mix(under, c, a); al = 1.;
    if(uDest.w > 0.){
      // where the route ends, the lights of the destination glow up through the deck, most where it is thin
      vec2 dd = (sp - uDest.xy) / uDest.z;
      col += vec3(1.0, 0.90, 0.74) * uDest.w * exp(-dot(dd, dd)) * (0.12 + 0.88 * (1. - smoothstep(0.20, 0.95, h))) * (0.75 + 0.5 * lo);
    }
    if(uMode > 1.5){
      // at the end the same deck is torn open over the runway: the rift narrows, widens and wanders, shreds drift across it
      vec4 lane = texture(uN, p * 0.047 + vec2(0.9, 0.3));
      vec4 ln2 = textureLod(uN, p * 0.017 + vec2(0.23, 0.67), 3.);
      float lx = sp.x / uLane.x;
      float cx = 0.09 * sin(p.y * 1.9 + 0.5) + 0.05 * sin(p.y * 4.3 + 1.2) + (lane.b - 0.5) * 0.26 + (ln2.a - 0.5) * 0.20;
      float dl = abs(lx + cx) - (0.15 + 0.08 * sin(p.y * 1.3 + 2.0) + 0.04 * sin(p.y * 3.1 + 0.4)) - 0.20 * (lane.a - 0.5);
      float open2 = max(1. - smoothstep(-0.04, 0.15, dl), 1. - smoothstep(0.035, 0.11, abs(lx)));
      open2 *= smoothstep(-0.42, -0.34, lx);               // never under the closing lines
      open2 *= smoothstep(uLane.y, uLane.y + 0.10, sp.y + 0.05 * (lane.a - 0.5)) * (1. - smoothstep(uLane.z - 0.10, uLane.z, sp.y + 0.05 * (lane.b - 0.5)));
      float edge = open2 - 0.70 * (h - 0.55);                // its edges are the heads of the cloud
      al = 1. - smoothstep(0.36, 0.56, edge);
      // its far wall catches the moon, its near wall is in shade
      float rim = exp(-(edge - 0.16) * (edge - 0.16) / 0.05) * smoothstep(0.02, 0.10, open2);
      col *= 1. + rim * mix(-0.26, 0.30, smoothstep(-0.03, 0.03, lx + cx));
      float wisp = smoothstep(0.58, 0.80, texture(uN, vec2(p.x * 0.09, p.y * 0.41) + vec2(0.41, 0.13)).b);
      al = max(al, 0.42 * wisp * smoothstep(0.05, 0.14, abs(lx)));
      col += gl * (0.22 + 0.78 * (1. - al));
    }
  }
  if(uFog > 0.){
    vec3 f = mist(sp);
    vec3 fc = fogc(mistM(f), sp);
    // going in, the tops close round the aircraft first and the last shreds of the deck go by
    float fl = uMode > 1.5 ? uFog : clamp(uFog * 1.9 - 0.9 * (1. - smoothstep(0.25, 1.15, hgt)), 0., 1.);
    col = mix(col, fc, fl); al = mix(al, 1., fl);
    col += gl * uFog * 0.8;                                // the lamps glow through it all the way up
  }
  o = vec4(col * al, al);
}`;

/* ---- hard points of light: instanced sprites, additive, into a high-range buffer ---- */
export const LIGHT_VS = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aL;       // x, y (m, runway frame), size, phase
layout(location=2) in vec2 aK;       // colour (0 white, 1 red-orange), flasher order (0 = steady)
uniform sampler2D uCloud;
uniform vec2 uRes, uAnchor;
uniform float uGpx, uGY, uT, uCloudOn, uGain;
out vec2 vQ; out vec3 vC; out vec2 vI;
void main(){
  vec2 px = uAnchor + (aL.xy - vec2(0., uGY)) * uGpx;
  float a = uCloudOn > 0. ? textureLod(uCloud, vec2(px.x / uRes.x, 1. - px.y / uRes.y), 0.).a : 0.;
  float vis = (1. - a) * (1. - a);
  float tw = 0.90 + 0.10 * sin(uT * (2.1 + fract(aL.w * 7.31) * 2.3) + aL.w * 40.);
  float fl = 1.0;
  if(aK.y > 0.5){ float ph = fract(uT * 0.8 - aK.y * 0.05); fl = 0.35 + 2.6 * exp(-(ph - 0.5) * (ph - 0.5) * 160.); }
  float rc = (2.9 + 0.070 * uGpx) * aL.z * (uRes.y / 1440.) + 0.5;
  float rh = rc * 10.0;
  vQ = aQ * 10.0;
  vC = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.27, 0.085), aK.x);
  vI = vec2(mix(4.0, 1.9, aK.x) * vis, mix(0.70, 0.62, aK.x) * vis) * tw * fl * uGain;
  gl_Position = vec4((px + aQ * rh) / uRes * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

export const LIGHT_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec3 vC; in vec2 vI;
out vec4 o;
void main(){
  float r2 = dot(vQ, vQ);
  float core = exp(-r2 * 1.1);
  float halo = 1. / (1. + r2 * 0.32); halo *= halo;
  float edge = 1. - smoothstep(40., 100., r2);
  o = vec4(vC * (core * vI.x + halo * vI.y) * edge, 1.);
}`;

/* ---- the picture: ground, cloud, the release strip, lights, aircraft, shades for the type, tone ---- */
export const COMP_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform sampler2D uCloud, uLights, uAc, uN, uNum, uShA, uStrip, uInk;
uniform vec2 uRes, uAnchor;
uniform float uAcPx, uAcM, uGpx, uGY, uGround, uCloudOn, uLightsOn, uTapes, uAcFog, uAcGain, uStripOn, uAcLow, uCsh, uGain, uSharp;
uniform vec2 uTop;        // shade under the header: soft, and a firmer band while lamps and paint pass under it
uniform vec4 uHdr;        // the header's ink: right end of the logo (px), left end of the links (px), bottom of its band (px), on
uniform vec2 uPlateB;     // where the calm zone ends under the block of type: y (px), feather (px)
uniform vec2 uDim;        // exposure, extra shade at the bottom
uniform vec4 uPlate;      // strength, edge (px), feather (px), mode (0 = left column, 1 = top band)
uniform vec4 uBeacon;     // beacon now, beacon glow in cloud, strobe now, steady lights
uniform vec4 uLand;       // landing light: centre ahead of the aircraft (m), radius (m), intensity
uniform vec4 uGsh;        // the aircraft's shadow on the ground: offset (m), strength, softness
uniform vec3 uFogCol;
uniform vec4 uSh;         // its shadow on the deck: offset (px), softness, density
uniform vec4 uStripR;     // the release strip: centre (px), half size (px)
uniform vec4 uStripK;     // sine and cosine of its tilt, how much is written, how far the stamp has come
uniform vec4 uOth[4];     // the other flights: centre (px), px per metre, heading
uniform vec4 uOthK[4];    // gain, beacon, strobe, texture level
uniform int uOthN;

float gHdr;               // 1 under the logo and under the links of the header: paint and lamps stop short of them
float aa(float d, float w){ return 1. - smoothstep(-w, w, d); }
float hash1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float box(vec2 q, vec2 h){ vec2 d = abs(q) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sil(vec2 uv, float k){
  vec3 b = textureLod(uShA, uv, 0.).rgb;
  float a0 = textureLod(uAc, (uv - 0.5) * 2. + 0.5, 2.).a;
  return k < 1. ? mix(a0, b.r, k) : k < 2. ? mix(b.r, b.g, k - 1.) : mix(b.g, b.b, min(k - 2., 1.));
}

float paint(vec2 g, float w){
  float ax = abs(g.x), m = 0.;
  // threshold stripes
  float su = abs(mod(ax - 1.8, 3.6) - 0.9) - 0.9;
  m = max(m, aa(max(max(su, abs(g.y - 21.) - 15.), max(ax - 21.6, 1.8 - ax)), w));
  // centre line
  m = max(m, aa(max(max(abs(mod(g.y - 93., 50.) - 15.) - 15., ax - 0.45), 93. - g.y), w));
  // aiming blocks
  m = max(m, aa(max(abs(ax - 12.75) - 3.75, abs(g.y - 172.5) - 22.5), w));
  // side stripes
  m = max(m, aa(max(abs(ax - 21.9) - 0.45, -g.y), w));
  // designator, painted for the arriving aircraft
  vec2 duv = clamp(vec2((8. - g.x) / 16., (62.5 - g.y) / 19.), 0., 1.);
  m = max(m, smoothstep(0.30, 0.70, textureLod(uNum, duv, max(0., log2(43. * w))).r));
  // chevrons on the paved end before the threshold
  float cv = abs(mod(g.y + ax * 0.8 + 3., 14.) - 7.) - 0.45;
  m = max(m, aa(max(max(cv, ax - 21.), max(-g.y - 56., g.y + 5.)), w));
  return m;
}

// two taxiways join the runway from the side of the type, and a parallel one links them. x: pavement, y: its paint
vec2 taxi(vec2 g, float w){
  float dc = min(abs(g.y - 18.), abs(g.y - 260.));
  float conn = aa(max(dc - 11.5, max(g.x + 22.5, -g.x - 99.5)), w);
  float par = aa(max(abs(g.x + 88.) - 11.5, 6.5 - g.y), w);          // it starts at the first taxiway
  // rounded where a taxiway meets the runway shoulder and the parallel taxiway
  vec2 f1 = vec2(-30. - g.x, dc - 11.5), f2 = vec2(g.x + 76.5, dc - 11.5);
  float fr = 7.5;
  conn = max(conn, aa(fr - length(vec2(fr) - f1), w) * step(0., f1.x) * step(0., f1.y) * step(f1.x, fr) * step(f1.y, fr));
  conn = max(conn, aa(fr - length(vec2(fr) - f2), w) * step(0., f2.x) * step(0., f2.y) * step(f2.x, fr) * step(f2.y, fr) * step(18., g.y));
  float cl = aa(max(dc - 0.11, max(g.x + 22.5, -g.x - 88.)), w);
  cl = max(cl, aa(max(abs(g.x + 88.) - 0.11, 18. - g.y), w));
  float ed = aa(max(abs(dc - 10.6) - 0.11, max(g.x + 30.6, -g.x - 76.6)), w);
  ed = max(ed, aa(max(abs(abs(g.x + 88.) - 10.6) - 0.11, max(7.4 - g.y, 10.7 - dc)), w));
  // holding position: two solid lines, then two broken ones, across the taxiway
  float hx = g.x + 40.5;
  float hold = max(aa(abs(hx + 1.35) - 0.15, w), aa(abs(hx + 0.45) - 0.15, w));
  hold = max(hold, max(aa(abs(hx - 0.45) - 0.15, w), aa(abs(hx - 1.35) - 0.15, w)) * step(0.5, fract(g.y / 1.8)));
  hold *= aa(dc - 10.4, w);
  return vec2(max(conn, par), max(max(cl, ed), hold));
}

// farmland under the approach: a patchwork of fields with their rows, hedges between them
float fields(vec2 g, float w, vec4 nA){
  vec2 q = mat2(0.9925, -0.1219, 0.1219, 0.9925) * g + vec2(37., 11.);
  vec2 cs = vec2(250., 150.);
  float row = floor(q.y / cs.y);
  q.x += 97. * mod(row, 2.) + 53. * hash1(vec2(row, 3.));
  vec2 id = vec2(floor(q.x / cs.x), row);
  vec2 f = (fract(q / cs) - 0.5) * cs;
  float h1 = hash1(id), h2 = hash1(id + 7.3);
  float tone = 0.13 + 0.17 * h1;                                              // each parcel has its own crop
  float u = h2 < 0.5 ? f.x : f.y;
  tone *= 1. + 0.03 * sin(u * 2.0944 + 2.5 * nA.b) * smoothstep(5., 12., 3.0 / w);       // its rows, from close only
  vec2 e = 0.5 * cs - abs(f);
  float hd = min(e.x, e.y) + 2.2 * (nA.b - 0.5) + 1.2 * (nA.r - 0.5);
  tone = mix(tone, 0.085, aa(hd - 1.5, w + 1.2) * 0.80);                      // hedges: soft, uneven
  return tone * (0.86 + 0.28 * nA.a) * 1.45;                                  // open country takes the moon
}

vec3 ground(vec2 g, float w, float moon){
  float ax = abs(g.x);
  vec4 nA = texture(uN, g * 0.0127 + vec2(0.21, 0.63));       // 8 m cells, 3.4 m cells, slow mottling
  vec4 nB = texture(uN, g * 0.083 + vec2(0.55, 0.17));        // 1.2 m cells, 0.5 m cells, blotches
  vec4 nC = texture(uN, g * 0.173);                           // aggregate, two scales so that it never repeats
  vec4 nD = texture(uN, mat2(0.8, -0.6, 0.6, 0.8) * g * 0.097 + vec2(0.37, 0.71));
  float streak = texture(uN, vec2(g.x * 0.093, g.y * 0.0047) + vec2(0.5, 0.1)).a;   // long marks along the runway
  float fine = texture(uN, vec2(g.x * 0.57, g.y * 0.019) + vec2(0.13, 0.4)).b;      // thin tyre marks
  float paved = aa(ax - 30. - 0.5 * (nB.b - 0.5), w) * smoothstep(-61., -59., g.y);
  float rw = aa(ax - 22.5, w) * smoothstep(-0.6, 0.6, g.y);
  vec2 tx = taxi(g, w);
  float asph = 0.150 + 0.060 * (nA.b - 0.5) + 0.050 * (nB.b - 0.5) + 0.050 * (nC.g - 0.5) + 0.045 * (nD.g - 0.5) + 0.050 * (streak - 0.5);
  // inside the fence the grass is mown in bands; outside it, fields and a perimeter road
  float fd = max(max(g.x - 112., -g.x - 125.), -g.y - 82.);        // the fence: the airfield is one more parcel of the country
  float inside = aa(fd, 5. + w);
  float mow = smoothstep(-0.25, 0.25, sin(g.x * 0.29 + 1.3 * sin(g.x * 0.071)));
  float pass2 = sin(g.x * 2.2 + 1.5 * nA.b) * smoothstep(26., 60., 2.85 / w);                       // the mower's passes, seen from close
  float gfar = max(smoothstep(40., 100., ax), smoothstep(-35., -75., g.y));      // dark beside the runway, like the fields further out
  float grass = (mix(0.165, 0.27, gfar) + 0.070 * (nA.a - 0.5) + 0.050 * (nB.b - 0.5) + 0.030 * (nB.r - 0.5) + 0.036 * (nC.b - 0.5) + 0.030 * (nD.a - 0.5))
              * (0.74 + 0.26 * mow) * (1. + 0.045 * pass2);
  float land = mix(fields(g, w, nA), grass, inside);
  land *= 1. - 0.30 * aa(abs(fd) - 0.35, w + 0.2);          // the fence
  float rd = g.y + 196. + 14. * sin(g.x * 0.0105 + 0.6);
  land = mix(land, 0.40 + 0.04 * (nC.g - 0.5), aa(abs(rd) - 3.4, w + 0.3));       // the perimeter road: paler than the crops under the moon
  land = mix(land, 0.55, aa(abs(abs(rd) - 3.0) - 0.09, w) * 0.5);
  float alb = mix(land, asph * 0.84, tx.x);
  alb = mix(alb, mix(asph * 0.66, asph, rw), paved);
  alb *= 1. - 0.30 * rw * aa(abs(fract(g.x / 7.5 + 0.5) - 0.5) * 7.5 - 0.04, w);       // paving lanes
  // paint: matte, chipped in places, greyed by rubber where the wheels land
  float pm = paint(g, w * 0.75);
  float m = max(pm * max(rw, paved), tx.y * tx.x * (1. - paved)) * (1. - gHdr);      // the header's ink is never half on paint
  // the paint is chipped along its edges, nowhere else
  float rim = 0.;
  if(pm > 0.02) rim = pm - min(min(paint(g + vec2(0.14, 0.14), w * 0.75), paint(g - vec2(0.14, 0.14), w * 0.75)),
                               min(paint(g + vec2(0.14, -0.14), w * 0.75), paint(g - vec2(0.14, -0.14), w * 0.75)));
  float zone = smoothstep(50., 95., g.y) * (1. - smoothstep(200., 300., g.y));
  float track = exp(-(ax - 3.3) * (ax - 3.3) / 4.5) + 0.60 * exp(-(ax - 9.5) * (ax - 9.5) / 26.);
  // chips: uneven runs along the edges, most of them where the wheels pass
  float cn = nB.b * 0.50 + nD.a * 0.34 + nA.a * 0.30 + 0.16 * (streak - 0.5);
  float chip = clamp(rim, 0., 1.) * smoothstep(0.52 - 0.16 * min(track, 1.), 0.66, cn) * max(rw, paved);
  // a few cracks across the paint and the asphalt
  float cph = g.y * 0.085 + 1.7 * nA.b + 0.35 * nB.a;
  float crack = (1. - smoothstep(0.004, 0.004 + 0.13 * w, abs(fract(cph) - 0.5))) * step(0.56, hash1(vec2(floor(cph), floor(g.x / 9. + 3. * nA.a))));
  alb = mix(alb, 0.88 * (1. - 0.10 * (nB.b - 0.5) - 0.035 * (streak - 0.5) - 0.11 * (nD.b - 0.5) - 0.07 * (nA.a - 0.5)), m * (0.97 - 0.60 * chip));
  alb *= 1. - 0.40 * crack * max(rw, paved);
  float rub = zone * track * (0.22 + 0.78 * smoothstep(0.34, 0.70, fine)) * (0.55 + 0.6 * streak);
  alb *= 1. - 0.60 * min(rub, 1.) * rw;
  // light: the moon, pools under the lamps, the landing light
  vec3 lt = vec3(0.62, 0.69, 0.82) * (0.34 + 0.62 * moon);
  vec3 warm = vec3(1.0, 0.92, 0.80), red = vec3(1.0, 0.27, 0.09);
  float ey = mod(g.y - 15., 60.) - 30.;
  lt += warm * 1.1 * exp(-(ey * ey + (ax - 23.4) * (ax - 23.4)) / 22.) * step(-10., g.y);
  lt += warm * 0.9 * exp(-(g.y + 1.5) * (g.y + 1.5) / 12.) * (1. - smoothstep(24., 34., ax));
  float ry = mod(g.y + 15., 30.) - 15.;
  float appr = smoothstep(-745., -725., g.y) * (1. - smoothstep(-25., -10., g.y));
  lt += warm * 2.6 * appr * exp(-(ry * ry + g.x * g.x * 0.5) / 30.);
  float rr = smoothstep(-300., -285., g.y) * (1. - smoothstep(-25., -10., g.y));
  lt += red * 2.2 * rr * exp(-(ry * ry + (ax - 10.2) * (ax - 10.2)) / 20.);
  float dc = min(abs(g.y - 18.), abs(g.y - 260.));
  lt += red * 1.5 * exp(-(g.x + 42.6) * (g.x + 42.6) / 7.) * (1. - smoothstep(9., 11.5, dc));       // stop bars
  vec2 ld = (g - vec2(0., uGY + uLand.x)) / vec2(uLand.y * 0.86, uLand.y);
  lt += vec3(1.0, 0.95, 0.86) * uLand.z * exp(-dot(ld, ld));
  return alb * lt;
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 am = (px - uAnchor) / uAcPx;
  gHdr = uHdr.w * (1. - smoothstep(uHdr.z * 0.9, uHdr.z * 1.5, px.y))
       * max(1. - smoothstep(uHdr.x, uHdr.x + uHdr.z * 0.6, px.x), smoothstep(uHdr.y - uHdr.z * 0.6, uHdr.y, px.x));
  vec3 col = vec3(0.010, 0.013, 0.019);
  if(uGround > 0.){
    vec2 g = (px - uAnchor) / uGpx + vec2(0., uGY);
    // moonlight reaches the ground between the clouds: their shadows lie on it
    vec2 so = vec2(-0.7593 * uRes.y / uRes.x, 0.6508) * 0.075;
    float csh = uCloudOn * uCsh * 0.5 * (texture(uCloud, uv + so).a + texture(uCloud, uv + so * 1.3 + vec2(0.004, 0.003)).a);
    col = ground(g, 1. / uGpx, 1. - csh) * uGain;
    // the aircraft's shadow comes in over the ground and meets it at touchdown
    vec2 sm = (g - vec2(uGsh.x, uGY + uGsh.y)) / uAcM + 0.5;
    col *= 1. - uGsh.z * sil((sm - 0.5) * 0.5 + 0.5, uGsh.w);
  }
  vec4 ac = texture(uAc, clamp(am / uAcM + 0.5, 0., 1.));
  vec3 bc = vec3(1.0, 0.30, 0.10), wc = vec3(1.0, 0.95, 0.86);
  vec2 bq = am - vec2(0., 0.55);
  float rb = dot(bq, bq);
  if(uAcLow > 0.){                        // at the end the aircraft stands on the ground, under the cloud: only its beacon carries
    col = col * (1. - ac.a) + ac.rgb * uAcGain;
    col += bc * uBeacon.x * (2.2 * exp(-rb / 0.020) + 0.34 / (1. + rb * 3.0) + 2.4 * smoothstep(0.3, 1., uAcLow) * exp(-rb / 9.));
  }
  vec4 cl = texture(uCloud, uv) * uCloudOn;
  if(uSharp > 0.){                        // the cloud is drawn at half size: give its lit crests their edge back
    vec2 tx = 1.25 / vec2(textureSize(uCloud, 0));
    vec3 bl = 0.25 * uCloudOn * (texture(uCloud, uv + vec2(tx.x, 0.)).rgb + texture(uCloud, uv - vec2(tx.x, 0.)).rgb
                               + texture(uCloud, uv + vec2(0., tx.y)).rgb + texture(uCloud, uv - vec2(0., tx.y)).rgb);
    cl.rgb = max(cl.rgb + uSharp * (cl.rgb - bl), 0.);
  }
  col = col * (1. - cl.a) + cl.rgb;

  // the calm zone for the type (also quiets the lamps and the paper under it)
  float pl = uPlate.w < 0.5 ? (1. - smoothstep(uPlate.y - uPlate.z, uPlate.y + uPlate.z * 0.4, px.x)) * (1. - smoothstep(uPlateB.x, uPlateB.x + uPlateB.y, px.y))
                            : 1. - smoothstep(uPlate.y - uPlate.z * 0.5, uPlate.y + uPlate.z * 0.5, px.y);
  pl *= uPlate.x;

  // the release strip lies on the deck: paper, its shadow, and the aircraft's shadow across it
  if(uStripOn > 0.){
    vec2 d = px - uStripR.xy;
    vec2 q = vec2(d.x * uStripK.y + d.y * uStripK.x, -d.x * uStripK.x + d.y * uStripK.y);
    vec2 hs = uStripR.zw;
    float lift = hs.y * 0.085;
    col *= 1. - 0.52 * uStripOn * (1. - smoothstep(-lift * 0.6, lift * 1.6, box(q - vec2(0.6, 1.0) * lift, hs)));
    float m = (1. - smoothstep(-0.8, 0.8, box(q, hs))) * uStripOn;
    if(m > 0.){
      vec2 suv = q / hs * 0.5 + 0.5;
      float lod = max(0., log2(float(textureSize(uStrip, 0).y) / (2. * hs.y)));
      vec3 pap = textureLod(uStrip, suv, lod).rgb;
      vec4 ink = textureLod(uInk, suv, lod);
      float pen = ink.r * (1. - smoothstep(uStripK.z - 0.012, uStripK.z, ink.g));
      float st = uStripK.w;
      float mark = ink.b * smoothstep(0.56, 0.64, st);
      float fall = ink.a * smoothstep(0.0, 0.58, st) * (1. - smoothstep(0.66, 1.0, st));
      vec3 pc = pap * vec3(0.80, 0.85, 0.94) * 0.90;
      pc *= 1. - 0.50 * fall;
      pc = mix(pc, vec3(0.040, 0.050, 0.072), max(pen, mark * 0.88));
      pc *= 1. - min(0.5, 0.8 * uSh.w * sil((px - uAnchor - uSh.xy) / (uAcPx * 40.) + 0.5, uSh.z));
      col = mix(col, pc, m * (1. - smoothstep(0.05, 0.75, pl * uPlate.w)));      // on phones it goes out under the type
    }
  }

  if(uLightsOn > 0.) col += texture(uLights, uv).rgb * (1. - ac.a) * (1. - 0.94 * pl) * (1. - 0.92 * gHdr);

  // the other flights
  for(int i = 0; i < 4; i++){
    if(i >= uOthN) break;
    vec4 O = uOth[i], K = uOthK[i];
    vec2 d = (px - O.xy) / O.z;
    float c = cos(O.w), s = sin(O.w);
    vec2 l = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    vec4 t = textureLod(uAc, clamp(l / uAcM + 0.5, 0., 1.), K.w);
    float fo = 1. - smoothstep(0.05, 0.75, pl * uPlate.w);      // on phones they go out under the type
    t *= fo;
    col = col * (1. - t.a) + t.rgb * K.x;
    vec2 ob = l - vec2(0., 0.55);
    float orb = dot(ob, ob);
    col += fo * bc * K.y * (2.2 * exp(-orb / 0.020) + 0.34 / (1. + orb * 3.0));
    vec2 ot = vec2(abs(l.x) - 7.86, l.y + 1.95);
    float ort = dot(ot, ot);
    col += fo * wc * (0.6 * exp(-ort / 0.0035) + K.z * (3.0 * exp(-ort / 0.02) + 0.20 / (1. + ort * 2.4)));
  }

  if(uAcLow <= 0.){
    col = col * (1. - ac.a) + mix(ac.rgb * uAcGain, uFogCol * ac.a, uAcFog);
    // the aircraft's own lights. In cloud the beacon lights the cloud around it, unevenly, as cloud does
    float wisp = smoothstep(0.24, 0.62, dot(cl.rgb, vec3(0.333)));
    col += bc * (uBeacon.x * (2.2 * exp(-rb / 0.020) + 0.34 / (1. + rb * 3.0)) + uBeacon.y * (0.10 + 0.90 * wisp) * (0.26 * exp(-rb / 30.) + 0.16 * exp(-rb / 190.)));
    vec2 tq = vec2(abs(am.x) - 7.86, am.y + 1.95);
    float rt = dot(tq, tq), rr = dot(am - vec2(0., -7.72), am - vec2(0., -7.72));
    col += wc * (uBeacon.w * 1.2 * (exp(-rt / 0.0035) + exp(-rr / 0.0035))
               + uBeacon.z * (3.0 * exp(-rt / 0.02) + 0.20 / (1. + rt * 2.4) + uAcFog * (0.9 * exp(-rt / 9.) + 0.5 * exp(-rt / 70.))));      // in cloud the strobes flare
  }

  // shades: the calm zone, the header, the legal lines at the very end
  col = mix(col, min(col, vec3(0.120, 0.140, 0.172) + col * mix(0.22, 0.07, uPlate.w)), pl * 0.82);
  float ex = min(px.x, uRes.x - px.x) / uRes.y;
  col *= 1. - uTapes * 0.30 * exp(-ex * 14.);
  col *= (1. - uTop.x * exp(-px.y / uRes.y * 10.)) * (1. - uTop.y * (1. - smoothstep(0.05, 0.13, px.y / uRes.y)));
  col *= uDim.x * (1. - uDim.y * smoothstep(0.50, 0.86, px.y / uRes.y));

  // soft knee, then a little grain (also hides banding in the fog)
  col = mix(col, 0.72 + 0.28 * (1. - exp(-(col - 0.72) / 0.28)), step(0.72, col));
  uint hn = uint(px.x) * 0x9e3779b1U ^ (uint(px.y) * 0x85ebca6bU + 0x27d4eb2fU);
  hn ^= hn >> 15; hn *= 0x2c1b3c6dU; hn ^= hn >> 12; hn *= 0x297a2d39U; hn ^= hn >> 15;
  float gn = float(hn >> 8) / 16777216.0;
  col += (gn - 0.5) * (2.0 / 255. + 0.022 * col);
  o = vec4(col, 1.);
}`;

/* ---- vector work: instanced segments with round caps, in device pixels. Nothing is drawn over the aircraft, the
        strokes fade where the type sits, and they end under the band of the header ---- */
export const LINE_VS = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aS;       // x0, y0, x1, y1
layout(location=2) in vec4 aC;       // colour, premultiplied by alpha in the fragment
layout(location=3) in float aW;      // width
uniform vec2 uRes;
out vec2 vP; out vec4 vC; out vec2 vL;
void main(){
  vec2 d = aS.zw - aS.xy; float len = max(length(d), 1e-4); vec2 t = d / len, n = vec2(-t.y, t.x);
  float hw = aW * 0.5 + 1.0;
  vec2 loc = vec2(mix(-hw, len + hw, aQ.x * 0.5 + 0.5), aQ.y * hw);
  vec2 p = aS.xy + t * loc.x + n * loc.y;
  vP = loc; vC = aC; vL = vec2(len, aW * 0.5);
  gl_Position = vec4(p / uRes * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

export const LINE_FS = `#version 300 es
precision highp float;
in vec2 vP; in vec4 vC; in vec2 vL;
out vec4 o;
uniform sampler2D uAc;
uniform vec2 uRes;
uniform vec4 uAcT;        // the aircraft: centre (px), side of its texture (px), texture level
uniform vec4 uPlate;      // the calm zone, as in the picture
uniform vec2 uPlateB;
uniform vec4 uStripR;     // the release strip covers what is drawn on the deck: centre (px), half size (px; 0 when away)
uniform vec2 uStripK;     // sine and cosine of its tilt
uniform vec2 uHdr;        // the band of the header: no stroke above the first y, full strength below the second (px)
void main(){
  float dx = vP.x - clamp(vP.x, 0., vL.x);
  float d = length(vec2(dx, vP.y));
  float a = clamp(vL.y + 0.5 - d, 0., 1.) * vC.a;
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  a *= 1. - textureLod(uAc, clamp((px - uAcT.xy) / uAcT.z + 0.5, 0., 1.), uAcT.w).a;
  float pl = uPlate.w < 0.5 ? (1. - smoothstep(uPlate.y - uPlate.z, uPlate.y + uPlate.z * 0.4, px.x)) * (1. - smoothstep(uPlateB.x, uPlateB.x + uPlateB.y, px.y))
                            : 1. - smoothstep(uPlate.y - uPlate.z * 0.5, uPlate.y + uPlate.z * 0.5, px.y);
  a *= 1. - 0.92 * pl * uPlate.x;
  a *= smoothstep(uHdr.x, uHdr.y, px.y);
  vec2 sd = px - uStripR.xy;
  vec2 sq = abs(vec2(sd.x * uStripK.y + sd.y * uStripK.x, -sd.x * uStripK.x + sd.y * uStripK.y)) - uStripR.zw;
  a *= smoothstep(-1., 1., max(sq.x, sq.y));
  o = vec4(vC.rgb * a, a);
}`;
