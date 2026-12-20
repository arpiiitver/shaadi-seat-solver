import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { runWorkflow, type WorkflowInfo } from './lib/api';
import { analyze } from './solver/analyze';
import { demoProblem, lateFamily } from './solver/demo';
import type { Guest, Plan, Problem, Side, TraceEntry } from './solver/types';

export type StageStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';
export interface Stage {
  key: string;
  label: string;
  service: string;
  status: StageStatus;
  ms?: number;
  detail?: string;
}

export type ColorMode = 'side' | 'age' | 'need';
export type CameraRequest =
  | { kind: 'overview'; nonce: number }
  | { kind: 'table'; id: string; nonce: number }
  | { kind: 'seat'; guestId: string; pov: boolean; nonce: number };

export interface Toast {
  id: number;
  tone: 'success' | 'warning' | 'error' | 'info';
  title: string;
  body?: string;
}

interface AppState {
  problem: Problem;
  plan?: Plan;
  /** Background plan for the landing page / guest view before the planner has solved. */
  previewPlan?: Plan;
  stale: boolean;
  running: boolean;
  source?: 'aws' | 'browser';
  workflow?: WorkflowInfo;
  stages: Stage[];
  preferAws: boolean;

  selectedTable?: string;
  selectedGuest?: string;
  highlight: string[];
  colorMode: ColorMode;
  showHeatmap: boolean;
  showDraught: boolean;
  autoRotate: boolean;
  camera: CameraRequest;
  toasts: Toast[];

  solve: () => Promise<void>;
  lateRsvp: (opts: { surname: string; size: number; wheelchair: boolean; infant: boolean; elders: number; side: Side }) => Promise<void>;
  quickPreview: () => Promise<void>;
  moveGuest: (guestId: string, tableId: string) => void;
  addApart: (a: string, b: string) => void;
  addTogether: (a: string, b: string) => void;
  removeRule: (kind: 'apart' | 'together', index: number) => void;
  setProblem: (p: Problem) => void;
  resetDemo: () => void;
  selectTable: (id?: string, fly?: boolean) => void;
  selectGuest: (id?: string, pov?: boolean) => void;
  overview: () => void;
  set: (p: Partial<AppState>) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

const baseStages = (mode: 'solve' | 'repair'): Stage[] => [
  { key: 'Validate', label: 'Validate', service: 'Lambda', status: 'pending' },
  { key: mode === 'repair' ? 'Repair' : 'Solve', label: mode === 'repair' ? 'Repair (late RSVP)' : 'Solve', service: 'Lambda', status: 'pending' },
  { key: 'Explain', label: 'Explain', service: 'Lambda', status: 'pending' },
  { key: 'Save', label: 'Save plan', service: 'DynamoDB', status: 'pending' },
];

let toastId = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      /** Animate the pipeline while the request is in flight, then reveal real timings. */
      async function execute(mode: 'solve' | 'repair', problem: Problem, basePlan?: Plan) {
        const stages = baseStages(mode);
        set({ running: true, stages: stages.map((s, i) => ({ ...s, status: i === 0 ? 'running' : 'pending' })) });
        let alive = true;
        // Optimistic "running" indicator that walks through the stages.
        (async () => {
          for (let i = 1; i < stages.length && alive; i++) {
            await sleep(i === 1 ? 250 : 650);
            if (!alive) return;
            set({ stages: get().stages.map((s, j) => ({ ...s, status: j < i ? 'done' : j === i ? 'running' : 'pending' })) });
          }
        })();
        try {
          const res = await runWorkflow({ mode, problem, basePlan: basePlan ? { assignment: basePlan.assignment } : undefined }, get().preferAws);
          alive = false;
          const byStep = new Map<string, TraceEntry>(res.trace.map((t) => [t.step, t]));
          const lambdaMs = res.trace.reduce((a, t) => a + t.ms, 0);
          const final: Stage[] = stages.map((s) => {
            if (s.key === 'Save') {
              return res.source === 'aws'
                ? { ...s, status: 'done', ms: Math.max(1, (res.workflow?.totalMs ?? lambdaMs) - lambdaMs), detail: `Version ${res.workflow?.savedVersion ?? ''} saved (time includes Step Functions orchestration)` }
                : { ...s, service: 'Browser', status: 'done', ms: 0, detail: 'Kept in this browser (offline mode)' };
            }
            const t = byStep.get(s.key);
            return { ...s, service: res.source === 'aws' ? 'Lambda' : 'Web Worker', status: 'done', ms: t?.ms, detail: t?.detail };
          });
          // reveal stage timings one by one
          set({ stages: final.map((s) => ({ ...s, status: 'pending' as StageStatus })) });
          for (let i = 0; i < final.length; i++) {
            await sleep(140);
            set({ stages: get().stages.map((s, j) => (j <= i ? final[j] : j === i + 1 ? { ...s, status: 'running' } : s)) });
          }
          set({ plan: res.plan, running: false, stale: false, source: res.source, workflow: res.workflow });
          if (res.fallbackReason) get().toast({ tone: 'warning', title: 'Using the offline engine', body: res.fallbackReason });
          return res.plan;
        } catch (err) {
          alive = false;
          set({ running: false, stages: get().stages.map((s) => (s.status === 'running' ? { ...s, status: 'error', detail: (err as Error).message } : s)) });
          get().toast({ tone: 'error', title: 'The workflow stopped', body: (err as Error).message });
          return undefined;
        }
      }

      return {
        problem: demoProblem(),
        plan: undefined,
        stale: false,
        running: false,
        stages: baseStages('solve'),
        preferAws: true,
        highlight: [],
        colorMode: 'side',
        showHeatmap: false,
        showDraught: true,
        autoRotate: false,
        camera: { kind: 'overview', nonce: 0 },
        toasts: [],

        solve: async () => {
          set({ highlight: [], selectedTable: undefined, selectedGuest: undefined });
          const plan = await execute('solve', get().problem);
          if (plan) {
            const m = plan.metrics;
            get().toast({
              tone: m.hardViolations ? 'warning' : 'success',
              title: `${m.seated} guests seated at ${m.tablesUsed} tables`,
              body: `${m.hardViolations} rules broken · ${m.vulnerableWarmPct}% of grandparents & infants at the warmest tables · ${m.feudsRespected}/${m.feudsTotal} feuds kept apart`,
            });
          }
        },

        lateRsvp: async (opts) => {
          const { problem, plan } = get();
          if (!plan) {
            get().toast({ tone: 'info', title: 'Solve the hall first', body: 'A late RSVP repairs an existing plan.' });
            return;
          }
          const fresh = lateFamily(problem.guests, opts);
          const next: Problem = { ...problem, guests: [...problem.guests, ...fresh] };
          set({ problem: next });
          const res = await execute('repair', next, plan);
          if (!res) {
            set({ problem });
            return;
          }
          const moved = res.diff?.moved ?? [];
          const table = res.assignment[fresh[0].id];
          const label = next.hall.tables.find((t) => t.id === table)?.label ?? table;
          set({ highlight: [...fresh.map((g) => g.id), ...moved.map((m) => m.guestId)], selectedTable: table });
          get().selectTable(table, true);
          get().toast({
            tone: res.metrics.hardViolations ? 'warning' : 'success',
            title: `${opts.surname} family (${fresh.length}) seated at ${label}`,
            body: `${moved.length} existing guest${moved.length === 1 ? '' : 's'} moved · ${res.metrics.hardViolations} rules broken · everyone else stays put`,
          });
        },

        quickPreview: async () => {
          if (get().plan || get().previewPlan) return;
          const res = await runWorkflow({ mode: 'solve', problem: get().problem }, false).catch(() => undefined);
          if (res) set({ previewPlan: res.plan });
        },

        moveGuest: (guestId, tableId) => {
          const { plan, problem } = get();
          if (!plan) return;
          const before = plan.metrics.hardViolations;
          const assignment = { ...plan.assignment, [guestId]: tableId };
          const next = analyze(problem, assignment, { mode: plan.mode, iterations: plan.metrics.iterations, solveMs: plan.metrics.solveMs });
          set({ plan: next, highlight: [guestId] });
          const g = problem.guests.find((x) => x.id === guestId)!;
          const t = problem.hall.tables.find((x) => x.id === tableId)!;
          const newHard = next.violations.filter((v) => v.hard && v.guestIds.includes(guestId));
          if (next.metrics.hardViolations > before || newHard.length) {
            get().toast({ tone: 'warning', title: `Moved ${g.name} to ${t.label}, but it breaks a rule`, body: newHard[0]?.message + (newHard[0]?.suggestion ? ` Fix: ${newHard[0].suggestion}` : '') });
          } else {
            get().toast({ tone: 'success', title: `Moved ${g.name} to ${t.label}`, body: 'No hard rules broken.' });
          }
        },

        addApart: (a, b) => {
          if (a === b) return;
          const p = get().problem;
          set({ problem: { ...p, constraints: { ...p.constraints, apart: [...p.constraints.apart, [a, b]] } }, stale: !!get().plan });
          const plan = get().plan;
          if (plan) set({ plan: analyze(get().problem, plan.assignment, { mode: plan.mode }) });
        },
        addTogether: (a, b) => {
          if (a === b) return;
          const p = get().problem;
          set({ problem: { ...p, constraints: { ...p.constraints, together: [...p.constraints.together, [a, b]] } }, stale: !!get().plan });
          const plan = get().plan;
          if (plan) set({ plan: analyze(get().problem, plan.assignment, { mode: plan.mode }) });
        },
        removeRule: (kind, index) => {
          const p = get().problem;
          const c = { ...p.constraints };
          if (kind === 'apart') c.apart = c.apart.filter((_, i) => i !== index);
          else c.together = c.together.filter((_, i) => i !== index);
          set({ problem: { ...p, constraints: c }, stale: !!get().plan });
        },
        setProblem: (problem) => set({ problem, plan: undefined, previewPlan: undefined, stale: false, highlight: [], selectedGuest: undefined, selectedTable: undefined, stages: baseStages('solve') }),
        resetDemo: () => get().setProblem(demoProblem()),

        selectTable: (id, fly = true) => {
          set({ selectedTable: id, selectedGuest: undefined });
          if (id && fly) set({ camera: { kind: 'table', id, nonce: Date.now() } });
        },
        selectGuest: (id, pov = false) => {
          const t = id ? (get().plan ?? get().previewPlan)?.assignment[id] : undefined;
          set({ selectedGuest: id, selectedTable: t });
          if (id && t) set({ camera: { kind: 'seat', guestId: id, pov, nonce: Date.now() } });
        },
        overview: () => set({ camera: { kind: 'overview', nonce: Date.now() }, selectedTable: undefined, selectedGuest: undefined }),
        set: (p) => set(p),
        toast: (t) => {
          const id = ++toastId;
          set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
          setTimeout(() => get().dismiss(id), t.tone === 'error' ? 9000 : 6500);
        },
        dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
      };
    },
    {
      name: 'shaadi-seat-solver',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ problem: s.problem, plan: s.plan, source: s.source, colorMode: s.colorMode, preferAws: s.preferAws }),
    },
  ),
);

export const guestById = (p: Problem) => new Map<string, Guest>(p.guests.map((g) => [g.id, g]));
