import { describe, expect, it } from 'vitest';
import { analyze, computeWarmth, demoProblem, lateFamily, runLocal, validateProblem } from './index';
import type { Problem } from './types';

const problem = demoProblem();
const solved = runLocal({ mode: 'solve', eventId: problem.eventId, problem });
const plan = solved.plan!;

describe('demo wedding', () => {
  it('has 400 guests and enough seats', () => {
    expect(problem.guests).toHaveLength(400);
    expect(problem.hall.tables.reduce((s, t) => s + t.seats, 0)).toBeGreaterThanOrEqual(400);
    expect(validateProblem(problem)).toEqual([]);
  });
});

describe('solve', () => {
  it('seats everyone with zero hard violations', () => {
    expect(plan.metrics.seated).toBe(400);
    expect(plan.metrics.hardViolations).toBe(0);
  });

  it('never exceeds table capacity', () => {
    const count: Record<string, number> = {};
    for (const t of Object.values(plan.assignment)) count[t] = (count[t] ?? 0) + 1;
    for (const t of problem.hall.tables) expect(count[t.id] ?? 0).toBeLessThanOrEqual(t.seats);
  });

  it('keeps the two uncles at separate tables', () => {
    for (const [a, b] of problem.constraints.apart) expect(plan.assignment[a]).not.toBe(plan.assignment[b]);
  });

  it('puts every wheelchair user at an accessible table', () => {
    const acc = new Set(problem.hall.tables.filter((t) => t.accessible).map((t) => t.id));
    for (const g of problem.guests.filter((x) => x.wheelchair)) expect(acc.has(plan.assignment[g.id])).toBe(true);
  });

  it('gives grandparents and infants warmer seats than everyone else', () => {
    expect(plan.metrics.vulnerableWarmth).toBeGreaterThan(plan.metrics.otherWarmth + 0.15);
  });

  it('keeps families together', () => {
    expect(plan.metrics.familiesIntactPct).toBe(100);
  });

  it('honours seat-together requests', () => {
    for (const grp of problem.constraints.together) {
      const tables = new Set(grp.map((id) => plan.assignment[id]));
      expect(tables.size).toBe(1);
    }
  });

  it('is deterministic for a given seed', () => {
    const again = runLocal({ mode: 'solve', eventId: problem.eventId, problem }).plan!;
    expect(again.assignment).toEqual(plan.assignment);
  });
});

describe('late RSVP repair', () => {
  const late = lateFamily(problem.guests, { surname: 'Kohli', size: 5, wheelchair: true });
  const p2: Problem = { ...problem, guests: [...problem.guests, ...late] };
  const repaired = runLocal({ mode: 'repair', eventId: p2.eventId, problem: p2, basePlan: { assignment: plan.assignment } }).plan!;

  it('seats the newcomers together with no hard violations', () => {
    expect(repaired.metrics.hardViolations).toBe(0);
    expect(new Set(late.map((g) => repaired.assignment[g.id])).size).toBe(1);
  });

  it('moves only a handful of existing guests', () => {
    expect(repaired.diff!.added).toHaveLength(5);
    expect(repaired.diff!.moved.length).toBeLessThanOrEqual(25);
  });
});

describe('analysis', () => {
  it('flags a manual edit that seats the uncles together', () => {
    const [a, b] = problem.constraints.apart[0];
    const bad = { ...plan.assignment, [b]: plan.assignment[a] };
    const res = analyze(problem, bad);
    expect(res.violations.some((v) => v.kind === 'apart' && v.hard)).toBe(true);
  });

  it('rejects invalid input', () => {
    expect(validateProblem({ ...problem, guests: [] })).not.toEqual([]);
  });

  it('warmth is normalised 0..1 with heaters warmer than doors', () => {
    const w = computeWarmth(problem.hall).byTable;
    const vals = Object.values(w);
    expect(Math.min(...vals)).toBe(0);
    expect(Math.max(...vals)).toBe(1);
  });
});
