import type { Assignment, Plan, Problem, TraceEntry } from '../solver/types';

type Outputs = { custom?: { apiUrl?: string; region?: string; stateMachineArn?: string } };
const found = import.meta.glob('../../amplify_outputs.json', { eager: true, import: 'default' }) as Record<string, Outputs>;
const outputs: Outputs | undefined = Object.values(found)[0];

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) || outputs?.custom?.apiUrl || '';
export const AWS_REGION: string = outputs?.custom?.region || (import.meta.env.VITE_AWS_REGION as string | undefined) || '';
export const STATE_MACHINE_ARN: string = outputs?.custom?.stateMachineArn || '';

export interface WorkflowInfo {
  executionArn?: string;
  stateMachineArn?: string;
  totalMs: number;
  region?: string;
  savedVersion?: string;
}

export interface SolveResponse {
  plan: Plan;
  trace: TraceEntry[];
  source: 'aws' | 'browser';
  workflow?: WorkflowInfo;
  fallbackReason?: string;
}

export interface SolveRequest {
  mode: 'solve' | 'repair';
  problem: Problem;
  basePlan?: { assignment: Assignment };
}

export class WorkflowError extends Error {}

function runInWorker(req: SolveRequest): Promise<{ plan: Plan; trace: TraceEntry[] }> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      w.terminate();
      if (e.data.ok) resolve({ plan: e.data.plan, trace: e.data.trace });
      else reject(new WorkflowError(e.data.message));
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new WorkflowError(e.message));
    };
    w.postMessage({ ...req, eventId: req.problem.eventId, trace: [] });
  });
}

/**
 * Run the seating workflow. Prefers AWS (API Gateway -> Lambda -> Step Functions);
 * falls back to the same engine in a Web Worker if AWS is not configured or unreachable.
 */
export async function runWorkflow(req: SolveRequest, preferAws = true): Promise<SolveResponse> {
  if (preferAws && API_URL) {
    const t = performance.now();
    let res: Response | undefined;
    try {
      res = await fetch(`${API_URL.replace(/\/$/, '')}/solve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(req),
      });
    } catch (err) {
      const local = await runInWorker(req);
      return { ...local, source: 'browser', fallbackReason: `AWS unreachable (${(err as Error).message}), solved in your browser instead.` };
    }
    const body = await res.json().catch(() => ({}));
    if (res.status === 400) throw new WorkflowError(body.message ?? 'Invalid input');
    if (!res.ok) {
      const local = await runInWorker(req);
      return { ...local, source: 'browser', fallbackReason: `AWS returned ${res.status} (${body.message ?? 'error'}), solved in your browser instead.` };
    }
    return { plan: body.plan, trace: body.trace, source: 'aws', workflow: { ...body.workflow, totalMs: body.workflow?.totalMs ?? performance.now() - t } };
  }
  const local = await runInWorker(req);
  return { ...local, source: 'browser' };
}

export async function fetchVersions(eventId: string): Promise<{ version: string; mode: string; metrics?: Plan['metrics'] }[]> {
  if (!API_URL) return [];
  try {
    const r = await fetch(`${API_URL.replace(/\/$/, '')}/plans/${encodeURIComponent(eventId)}`);
    if (!r.ok) return [];
    return (await r.json()).versions ?? [];
  } catch {
    return [];
  }
}

export function stepFunctionsConsoleUrl(executionArn?: string, region?: string) {
  if (!executionArn || !region) return undefined;
  return `https://${region}.console.aws.amazon.com/states/home?region=${region}#/express-executions/details/${encodeURIComponent(executionArn)}`;
}
