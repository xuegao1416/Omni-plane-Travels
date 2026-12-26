import {
BackSide,
HalfFloatType,
LinearFilter,
Mesh,
PerspectiveCamera,
Scene,
ShaderMaterial,
SphereGeometry,
WebGLCubeRenderTarget,
type WebGLRenderer,
} from 'three';
import { FINITE,SIMPLEX_3D } from './glsl';

/**
 * Deep-space backdrop baked once into a cube map: mostly dark sky with a
 * galactic band with a warm bulge and dust lanes, the
 * warp rift tearing across the upper sky (ragged violet edges, lightning in
 * its filaments), a faint teal nebula and amber dust below. Directions are in
 * sky space; the engine turns the sky (and the star field with it) per view.
 * Every star is drawn separately (stars.ts), so they stay crisp at any bake
 * size and can streak during the jump.
 */

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const FRAG = /* glsl */ `
varying vec3 vDir;
${SIMPLEX_3D}
${FINITE}
float blob(vec3 d, vec3 c, float r) { return smoothstep(r, 0., length(d - c)); }
void main() {
  vec3 d = normalize(vDir);
  vec3 col = vec3(.0011, .0014, .0030);

  // Galactic band: a great circle with a warm bulge toward the core, star clouds and dark dust lanes.
  vec3 bandN = normalize(vec3(.32, .86, .40));
  float lat = dot(d, bandN);
  vec3 gc = normalize(vec3(-.62, .02, -.78));
  gc = normalize(gc - bandN * dot(gc, bandN));
  vec3 onBand = normalize(d - bandN * lat + 1e-5);
  float along = acos(clamp(dot(onBand, gc), -1., 1.));
  float width = .12 + .08 * exp(-along * along * 1.1);
  float band = exp(-lat * lat / (width * width));
  float bulge = exp(-along * along * 2.6) * exp(-lat * lat / .01);
  float clumps = fbm3(d * 7. + 2.3, 5);
  float grain = fbm3(d * 28., 4);
  float dustN = fbm3(d * 5.4 + vec3(4.2, 1.1, 7.3), 6);
  float laneLat = lat / (width * .55);
  float lane = smoothstep(.45, .64, dustN) * exp(-laneLat * laneLat);
  float haze = band * smoothstep(.3, .85, clumps) * (.4 + 1.1 * grain * grain);
  vec3 bandCol = mix(vec3(.06, .07, .10), vec3(.30, .23, .16), exp(-along * along * 1.3));
  col += bandCol * haze * .11 * (1. - .94 * lane);
  col += vec3(1., .72, .46) * bulge * .16 * (1. - .9 * lane) * (.5 + .7 * grain);

  // Shared turbulence for the clouds.
  vec3 q = d * 2.3;
  vec3 w = vec3(fbm3(q + vec3(1.7, 0., 3.), 4), fbm3(q + vec3(8.3, 2.8, 1.), 4), fbm3(q + vec3(4.1, 6.2, 9.), 4));
  vec3 qp = q * 1.5 + (w - .5) * 2.2;
  float n = fbm3(qp, 6);
  float n2 = fbm3(qp * 2.4 + 7.7, 5);
  float fil = ridged3(qp * 2.1 + 3.3, 5);
  float fine = fbm3(d * 34. + 5., 3);

  // The warp rift: a long tear across the upper sky, ragged violet edges around a churning
  // core, lightning in its filaments and a crimson stain bleeding into the dark.
  vec3 rA = normalize(vec3(-.846, .07, -.529));
  vec3 rB = normalize(vec3(.15, .5, -.853));
  vec3 rN = normalize(cross(rA, rB));
  vec3 rC = normalize(rA + rB);
  float rv = dot(d, rN);
  vec3 onR = normalize(d - rN * rv + 1e-5);
  float ru = atan(dot(onR, cross(rN, rC)), dot(onR, rC));
  float env = exp(-ru * ru / .2) * smoothstep(-.2, .6, dot(d, rC));
  float wob = fbm3(vec3(ru * 2.6, 1.3, 4.1), 4);
  float rw = (.018 + .07 * env) * (.55 + .9 * wob);
  float e = (rv + (fbm3(d * 8. + 3.3, 5) - .5) * .07 + (fil - .5) * .025) / rw;
  float ae = abs(e);
  float inner = smoothstep(1.05, .15, ae);
  float rimD = (ae - .95) * 2.6;
  float rim = exp(-rimD * rimD);
  float halo = exp(-ae * .32);
  float churn = smoothstep(.35, .8, n2) * (.4 + .9 * fine);
  vec3 riftCol = vec3(.035, .003, .012) * halo * (.6 + .8 * n);
  riftCol += vec3(.30, .035, .17) * rim * (.45 + .8 * n2);
  riftCol += mix(vec3(.08, .01, .12), vec3(.30, .06, .36), churn) * inner * (.35 + .9 * churn);
  riftCol += vec3(1., .42, .78) * pow(max(fil, 0.), 5.) * (inner * .9 + rim * .6) * 1.1;
  col += riftCol * env;

  // A star nursery hanging low over the bow: what the great window looks into.
  float nursery = blob(d, normalize(vec3(.17, .08, -.98)), .46);
  float nurseryBody = nursery * smoothstep(.34, .72, n2 * .6 + n * .4 + .1 * nursery);
  col += mix(vec3(.06, .012, .1), vec3(.012, .085, .14), smoothstep(.42, .72, n)) * nurseryBody * 1.25;
  col += vec3(.5, .34, .95) * pow(max(fil, 0.), 5.) * nursery * .55;
  col += vec3(.9, .4, .62) * blob(d, normalize(vec3(.24, .12, -.96)), .2) * smoothstep(.4, .8, fine) * .11;
  col += vec3(.012, .03, .07) * blob(d, normalize(vec3(-.14, -.12, -.98)), .38) * (.4 + n2);

  // Teal reflection nebula, low on the right: faint, filamentary.
  float teal = blob(d, normalize(vec3(.78, .02, -.62)), .7);
  float tealBody = teal * smoothstep(.48, .82, n2 + .16 * teal);
  col += mix(vec3(.004, .03, .045), vec3(.03, .12, .15), smoothstep(.5, .86, n)) * tealBody * .55;
  col += vec3(.3, .7, .8) * pow(max(fil, 0.), 6.) * tealBody * .28;

  // Amber dust below the ecliptic.
  float amber = blob(d, normalize(vec3(.12, -.56, -.82)), .9) * smoothstep(.45, .8, n);
  col += vec3(.08, .04, .012) * amber;

  // Dark absorbing clouds in front of the glow.
  float dark = smoothstep(.52, .78, fbm3(d * 3.4 + 11., 5));
  col *= 1. - .82 * dark * clamp(env + teal + band * .7, 0., 1.);

  gl_FragColor = vec4(finite(col), 1.);
}
`;

const FACES: Array<{ look: [number, number, number]; up: [number, number, number] }> = [
  { look: [1, 0, 0], up: [0, -1, 0] },
  { look: [-1, 0, 0], up: [0, -1, 0] },
  { look: [0, 1, 0], up: [0, 0, 1] },
  { look: [0, -1, 0], up: [0, 0, -1] },
  { look: [0, 0, 1], up: [0, -1, 0] },
  { look: [0, 0, -1], up: [0, -1, 0] },
];

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/**
 * Bakes the nebula one cube face per animation frame, so the title screen
 * keeps animating while the GPU works through the noise.
 */
export async function bakeSky(renderer: WebGLRenderer, size: number, alive: () => boolean) {
  const target = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
  const scene = new Scene();
  const geometry = new SphereGeometry(10, 48, 32);
  const material = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: BackSide, depthWrite: false, depthTest: false });
  scene.add(new Mesh(geometry, material));
  const camera = new PerspectiveCamera(90, 1, 0.1, 100);
  const previous = renderer.getRenderTarget();
  for (let face = 0; face < 6; face++) {
    if (!alive()) break;
    const { look, up } = FACES[face];
    camera.up.set(...up);
    camera.position.set(0, 0, 0);
    camera.lookAt(...look);
    camera.updateMatrixWorld();
    renderer.setRenderTarget(target, face);
    renderer.render(scene, camera);
    renderer.setRenderTarget(previous);
    if (face < 5) await nextFrame();
  }
  geometry.dispose();
  material.dispose();
  return target;
}
