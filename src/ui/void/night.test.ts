import { describe,expect,test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { estimateHallLayout,finiteLayout,medallionsFor } from '../dawn/scene/rig';
import type { HallLayout } from '../dawn/scene/sceneBus';
import { NIGHT_PRESET } from './preset';

const read = (relativePath: string) => readFileSync(new URL(relativePath, import.meta.url), 'utf8');

/** Every GLSL template literal of a source file, comments removed. */
const shadersOf = (source: string) =>
  [...source.matchAll(/\/\* glsl \*\/ `([\s\S]*?)`/g)].map((match) => match[1]!.replace(/\/\/[^\n]*/g, ''));

/**
 * Screen-derivative calls that are not at the top level of main(): in a helper,
 * a branch or a loop. A snippet without main() is one that gets pasted into the
 * top level of a three.js material's main().
 */
function nestedDerivatives(glsl: string): number {
  const wholeShader = /\bvoid\s+main\s*\(/.test(glsl);
  let nested = 0;
  let blockStart = 0;
  const opened: boolean[] = [];
  for (const match of glsl.matchAll(/[{}]|\b(?:dFdx|dFdy|fwidth)\s*\(/g)) {
    if (match[0] === '{') {
      opened.push(opened.length === 0 && /\bvoid\s+main\s*\(\s*\)\s*$/.test(glsl.slice(blockStart, match.index)));
      blockStart = match.index + 1;
    } else if (match[0] === '}') {
      opened.pop();
      blockStart = match.index + 1;
    } else if (wholeShader ? !(opened.length === 1 && opened[0]) : opened.length !== 0) {
      nested++;
    }
  }
  return nested;
}

const VIEWPORTS: Array<[number, number]> = [[1440, 900], [1920, 1080], [2560, 1080], [1366, 768], [844, 390], [390, 844], [768, 1024]];

describe('night scene framing', () => {
  test('title and hall give finite cameras and medallions on common screens', () => {
    for (const [width, height] of VIEWPORTS) {
      const layout = estimateHallLayout(width, height);
      expect(finiteLayout(layout)).toBe(true);
      const hall = NIGHT_PRESET.hallPose(layout, width, height);
      for (const pose of [NIGHT_PRESET.homePose(width, height), hall]) {
        for (const value of [...pose.position.toArray(), ...pose.target.toArray(), pose.fov, pose.shift.x, pose.shift.y]) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
      const medallions = medallionsFor(layout, hall, width, height);
      expect(medallions.length).toBe(layout.slots.length);
      for (const medallion of medallions) {
        expect(Number.isFinite(medallion.x) && Number.isFinite(medallion.z)).toBe(true);
        expect(medallion.radius).toBeGreaterThan(0);
      }
    }
  });

  test('a layout carrying NaN is rejected instead of turning the camera into NaN', () => {
    const layout = estimateHallLayout(1440, 900);
    const broken: HallLayout[] = [
      { ...layout, core: Number.NaN },
      { ...layout, coreX: Number.POSITIVE_INFINITY },
      { ...layout, slots: layout.slots.map((slot, index) => (index === 2 ? { ...slot, y: Number.NaN } : slot)) },
    ];
    for (const candidate of broken) expect(finiteLayout(candidate)).toBe(false);
    // What the guard protects against: a NaN core size reaches the camera position.
    expect(Number.isNaN(NIGHT_PRESET.hallPose(broken[0]!, 1440, 900).position.y)).toBe(true);
    expect(read('../dawn/scene/engine.ts')).toContain('if (layout && !finiteLayout(layout)) return;');
  });
});

describe('night scene shaders', () => {
  // One NaN pixel spreads through every bloom level and shows up as a large black block.
  test('the night frame is read through the NaN guard', () => {
    expect(NIGHT_PRESET.pipeline.guard).toBe(true);
    const pipeline = read('../dawn/scene/pipeline.ts');
    expect(pipeline).toContain('vec3 tap(vec2 uv) { return finite(texture(tSrc, uv).rgb); }');
    expect(pipeline).toContain('vec3 bloom = finite(texture(tBloom, uv).rgb);');
    expect(pipeline).toContain('vec3 c = finite(hdr) + bloom * uBloom;');
    expect(pipeline).toContain('outColor = vec4(finite(c * v.a + v.rgb), 1.);');
  });

  // Windows (ANGLE → D3D) reports a division by zero for a weight summed in a loop that may break at once.
  test('fractal noise is normalised without a weight summed in the loop', () => {
    const glsl = read('./scene/glsl.ts');
    expect(glsl).not.toMatch(/return v \/ w/);
    expect(glsl).toContain('max(1. - exp2(-float(octaves)), .5)');
  });

  // In a branch, a loop or a helper called from one, screen derivatives are undefined (and the
  // D3D compiler warns), so every night shader takes them at the top level of main().
  test('screen derivatives are only taken at the top level of main()', () => {
    expect(nestedDerivatives('float f(float y) { return fwidth(y); }\nvoid main() { float b = dFdx(q); if (b > 0.) { b = fwidth(b); } }')).toBe(2);
    expect(nestedDerivatives('float a = fwidth(q); { float b = fwidth(a); }')).toBe(1);
    const files = ['materials', 'hololith', 'outside', 'planet', 'ship', 'stars', 'sky'];
    const shaders = files.flatMap((file) => shadersOf(read(`./scene/${file}.ts`)));
    expect(shaders.length).toBeGreaterThan(20);
    for (const shader of shaders) expect(nestedDerivatives(shader)).toBe(0);
  });
});
