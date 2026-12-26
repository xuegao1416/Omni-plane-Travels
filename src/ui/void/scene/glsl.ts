/**
 * GLSL snippets for what the night sanctum sees through its great window (sky,
 * planet, fleet). Everything is computed; there are no image assets.
 */

/**
 * 3D simplex noise, after Ian McEwan / Ashima Arts and Stefan Gustavson
 * (MIT licence, github.com/stegu/webgl-noise). Returns roughly -1..1.
 */
export const SIMPLEX_3D = /* glsl */ `
vec3 sx_mod289(vec3 x) { return x - floor(x * (1. / 289.)) * 289.; }
vec4 sx_mod289(vec4 x) { return x - floor(x * (1. / 289.)) * 289.; }
vec4 sx_permute(vec4 x) { return sx_mod289(((x * 34.) + 10.) * x); }
vec4 sx_invSqrt(vec4 r) { return 1.79284291400159 - .85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1. / 6., 1. / 3.);
  const vec4 D = vec4(0., .5, 1., 2.);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1. - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = sx_mod289(i);
  vec4 p = sx_permute(sx_permute(sx_permute(
      i.z + vec4(0., i1.z, i2.z, 1.))
    + i.y + vec4(0., i1.y, i2.y, 1.))
    + i.x + vec4(0., i1.x, i2.x, 1.));
  float n_ = .142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49. * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7. * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1. - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2. + 1.;
  vec4 s1 = floor(b1) * 2. + 1.;
  vec4 sh = -step(h, vec4(0.));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = sx_invSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.);
  m = m * m;
  return 105. * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
// Fractal sums in 0..1-ish range (0.5 = mean). The octave weights .5, .25, ... sum to
// 1 - 2^-octaves, so the sum is normalised by that instead of by a weight summed in the loop:
// on the path where the loop breaks at once that weight is a constant 0, and the D3D
// compiler (Chrome / Edge on Windows) folds v / w into a "division by zero" warning.
float fbm3(vec3 p, int octaves) {
  float v = 0., a = .5;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    v += a * snoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= .5;
  }
  return v / max(1. - exp2(-float(octaves)), .5) * .5 + .5;
}
// Ridged multifractal: thin bright filaments (warp lightning, city sprawl).
float ridged3(vec3 p, int octaves) {
  float v = 0., a = .5, prev = 1.;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    float n = 1. - abs(snoise(p));
    n *= n;
    v += n * a * prev;
    prev = n;
    p = p * 2.1 + vec3(3.3, 1.9, 7.7);
    a *= .5;
  }
  return v / max(1. - exp2(-float(octaves)), .5);
}
`;

/**
 * NaN becomes 0 and everything is clamped to [0, 32768] (so +Inf stays bright). A single
 * NaN pixel would otherwise spread through every bloom level and come out as a large black
 * block. NaN is found from its bits, which no compiler folds away, and the boolean mix() is
 * a per-channel select, so the NaN never enters any arithmetic.
 */
export const FINITE = /* glsl */ `
vec3 finite(vec3 c) {
  bvec3 nan = greaterThan(floatBitsToUint(c) & uvec3(0x7fffffffu), uvec3(0x7f800000u));
  return clamp(mix(c, vec3(0.), nan), 0., 32768.);
}
`;

/** Cheap hashes. */
export const HASH = /* glsl */ `
float vh12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vh13(vec3 p3) { p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
`;
