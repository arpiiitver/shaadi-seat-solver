import { computeWarmth, distance, nearestFeature, stageOf } from './hall';
import type { Assignment, Metrics, Plan, Problem, Violation } from './types';

/** Input validation (first state of the workflow). Returns a list of errors. */
export function validateProblem(p: Problem): string[] {
  const errors: string[] = [];
  if (!p || !p.hall || !Array.isArray(p.guests)) return ['Problem must include a hall and a guests array.'];
  if (p.guests.length === 0) errors.push('Guest list is empty.');
  if (p.guests.length > 2000) errors.push('Guest list is larger than 2000 guests.');
  if (!p.hall.tables?.length) errors.push('Hall has no tables.');
  const ids = new Set<string>();
  for (const g of p.guests) {
    if (!g.id || !g.name) errors.push(`Guest without id/name: ${JSON.stringify(g).slice(0, 80)}`);
    if (ids.has(g.id)) errors.push(`Duplicate guest id ${g.id}.`);
    ids.add(g.id);
  }
  for (const [a, b] of p.constraints?.apart ?? []) {
    if (!ids.has(a) || !ids.has(b)) errors.push(`"Keep apart" rule references an unknown guest (${a}, ${b}).`);
  }
  for (const grp of p.constraints?.together ?? []) {
    for (const id of grp) if (!ids.has(id)) errors.push(`"Seat together" rule references an unknown guest (${id}).`);
  }
  const tids = new Set<string>();
  for (const t of p.hall.tables ?? []) {
    if (tids.has(t.id)) errors.push(`Duplicate table id ${t.id}.`);
    tids.add(t.id);
    if (!(t.seats > 0)) errors.push(`Table ${t.id} has no seats.`);
  }
  return errors.slice(0, 20);
}

/**
 * Score any assignment (solver output OR a manual edit) and explain it.
 * Works at guest level so it is independent of how the solver grouped people.
 */
export function analyze(
  problem: Problem,
  assignment: Assignment,
  extra: Partial<Pick<Plan, 'mode' | 'diff' | 'version'>> & { iterations?: number; solveMs?: number; softScore?: number } = {},
): Plan {
  const { hall, guests, constraints } = problem;
  const warm = computeWarmth(hall).byTable;
  const tables = new Map(hall.tables.map((t) => [t.id, t]));
  const byId = new Map(guests.map((g) => [g.id, g]));
  const stage = stageOf(hall);
  const violations: Violation[] = [];

  // --- table occupancy ---
  const at = new Map<string, string[]>();
  for (const g of guests) {
    const t = assignment[g.id];
    if (!t) continue;
    if (!at.has(t)) at.set(t, []);
    at.get(t)!.push(g.id);
  }

  // warmest third threshold (by table count)
  const sortedWarm = hall.tables.map((t) => warm[t.id]).sort((a, b) => b - a);
  const warmCut = sortedWarm[Math.max(0, Math.floor(sortedWarm.length / 3) - 1)] ?? 1;
  const warmRank = new Map(
    [...hall.tables].sort((a, b) => warm[b.id] - warm[a.id]).map((t, i) => [t.id, i + 1]),
  );

  // emptiest tables, for suggestions
  const free = (tid: string) => (tables.get(tid)?.seats ?? 0) - (at.get(tid)?.length ?? 0);
  const roomiest = (need: number, filter: (t: (typeof hall.tables)[number]) => boolean = () => true) =>
    hall.tables.filter((t) => filter(t) && free(t.id) >= need).sort((a, b) => warm[b.id] - warm[a.id])[0];

  // --- unseated ---
  const unseated = guests.filter((g) => !assignment[g.id] || !tables.has(assignment[g.id]));
  if (unseated.length) {
    const capacity = hall.tables.reduce((s, t) => s + t.seats, 0);
    violations.push({
      kind: 'unseated', hard: true, guestIds: unseated.map((g) => g.id),
      message: `${unseated.length} guest(s) have no seat.`,
      suggestion: capacity < guests.length ? `The hall seats ${capacity} but ${guests.length} are coming: add ${Math.ceil((guests.length - capacity) / 10)} table(s).` : 'Re-run the solver to place them.',
    });
  }

  // --- capacity ---
  for (const [tid, ids] of at) {
    const t = tables.get(tid);
    if (t && ids.length > t.seats) {
      const alt = roomiest(ids.length - t.seats);
      violations.push({
        kind: 'capacity', hard: true, tableId: tid, guestIds: ids,
        message: `${t.label} has ${ids.length} guests for ${t.seats} seats.`,
        suggestion: alt ? `Move ${ids.length - t.seats} guest(s) to ${alt.label} (${free(alt.id)} free seats).` : 'Add an extra table.',
      });
    }
  }

  // --- wheelchair access ---
  const wc = guests.filter((g) => g.wheelchair);
  let wcOk = 0;
  for (const g of wc) {
    const t = tables.get(assignment[g.id]);
    if (t?.accessible) wcOk++;
    else if (t) {
      const alt = roomiest(1, (x) => x.accessible);
      violations.push({
        kind: 'wheelchair', hard: true, tableId: t.id, guestIds: [g.id],
        message: `${g.name} uses a wheelchair but ${t.label} is not step-free.`,
        suggestion: alt ? `Move to ${alt.label} (accessible, ${free(alt.id)} free).` : 'Mark another table near the entrance as accessible.',
      });
    }
  }

  // --- keep apart ---
  let feudsOk = 0;
  for (const [a, b] of constraints.apart) {
    const ga = byId.get(a), gb = byId.get(b);
    if (!ga || !gb) continue;
    if (assignment[a] && assignment[a] === assignment[b]) {
      const t = tables.get(assignment[a])!;
      violations.push({
        kind: 'apart', hard: true, tableId: t.id, guestIds: [a, b],
        message: `${ga.name} and ${gb.name} must not share ${t.label}.`,
        suggestion: ga.familyId === gb.familyId ? `They are in the same family group \u2014 split the family into two tables.` : `Swap the ${gb.familyName} group to another table.`,
      });
    } else feudsOk++;
  }

  // --- families split ---
  const famTables = new Map<string, Set<string>>();
  const famSize = new Map<string, number>();
  for (const g of guests) {
    famSize.set(g.familyId, (famSize.get(g.familyId) ?? 0) + 1);
    const t = assignment[g.id];
    if (!t) continue;
    if (!famTables.has(g.familyId)) famTables.set(g.familyId, new Set());
    famTables.get(g.familyId)!.add(t);
  }
  let intact = 0;
  const maxSeats = Math.max(...hall.tables.map((t) => t.seats));
  for (const [fid, ts] of famTables) {
    if (ts.size === 1) intact++;
    else if ((famSize.get(fid) ?? 0) <= maxSeats) {
      const g = guests.find((x) => x.familyId === fid)!;
      violations.push({
        kind: 'split-family', hard: false, guestIds: guests.filter((x) => x.familyId === fid).map((x) => x.id),
        message: `${g.familyName} is split across ${[...ts].map((t) => tables.get(t)?.label).join(', ')}.`,
        suggestion: 'Re-run the solver, or move them together manually.',
      });
    }
  }

  // --- warmth for the vulnerable ---
  let vulnN = 0, vulnWarm = 0, vulnSum = 0, otherN = 0, otherSum = 0;
  for (const g of guests) {
    const t = assignment[g.id];
    if (!t) continue;
    const w = warm[t] ?? 0;
    if (g.age === 'elder' || g.age === 'infant') {
      vulnN++;
      vulnSum += w;
      if (w >= warmCut - 1e-9) vulnWarm++;
      if (g.age === 'elder' && w < 0.3) {
        const tb = tables.get(t)!;
        const draught = nearestFeature(hall, tb, ['door', 'entrance', 'window']);
        violations.push({
          kind: 'cold-elder', hard: false, tableId: t, guestIds: [g.id],
          message: `${g.name} is at ${tb.label}, one of the colder spots${draught ? ` (${draught.d.toFixed(0)} m from the ${draught.feature.label.toLowerCase()})` : ''}.`,
          suggestion: 'Give them a shawl at the table, or add a heater near this row.',
        });
      }
    } else {
      otherN++;
      otherSum += w;
    }
  }

  // --- side harmony: tables that are not heavily mixed between sides ---
  let harmonious = 0, used = 0;
  for (const [, ids] of at) {
    used++;
    let b = 0, gr = 0;
    for (const id of ids) {
      const s = byId.get(id)?.side;
      if (s === 'bride') b++;
      else if (s === 'groom') gr++;
    }
    if (Math.min(b, gr) <= 2) harmonious++;
  }

  // --- reasons per (family @ table) group ---
  const reasons: Record<string, string[]> = {};
  const guestUnit: Record<string, string> = {};
  const groupMembers = new Map<string, string[]>();
  for (const g of guests) {
    const t = assignment[g.id];
    if (!t) continue;
    const key = `${g.familyId}@${t}`;
    guestUnit[g.id] = key;
    if (!groupMembers.has(key)) groupMembers.set(key, []);
    groupMembers.get(key)!.push(g.id);
  }
  const apartOf = new Map<string, string[]>();
  for (const [a, b] of constraints.apart) {
    apartOf.set(a, [...(apartOf.get(a) ?? []), b]);
    apartOf.set(b, [...(apartOf.get(b) ?? []), a]);
  }
  for (const [key, ids] of groupMembers) {
    const t = tables.get(key.split('@')[1])!;
    const gs = ids.map((id) => byId.get(id)!);
    const r: string[] = [];
    const w = warm[t.id];
    const rank = warmRank.get(t.id)!;
    const elders = gs.filter((g) => g.age === 'elder').length;
    const infants = gs.filter((g) => g.age === 'infant').length;
    if (gs.some((g) => g.wheelchair)) r.push(t.accessible ? 'Accessible table: step-free route from the main entrance, chair removed for the wheelchair.' : 'Needs an accessible table \u2014 see warnings.');
    if (elders || infants) {
      const heater = nearestFeature(hall, t, ['heater']);
      const who = [elders ? `${elders} grandparent${elders > 1 ? 's' : ''}` : '', infants ? `${infants} infant${infants > 1 ? 's' : ''}` : ''].filter(Boolean).join(' & ');
      if (w >= warmCut - 1e-9) r.push(`Warm spot for ${who}: #${rank} warmest of ${hall.tables.length} tables${heater ? `, ${heater.d.toFixed(1)} m from ${heater.feature.label}` : ''}.`);
      else r.push(`Warmest seat left for ${who} after higher-priority guests (#${rank} of ${hall.tables.length}).`);
    } else if (w < 0.35) {
      r.push(`No grandparents or infants in this group, so a cooler table (#${rank} of ${hall.tables.length}) is fine.`);
    }
    if (gs.some((g) => g.vip) && stage) r.push(`Family of the couple \u2014 ${distance(t, stage).toFixed(1)} m from the mandap.`);
    const fam = gs[0].familyId;
    const famTotal = famSize.get(fam) ?? ids.length;
    if (famTotal === ids.length) r.push(famTotal > 1 ? `Whole family together (${famTotal}).` : 'Seated with guests of the same side and language.');
    else r.push(`${ids.length} of ${famTotal} family members here \u2014 the family is too large for one table.`);
    for (const g of gs) for (const other of apartOf.get(g.id) ?? []) {
      const o = byId.get(other);
      if (o && assignment[other] && assignment[other] !== t.id) r.push(`${g.name.split(' ')[0]} is kept apart from ${o.name} (${tables.get(assignment[other])?.label}).`);
    }
    reasons[key] = r;
  }

  const capacity = hall.tables.reduce((s, t) => s + t.seats, 0);
  const hardCount = violations.filter((v) => v.hard).length;
  const metrics: Metrics = {
    guests: guests.length,
    seated: guests.length - unseated.length,
    tablesUsed: at.size,
    capacity,
    hardViolations: hardCount,
    softScore: extra.softScore ?? 0,
    vulnerableWarmPct: vulnN ? Math.round((100 * vulnWarm) / vulnN) : 100,
    vulnerableWarmth: vulnN ? +(vulnSum / vulnN).toFixed(3) : 0,
    otherWarmth: otherN ? +(otherSum / otherN).toFixed(3) : 0,
    accessiblePct: wc.length ? Math.round((100 * wcOk) / wc.length) : 100,
    feudsRespected: feudsOk,
    feudsTotal: constraints.apart.length,
    familiesIntactPct: famTables.size ? Math.round((100 * intact) / famTables.size) : 100,
    sideHarmonyPct: used ? Math.round((100 * harmonious) / used) : 100,
    iterations: extra.iterations ?? 0,
    solveMs: extra.solveMs ?? 0,
  };

  return {
    eventId: problem.eventId,
    version: extra.version ?? Date.now(),
    mode: extra.mode ?? 'solve',
    assignment,
    warmth: warm,
    metrics,
    violations: violations.sort((a, b) => Number(b.hard) - Number(a.hard)),
    reasons,
    guestUnit,
    diff: extra.diff,
  };
}
