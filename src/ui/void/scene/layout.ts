import { Vector3 } from 'three';

/**
 * Ground plan of the 星炬圣殿 (night sanctum): a gothic crossing aboard a void
 * ship. Metres, y up, the brazier at the origin. The title camera stands at +z
 * and looks down the nave at the great window (-z). Angles are degrees from +z
 * toward +x.
 */

export const FLOOR_RADIUS = 19;

/** Arcade ring: clustered piers, pointed arches, clerestory, then the vault. */
export const PIER_RADIUS = 12.6;
export const PIER_ANGLES = [-122, -94, -66, -38, 38, 66, 94, 122] as const;
export const ARCH_SPRING = 7.6;
export const CLERESTORY = { bottom: 13.6, top: 18 } as const;
export const VAULT: ReadonlyArray<readonly [number, number]> = [[12.6, 18], [11.7, 22.2], [9.2, 25.8], [5.8, 28.2], [2.8, 29.2]];

/** The two great piers that carry the chancel arch in front of the window. */
export const CHANCEL = { x: 10.6, z: -13.6, scale: 1.18 } as const;
export const CHANCEL_ANGLE = (Math.atan2(CHANCEL.x, CHANCEL.z) * 180) / Math.PI;

/** Aisle wall behind the arcade, with the side lancets. */
export const WALL_RADIUS = 16.8;
export const WALL_HEIGHT = 14;
export const LANCET = { halfWidth: 1.35, sill: 2.4, spring: 9.2 } as const;

/** The great window wall beyond the chancel. */
export const GREAT_WALL_Z = -15.6;
export const GREAT_WINDOW = { halfWidth: 7.5, sill: 0.9, spring: 9.5 } as const;

export const DAIS_TOP = 0.6;
export const BRAZIER_BASE = new Vector3(0, 1.62, 0);
export const BRAZIER_FIRE = { radius: 1.04, height: 3.35 } as const;

/** Toward the system's sun, which rises behind the planet outside the great window. */
export const SUN_DIR = new Vector3(-0.2, 0.41, -0.89).normalize();

export const polar = (angle: number, radius: number, y = 0) =>
  new Vector3(Math.sin((angle * Math.PI) / 180) * radius, y, Math.cos((angle * Math.PI) / 180) * radius);
