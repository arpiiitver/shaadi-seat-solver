// Core domain types for the Shaadi Seating Solver.
// This module is shared by the browser (instant preview / offline mode)
// and the AWS Lambda functions that run inside the Step Functions workflow.

export type Side = 'bride' | 'groom' | 'both';
export type AgeGroup = 'elder' | 'adult' | 'child' | 'infant';

export interface Guest {
  id: string;
  name: string;
  familyId: string;
  familyName: string;
  side: Side;
  age: AgeGroup;
  wheelchair?: boolean;
  vip?: boolean;
  language?: string;
  /** Free-form relation shown in the UI, e.g. "Dadi (bride's grandmother)" */
  relation?: string;
}

export interface Table {
  id: string;
  label: string;
  x: number;
  z: number;
  seats: number;
  /** Step-free, wider spacing, chairs removable for wheelchairs, near the entrance. */
  accessible: boolean;
}

export type FeatureKind = 'door' | 'window' | 'heater' | 'stage' | 'entrance';

export interface HallFeature {
  id: string;
  kind: FeatureKind;
  label: string;
  x: number;
  z: number;
  /** Width along the wall for doors/windows, footprint for stage. */
  w?: number;
  d?: number;
  /** Draught strength (doors/windows) or heat output (heaters), 0..1.5 */
  strength?: number;
  /** Rotation around Y for doors/windows (radians). */
  rot?: number;
}

export interface Hall {
  name: string;
  width: number; // x extent (m)
  depth: number; // z extent (m)
  tables: Table[];
  features: HallFeature[];
}

export interface Constraints {
  /** Pairs of guest ids that must NOT share a table (hard). */
  apart: [string, string][];
  /** Groups of guest ids that must share a table (hard, merged into one unit). */
  together: string[][];
}

export interface SolveOptions {
  seed?: number;
  /** Simulated-annealing iterations. Defaults scale with problem size. */
  iterations?: number;
  /** Cost per guest moved away from their table in the base plan (repair mode). */
  movePenalty?: number;
}

export interface Problem {
  eventId: string;
  hall: Hall;
  guests: Guest[];
  constraints: Constraints;
  options?: SolveOptions;
}

/** guestId -> tableId */
export type Assignment = Record<string, string>;

export type ViolationKind =
  | 'capacity'
  | 'apart'
  | 'wheelchair'
  | 'unseated'
  | 'split-family'
  | 'cold-elder';

export interface Violation {
  kind: ViolationKind;
  hard: boolean;
  message: string;
  guestIds: string[];
  tableId?: string;
  suggestion?: string;
}

export interface Metrics {
  guests: number;
  seated: number;
  tablesUsed: number;
  capacity: number;
  hardViolations: number;
  softScore: number;
  /** % of elders + infants at tables in the warmest third of the hall. */
  vulnerableWarmPct: number;
  /** Mean warmth (0..1) for elders/infants vs. everyone else. */
  vulnerableWarmth: number;
  otherWarmth: number;
  accessiblePct: number;
  feudsRespected: number;
  feudsTotal: number;
  familiesIntactPct: number;
  sideHarmonyPct: number;
  iterations: number;
  solveMs: number;
}

export interface MoveDiff {
  guestId: string;
  from: string | null;
  to: string;
}

export interface Plan {
  eventId: string;
  version: number;
  mode: 'solve' | 'repair';
  assignment: Assignment;
  warmth: Record<string, number>;
  metrics: Metrics;
  violations: Violation[];
  /** unitId -> reasons; guestUnit maps guests to units. */
  reasons: Record<string, string[]>;
  guestUnit: Record<string, string>;
  /** Populated in repair mode. */
  diff?: { added: string[]; moved: MoveDiff[] };
}

export interface TraceEntry {
  step: string;
  ms: number;
  where: 'lambda' | 'browser' | 'stepfunctions';
  detail?: string;
}

/** The state object that flows through the Step Functions workflow. */
export interface WorkflowState {
  mode: 'solve' | 'repair';
  eventId: string;
  problem: Problem;
  basePlan?: { assignment: Assignment };
  newGuestIds?: string[];
  plan?: Plan;
  record?: { assignment: Assignment; metrics: Metrics; mode: string; version: string };
  trace: TraceEntry[];
}
