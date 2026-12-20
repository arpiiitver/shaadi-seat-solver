/**
 * The seating engine.
 *
 *  1. Guests are grouped into *units* (a family, merged with any "must sit
 *     together" requests; oversized units are split into table-sized chunks).
 *  2. Every table gets a normalised warmth score from the hall's thermal field.
 *  3. A priority-ordered greedy pass seats the most constrained / most
 *     vulnerable units first (wheelchair users, then grandparents & infants),
 *     which settles the fight for the warm tables fairly.
 *  4. Simulated annealing (unit moves + unit swaps) polishes the plan. Cost
 *     is decomposed per table so each move is evaluated in O(table size).
 *  5. In repair mode (late RSVP) the existing plan is the starting point and
 *     each moved guest costs a penalty, so the engine finds the smallest set
 *     of changes that still gives the newcomers a good seat.
 */
import { computeWarmth, distance, stageOf } from './hall';
import { rng } from './rng';
import type { Assignment, Guest, Problem, Table } from './types';

export const HARD = 1000;

// Soft-cost weights. Tuned so hard rules always dominate, then warmth for
// the vulnerable, then VIP proximity, then social niceties.
const W = {
  warmElder: 6,
  warmInfant: 5,
  warmWheelchair: 1.5,
  warmChild: 0.6,
  warmAdult: 0.25,
  warmScale: 4,
  vip: 8,
  sideMix: 0.6,
  lonelyLanguage: 0.5,
  lonelyChild: 1.5,
  lonelyTable: 4,
};

export interface Unit {
  id: string;
  guests: number[]; // indices into problem.guests
  size: number;
  wheelchairs: number;
  elders: number;
  infants: number;
  kids: number;
  vips: number;
  bride: number;
  groom: number;
  langs: [number, number][]; // [languageIndex, count]
  familyIds: string[];
  warmNeed: number;
}

export interface Model {
  problem: Problem;
  units: Unit[];
  tables: Table[];
  warmth: number[];
  unitOfGuest: number[];
  apartUnits: Set<number>[];
  /** unit -> table -> static cost (warmth, vip, accessibility, move penalty) */
  unitTable: Float64Array;
  /** Guest pairs that can never be satisfied (same unit). */
  impossibleApart: [string, string][];
  langCount: number;
}

function guestWarmWeight(g: Guest) {
  let w = g.age === 'elder' ? W.warmElder : g.age === 'infant' ? W.warmInfant : g.age === 'child' ? W.warmChild : W.warmAdult;
  if (g.wheelchair) w += W.warmWheelchair;
  return w;
}

export function buildModel(problem: Problem, base?: Assignment, movePenalty = 3): Model {
  const { guests, hall, constraints } = problem;
  const tables = hall.tables;
  const warmField = computeWarmth(hall);
  const warmth = tables.map((t) => warmField.byTable[t.id]);
  const idx = new Map(guests.map((g, i) => [g.id, i]));

  // --- union-find: families + together groups ---
  const parent = guests.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  const famFirst = new Map<string, number>();
  guests.forEach((g, i) => {
    const f = famFirst.get(g.familyId);
    if (f === undefined) famFirst.set(g.familyId, i);
    else union(i, f);
  });
  for (const grp of constraints.together) {
    const ids = grp.map((id) => idx.get(id)).filter((x): x is number => x !== undefined);
    for (let k = 1; k < ids.length; k++) union(ids[0], ids[k]);
  }
  const groups = new Map<number, number[]>();
  guests.forEach((_, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(i);
  });

  // --- split oversized groups into table-sized chunks ---
  const maxSeats = Math.max(...tables.map((t) => t.seats));
  const accSeats = Math.max(0, ...tables.filter((t) => t.accessible).map((t) => t.seats));
  const langIndex = new Map<string, number>();
  const units: Unit[] = [];
  for (const members of groups.values()) {
    const hasWc = members.some((i) => guests[i].wheelchair);
    const cap = hasWc && accSeats > 0 ? Math.min(maxSeats, accSeats) : maxSeats;
    // wheelchair users and elders first so they land in the same chunk
    const sorted = [...members].sort((a, b) => rank(guests[a]) - rank(guests[b]));
    const chunks = Math.ceil(sorted.length / cap);
    const per = Math.ceil(sorted.length / chunks);
    for (let c = 0; c < chunks; c++) units.push(mkUnit(sorted.slice(c * per, (c + 1) * per)));
  }
  function rank(g: Guest) {
    return g.wheelchair ? 0 : g.age === 'elder' ? 1 : g.age === 'infant' ? 2 : g.age === 'child' ? 3 : 4;
  }
  function mkUnit(gs: number[]): Unit {
    const langs = new Map<number, number>();
    const u: Unit = {
      id: `U${units.length + 1}`, guests: gs, size: gs.length, wheelchairs: 0, elders: 0, infants: 0, kids: 0, vips: 0,
      bride: 0, groom: 0, langs: [], familyIds: [], warmNeed: 0,
    };
    const fams = new Set<string>();
    for (const i of gs) {
      const g = guests[i];
      if (g.wheelchair) u.wheelchairs++;
      if (g.age === 'elder') u.elders++;
      if (g.age === 'infant') u.infants++;
      if (g.age === 'child') u.kids++;
      if (g.vip) u.vips++;
      if (g.side === 'bride') u.bride++;
      if (g.side === 'groom') u.groom++;
      const l = g.language ?? 'Hindi';
      if (!langIndex.has(l)) langIndex.set(l, langIndex.size);
      const li = langIndex.get(l)!;
      langs.set(li, (langs.get(li) ?? 0) + 1);
      fams.add(g.familyId);
      u.warmNeed += guestWarmWeight(g);
    }
    u.langs = [...langs.entries()];
    u.familyIds = [...fams];
    return u;
  }

  const unitOfGuest = new Array<number>(guests.length);
  units.forEach((u, ui) => u.guests.forEach((g) => (unitOfGuest[g] = ui)));

  // --- apart constraints between units ---
  const apartUnits = units.map(() => new Set<number>());
  const impossibleApart: [string, string][] = [];
  for (const [a, b] of constraints.apart) {
    const ia = idx.get(a), ib = idx.get(b);
    if (ia === undefined || ib === undefined) continue;
    const ua = unitOfGuest[ia], ub = unitOfGuest[ib];
    if (ua === ub) impossibleApart.push([a, b]);
    else {
      apartUnits[ua].add(ub);
      apartUnits[ub].add(ua);
    }
  }

  // --- static unit x table costs ---
  const stage = stageOf(hall);
  const maxD = Math.hypot(hall.width, hall.depth);
  const T = tables.length;
  const unitTable = new Float64Array(units.length * T);
  units.forEach((u, ui) => {
    let baseTable: string | undefined;
    if (base) {
      const votes = new Map<string, number>();
      for (const gi of u.guests) {
        const t = base[guests[gi].id];
        if (t) votes.set(t, (votes.get(t) ?? 0) + 1);
      }
      let best = 0;
      for (const [t, v] of votes) if (v > best) (best = v), (baseTable = t);
    }
    tables.forEach((t, ti) => {
      let c = 0;
      if (u.wheelchairs && !t.accessible) c += HARD * u.wheelchairs;
      c += u.warmNeed * (1 - warmth[ti]) * W.warmScale;
      if (u.vips && stage) c += (u.vips * W.vip * distance(t, stage)) / maxD;
      if (baseTable && baseTable !== t.id) {
        let moved = 0;
        for (const gi of u.guests) if (base![guests[gi].id] === baseTable) moved++;
        c += moved * movePenalty;
      }
      unitTable[ui * T + ti] = c;
    });
  });

  return { problem, units, tables, warmth, unitOfGuest, apartUnits, unitTable, impossibleApart, langCount: langIndex.size };
}

/** Mutable search state with per-table cost caching. */
export class State {
  tableOf: Int32Array;
  members: number[][];
  size: Int32Array;
  cost: Float64Array;
  private langScratch: Int32Array;
  constructor(public m: Model) {
    this.tableOf = new Int32Array(m.units.length).fill(-1);
    this.members = m.tables.map(() => []);
    this.size = new Int32Array(m.tables.length);
    this.cost = new Float64Array(m.tables.length);
    this.langScratch = new Int32Array(Math.max(1, m.langCount));
  }

  /** Cost of table ti if it held exactly `us`. */
  tableCost(ti: number, us: number[]): number {
    if (us.length === 0) return 0;
    const m = this.m;
    const T = m.tables.length;
    const t = m.tables[ti];
    let c = 0, n = 0, bride = 0, groom = 0, kids = 0;
    const ls = this.langScratch;
    for (const ui of us) {
      const u = m.units[ui];
      c += m.unitTable[ui * T + ti];
      n += u.size;
      bride += u.bride;
      groom += u.groom;
      kids += u.kids;
      for (const [l, k] of u.langs) ls[l] += k;
    }
    if (n > t.seats) c += HARD * (n - t.seats);
    for (let a = 0; a < us.length; a++) {
      const ap = m.apartUnits[us[a]];
      if (ap.size) for (let b = a + 1; b < us.length; b++) if (ap.has(us[b])) c += HARD;
    }
    c += W.sideMix * Math.min(bride, groom);
    if (kids === 1) c += W.lonelyChild;
    if (n < 4) c += W.lonelyTable;
    for (const ui of us) for (const [l] of m.units[ui].langs) {
      if (ls[l] === 1) c += W.lonelyLanguage;
    }
    for (const ui of us) for (const [l] of m.units[ui].langs) ls[l] = 0;
    return c;
  }

  place(ui: number, ti: number) {
    this.tableOf[ui] = ti;
    this.members[ti].push(ui);
    this.size[ti] += this.m.units[ui].size;
    this.cost[ti] = this.tableCost(ti, this.members[ti]);
  }
  remove(ui: number) {
    const ti = this.tableOf[ui];
    if (ti < 0) return;
    const arr = this.members[ti];
    arr.splice(arr.indexOf(ui), 1);
    this.size[ti] -= this.m.units[ui].size;
    this.cost[ti] = this.tableCost(ti, arr);
    this.tableOf[ui] = -1;
  }
  total() {
    let s = 0;
    for (const c of this.cost) s += c;
    return s;
  }
  snapshot() {
    return Int32Array.from(this.tableOf);
  }
  load(snap: Int32Array) {
    this.members = this.m.tables.map(() => []);
    this.size.fill(0);
    snap.forEach((ti, ui) => {
      this.tableOf[ui] = ti;
      if (ti >= 0) {
        this.members[ti].push(ui);
        this.size[ti] += this.m.units[ui].size;
      }
    });
    this.m.tables.forEach((_, ti) => (this.cost[ti] = this.tableCost(ti, this.members[ti])));
  }
  /** Cheapest table for an unplaced unit. */
  bestTableFor(ui: number): number {
    let best = -1, bestDelta = Infinity;
    for (let ti = 0; ti < this.m.tables.length; ti++) {
      const d = this.tableCost(ti, [...this.members[ti], ui]) - this.cost[ti];
      if (d < bestDelta) (bestDelta = d), (best = ti);
    }
    return best;
  }
  toAssignment(): Assignment {
    const a: Assignment = {};
    const { guests } = this.m.problem;
    this.m.units.forEach((u, ui) => {
      const ti = this.tableOf[ui];
      if (ti >= 0) for (const gi of u.guests) a[guests[gi].id] = this.m.tables[ti].id;
    });
    return a;
  }
}

/** Priority for the greedy pass: hardest-to-place and most vulnerable first. */
function priority(m: Model, ui: number) {
  const u = m.units[ui];
  return u.wheelchairs * 1e6 + m.apartUnits[ui].size * 1e4 + u.warmNeed * 100 + u.vips * 50 + u.size;
}

export interface AnnealResult {
  iterations: number;
  accepted: number;
  startCost: number;
  endCost: number;
}

export function anneal(s: State, iterations: number, seed: number, t0: number, t1: number): AnnealResult {
  const m = s.m;
  const r = rng(seed);
  const U = m.units.length, T = m.tables.length;
  let cur = s.total();
  const start = cur;
  let best = cur;
  let bestSnap = s.snapshot();
  let accepted = 0;
  const pair: number[] = [];
  for (let it = 0; it < iterations; it++) {
    const temp = t0 * Math.pow(t1 / t0, it / iterations);
    const ui = r.int(U);
    const from = s.tableOf[ui];
    if (r.chance(0.55)) {
      // --- move ---
      const to = r.int(T);
      if (to === from) continue;
      const fromList = s.members[from].filter((x) => x !== ui);
      pair.length = 0;
      pair.push(...s.members[to], ui);
      const cFrom = s.tableCost(from, fromList);
      const cTo = s.tableCost(to, pair);
      const delta = cFrom + cTo - s.cost[from] - s.cost[to];
      if (delta <= 0 || r.next() < Math.exp(-delta / temp)) {
        s.members[from] = fromList;
        s.members[to] = pair.slice();
        s.size[from] -= m.units[ui].size;
        s.size[to] += m.units[ui].size;
        s.cost[from] = cFrom;
        s.cost[to] = cTo;
        s.tableOf[ui] = to;
        cur += delta;
        accepted++;
      }
    } else {
      // --- swap ---
      const vi = r.int(U);
      const to = s.tableOf[vi];
      if (to === from) continue;
      const a = s.members[from].map((x) => (x === ui ? vi : x));
      const b = s.members[to].map((x) => (x === vi ? ui : x));
      const ca = s.tableCost(from, a);
      const cb = s.tableCost(to, b);
      const delta = ca + cb - s.cost[from] - s.cost[to];
      if (delta <= 0 || r.next() < Math.exp(-delta / temp)) {
        const d = m.units[vi].size - m.units[ui].size;
        s.members[from] = a;
        s.members[to] = b;
        s.size[from] += d;
        s.size[to] -= d;
        s.cost[from] = ca;
        s.cost[to] = cb;
        s.tableOf[ui] = to;
        s.tableOf[vi] = from;
        cur += delta;
        accepted++;
      }
    }
    if (cur < best - 1e-9) {
      best = cur;
      bestSnap = s.snapshot();
    }
  }
  s.load(bestSnap);
  return { iterations, accepted, startCost: start, endCost: s.total() };
}

/**
 * Ejection chains: for any unit still breaking a hard rule, try
 * "move it to table X and bump one group from X to its best other table".
 * Annealing alone rarely finds these because the first half is uphill.
 */
export function ejectionPass(s: State, rounds = 3): number {
  const m = s.m;
  const T = m.tables.length;
  let improved = 0;
  for (let round = 0; round < rounds; round++) {
    let any = false;
    for (let ui = 0; ui < m.units.length; ui++) {
      const from = s.tableOf[ui];
      if (from < 0 || s.cost[from] < HARD) continue;
      if (m.unitTable[ui * T + from] < HARD && !tableHasHardFor(s, from)) continue;
      let best = { delta: -1e-6, to: -1, v: -1, t3: -1 };
      const fromWithout = s.members[from].filter((x) => x !== ui);
      const cFrom = s.tableCost(from, fromWithout);
      for (let to = 0; to < T; to++) {
        if (to === from) continue;
        // plain move
        const plain = s.tableCost(to, [...s.members[to], ui]) + cFrom - s.cost[to] - s.cost[from];
        if (plain < best.delta) best = { delta: plain, to, v: -1, t3: -1 };
        for (const v of s.members[to]) {
          const toList = [...s.members[to].filter((x) => x !== v), ui];
          const cTo = s.tableCost(to, toList);
          for (let t3 = 0; t3 < T; t3++) {
            if (t3 === to) continue;
            const base3 = t3 === from ? fromWithout : s.members[t3];
            const c3 = s.tableCost(t3, [...base3, v]);
            const delta = t3 === from
              ? cTo + c3 - s.cost[to] - s.cost[from]
              : cTo + cFrom + c3 - s.cost[to] - s.cost[from] - s.cost[t3];
            if (delta < best.delta) best = { delta, to, v, t3 };
          }
        }
      }
      if (best.to >= 0) {
        s.remove(ui);
        if (best.v >= 0) {
          s.remove(best.v);
          s.place(best.v, best.t3);
        }
        s.place(ui, best.to);
        improved++;
        any = true;
      }
    }
    if (!any) break;
  }
  return improved;
}

function tableHasHardFor(s: State, ti: number) {
  const m = s.m;
  const t = m.tables[ti];
  return s.size[ti] > t.seats || s.members[ti].some((a) => s.members[ti].some((b) => m.apartUnits[a].has(b)));
}

export interface EngineResult {
  assignment: Assignment;
  model: Model;
  stats: AnnealResult & { ms: number; greedyCost: number };
}

/** Full solve from scratch. */
export function solveSeating(problem: Problem): EngineResult {
  const t = Date.now();
  const m = buildModel(problem);
  const s = new State(m);
  const order = m.units.map((_, i) => i).sort((a, b) => priority(m, b) - priority(m, a));
  for (const ui of order) s.place(ui, s.bestTableFor(ui));
  const greedyCost = s.total();
  const iters = problem.options?.iterations ?? Math.max(60_000, m.units.length * 1500);
  const stats = anneal(s, iters, problem.options?.seed ?? 7, 6, 0.02);
  if (ejectionPass(s)) anneal(s, Math.floor(iters / 4), (problem.options?.seed ?? 7) + 1, 0.5, 0.01);
  stats.endCost = s.total();
  return { assignment: s.toAssignment(), model: m, stats: { ...stats, greedyCost, ms: Date.now() - t } };
}

/**
 * Minimal-change repair: keep the existing plan, seat newcomers, and only
 * move people when it clearly pays off (each move costs `movePenalty`).
 */
export function repairSeating(problem: Problem, base: Assignment): EngineResult {
  const t = Date.now();
  const movePenalty = problem.options?.movePenalty ?? 3;
  const m = buildModel(problem, base, movePenalty);
  const s = new State(m);
  const tableIdx = new Map(m.tables.map((tb, i) => [tb.id, i]));
  const { guests } = problem;
  const newcomers: number[] = [];
  m.units.forEach((u, ui) => {
    const votes = new Map<number, number>();
    for (const gi of u.guests) {
      const ti = tableIdx.get(base[guests[gi].id] ?? '');
      if (ti !== undefined) votes.set(ti, (votes.get(ti) ?? 0) + 1);
    }
    if (votes.size === 0) newcomers.push(ui);
    else s.place(ui, [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  });
  newcomers.sort((a, b) => priority(m, b) - priority(m, a));
  for (const ui of newcomers) s.place(ui, s.bestTableFor(ui));
  const greedyCost = s.total();
  const iters = problem.options?.iterations ?? Math.max(40_000, m.units.length * 800);
  // Low temperature: polish locally, don't reshuffle the hall.
  ejectionPass(s);
  const stats = anneal(s, iters, problem.options?.seed ?? 11, 1.2, 0.01);
  ejectionPass(s);
  stats.endCost = s.total();
  return { assignment: s.toAssignment(), model: m, stats: { ...stats, greedyCost, ms: Date.now() - t } };
}
