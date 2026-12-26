import {
AdditiveBlending,
BackSide,
LinearFilter,
LinearMipmapLinearFilter,
Mesh,
OrthographicCamera,
PlaneGeometry,
RepeatWrapping,
Scene,
ShaderMaterial,
SphereGeometry,
Vector3,
WebGLRenderTarget,
type Texture,
type WebGLRenderer,
} from 'three';
import { SIMPLEX_3D } from './glsl';

/**
 * The hive world under the title: continents under smog, sprawling city
 * lights on the night side, cloud decks and a scattering limb that blazes
 * where the sun rises behind it. The surface is baked once into an
 * equirectangular map: R height, G city lights, B clouds, A polar ice.
 */

const BAKE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

const BAKE_FRAG = /* glsl */ `
varying vec2 vUv;
${SIMPLEX_3D}
void main() {
  float lon = (vUv.x - .5) * 6.2831853;
  float lat = (vUv.y - .5) * 3.1415926;
  vec3 p = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  vec3 warp = vec3(fbm3(p * 1.4 + 3.1, 3), fbm3(p * 1.4 + 7.4, 3), fbm3(p * 1.4 + 1.9, 3)) - .5;
  float h = fbm3(p * 1.35 + warp * .9, 6);
  float land = smoothstep(.47, .52, h);
  float sprawl = smoothstep(.46, .72, fbm3(p * 2.6 + 5.2, 5));
  float arteries = pow(max(ridged3(p * 7.5 + warp * 2., 4), 0.), 2.6);
  float hives = smoothstep(.68, .9, fbm3(p * 11. + 2.7, 4));
  float speckle = smoothstep(.15, .95, snoise(p * 95.) * .5 + .5);
  float lights = land * sprawl * (.28 + .72 * speckle) * .8 + land * arteries * (.25 + .75 * sprawl) * .9 + land * hives * sprawl * 1.2;
  lights += (1. - land) * smoothstep(.93, 1., snoise(p * 40.) * .5 + .5) * .5;
  vec3 cw = p * 2.2 + vec3(fbm3(p * 1.8 + 4., 3), fbm3(p * 1.8 + 9., 3), 0.) * 1.4;
  float c = fbm3(cw * 1.6, 6);
  float bands = .5 + .5 * sin(lat * 9. + fbm3(p * 3., 3) * 4.);
  float clouds = smoothstep(.5, .78, c + bands * .06);
  float ice = smoothstep(.78, .9, abs(p.y) + .07 * snoise(p * 6.));
  gl_FragColor = vec4(h, clamp(lights, 0., 1.), clouds, ice);
}
`;

export function bakePlanet(renderer: WebGLRenderer, width: number) {
  const target = new WebGLRenderTarget(width, width / 2, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new Scene();
  const geometry = new PlaneGeometry(2, 2);
  const material = new ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false });
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  scene.add(quad);
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera(-1, 1, 1, -1, 0, 1));
  renderer.setRenderTarget(previous);
  geometry.dispose();
  material.dispose();
  return target;
}

const SURFACE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const SURFACE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec3 uSunDir;
uniform float uSpin;
uniform float uTime;
uniform float uLights;
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vUv;
${SIMPLEX_3D}
vec3 safeNormalize(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-12)); }
void main() {
  vec4 m = texture2D(tMap, vec2(vUv.x + uSpin, vUv.y));
  vec2 cuv = vec2(vUv.x + uSpin * 1.35 + .013, vUv.y);
  float cloud = texture2D(tMap, cuv).b;
  vec3 n = safeNormalize(vN);
  vec3 v = safeNormalize(cameraPosition - vWorld);
  float ndl = dot(n, uSunDir);
  float nv = max(dot(n, v), 0.);
  float land = smoothstep(.47, .53, m.r);
  vec3 ocean = vec3(.0035, .011, .02);
  vec3 ground = mix(vec3(.045, .036, .026), vec3(.10, .075, .045), smoothstep(.55, .78, m.r));
  vec3 albedo = mix(ocean, ground, land);
  albedo = mix(albedo, vec3(.42, .44, .47), m.a * .85);
  albedo = mix(albedo, vec3(.36, .34, .31), cloud * .88);
  float day = max(ndl, 0.);
  vec3 col = albedo * vec3(1., .9, .76) * 2.1 * day;
  // Smoggy twilight band along the terminator.
  float twilight = smoothstep(-.22, .02, ndl) * smoothstep(.24, .0, ndl);
  col += albedo * vec3(.9, .34, .1) * twilight * .9;
  // The sun rises behind the planet: v and the sun direction are nearly opposite here.
  vec3 h = safeNormalize(uSunDir + v);
  col += (1. - land) * (1. - cloud) * pow(max(dot(n, h), 0.), 90.) * vec3(1., .82, .62) * 2.2 * smoothstep(0., .2, ndl);
  // City lights on the night side: the baked map gives where the hives sprawl, per-pixel
  // noise (in the same spinning frame) breaks them into districts and sparks of light.
  float night = 1. - smoothstep(-.18, .06, ndl);
  float lon = (vUv.x + uSpin - .5) * 6.2831853;
  float lat = (vUv.y - .5) * 3.1415926;
  vec3 sp = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  float edgeOn = smoothstep(.08, .35, nv);
  float districts = mix(.55, smoothstep(.42, .8, snoise(sp * 150.) * .5 + .5), edgeOn);
  float sparks = mix(.45, smoothstep(.5, .92, snoise(sp * 430.) * .5 + .5), edgeOn);
  float city = pow(m.g, 1.5) * (.12 + .88 * districts) * (.3 + .7 * sparks);
  float flicker = .94 + .06 * sin(uTime * 1.7 + m.g * 40.);
  col += vec3(1., .52, .2) * city * (1. - cloud * .82) * night * 2.1 * flicker * uLights;
  col += vec3(.9, .38, .12) * m.g * cloud * night * .12 * uLights;
  // Inner limb: the atmosphere seen edge-on over the disc.
  float fres = pow(clamp(1. - nv, 0., 1.), 4.);
  float lit = smoothstep(-.35, .45, ndl);
  col += vec3(.12, .32, .62) * fres * lit * 1.5;
  col += vec3(.9, .4, .14) * fres * twilight * 1.2;
  gl_FragColor = vec4(col, 1.);
}
`;

const ATMO_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const ATMO_FRAG = /* glsl */ `
uniform vec3 uCenter;
uniform float uRadius;
uniform float uThickness;
uniform vec3 uSunDir;
uniform float uFlare;
varying vec3 vWorld;
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  vec3 oc = uCenter - ro;
  float tca = dot(oc, rd);
  vec3 closest = ro + rd * tca;
  float h = length(closest - uCenter);
  float alt = (h - uRadius) / max(uThickness, 1e-4);
  if (alt < 0. || alt > 1.) discard;
  float dens = exp(-alt * 5.5) * smoothstep(1., .55, alt);
  vec3 nrm = normalize(closest - uCenter);
  float side = dot(nrm, uSunDir);
  float lit = smoothstep(-.3, .5, side);
  float fwd = pow(max(dot(rd, uSunDir), 0.), 14.);
  float halo = pow(max(dot(rd, uSunDir), 0.), 3.);
  vec3 rayleigh = vec3(.13, .38, .95);
  vec3 sunset = vec3(1., .46, .16);
  vec3 col = rayleigh * dens * lit * 1.5;
  col += sunset * dens * (fwd * (7. + uFlare * 6.) + halo * .9) * smoothstep(-.55, .15, side);
  gl_FragColor = vec4(col, 1.);
}
`;

const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy;
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  mv.xy += position.xy * vec2(modelMatrix[0][0], modelMatrix[1][1]);
  gl_Position = projectionMatrix * mv;
}
`;

const SUN_FRAG = /* glsl */ `
uniform float uFlare;
uniform float uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  // atan(0, 0) is undefined (NaN on some drivers) and sits right on the sun's core.
  float a = r > 1e-6 ? atan(vUv.y, vUv.x) : 0.;
  float core = exp(-r * r * 1400.) * 70.;
  float corona = exp(-r * 22.) * 3.2 + exp(-r * 6.5) * .55 + exp(-r * 2.2) * .12;
  float rays = pow(abs(cos(a * 6. + .4)), 60.) * exp(-r * 7.) * .6 + pow(abs(cos(a * 11. - .9 + uTime * .01)), 90.) * exp(-r * 10.) * .45;
  // The billboard is square: everything fades out well inside its edge.
  float edge = smoothstep(1., .62, r);
  vec3 col = vec3(1., .93, .82) * (core + corona * (1. + uFlare * .8)) + vec3(1., .78, .55) * rays * (1. + uFlare);
  gl_FragColor = vec4(col * edge, 1.);
}
`;

export interface PlanetPlacement {
  center: Vector3;
  radius: number;
  sunDir: Vector3;
}

export function createPlanet(map: Texture, segments: number) {
  const surfaceUniforms = {
    tMap: { value: map },
    uSunDir: { value: new Vector3(0, 0, -1) },
    uSpin: { value: 0 },
    uTime: { value: 0 },
    uLights: { value: 1 },
  };
  const surface = new Mesh(
    new SphereGeometry(1, segments, Math.round(segments / 2)),
    new ShaderMaterial({ uniforms: surfaceUniforms, vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG }),
  );
  surface.frustumCulled = false;
  const atmoUniforms = {
    uCenter: { value: new Vector3() },
    uRadius: { value: 1 },
    uThickness: { value: 0.05 },
    uSunDir: surfaceUniforms.uSunDir,
    uFlare: { value: 0 },
  };
  const atmosphere = new Mesh(
    new SphereGeometry(1, segments, Math.round(segments / 2)),
    new ShaderMaterial({ uniforms: atmoUniforms, vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false }),
  );
  atmosphere.frustumCulled = false;
  const sunUniforms = { uFlare: atmoUniforms.uFlare, uTime: surfaceUniforms.uTime };
  const sun = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({ uniforms: sunUniforms, vertexShader: SUN_VERT, fragmentShader: SUN_FRAG, transparent: true, blending: AdditiveBlending, depthWrite: false }),
  );
  sun.frustumCulled = false;
  sun.renderOrder = -4;

  /** Thickness of the scattering shell relative to the radius. */
  const SHELL = 0.045;
  const place = ({ center, radius, sunDir }: PlanetPlacement) => {
    surface.position.copy(center);
    surface.scale.setScalar(radius);
    atmosphere.position.copy(center);
    atmosphere.scale.setScalar(radius * (1 + SHELL));
    atmoUniforms.uCenter.value.copy(center);
    atmoUniforms.uRadius.value = radius;
    atmoUniforms.uThickness.value = radius * SHELL;
    surfaceUniforms.uSunDir.value.copy(sunDir).normalize();
    // The sun sits far behind the planet along the sun direction.
    const distance = 1800;
    sun.position.copy(sunDir).normalize().multiplyScalar(distance);
    sun.scale.setScalar(distance * 0.36);
  };

  return { surface, atmosphere, sun, surfaceUniforms, atmoUniforms, place };
}
