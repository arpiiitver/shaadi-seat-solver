/**
 * The workflow steps. Each is a pure function state -> state, so the exact
 * same code runs as an AWS Lambda task inside the Step Functions state
 * machine and in the browser (offline / instant-preview mode).
 */
import { analyze, validateProblem } from './analyze';
import { repairSeating, solveSeating } from './engine';
import type { Assignment, MoveDiff, WorkflowState } from './types';

export interface Solution {
  assignment: Assignment;
  iterations: number;
  ms: number;
  cost: number;
  greedyCost: number;
  diff?: { added: string[]; moved: MoveDiff[] };
}

export type FlowState = WorkflowState & { solution?: Solution };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class ValidationError extends Error {
  constructor(public errors: string[]) {
    super(errors.join(' | '));
    this.name = 'ValidationError';
  }
}

export function stepValidate(s: FlowState, where: 'lambda' | 'browser'): FlowState {
  const t = now();
  const errors = validateProblem(s.problem);
  if (s.mode === 'repair' && !s.basePlan?.assignment) errors.push('Repair needs the current plan (basePlan).');
  if (errors.length) throw new ValidationError(errors);
  const g = s.problem.guests.length;
  const cap = s.problem.hall.tables.reduce((a, b) => a + b.seats, 0);
  return { ...s, trace: [...(s.trace ?? []), { step: 'Validate', ms: now() - t, where, detail: `${g} guests, ${cap} seats, ${s.problem.constraints.apart.length} keep-apart rules` }] };
}

export function stepSolve(s: FlowState, where: 'lambda' | 'browser'): FlowState {
  const t = now();
  const r = solveSeating(s.problem);
  return {
    ...s,
    solution: { assignment: r.assignment, iterations: r.stats.iterations, ms: r.stats.ms, cost: r.stats.endCost, greedyCost: r.stats.greedyCost },
    trace: [...s.trace, { step: 'Solve', ms: now() - t, where, detail: `${r.model.units.length} family units, ${r.stats.iterations.toLocaleString()} annealing steps, cost ${r.stats.greedyCost.toFixed(0)} \u2192 ${r.stats.endCost.toFixed(0)}` }],
  };
}

export function stepRepair(s: FlowState, where: 'lambda' | 'browser'): FlowState {
  const t = now();
  const base = s.basePlan!.assignment;
  const r = repairSeating(s.problem, base);
  const added = s.problem.guests.filter((g) => !base[g.id]).map((g) => g.id);
  const moved: MoveDiff[] = [];
  for (const g of s.problem.guests) {
    const from = base[g.id];
    const to = r.assignment[g.id];
    if (from && to && from !== to) moved.push({ guestId: g.id, from, to });
  }
  return {
    ...s,
    solution: { assignment: r.assignment, iterations: r.stats.iterations, ms: r.stats.ms, cost: r.stats.endCost, greedyCost: r.stats.greedyCost, diff: { added, moved } },
    trace: [...s.trace, { step: 'Repair', ms: now() - t, where, detail: `${added.length} new guest(s) seated, ${moved.length} existing guest(s) moved` }],
  };
}

export function stepExplain(s: FlowState, where: 'lambda' | 'browser'): FlowState {
  const t = now();
  const sol = s.solution!;
  const plan = analyze(s.problem, sol.assignment, {
    mode: s.mode,
    diff: sol.diff,
    iterations: sol.iterations,
    solveMs: sol.ms,
    softScore: +sol.cost.toFixed(1),
  });
  const version = new Date().toISOString();
  return {
    ...s,
    plan,
    record: { assignment: plan.assignment, metrics: plan.metrics, mode: s.mode, version },
    trace: [...s.trace, { step: 'Explain', ms: now() - t, where, detail: `${plan.metrics.hardViolations} hard violations, ${Object.keys(plan.reasons).length} seat explanations` }],
  };
}

/** Run the whole workflow locally (used when AWS is not configured/offline). */
export function runLocal(input: Omit<FlowState, 'trace'> & { trace?: FlowState['trace'] }): FlowState {
  let s: FlowState = { ...input, trace: input.trace ?? [] };
  s = stepValidate(s, 'browser');
  s = s.mode === 'repair' ? stepRepair(s, 'browser') : stepSolve(s, 'browser');
  s = stepExplain(s, 'browser');
  return s;
}
