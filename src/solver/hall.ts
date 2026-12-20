import type { Hall, HallFeature, Table } from './types';

/**
 * Raw thermal field at a point in the hall.
 * Heaters add a gaussian bump of warmth, doors and windows subtract a
 * (wider) gaussian "draught" plume. The stage lights add a little heat.
 */
export function rawWarmthAt(hall: Hall, x: number, z: number): number {
  let w = 0;
  for (const f of hall.features) {
    const dx = x - f.x;
    const dz = z - f.z;
    const d2 = dx * dx + dz * dz;
    const s = f.strength ?? 1;
    if (f.kind === 'heater') w += 0.55 * s * Math.exp(-d2 / (2 * 5.5 * 5.5));
    else if (f.kind === 'door' || f.kind === 'entrance') w -= 0.6 * s * Math.exp(-d2 / (2 * 8 * 8));
    else if (f.kind === 'window') w -= 0.35 * s * Math.exp(-d2 / (2 * 6 * 6));
    else if (f.kind === 'stage') w += 0.12 * s * Math.exp(-d2 / (2 * 7 * 7));
  }
  // Outer walls lose heat a little: cooler near the perimeter.
  const ex = Math.min(hall.width / 2 - Math.abs(x), hall.depth / 2 - Math.abs(z));
  w -= 0.12 * Math.exp(-Math.max(ex, 0) / 3);
  return w;
}

export interface WarmthField {
  min: number;
  max: number;
  /** Normalised 0..1 warmth for a raw value. */
  norm: (raw: number) => number;
  byTable: Record<string, number>;
}

/** Normalised warmth per table (0 = coldest table, 1 = warmest table). */
export function computeWarmth(hall: Hall): WarmthField {
  const raw = hall.tables.map((t) => rawWarmthAt(hall, t.x, t.z));
  const min = Math.min(...raw);
  const max = Math.max(...raw);
  const span = Math.max(max - min, 1e-6);
  const norm = (r: number) => Math.min(1, Math.max(0, (r - min) / span));
  const byTable: Record<string, number> = {};
  hall.tables.forEach((t, i) => (byTable[t.id] = norm(raw[i])));
  return { min, max, norm, byTable };
}

export function stageOf(hall: Hall): HallFeature | undefined {
  return hall.features.find((f) => f.kind === 'stage');
}

export function distance(a: { x: number; z: number }, b: { x: number; z: number }) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Describe the nearest notable feature to a table, for explanations. */
export function nearestFeature(hall: Hall, t: Table, kinds: HallFeature['kind'][]) {
  let best: HallFeature | undefined;
  let bd = Infinity;
  for (const f of hall.features) {
    if (!kinds.includes(f.kind)) continue;
    const d = distance(t, f);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  return best ? { feature: best, d: bd } : undefined;
}

/**
 * The default venue: a winter banquet hall, 48m x 40m.
 * Mandap/stage at the back (north), main entrance at the front (south),
 * a row of old windows on the west wall, a catering door on the east wall,
 * and six patio heaters. 46 round tables, 8 of them accessible.
 */
export function defaultHall(): Hall {
  const W = 48;
  const D = 40;
  const features: HallFeature[] = [
    { id: 'stage', kind: 'stage', label: 'Mandap & stage', x: 0, z: -16.5, w: 16, d: 6, strength: 1 },
    { id: 'entrance', kind: 'entrance', label: 'Main entrance', x: 0, z: D / 2, w: 5, strength: 1.1, rot: 0 },
    { id: 'door-e', kind: 'door', label: 'Catering door', x: W / 2, z: 7, w: 3, strength: 0.9, rot: Math.PI / 2 },
    { id: 'win-1', kind: 'window', label: 'West window 1', x: -W / 2, z: -11, w: 4, strength: 0.9, rot: Math.PI / 2 },
    { id: 'win-2', kind: 'window', label: 'West window 2', x: -W / 2, z: -1, w: 4, strength: 1, rot: Math.PI / 2 },
    { id: 'win-3', kind: 'window', label: 'West window 3', x: -W / 2, z: 9, w: 4, strength: 1, rot: Math.PI / 2 },
    { id: 'heater-1', kind: 'heater', label: 'Heater A', x: -11.75, z: -8.5, strength: 1 },
    { id: 'heater-2', kind: 'heater', label: 'Heater B', x: 11.75, z: -8.5, strength: 1 },
    { id: 'heater-3', kind: 'heater', label: 'Heater C', x: 0, z: 2, strength: 1.1 },
    { id: 'heater-4', kind: 'heater', label: 'Heater D', x: 11.75, z: 7, strength: 0.9 },
    { id: 'heater-5', kind: 'heater', label: 'Heater E', x: -6.25, z: 12, strength: 0.9 },
    { id: 'heater-6', kind: 'heater', label: 'Heater F', x: 6.25, z: 12, strength: 0.9 },
  ];

  const tables: Table[] = [];
  // Two short rows flanking the dance floor (in front of the stage).
  const sideCols = [-20, -14.5, -9, 9, 14.5, 20];
  for (const z of [-11, -6]) for (const x of sideCols) tables.push(mk(x, z));
  // Four full rows across the hall.
  const fullCols = [-20, -14.5, -9, -3.5, 3.5, 9, 14.5, 20];
  for (const z of [-0.5, 4.5, 9.5, 14.5]) for (const x of fullCols) tables.push(mk(x, z));
  // Two tables tucked into the dance-floor wings near the stage.
  tables.push(mk(-3.5, -6), mk(3.5, -6));

  // Accessible tables: the eight closest to the main entrance (step-free route).
  const entrance = features[1];
  const byDist = [...tables].sort((a, b) => distance(a, entrance) - distance(b, entrance));
  byDist.slice(0, 8).forEach((t) => (t.accessible = true));

  // Label tables front-to-back, left-to-right like a real seating chart.
  tables
    .sort((a, b) => a.z - b.z || a.x - b.x)
    .forEach((t, i) => {
      t.id = `T${i + 1}`;
      t.label = `Table ${i + 1}`;
    });

  return { name: 'Sheesh Mahal Banquets — Winter Hall', width: W, depth: D, tables, features };

  function mk(x: number, z: number): Table {
    return { id: '', label: '', x, z, seats: 10, accessible: false };
  }
}
