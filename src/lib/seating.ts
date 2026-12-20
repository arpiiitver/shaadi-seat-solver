import type { Guest, Hall, Plan, Problem, Table } from '../solver/types';

export const TABLE_RADIUS = 1.25;
export const CHAIR_RADIUS = 2.0;

export interface SeatInfo {
  tableId: string;
  seat: number; // 0-based
  x: number;
  z: number;
  /** angle from table centre to seat */
  angle: number;
}

export function seatXZ(t: Table, seat: number, r = CHAIR_RADIUS) {
  const angle = (seat / t.seats) * Math.PI * 2 + Math.PI / t.seats;
  return { x: t.x + Math.cos(angle) * r, z: t.z + Math.sin(angle) * r, angle };
}

const AGE_ORDER = { elder: 0, adult: 1, child: 2, infant: 3 } as const;

/** Deterministic seat numbers: families sit contiguously, elders first. */
export function seatMap(problem: Problem, plan?: Plan): Map<string, SeatInfo> {
  const out = new Map<string, SeatInfo>();
  if (!plan) return out;
  const tables = new Map(problem.hall.tables.map((t) => [t.id, t]));
  const byTable = new Map<string, Guest[]>();
  for (const g of problem.guests) {
    const t = plan.assignment[g.id];
    if (!t || !tables.has(t)) continue;
    if (!byTable.has(t)) byTable.set(t, []);
    byTable.get(t)!.push(g);
  }
  for (const [tid, gs] of byTable) {
    const t = tables.get(tid)!;
    gs.sort((a, b) => a.familyId.localeCompare(b.familyId) || AGE_ORDER[a.age] - AGE_ORDER[b.age] || a.id.localeCompare(b.id));
    gs.forEach((g, i) => {
      const seat = i % t.seats;
      const p = seatXZ(t, seat);
      out.set(g.id, { tableId: tid, seat, ...p });
    });
  }
  return out;
}

export function tableOccupancy(problem: Problem, plan?: Plan) {
  const occ: Record<string, number> = {};
  if (!plan) return occ;
  for (const g of problem.guests) {
    const t = plan.assignment[g.id];
    if (t) occ[t] = (occ[t] ?? 0) + 1;
  }
  return occ;
}

export function warmthColor(w: number): string {
  // cold blue -> violet -> amber -> hot yellow
  const stops: [number, [number, number, number]][] = [
    [0, [56, 132, 255]],
    [0.35, [139, 92, 246]],
    [0.65, [246, 140, 35]],
    [1, [255, 214, 92]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (w <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      const k = (w - a) / (b - a);
      const c = ca.map((v, j) => Math.round(v + (cb[j] - v) * k));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return 'rgb(255,214,92)';
}

export const SIDE_COLOR: Record<Guest['side'], string> = { bride: '#f472b6', groom: '#38bdf8', both: '#a78bfa' };
export const AGE_COLOR: Record<Guest['age'], string> = { elder: '#f6a623', adult: '#cbd5e1', child: '#34d399', infant: '#fb7185' };

export function guestTags(g: Guest): string[] {
  const t: string[] = [];
  if (g.vip) t.push('VIP');
  if (g.wheelchair) t.push('Wheelchair');
  if (g.age === 'elder') t.push('Grandparent');
  if (g.age === 'infant') t.push('Infant');
  if (g.age === 'child') t.push('Child');
  return t;
}

export function hallBounds(h: Hall) {
  return { minX: -h.width / 2, maxX: h.width / 2, minZ: -h.depth / 2, maxZ: h.depth / 2 };
}
