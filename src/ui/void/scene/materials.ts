import {
AdditiveBlending,
Color,
DoubleSide,
Matrix4,
MeshStandardMaterial,
ShaderMaterial,
Vector2,
Vector3,
Vector4,
type Texture,
type WebGLProgramParametersWithUniforms,
} from 'three';
import { NOISE_2D } from '../../dawn/scene/glsl';
import { MAX_MEDALLIONS,type FloorUniforms } from '../../dawn/scene/materials';

/**
 * Surfaces of the sanctum: standard PBR shading with the detail written as
 * code. Screen derivatives are only taken at the top level of main() (see the
 * note in FLOOR_MAIN): the D3D compiler behind Chrome on Windows warns about
 * them in branches and loops, where they are undefined.
 */

const VARYINGS = /* glsl */ `
varying vec3 vSfPos;
varying vec3 vSfNormal;
`;

const VARYINGS_MAIN = /* glsl */ `
{
  vec4 sfP = vec4(transformed, 1.0);
  vec3 sfN = objectNormal;
  #ifdef USE_INSTANCING
  sfP = instanceMatrix * sfP;
  sfN = mat3(instanceMatrix) * sfN;
  #endif
  sfP = modelMatrix * sfP;
  vSfPos = sfP.xyz;
  vSfNormal = normalize(mat3(modelMatrix) * sfN);
}
`;

function inject(material: MeshStandardMaterial, key: string, uniforms: Record<string, { value: unknown }>, fragment: (source: string) => string) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VARYINGS}\nvarying vec2 vSfUv;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSfUv = uv;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VARYINGS_MAIN}`);
    shader.fragmentShader = fragment(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/* ─── Stone ──────────────────────────────────────────────────────────────── */

/** Dark ashlar. `joints` 1 draws courses of blocks; 0 leaves carved stone whole. */
export function stoneMaterial(marble: Texture, tint: string, joints = 1, roughness = 0.84) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0, side: DoubleSide });
  const uniforms = { tMarble: { value: marble }, uTint: { value: new Color(tint) }, uJoints: { value: joints } };
  return inject(material, 'sf-stone', uniforms, source => source
    .replace('#include <common>', `#include <common>\n${VARYINGS}\nuniform sampler2D tMarble;\nuniform vec3 uTint;\nuniform float uJoints;\n${NOISE_2D}`)
    .replace('#include <map_fragment>', /* glsl */ `
      vec3 sfN = normalize(vSfNormal);
      vec3 sfW = pow(abs(sfN), vec3(4.));
      sfW /= (sfW.x + sfW.y + sfW.z + 1e-5);
      vec3 sfM = texture2D(tMarble, vSfPos.zy * .21 + .13).rgb * sfW.x + texture2D(tMarble, vSfPos.xz * .21 + .37).rgb * sfW.y + texture2D(tMarble, vSfPos.xy * .21 + .71).rgb * sfW.z;
      float sfVein = dot(sfM, vec3(.3333));
      vec2 sfAlong = vec2(-sfN.z, sfN.x);
      float sfU = dot(vSfPos.xz, sfAlong) + .001;
      float sfGrain = vnoise(vec2(sfU, vSfPos.y) * 4.7) * .6 + vnoise(vec2(sfU, vSfPos.y) * 17.) * .4;
      float sfCourse = floor(vSfPos.y / .92);
      float sfRow = abs(fract(vSfPos.y / .92 + .5) - .5) * .92;
      float sfCol = abs(fract(sfU / 2.1 + sfCourse * .5 + .5) - .5) * 2.1;
      float sfFw = length(fwidth(vSfPos)) + 1e-4;
      float sfJoint = uJoints * (1. - smoothstep(.008, .008 + sfFw * 1.6, min(sfRow, sfCol)));
      float sfBlock = hash12(vec2(floor(sfU / 2.1 + sfCourse * .5), sfCourse));
      vec3 sfAlbedo = uTint * (.55 + .9 * sfGrain) * (.25 + .95 * sfVein) * mix(1., .8 + .4 * sfBlock, uJoints);
      // Soot and candle grime gather at the foot of every wall.
      sfAlbedo *= mix(.55, 1., smoothstep(.0, 2.6, vSfPos.y));
      diffuseColor.rgb *= sfAlbedo * (1. - sfJoint * .5);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + sfJoint * .2 - (1. - sfGrain) * .12, .35, 1.);'));
}

/* ─── Hull plating ───────────────────────────────────────────────────────── */

/**
 * The outer walls of a void ship: riveted adamantium plates, two brass string
 * courses and brass portholes in some of the plates.
 */
export function platingMaterial(time: { value: number }) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.62, side: DoubleSide });
  return inject(material, 'sf-plating', { uTime: time }, source => source
    .replace('#include <common>', `#include <common>\n${VARYINGS}\nuniform float uTime;\n${NOISE_2D}`)
    .replace('#include <map_fragment>', /* glsl */ `
      vec3 sfN = normalize(vSfNormal);
      float sfU = dot(vSfPos.xz, vec2(-sfN.z, sfN.x)) + .001;
      vec2 sfCell = vec2(sfU / 1.55, vSfPos.y / 1.95);
      vec2 sfId = floor(sfCell);
      vec2 sfF = fract(sfCell);
      vec2 sfEdge = min(sfF, 1. - sfF) * vec2(1.55, 1.95);
      float sfFw = length(fwidth(vSfPos)) + 1e-4;
      float sfSeam = 1. - smoothstep(.014, .014 + sfFw * 1.5, min(sfEdge.x, sfEdge.y));
      float sfBevel = smoothstep(.07, .02, min(sfEdge.x, sfEdge.y));
      float sfRivetH = length(vec2((fract(sfU / .31) - .5) * .31, sfEdge.y - .11));
      float sfRivetV = length(vec2(sfEdge.x - .11, (fract(vSfPos.y / .31) - .5) * .31));
      float sfRivet = 1. - smoothstep(.03, .03 + sfFw, min(sfRivetH, sfRivetV));
      float sfPlate = hash12(sfId + 5.3);
      float sfWear = vnoise(vec2(sfU * 3.1, vSfPos.y * .9)) * .6 + vnoise(vec2(sfU, vSfPos.y) * 13.) * .4;
      float sfCourse = max(1. - smoothstep(.07, .07 + sfFw, abs(vSfPos.y - 5.85)), 1. - smoothstep(.05, .05 + sfFw, abs(vSfPos.y - 11.7)));
      vec3 sfSteel = vec3(.052, .06, .082) * (.7 + .6 * sfPlate) * (.6 + .8 * sfWear) * mix(.55, 1., smoothstep(0., 2.4, vSfPos.y));
      vec3 sfBrass = vec3(.36, .25, .1) * (.6 + .8 * sfWear);
      vec3 sfAlbedo = mix(sfSteel, sfSteel * .25, sfSeam);
      sfAlbedo = mix(sfAlbedo, sfSteel * 2.1, sfBevel * (1. - sfSeam) * .5);
      sfAlbedo = mix(sfAlbedo, sfBrass, max(sfRivet * .8, sfCourse));
      // A porthole in one plate of four, between the string courses.
      vec2 sfV = (sfF - vec2(.5, .48)) * vec2(1.55, 1.95);
      float sfPort = step(.76, sfPlate) * step(1.9, vSfPos.y) * step(vSfPos.y, 7.8);
      float sfR = length(sfV);
      float sfFrame = sfPort * (1. - smoothstep(.055, .055 + sfFw, abs(sfR - .37)));
      float sfGlass = sfPort * (1. - smoothstep(.315 - sfFw, .315, sfR));
      float sfTurn = atan(sfV.y, sfV.x + 1e-6) / 6.2831853;
      float sfBolt = sfPort * (1. - smoothstep(.022, .022 + sfFw, length(vec2(sfR - .48, (fract(sfTurn * 10.) - .5) * .3))));
      sfAlbedo = mix(sfAlbedo, sfBrass * 1.15, max(sfFrame, sfBolt));
      sfAlbedo *= 1. - sfGlass * .96;
      diffuseColor.rgb *= sfAlbedo;`)
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      // Deep space beyond the glass: a wash of nebula, a few stars, a sliver of glare.
      vec3 sfSpace = mix(vec3(.008, .014, .05), vec3(.07, .03, .11), smoothstep(.45, .85, vnoise(sfV * 4. + sfId * 7.3)));
      vec2 sfStarCell = floor(sfV * 26. + sfId * 31.);
      sfSpace += vec3(.8, .88, 1.) * step(.965, hash12(sfStarCell)) * (.6 + .4 * sin(uTime * 2. + hash12(sfStarCell + 3.) * 40.));
      sfSpace += vec3(.3, .42, .7) * smoothstep(.05, .0, abs(sfR - .27)) * smoothstep(.55, .95, sin(sfTurn * 6.2831853 - .9)) * .5;
      totalEmissiveRadiance += sfSpace * sfGlass;`));
}

export function brassMaterial(roughness = 0.34, color = '#b3894a') {
  return new MeshStandardMaterial({ color: new Color(color), metalness: 1, roughness, side: DoubleSide });
}

export const ironMaterial = () => new MeshStandardMaterial({ color: new Color('#24222a'), metalness: 0.85, roughness: 0.44 });
export const boneMaterial = () => new MeshStandardMaterial({ color: new Color('#b8a888'), metalness: 0, roughness: 0.62 });
export const voidMaterial = () => new MeshStandardMaterial({ color: new Color('#040304'), metalness: 0, roughness: 1 });
export const waxMaterial = () => new MeshStandardMaterial({ color: new Color('#c9b48c'), roughness: 0.55, emissive: new Color('#4c2408'), emissiveIntensity: 0.9 });
export const sealWaxMaterial = () => new MeshStandardMaterial({ color: new Color('#7a0d10'), roughness: 0.42, emissive: new Color('#1a0102') });

/** Scripture strips: cream parchment ruled with lines of unreadable devotion. */
export function parchmentMaterial() {
  const material = new MeshStandardMaterial({ color: new Color('#c6bc9e'), roughness: 0.9, side: DoubleSide, emissive: new Color('#0d0a05') });
  return inject(material, 'sf-parchment', {}, source => source
    .replace('#include <common>', `#include <common>\nvarying vec2 vSfUv;\n${NOISE_2D}`)
    .replace('#include <map_fragment>', /* glsl */ `
      float sfRow = vSfUv.y * 20.;
      float sfInk = step(abs(fract(sfRow) - .5), .2) * step(abs(vSfUv.x - .5), .34) * step(.2, hash12(vec2(floor(vSfUv.x * 12.), floor(sfRow))));
      diffuseColor.rgb *= 1. - sfInk * .75;`));
}

/**
 * The beacon's heart: psy-crystals. Light gathers toward the tips and along the
 * edges, so the facets stay readable inside the glow.
 */
export function psyCrystalMaterial() {
  const material = new MeshStandardMaterial({ color: new Color('#10163a'), roughness: 0.16, metalness: 0.35, emissive: new Color('#2a52ff'), emissiveIntensity: 1, flatShading: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSfTip;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSfTip = position.y / 1.36;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSfTip;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        float sfFacing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        totalEmissiveRadiance *= (.08 + 1.3 * vSfTip * vSfTip) * (.25 + .75 * sfFacing * sfFacing);
        totalEmissiveRadiance += vec3(.3, .7, 1.) * pow(1. - sfFacing, 3.) * (.2 + vSfTip) * .9;`);
  };
  material.customProgramCacheKey = () => 'sf-psy';
  return material;
}

/* ─── Floor ──────────────────────────────────────────────────────────────── */

/** Anti-aliased brass-inlay drawing, shared by the floor and the dais. */
const INLAY = /* glsl */ `
const float TAU = 6.2831853;
// Footprint of a pixel on the stone in metres, set once at the top of main().
float sfPx;
float sfLine(float d, float w) { return 1. - smoothstep(max(w - sfPx, 0.), w + sfPx, abs(d)); }
float sfFill(float d) { return 1. - smoothstep(-sfPx, sfPx, d); }
float sfSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.);
  return length(pa - ba * h);
}
// Outline of a star whose points alternate between radii r1 and r2.
float sfStar(vec2 p, float a, float count, float r1, float r2, float turn) {
  float sector = TAU / (count * 2.);
  float k = floor((a - turn) / sector + .5);
  float d = 1e3;
  for (int j = 0; j < 2; j++) {
    float k0 = k - 1. + float(j);
    float a0 = k0 * sector + turn, a1 = (k0 + 1.) * sector + turn;
    vec2 p0 = vec2(cos(a0), sin(a0)) * (mod(k0, 2.) < .5 ? r1 : r2);
    vec2 p1 = vec2(cos(a1), sin(a1)) * (mod(k0 + 1., 2.) < .5 ? r1 : r2);
    d = min(d, sfSeg(p, p0, p1));
  }
  return d;
}
// Blackletter-like inscription: strokes picked per cell, never real text.
float sfGlyphs(vec2 cell, float aa) {
  vec2 id = floor(cell), f = fract(cell);
  float h = hash12(id + 3.7);
  if (h > .93 || f.y < .08 || f.y > .92) return 0.;
  float w = .07;
  float d = abs(f.x - .26);
  if (h > .3) d = min(d, abs(f.x - .7) + step(f.y, .4 * step(.6, h)));
  if (fract(h * 7.) > .45) d = min(d, abs(f.y - .84) + step(.72, f.x) + step(f.x, .2));
  if (fract(h * 13.) > .5) d = min(d, abs(f.y - .48) + step(.72, f.x) + step(f.x, .2));
  if (fract(h * 29.) > .6) d = min(d, abs(f.y - .14) + step(.72, f.x) + step(f.x, .2));
  return 1. - smoothstep(w - aa, w + aa, d);
}
// Radius of that star's outline along direction a, for filling its points.
float sfStarRadius(float a, float count, float r1, float r2, float turn) {
  float sector = TAU / (count * 2.);
  float k = floor((a - turn) / sector);
  float a0 = k * sector + turn, a1 = a0 + sector;
  vec2 p0 = vec2(cos(a0), sin(a0)) * (mod(k, 2.) < .5 ? r1 : r2);
  vec2 p1 = vec2(cos(a1), sin(a1)) * (mod(k + 1., 2.) < .5 ? r1 : r2);
  vec2 e = p1 - p0, d = vec2(cos(a), sin(a));
  float cross2 = d.x * e.y - d.y * e.x;
  return (p0.x * e.y - p0.y * e.x) / (abs(cross2) < 1e-5 ? 1e-5 : cross2);
}
`;

const FLOOR_PATTERN = /* glsl */ `
uniform sampler2D tMarble;
uniform sampler2D tReflect;
uniform mat4 uReflectMatrix;
uniform float uReflectMix;
uniform float uTime;
uniform vec4 uMedallion[${MAX_MEDALLIONS}];
uniform vec3 uMedallionColor[${MAX_MEDALLIONS}];
uniform float uLeyGlow[${MAX_MEDALLIONS}];
uniform float uHall;
${NOISE_2D}
${INLAY}
`;

// Everything that needs a derivative is taken here, at the top level of main().
const FLOOR_MAIN = /* glsl */ `
  vec2 sfXZ = vSfPos.xz;
  float sfR = length(sfXZ);
  float sfA = atan(sfXZ.y, sfXZ.x + 1e-6);
  sfPx = max(length(fwidth(sfXZ)) * .7, 1e-4);
  float sfGlyphAa = sfPx * 5.;
  vec3 sfVeins = texture2D(tMarble, sfXZ * .085).rgb * .6 + texture2D(tMarble, sfXZ.yx * .031 + .5).rgb * .4;
  float sfGrain = vnoise(sfXZ * 3.3) * .6 + vnoise(sfXZ * 14.) * .4;

  float brass = 0.;
  // Kerb rings around the dais.
  brass = max(brass, sfLine(sfR - 3.86, .04));
  brass = max(brass, sfLine(sfR - 4.08, .015));
  // A cog ring (the machine cult's wheel).
  float tooth = step(.5, fract(sfA / TAU * 40.));
  brass = max(brass, sfLine(sfR - 4.34, .022));
  brass = max(brass, sfLine(sfR - (4.62 + .24 * tooth), .022));
  // The radial flanks of each tooth.
  brass = max(brass, sfLine(abs(fract(sfA / TAU * 80. + .5) - .5) / 80. * TAU * sfR, .016) * step(4.62, sfR) * step(sfR, 4.86));
  brass = max(brass, sfLine(sfR - 5.3, .03));
  brass = max(brass, sfLine(sfR - 5.62, .012));
  float studA = (fract(sfA / TAU * 48.) - .5) * TAU / 48. * 5.46;
  brass = max(brass, sfFill(length(vec2(studA, sfR - 5.46)) - .07));
  // Twelve-pointed star with a second, shorter one turned within it, and its rays.
  float star = step(5.62, sfR) * sfLine(sfStar(sfXZ, sfA, 12., 10.55, 6.3, 0.), .03);
  star = max(star, step(5.62, sfR) * sfLine(sfStar(sfXZ, sfA, 12., 8.5, 6.0, TAU / 24.), .016));
  float ray = abs(fract(sfA / TAU * 12. + .5) - .5) / 12. * TAU * sfR;
  star = max(star, sfLine(ray, .012) * step(5.62, sfR) * step(sfR, 10.55));
  // Laid thinner in gold than the rings, so the long rays don't glare like beams.
  brass = max(brass, star * .62);
  // Inscription band between two rings.
  brass = max(brass, sfLine(sfR - 10.86, .035));
  brass = max(brass, sfLine(sfR - 11.0, .01));
  brass = max(brass, sfLine(sfR - 11.72, .01));
  brass = max(brass, sfLine(sfR - 11.86, .035));
  if (sfR > 11.05 && sfR < 11.67) brass = max(brass, sfGlyphs(vec2(sfA / TAU * 176., (sfR - 11.05) / .62), sfGlyphAa));
  // Great flagstones outside the band, with a last ring at the wall.
  vec2 slab = sfXZ / 1.7;
  float slabJoint = step(11.95, sfR) * sfLine(min(abs(fract(slab.x + .5) - .5), abs(fract(slab.y + .5) - .5)) * 1.7, .012);
  float slabTone = hash12(floor(slab));
  brass = max(brass, sfLine(sfR - 15.9, .03));

  // The processional carpet: from the door to the dais, and on to the window.
  float runner = sfFill(abs(sfXZ.x) - 2.05) * (step(12.05, sfXZ.y) + step(sfXZ.y, -12.05));
  float carpetGold = max(sfLine(abs(sfXZ.x) - 1.82, .05), sfLine(abs(sfXZ.x) - 1.62, .014));
  vec2 motif = vec2(sfXZ.x, mod(sfXZ.y, 2.2) - 1.1);
  float diamond = abs(motif.x) / .52 + abs(motif.y) / .72;
  carpetGold = max(carpetGold, sfLine((diamond - 1.) * .4, .02));
  carpetGold = max(carpetGold, sfFill((diamond - .28) * .4));
  carpetGold *= runner;
  brass *= 1. - runner;

  // Medallions under the hall's lenses, joined to the dais by channels of light.
  vec3 sfGlow = vec3(0.);
  float core = 0.;
  for (int i = 0; i < ${MAX_MEDALLIONS}; i++) {
    vec4 m = uMedallion[i];
    float R = max(m.z, 1e-3);
    float on = step(.01, m.z) * uHall;
    vec2 q = sfXZ - m.xy;
    float d = length(q);
    float ma = atan(q.y, q.x + 1e-6);
    float rings = max(sfLine(d - R, .045), sfLine(d - R * .8, .018));
    rings = max(rings, sfLine(d - R * 1.14, .012));
    float spokes = sfLine(abs(fract(ma / TAU * 16.) - .5) * d * TAU / 16., .014) * step(R * .8, d) * step(d, R);
    vec2 dir = m.xy / max(length(m.xy), 1e-3);
    float ley = sfSeg(sfXZ, dir * 5.62, m.xy - dir * R * 1.14);
    float medal = max(max(rings, spokes), sfLine(abs(ley) - .09, .014));
    brass = max(brass * (1. - on * sfFill(d - R * 1.12)), medal * on);
    float inner = sfFill(d - R * .34);
    core = max(core, inner * on);
    float along = clamp(dot(sfXZ - dir * 5.62, dir) / max(length(m.xy) - R - 5.62, .1), 0., 1.);
    float phase = fract(along - uTime * .45);
    float pulse = smoothstep(0., .12, phase) * (1. - smoothstep(.12, .4, phase));
    float leyGlow = exp(-ley * 24.) * (.22 + pulse * 1.5) * uLeyGlow[i];
    float ripple = exp(-abs(d - R * (1.14 + fract(uTime * .5) * .8)) * 20.) * (1. - fract(uTime * .5));
    float glow = m.w;
    sfGlow += uMedallionColor[i] * on * (glow * (inner * 1.6 + exp(-abs(d - R) * 14.) * 1.1 + ripple * glow) + inner * .12 + leyGlow);
  }

  vec3 stone = vec3(.030, .027, .036);
  // Coloured marbles between the brass: porphyry and lapis alternate round the
  // compass, each point split down its spine so the star reads as faceted.
  float sfPoint = sfA / TAU * 12.;
  float sfSpine = step(0., fract(sfPoint + .5) - .5);
  float sfOdd = mod(floor(sfPoint + .5), 2.);
  float sfInStar = sfFill(sfR - sfStarRadius(sfA, 12., 10.55, 6.3, 0.)) * step(5.62, sfR);
  stone = mix(stone, mix(vec3(.105, .018, .024), vec3(.018, .034, .105), sfOdd) * (1. - .55 * sfSpine), sfInStar);
  float sfInner = sfFill(sfR - sfStarRadius(sfA, 12., 8.5, 6.0, TAU / 24.)) * step(5.62, sfR);
  stone = mix(stone, vec3(.014, .062, .048) * (1. - .5 * step(0., fract(sfPoint) - .5)), sfInner);
  // Tesserae fill the field out to the inscription.
  vec2 sfTg = vec2(sfA / TAU * 144., (sfR - 5.62) / .4);
  float sfChecker = mod(floor(sfTg.x + sfTg.y) + floor(sfTg.x - sfTg.y), 2.);
  float sfField = step(5.62, sfR) * step(sfR, 10.86) * (1. - max(sfInStar, sfInner));
  stone = mix(stone, mix(vec3(.022, .020, .030), vec3(.062, .048, .038), sfChecker), sfField);
  // The cog ring and the kerb are laid in red stone.
  stone = mix(stone, vec3(.075, .016, .018), step(4.34, sfR) * sfFill(sfR - (4.62 + .24 * tooth)));
  stone *= (.35 + 1.15 * dot(sfVeins, vec3(.3333))) * (.7 + .6 * sfGrain);
  stone *= mix(1., .65 + .7 * slabTone, step(11.95, sfR));
  stone *= 1. - slabJoint * .7;
  vec3 brassColor = vec3(.56, .42, .2) * (.65 + .6 * sfGrain);
  vec3 carpet = vec3(.17, .010, .018) * (.7 + .6 * vnoise(sfXZ * 26.));
  vec3 sfAlbedo = mix(stone, brassColor, brass);
  sfAlbedo = mix(sfAlbedo, carpet, runner);
  sfAlbedo = mix(sfAlbedo, brassColor, carpetGold);
  sfAlbedo = mix(sfAlbedo, vec3(.02), core * .7);
  diffuseColor.rgb = sfAlbedo;
  float sfMetal = max(brass, carpetGold);
`;

const FLOOR_LIGHT = /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += sfGlow;
  // The inlay keeps a faint light of its own so the plan reads in the dark.
  totalEmissiveRadiance += brassColor * sfMetal * (.012 + .055 * exp(-sfR * .12));
  // Candle pools on the dais steps and at the foot of the window.
  totalEmissiveRadiance += vec3(1., .45, .12) * (exp(-abs(sfR - 3.55) * 3.2) * .05 + exp(-length(vec2(max(abs(sfXZ.x) - 7., 0.), sfXZ.y + 14.9)) * 1.3) * .09) * (.6 + .8 * sfVeins.r);
  {
    vec4 rc = uReflectMatrix * vec4(vSfPos, 1.);
    vec2 jitter = (vec2(vnoise(sfXZ * 2.4), vnoise(sfXZ * 2.4 + 7.)) - .5) * .005 * (1. - sfMetal);
    vec3 refl = textureLod(tReflect, rc.xy / max(rc.w, 1e-4) + jitter, 2. + sfMetal * 1.2 + slabJoint * 2.).rgb;
    float fres = .09 + .91 * pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.);
    totalEmissiveRadiance += refl * uReflectMix * fres * (1. - runner) * (1. - sfMetal * .5) * step(sfR, 18.9) * 1.5;
  }`;

export function floorMaterial(marble: Texture) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0 });
  const uniforms: FloorUniforms = {
    tMarble: { value: marble },
    tReflect: { value: null },
    uReflectMatrix: { value: new Matrix4() },
    uReflectMix: { value: 0 },
    uTime: { value: 0 },
    uMedallion: { value: Array.from({ length: MAX_MEDALLIONS }, () => new Vector4()) },
    uMedallionColor: { value: Array.from({ length: MAX_MEDALLIONS }, () => new Vector3(1, 0.7, 0.35)) },
    uLeyGlow: { value: Array.from({ length: MAX_MEDALLIONS }, () => 0) },
    uHall: { value: 0 },
    uFirePos: { value: new Vector3() },
    uFireLight: { value: 1 },
    uResolution: { value: new Vector2(1, 1) },
  };
  inject(material, 'sf-floor', uniforms as unknown as Record<string, { value: unknown }>, source => source
    .replace('#include <common>', `#include <common>\n${VARYINGS}\n${FLOOR_PATTERN}`)
    .replace('#include <map_fragment>', FLOOR_MAIN)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.36 + slabJoint * .3, .42, sfMetal), .92, runner * (1. - carpetGold));')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sfMetal;')
    .replace('#include <emissivemap_fragment>', FLOOR_LIGHT)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(.16, .8, sfMetal);'));
  return { material, uniforms };
}

/* ─── Dais ───────────────────────────────────────────────────────────────── */

const DAIS_PATTERN = /* glsl */ `
uniform sampler2D tMarble;
uniform float uTime;
${NOISE_2D}
${INLAY}
`;

const DAIS_MAIN = /* glsl */ `
  vec2 sfXZ = vSfPos.xz;
  float sfR = length(sfXZ);
  float sfA = atan(sfXZ.y, sfXZ.x + 1e-6);
  sfPx = max(length(fwidth(sfXZ)) * .7, 1e-4);
  float sfGlyphAa = sfPx * 7.;
  vec3 sfVeins = texture2D(tMarble, sfXZ * .19 + .31).rgb;

  float brass = max(sfLine(sfR - 2.5, .032), sfLine(sfR - 2.4, .008));
  brass = max(brass, max(sfLine(sfR - 2.02, .008), sfLine(sfR - 1.92, .026)));
  if (sfR > 2.06 && sfR < 2.36) brass = max(brass, sfGlyphs(vec2(sfA / TAU * 60., (sfR - 2.06) / .3), sfGlyphAa));
  brass = max(brass, step(sfR, 1.92) * sfLine(sfStar(sfXZ, sfA, 8., 1.9, 1.16, TAU / 16.), .016));
  brass = max(brass, max(sfLine(sfR - 1.02, .022), sfLine(sfR - .9, .008)));
  float studA = (fract(sfA / TAU * 32.) - .5) * TAU / 32. * 2.45;
  brass = max(brass, sfFill(length(vec2(studA, sfR - 2.45)) - .022));

  float sfPoint = sfA / TAU * 8.;
  float sfSpine = step(0., fract(sfPoint) - .5);
  float sfInStar = sfFill(sfR - sfStarRadius(sfA, 8., 1.9, 1.16, TAU / 16.)) * step(1.02, sfR);
  vec3 stone = mix(vec3(.018, .017, .028), vec3(.07, .013, .018) * (1. - .55 * sfSpine), sfInStar);
  stone *= (.4 + 1.5 * dot(sfVeins, vec3(.3333))) * (.75 + .5 * vnoise(sfXZ * 9.));
  vec3 brassColor = vec3(.58, .43, .2) * (.7 + .5 * vnoise(sfXZ * 5.));
  diffuseColor.rgb = mix(stone, brassColor, brass);
  float sfMetal = brass;
  // A ward of psychic script turns slowly round the brazier's foot.
  float sfWard = max(sfLine(sfR - 1.52, .008), sfLine(sfR - 1.28, .008));
  if (sfR > 1.31 && sfR < 1.49) sfWard = max(sfWard, sfGlyphs(vec2((sfA + uTime * .06) / TAU * 66., (sfR - 1.31) / .18), sfGlyphAa * 1.4));
`;

export function daisMaterial(marble: Texture, time: { value: number }) {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0 });
  return inject(material, 'sf-dais', { tMarble: { value: marble }, uTime: time }, source => source
    .replace('#include <common>', `#include <common>\n${VARYINGS}\n${DAIS_PATTERN}`)
    .replace('#include <map_fragment>', DAIS_MAIN)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sfMetal;')
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      totalEmissiveRadiance += brassColor * sfMetal * .05;
      totalEmissiveRadiance += vec3(.18, .5, 1.) * sfWard * (.7 + .3 * sin(uTime * 1.4 - sfA * 3.));`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(.14, .7, sfMetal);'));
}

/* ─── War banners ────────────────────────────────────────────────────────── */

const BANNER_PATTERN = /* glsl */ `
varying vec2 vSfUv;
${NOISE_2D}
float sfPx;
float sfFill(float d) { return 1. - smoothstep(-sfPx, sfPx, d); }
float sfLine(float d, float w) { return sfFill(abs(d) - w); }
float sfSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.));
}
// A skull within a toothed wheel.
float sfSkullCog(vec2 p) {
  float r = length(p);
  float teeth = step(.5, fract(atan(p.y, p.x + 1e-6) / 6.2831853 * 14.));
  float cog = sfFill(r - (.47 + .09 * teeth)) * sfFill(.38 - r);
  float skull = sfFill(length(p - vec2(0., .045)) - .23);
  skull = max(skull, sfFill(max(abs(p.x) - .125, abs(p.y + .17) - .085)));
  skull *= 1. - sfFill(length(vec2(abs(p.x) - .095, p.y - .02)) - .065);
  skull *= 1. - sfFill(max(abs(p.x) - .024, abs(p.y + .085) - .033));
  skull *= 1. - sfFill(abs(fract(p.x / .058 + .5) - .5) * .058 - .007) * sfFill(abs(p.y + .21) - .042);
  return max(cog, skull);
}
// The two-headed eagle: body, both heads turned outward, fanned wings and tail.
float sfEagle(vec2 p) {
  vec2 q = vec2(abs(p.x), p.y);
  float m = sfFill(length(q * vec2(1.5, 1.)) - .2);
  m = max(m, sfFill(sfSeg(q, vec2(.04, .14), vec2(.15, .3)) - .045));
  m = max(m, sfFill(length(q - vec2(.17, .32)) - .07));
  m = max(m, sfFill(sfSeg(q, vec2(.2, .32), vec2(.31, .27)) - .022));
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    m = max(m, sfFill(sfSeg(q, vec2(.1, .07 - f * .045), vec2(.66 - f * .045, .36 - f * .13)) - (.034 - f * .002)));
  }
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    m = max(m, sfFill(sfSeg(q, vec2(0., -.12), vec2(f * .09, -.4 + f * .02)) - .03));
  }
  return m;
}
`;

export function bannerMaterial() {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: DoubleSide });
  return inject(material, 'sf-banner', {}, source => source
    .replace('#include <common>', `#include <common>\n${VARYINGS}\n${BANNER_PATTERN}`)
    .replace('#include <map_fragment>', /* glsl */ `
      // uv: x across, y up; p in metres from the banner's centre.
      vec2 p = (vSfUv - .5) * vec2(1.7, 4.6);
      sfPx = max(length(fwidth(p)) * .7, 1e-4);
      float kind = step(0., vSfPos.x * vSfPos.z);
      float tail = -2.28 + .5 * (1. - abs(p.x) / .85);
      if (p.y < tail) discard;
      float weave = vnoise(p * 34.) * .5 + vnoise(p * 7.) * .5;
      vec3 cloth = mix(vec3(.23, .012, .02), vec3(.022, .024, .05), kind) * (.65 + .7 * weave);
      float edge = .85 - abs(p.x);
      float gold = max(sfLine(edge - .085, .022), sfLine(edge - .15, .006));
      gold = max(gold, max(sfLine(p.y - tail - .12, .02), sfLine(p.y - 2.14, .025)));
      vec2 e = p - vec2(0., .82);
      float emblem = kind > .5 ? sfSkullCog(e * 1.02) : sfEagle(e * .92);
      gold = max(gold, emblem);
      // Lines of devotion under the emblem.
      vec2 cell = vec2((p.x + .5) / .085, (p.y + 1.5) / .19);
      float script = step(.0, cell.x) * step(cell.x, 11.8) * step(0., cell.y) * step(cell.y, 6.);
      float stroke = step(.25, hash12(floor(cell))) * step(abs(fract(cell.x) - .5), .28) * step(abs(fract(cell.y) - .5), .26) * step(.3, hash12(floor(cell * vec2(2., 3.))));
      gold = max(gold, stroke * script * .8);
      gold *= .75 + .25 * vnoise(p * 19.);
      diffuseColor.rgb = mix(cloth, vec3(.55, .37, .12), gold);`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.05 + gold * .08);'));
}

/* ─── Stained glass ──────────────────────────────────────────────────────── */

const GLASS_VERT = /* glsl */ `
attribute vec2 paneSize;
attribute float paneSeed;
varying vec2 vQ;
varying vec2 vSize;
varying float vSeed;
void main() {
  vSize = paneSize;
  vSeed = paneSeed;
  vQ = (uv - vec2(.5, 0.)) * paneSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const GLASS_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vQ;
varying vec2 vSize;
varying float vSeed;
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 pane(float h) {
  if (h < .26) return vec3(.36, .016, .03);
  if (h < .5) return vec3(.014, .05, .34);
  if (h < .66) return vec3(.55, .2, .02);
  if (h < .8) return vec3(.16, .022, .3);
  if (h < .9) return vec3(.012, .17, .13);
  return vec3(.3, .36, .5);
}
void main() {
  float h = max(vSize.x * .5, 1e-3);
  float spring = vSize.y - 1.732 * h;
  float px = max(length(fwidth(vQ)), 1e-4);
  float edge = h - abs(vQ.x);
  if (vQ.y > spring) edge = 2. * h - length(vQ - vec2(vQ.x < 0. ? h : -h, spring));
  if (edge < 0.) discard;
  float unit = h * .46;
  // Quarry lattice with a border of small squares.
  vec2 g = vec2(vQ.x + vQ.y, vQ.y - vQ.x) / unit;
  vec2 f = abs(fract(g) - .5);
  float lead = 1. - smoothstep(.0, px * 1.4 / unit + .035, .5 - max(f.x, f.y));
  vec3 col = pane(h12(floor(g) + vSeed * 57.)) * .55;
  if (edge < h * .2) {
    col = pane(h12(vec2(floor(vQ.y / (h * .36)), sign(vQ.x) + vSeed * 9.))) * .8;
    lead = 1. - smoothstep(.012, .012 + px * 1.4, abs(fract(vQ.y / (h * .36) + .5) - .5) * h * .36);
  }
  lead = max(lead, 1. - smoothstep(.02, .02 + px * 1.5, abs(edge - h * .2)));
  // A rose in the head of the window.
  vec2 r = vQ - vec2(0., spring + h * .12);
  float rr = length(r);
  if (rr < h * .66) {
    float a = atan(r.y, r.x + 1e-6);
    float sector = floor(a / 6.2831853 * 8. + .5);
    col = rr < h * .2 ? vec3(1.3, .72, .2) : pane(h12(vec2(mod(sector, 8.), step(h * .44, rr)) + vSeed * 31.)) * 1.15;
    lead = 1. - smoothstep(.014, .014 + px * 1.5, min(min(abs(rr - h * .2), abs(rr - h * .44)), abs(fract(a / 6.2831853 * 8.) - .5) * rr * .785));
    lead = max(lead, 1. - smoothstep(.02, .02 + px * 1.5, h * .66 - rr));
  }
  // A robed saint with a halo stands below the rose.
  vec2 s = vQ - vec2(0., spring - h * 1.55);
  float halo = length(s - vec2(0., h * .5)) - h * .27;
  float head = length(s - vec2(0., h * .47)) - h * .15;
  float robe = max(abs(s.x) - h * (.44 - .2 * clamp((s.y + h * 1.2) / (h * 1.5), 0., 1.)), max(s.y - h * .32, -s.y - h * 1.5));
  if (halo < 0.) { col = vec3(.95, .55, .1); lead = 1. - smoothstep(.015, .015 + px * 1.5, -halo); }
  if (head < 0.) { col = vec3(.5, .34, .24); lead = 1. - smoothstep(.015, .015 + px * 1.5, -head); }
  if (robe < 0.) {
    col = abs(s.x) < h * .1 ? vec3(.62, .4, .08) : pane(fract(vSeed * 3.1)) * .85;
    lead = 1. - smoothstep(.016, .016 + px * 1.5, min(-robe, abs(abs(s.x) - h * .1)));
  }
  // Uneven old glass, lit from behind.
  float grain = h12(floor(vQ * 23.) + vSeed);
  col *= (.8 + .4 * grain) * (.55 + .6 * exp(-dot(vQ - vec2(0., spring * .8), vQ - vec2(0., spring * .8)) / (vSize.y * vSize.y * .12)));
  col *= .92 + .08 * sin(uTime * .6 + vSeed * 40.);
  gl_FragColor = vec4(col * (1. - clamp(lead, 0., 1.) * .95), 1.);
}
`;

export function glassMaterial(time: { value: number }) {
  return new ShaderMaterial({ uniforms: { uTime: time }, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, side: DoubleSide });
}

/* ─── Cogitator screens ──────────────────────────────────────────────────── */

const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.);
  // Every console shows its own page: the seed comes from where it stands.
  vSeed = floor(w.x * .9) * 7.31 + floor(w.z * .9) * 3.17;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const SCREEN_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
float h11(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  vec2 p = vUv;
  float px = max(fwidth(p.y), 1e-4);
  vec3 phosphor = h11(vSeed) > .72 ? vec3(1., .62, .14) : vec3(.18, 1., .55);
  float glow = .045;
  // Columns of scrolling glyph rows on the left.
  float row = floor((p.y + uTime * .045) * 17.);
  float col = floor(p.x * 30.);
  float word = step(.34, h11(row * 3.1 + floor(col / 4.) + vSeed)) * step(.2, h11(row + col * 1.7 + vSeed));
  float text = word * step(.08, p.x) * step(p.x, .56) * step(.3, fract((p.y + uTime * .045) * 17.)) * step(.2, fract(p.x * 30.));
  glow += text * .5;
  // A bearing circle with a sweeping beam on the right.
  vec2 c = (p - vec2(.76, .56)) * vec2(1.48, 1.);
  float r = length(c);
  float a = atan(c.y, c.x + 1e-6);
  float circles = 1. - smoothstep(.004, .004 + px * 2., min(abs(r - .25), abs(r - .14)));
  float sweep = fract((uTime * .9 - a) / 6.2831853);
  glow += circles * .5 + step(r, .25) * exp(-sweep * 5.) * .45;
  glow += step(r, .25) * step(.9, h11(floor(a * 7.) + floor(r * 22.) * 13. + vSeed)) * .5;
  // Trace at the foot.
  float trace = .14 + .055 * sin(p.x * 34. + uTime * 3. + vSeed) * sin(p.x * 9. - uTime);
  glow += (1. - smoothstep(.006, .006 + px * 2., abs(p.y - trace))) * step(.08, p.x) * step(p.x, .92) * .7;
  // Scanlines, curved-glass falloff and a slow flicker.
  glow *= .8 + .2 * sin(p.y * 240.);
  vec2 v = p - .5;
  glow *= (1. - dot(v, v) * 1.5) * (.93 + .07 * sin(uTime * 37. + vSeed));
  gl_FragColor = vec4(phosphor * glow * 1.5, 1.);
}
`;

export function screenMaterial(time: { value: number }) {
  return new ShaderMaterial({ uniforms: { uTime: time }, vertexShader: SCREEN_VERT, fragmentShader: SCREEN_FRAG });
}

/* ─── Candle flames ──────────────────────────────────────────────────────── */

const FLAME_VERT = /* glsl */ `
attribute vec4 iFlame;
attribute float iPhase;
uniform float uTime;
varying vec2 vUv;
void main() {
  vUv = position.xy;
  float flick = .86 + .14 * sin(uTime * 9.3 + iPhase * 40.) * sin(uTime * 5.1 + iPhase * 17.);
  vec3 centre = (modelMatrix * vec4(iFlame.xyz, 1.)).xyz;
  // Upright billboard: turns to the camera around the vertical axis only.
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float lean = sin(uTime * 3.1 + iPhase * 23.) * .12 * max(position.y, 0.);
  vec3 p = centre + right * (position.x + lean) * iFlame.w * 2.2 + vec3(0., (position.y * 2.6 * flick + 1.15) * iFlame.w, 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

const FLAME_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  vec2 c = vec2(vUv.x * 3.1, (vUv.y + .06) * 2.0);
  c.x *= 1. + max(c.y, 0.) * 1.5;
  float d = length(c);
  float body = smoothstep(1., .15, d);
  vec3 col = mix(vec3(1., .34, .05), vec3(1., .86, .55), smoothstep(.7, .05, d)) * body * 6.;
  col += vec3(.08, .1, .5) * smoothstep(.35, .0, length(vec2(vUv.x * 4., vUv.y + .34))) * 2.;
  float halo = exp(-dot(vUv, vUv) * 7.) * smoothstep(1., .5, length(vUv));
  col += vec3(1., .46, .12) * halo * .22;
  gl_FragColor = vec4(col, 1.);
}
`;

export function flameMaterial(time: { value: number }) {
  return new ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}
