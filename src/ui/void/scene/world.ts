import {
BufferAttribute,
BufferGeometry,
CircleGeometry,
Color,
CylinderGeometry,
DirectionalLight,
Group,
HemisphereLight,
InstancedBufferAttribute,
InstancedMesh,
Matrix4,
Mesh,
MeshBasicMaterial,
PCFShadowMap,
PointLight,
Points,
Quaternion,
Scene,
Vector3,
Vector4,
type Material,
type Object3D,
type Texture,
type WebGLRenderer,
} from 'three';
import { merge,placed,rng } from '../../dawn/scene/geometry';
import { bakeMarble,MAX_MEDALLIONS } from '../../dawn/scene/materials';
import { createSharedUniforms,emberMaterial,FIRE_BOUND_SCALE,fireMaterial,lightColumnMaterial,moteMaterial } from '../../dawn/scene/shaders';
import type { QualitySettings } from '../../dawn/scene/quality';
import type { World,WorldState } from '../../dawn/scene/world';
import { aisle,arcade,chancel,chord,glazing,greatTracery,pier,pierPositions,vault } from './architecture';
import {
armillary,banner,BANNER,brazier,candelabrum,candle,candleSet,cluster,cogitator,corona,dais,psyCrystals,puritySeals,servoSkull,statue,windowAltar,type Candle,
} from './furnishings';
import { createHololith } from './hololith';
import { BRAZIER_BASE,BRAZIER_FIRE,CHANCEL,CHANCEL_ANGLE,DAIS_TOP,FLOOR_RADIUS,GREAT_WALL_Z,PIER_RADIUS,polar,SUN_DIR } from './layout';
import {
bannerMaterial,boneMaterial,brassMaterial,daisMaterial,flameMaterial,floorMaterial,glassMaterial,ironMaterial,parchmentMaterial,platingMaterial,psyCrystalMaterial,screenMaterial,sealWaxMaterial,stoneMaterial,voidMaterial,waxMaterial,
} from './materials';
import { buildOutside } from './outside';

/** Candles that follow each lens medallion in the hall. */
const RING = 14;
const ARMILLARY_Y = 12.4;

/**
 * The 星炬圣殿: a gothic crossing aboard a void ship (see layout.ts). Ten
 * clustered piers carry pointed arches, a clerestory and a ribbed vault; side
 * aisles glow with stained glass; the great window beyond the chancel looks out
 * on a hive world at sunrise; the astronomican's flame burns on a dais over a
 * brass-inlaid floor among several hundred candles.
 */
export function buildSanctum(renderer: WebGLRenderer, settings: QualitySettings, noise: Texture): World {
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const random = rng(40999);
  const lite = settings.tier <= 1;
  const shared = createSharedUniforms();
  shared.tNoise.value = noise;
  shared.uSunDir.value.copy(SUN_DIR);

  const opaque = new Scene();
  const fireScene = new Scene();
  const crystalScene = new Scene();
  const fx = new Scene();

  const marble = keep(bakeMarble(renderer, settings.tier >= 2 ? 1024 : 512)).texture;
  // Cool dark stone: the warmth comes from the candles, the cold from the window.
  const stone = keep(stoneMaterial(marble, '#666c86'));
  const carved = keep(stoneMaterial(marble, '#8a90a8', 0, 0.66));
  const vaultStone = keep(stoneMaterial(marble, '#3e4460'));
  const plating = keep(platingMaterial(shared.uTime));
  const brass = keep(brassMaterial());
  const brassDim = keep(brassMaterial(0.5, '#7d5f33'));
  const iron = keep(ironMaterial());
  const bone = keep(boneMaterial());
  const dark = keep(voidMaterial());
  const wax = keep(waxMaterial());
  const sealWax = keep(sealWaxMaterial());
  const parchment = keep(parchmentMaterial());
  const cloth = keep(bannerMaterial());
  const glass = keep(glassMaterial(shared.uTime));
  const flame = keep(flameMaterial(shared.uTime));
  const lens = keep(new MeshBasicMaterial({ color: new Color(9, 0.35, 0.2) }));

  const mesh = (geometry: BufferGeometry, material: Material, parent: Object3D = opaque, cast = true, receive = true) => {
    const object = new Mesh(keep(geometry), material);
    object.castShadow = cast;
    object.receiveShadow = receive;
    parent.add(object);
    return object;
  };

  /* Lights ──────────────────────────────────────────────────────────────── */
  const sun = new DirectionalLight(new Color(0.55, 0.68, 1), 2.5);
  sun.position.copy(SUN_DIR).multiplyScalar(70).add(new Vector3(0, 6, 0));
  sun.target.position.set(0, 6, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(settings.shadowSize, settings.shadowSize);
  const box = sun.shadow.camera;
  box.left = -26; box.right = 26; box.top = 30; box.bottom = -26; box.near = 16; box.far = 130;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 2.5;
  opaque.add(sun, sun.target);
  opaque.add(new HemisphereLight(new Color('#33437a'), new Color('#16121c'), 1.15));
  // The beacon burns cold: ice-blue light over the dais, against the candles' gold.
  const fireLight = new PointLight(new Color(0.52, 0.68, 1), 62, 0, 2);
  fireLight.position.set(0, 3.4, 0);
  opaque.add(fireLight);
  // Candle banks and the spill of coloured glass, stood in for by a few lamps.
  const lamps: Array<[number, number, number, string, number, number]> = [
    [-9.4, 2.6, -11.2, '#ff9440', 30, 15], [9.4, 2.6, -11.2, '#ff9440', 30, 15],
    [-10.6, 2.4, -2.4, '#ff8a36', 24, 13], [10.6, 2.4, -2.4, '#ff8a36', 24, 13],
    // Cold light falling through the great window onto the steps.
    [0, 6.5, -13.4, '#5c86ff', 55, 20],
    [-14.6, 6.5, 2, '#d8284a', 46, 17], [14.6, 6.5, 2, '#3458e0', 46, 17],
  ];
  for (const [x, y, z, color, intensity, distance] of lamps) {
    const lamp = new PointLight(new Color(color), intensity, distance, 2);
    lamp.position.set(x, y, z);
    opaque.add(lamp);
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  /* Architecture ────────────────────────────────────────────────────────── */
  const piers = pierPositions();
  {
    const parts = pier(lite ? 24 : 40);
    const shafts = new InstancedMesh(keep(parts.stone), stone, piers.length);
    const bands = new InstancedMesh(keep(parts.brass), brass, piers.length);
    const matrix = new Matrix4();
    piers.forEach((p, i) => {
      matrix.makeScale(p.scale, p.scale, p.scale).setPosition(p.position);
      shafts.setMatrixAt(i, matrix);
      bands.setMatrixAt(i, matrix);
    });
    shafts.castShadow = shafts.receiveShadow = true;
    opaque.add(shafts, bands);
  }
  const front = chancel();
  mesh(front.wall, stone);
  mesh(front.trim, carved);
  mesh(greatTracery(), carved);
  const nave = arcade();
  mesh(nave.stone, stone);
  mesh(nave.trim, carved);
  const side = aisle();
  mesh(side.stone, plating);
  mesh(side.trim, carved);
  mesh(glazing([...nave.panes, ...side.panes]), glass, opaque, false, false);
  const roof = vault(lite ? 64 : 112);
  mesh(roof.shell, vaultStone);
  mesh(roof.ribs, carved, opaque, false, true);

  /* Floor ───────────────────────────────────────────────────────────────── */
  const floor = floorMaterial(marble);
  keep(floor.material);
  const floorGeometry = new CircleGeometry(FLOOR_RADIUS, 160);
  {
    // The deck ends under the window wall: nothing of it shows outside.
    const position = floorGeometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < position.count; i++) position.setY(i, Math.min(position.getY(i), -GREAT_WALL_Z + 0.5));
    floorGeometry.rotateX(-Math.PI / 2);
  }
  const floorMesh = mesh(floorGeometry, floor.material, opaque, false, true);

  /* Dais, brazier, flame ────────────────────────────────────────────────── */
  const steps = dais(lite ? 72 : 144);
  mesh(steps.stone, keep(stoneMaterial(marble, '#585d78', 0, 0.55)));
  mesh(steps.brass, brass, opaque, false, false);
  mesh(new CircleGeometry(2.6, lite ? 72 : 128).rotateX(-Math.PI / 2).translate(0, DAIS_TOP + 0.003, 0), keep(daisMaterial(marble, shared.uTime)), opaque, false, true);
  const bowl = brazier(lite ? 48 : 96);
  mesh(bowl.brass, brass);
  mesh(bowl.soot, iron, opaque, false, true);
  const psy = keep(psyCrystalMaterial());
  const heart = psyCrystals(psy, random, lite ? 48 : 84);
  keep(heart);
  opaque.add(heart.mesh);

  const fire = fireMaterial(shared, BRAZIER_BASE, BRAZIER_FIRE.radius, BRAZIER_FIRE.height);
  keep(fire.material);
  fire.uniforms.uSteps.value = settings.fireSteps;
  fire.uniforms.uCool.value = 1;
  const bound = BRAZIER_FIRE.radius * FIRE_BOUND_SCALE;
  const flames = mesh(new CylinderGeometry(bound, bound, BRAZIER_FIRE.height * 1.4, 32, 1, false), fire.material, fireScene, false, false);
  flames.position.set(BRAZIER_BASE.x, BRAZIER_BASE.y + BRAZIER_FIRE.height * 0.7, BRAZIER_BASE.z);
  flames.frustumCulled = false;

  const seeded = (count: number) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
    return keep(geometry);
  };
  const embers = emberMaterial(shared, BRAZIER_BASE);
  embers.uniforms.uCool.value = 1;
  keep(embers.material);
  const emberGeometry = seeded(600);
  emberGeometry.setDrawRange(0, settings.embers);
  const emberPoints = new Points(emberGeometry, embers.material);
  emberPoints.frustumCulled = false;
  const moteGeometry = seeded(4000);
  moteGeometry.setDrawRange(0, settings.motes);
  const motes = new Points(moteGeometry, keep(moteMaterial(shared)));
  motes.frustumCulled = false;
  fx.add(emberPoints, motes);

  /* Candles and candelabra ──────────────────────────────────────────────── */
  const candles: Candle[] = [];
  const thin = lite ? 0.55 : 1;
  // Votive drifts on the steps, uneven and gapped, the front left clear for the bowl.
  // [angle from the door in degrees, candles]
  for (const [radius, y, drifts] of [
    [3.34, 0.2, [[34, 7], [-41, 5], [76, 4], [-88, 8], [127, 6], [-138, 4], [176, 7]]],
    [2.89, 0.4, [[58, 5], [-66, 6], [104, 3], [-116, 4], [153, 5], [-161, 3]]],
  ] as const) {
    for (const [angle, count] of drifts) {
      for (let i = 0; i < Math.round(count * thin); i++) {
        const a = ((angle + (random() - 0.5) * 13) * Math.PI) / 180;
        const r = radius + (random() - 0.5) * 0.3;
        candles.push({ ...candle(Math.sin(a) * r, y, Math.cos(a) * r, random), height: 0.07 + random() * random() * 0.36, flame: 0.055 });
      }
    }
  }
  for (const p of piers) {
    const inward = p.position.clone().setY(0).normalize().multiplyScalar(-1.55 * p.scale);
    cluster(candles, p.position.x + inward.x, 0, p.position.z + inward.z, Math.round(20 * thin), 0.62, random);
  }
  const ironwork: BufferGeometry[] = [];
  for (const [x, z] of [[-4.6, 6.4], [4.6, 6.4], [-4.3, -6.6], [4.3, -6.6], [-5.4, -10.4], [5.4, -10.4], [-7.6, 3.2], [7.6, 3.2]] as const) {
    ironwork.push(candelabrum(candles, x, z, random));
    cluster(candles, x, 0, z, Math.round(6 * thin), 0.55, random, 0.7);
  }
  mesh(windowAltar(candles, random), carved);

  /* Wardens ─────────────────────────────────────────────────────────────── */
  {
    const parts = statue();
    keep(parts.stone); keep(parts.wings); keep(parts.brass); keep(parts.mask); keep(parts.eyes);
    const saint = keep(stoneMaterial(marble, '#a9b0c6', 0, 0.56));
    // Darker than the body, so the spread wings frame each warden instead of glaring.
    const pinion = keep(stoneMaterial(marble, '#666d8c', 0, 0.72));
    for (const [x, z] of [[-9.3, -6.2], [9.3, -6.2], [-6.9, -13.3], [6.9, -13.3]] as const) {
      // Each faces the flame, turned a little toward the door.
      const yaw = Math.atan2(-x, -z + 7);
      mesh(placed(parts.stone, [x, 0, z], [0, yaw, 0], 1.14), saint);
      mesh(placed(parts.wings, [x, 0, z], [0, yaw, 0], 1.14), pinion);
      mesh(placed(parts.brass, [x, 0, z], [0, yaw, 0], 1.14), brass, opaque, false, false);
      mesh(placed(parts.mask, [x, 0, z], [0, yaw, 0], 1.14), brassDim, opaque, false, false);
      mesh(placed(parts.eyes, [x, 0, z], [0, yaw, 0], 1.14), dark, opaque, false, false);
      cluster(candles, x + Math.sin(yaw) * 1.05, 0, z + Math.cos(yaw) * 1.05, Math.round(11 * thin), 0.45, random);
    }
  }
  if (ironwork.length) for (const geometry of ironwork) mesh(geometry, iron);
  const candlesticks = candleSet(candles, MAX_MEDALLIONS * RING, wax, flame, random);
  keep(candlesticks);
  opaque.add(candlesticks.sticks, candlesticks.flames);

  /* Cogitators ──────────────────────────────────────────────────────────── */
  {
    const parts = cogitator();
    keep(parts.iron); keep(parts.brass); keep(parts.screen);
    const desks: BufferGeometry[] = [];
    const trims: BufferGeometry[] = [];
    const screens: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      for (const [x, z, yaw] of [[9.2, -14.2, 0.1], [12.6, -9.4, 0.75], [14.4, -1.2, 1.45]] as const) {
        const at: [number, number, number] = [side * x, 0, z];
        const turn: [number, number, number] = [0, -side * yaw, 0];
        desks.push(placed(parts.iron, at, turn));
        trims.push(placed(parts.brass, at, turn));
        screens.push(placed(parts.screen, at, turn));
      }
    }
    mesh(merge(desks), iron);
    mesh(merge(trims), brassDim, opaque, false, false);
    mesh(merge(screens), keep(screenMaterial(shared.uTime)), opaque, false, false);
    for (const g of [...desks, ...trims, ...screens]) g.dispose();
  }

  /* War banners and purity seals ────────────────────────────────────────── */
  {
    const parts = banner();
    keep(parts.cloth); keep(parts.brass);
    const hang = (position: Vector3, yaw: number, scale = 1) => {
      mesh(placed(parts.cloth, position, [0, yaw, 0], scale), cloth, opaque, false, true);
      mesh(placed(parts.brass, position, [0, yaw, 0], scale), brass, opaque, false, false);
    };
    for (const [a0, a1] of [[66, 94], [94, 122], [122, CHANCEL_ANGLE], [-94, -66], [-122, -94], [-CHANCEL_ANGLE, -122]] as const) {
      const { angle, distance } = chord(a0, a1, PIER_RADIUS);
      hang(polar(angle, distance - 0.62, 9 - BANNER.height / 2), (angle * Math.PI) / 180 + Math.PI);
    }
    for (const sign of [-1, 1]) hang(new Vector3(sign * CHANCEL.x, 8.1 - BANNER.height / 2, CHANCEL.z + 1.05 * CHANCEL.scale), 0, 0.95);
  }
  {
    const seals = puritySeals(random);
    keep(seals.wax); keep(seals.paper);
    for (const p of piers) {
      const inward = p.position.clone().setY(0).normalize().multiplyScalar(-0.78 * p.scale);
      const yaw = Math.atan2(inward.x, inward.z);
      const at = p.position.clone().add(inward);
      mesh(placed(seals.wax, at, [0, yaw, 0], p.scale), sealWax, opaque, false, false);
      mesh(placed(seals.paper, at, [0, yaw, 0], p.scale), parchment, opaque, false, false);
    }
  }

  /* Coronae and the armillary (they lift away for the hall) ─────────────── */
  const hanging = new Group();
  {
    const lights: Candle[] = [];
    for (const [x, y, z, r] of [[-8.2, 11.6, -4.5, 1.35], [8.2, 11.6, -4.5, 1.35], [-6.4, 14.6, -10.5, 1.15], [6.4, 14.6, -10.5, 1.15]] as const) {
      mesh(corona(lights, new Vector3(x, y, z), r, random), iron, hanging, false, false);
    }
    const set = candleSet(lights, 0, wax, flame, random);
    keep(set);
    hanging.add(set.sticks, set.flames);
  }
  opaque.add(hanging);
  const sphere = new Group();
  // Gilded and lit from within: the armillary must read against the shafts of light behind it.
  const gilt = keep(brassMaterial(0.3, '#d2a457'));
  gilt.emissive.set('#3a2406');
  const hoops = armillary().map((geometry, i) => {
    const hoop = mesh(geometry, i === 1 ? brassDim : gilt, sphere, false, false);
    hoop.rotation.set([1.3, 0.45, 1.92][i], 0, [0, 0.9, -0.6][i]);
    return hoop;
  });
  sphere.position.set(0, ARMILLARY_Y, 0);
  opaque.add(sphere);

  /* Servo-skulls ────────────────────────────────────────────────────────── */
  const skulls = [
    { base: new Vector3(-7.4, 3.9, 0.6), phase: 0.3 },
    { base: new Vector3(7.2, 5.2, -3.8), phase: 2.4 },
    { base: new Vector3(-4.4, 8.6, -8.5), phase: 4.1 },
  ].map(({ base, phase }) => {
    const parts = servoSkull();
    const group = new Group();
    mesh(parts.bone, bone, group);
    mesh(parts.dark, dark, group, false, false);
    mesh(parts.lens, lens, group, false, false);
    mesh(parts.brass, brass, group, false, false);
    mesh(parts.paper, parchment, group, false, false);
    group.scale.setScalar(1.35);
    opaque.add(group);
    return { group, base, phase };
  });

  /* Light columns under each lens ───────────────────────────────────────── */
  const columnGeometry = keep(new CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0));
  const columns = new InstancedMesh(columnGeometry, keep(lightColumnMaterial(shared)), MAX_MEDALLIONS);
  columns.frustumCulled = false;
  const glowAttribute = new InstancedBufferAttribute(new Float32Array(MAX_MEDALLIONS), 1);
  columnGeometry.setAttribute('aGlow', glowAttribute);
  for (let i = 0; i < MAX_MEDALLIONS; i++) columns.setColorAt(i, new Color(1, 0.75, 0.4));
  fx.add(columns);

  const hololith = createHololith(settings.tier, random, shared.uTime, shared.uPixelRatio);
  keep(hololith);
  fx.add(hololith.group);

  const outside = buildOutside(renderer, settings.tier);
  keep(outside);
  opaque.add(outside.group);

  /* Per frame ───────────────────────────────────────────────────────────── */
  const firePos = new Vector3(0, 3, 0);
  const fireColor = new Vector3(1, 0.55, 0.2);
  const matrix = new Matrix4();
  const identity = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  let ringKey = '';

  const placeRings = (s: WorldState) => {
    const key = s.medallions.map(m => `${m.x.toFixed(2)},${m.z.toFixed(2)},${m.radius.toFixed(2)},${m.visible.toFixed(2)}`).join('|');
    if (key === ringKey) return;
    ringKey = key;
    for (let i = 0; i < MAX_MEDALLIONS; i++) {
      const m = s.medallions[i];
      for (let k = 0; k < RING; k++) {
        const index = candlesticks.spareStart + i * RING + k;
        if (!m || m.visible <= 0.01) { candlesticks.set(index, null); continue; }
        const a = ((k + 0.5) / RING) * Math.PI * 2;
        const r = m.radius * 1.32;
        candlesticks.set(index, {
          x: m.x + Math.sin(a) * r, y: 0, z: m.z + Math.cos(a) * r,
          height: (0.08 + ((k * 7) % 5) * 0.035) * m.visible, flame: 0.06 * m.visible,
        });
      }
    }
    candlesticks.commit();
  };

  const update = (s: WorldState) => {
    const t = s.time;
    shared.uTime.value = t;
    const flicker = 0.84 + 0.09 * Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1.2) + 0.05 * Math.sin(t * 13.7 + 0.4) + 0.04 * Math.sin(t * 0.7);
    const energy = flicker * (1 + s.flare * 0.7);
    fireLight.intensity = 62 * energy;
    fireLight.position.set(Math.sin(t * 2.3) * 0.12, 3.4 + Math.sin(t * 3.7) * 0.1 + s.flare * 0.5, Math.cos(t * 1.9) * 0.12);
    shared.uFireLight.value = energy;
    shared.uFirePos.value.copy(fireLight.position);
    firePos.copy(fireLight.position);
    fire.uniforms.uFlare.value = s.flare;
    fire.uniforms.uIntensity.value = (1.12 + 0.18 * flicker) * (1 + s.flare * 0.4);
    embers.uniforms.uFlare.value = s.flare;
    psy.emissiveIntensity = 0.55 + 0.55 * flicker + s.flare * 0.9;
    hololith.update(s.hall, s.flare);

    floor.uniforms.uTime.value = t;
    floor.uniforms.uHall.value = s.hall;
    for (let i = 0; i < MAX_MEDALLIONS; i++) {
      const m = s.medallions[i];
      const target = floor.uniforms.uMedallion.value[i] as Vector4;
      if (!m || m.visible <= 0.001) {
        target.set(0, 0, 0, 0);
        glowAttribute.setX(i, 0);
        continue;
      }
      target.set(m.x, m.z, m.radius * m.visible, m.glow);
      floor.uniforms.uMedallionColor.value[i].set(m.color.r, m.color.g, m.color.b);
      floor.uniforms.uLeyGlow.value[i] = m.ley * m.visible;
      matrix.compose(position.set(m.x, 0, m.z), identity, scale.set(m.radius * 0.46, m.height * m.visible, m.radius * 0.46));
      columns.setMatrixAt(i, matrix);
      columns.setColorAt(i, m.color);
      glowAttribute.setX(i, (0.22 + m.glow * 0.95) * m.visible * s.hall);
    }
    columns.instanceMatrix.needsUpdate = true;
    if (columns.instanceColor) columns.instanceColor.needsUpdate = true;
    glowAttribute.needsUpdate = true;
    placeRings(s);

    // The armillary and the coronae hang over the title and rise out of the hall's view.
    const lift = s.hall;
    hanging.position.y = lift * 12;
    hanging.visible = lift < 0.96;
    sphere.position.y = ARMILLARY_Y + lift * 10;
    sphere.visible = lift < 0.96;
    hoops[0].rotation.y = t * 0.06;
    hoops[1].rotation.y = -t * 0.047;
    hoops[2].rotation.y = t * 0.036;

    for (const skull of skulls) {
      const p = t * 0.23 + skull.phase;
      skull.group.position.set(skull.base.x + Math.sin(p) * 0.7, skull.base.y + Math.sin(p * 2.3) * 0.18, skull.base.z + Math.cos(p * 0.8) * 0.6);
      skull.group.rotation.set(Math.sin(p * 1.7) * 0.08, Math.atan2(-skull.group.position.x, -skull.group.position.z + 8) + Math.sin(p * 0.9) * 0.25, 0);
    }

    const size = shared.uResolution.value;
    outside.update(t, s.flare, s.hall, shared.uPixelRatio.value, size.x, size.y);
  };

  let mirrorHidden: Object3D[] = [];
  const setMirror = (on: boolean) => {
    if (on) {
      mirrorHidden = [floorMesh];
      floorMesh.visible = false;
      fire.uniforms.uSteps.value = Math.max(12, Math.round(settings.fireSteps * 0.5));
    } else {
      for (const o of mirrorHidden) o.visible = true;
      mirrorHidden = [];
      fire.uniforms.uSteps.value = settings.fireSteps;
    }
  };

  return {
    scenes: { opaque, fire: fireScene, crystal: crystalScene, fx },
    shared,
    sun,
    fireLight,
    floor: floor.uniforms,
    crystalUniforms: [],
    firePos,
    fireColor,
    update,
    setMirror,
    setSceneDepth: texture => {
      fire.uniforms.tSceneDepth.value = texture;
      fire.uniforms.uDepthOn.value = texture ? 1 : 0;
    },
    setEnvironment: (_cube, pmrem) => {
      opaque.environment = pmrem;
      opaque.environmentIntensity = 1.7;
    },
    setCapture: () => {},
    applyQuality: q => {
      settings = q;
      fire.uniforms.uSteps.value = q.fireSteps;
      emberGeometry.setDrawRange(0, q.embers);
      moteGeometry.setDrawRange(0, q.motes);
      hololith.setCount(q.tier);
    },
    prepare: () => outside.prepare(),
    dispose: () => {
      for (const d of disposables) d.dispose();
      disposables.length = 0;
      for (const s of [opaque, fireScene, crystalScene, fx]) s.clear();
    },
  };
}
