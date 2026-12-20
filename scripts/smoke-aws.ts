import outputs from '../amplify_outputs.json' with { type: 'json' };
import { demoProblem, lateFamily } from '../src/solver';

const url = (outputs as { custom: { apiUrl: string } }).custom.apiUrl;
const p = demoProblem();
let t = Date.now();
let r = await fetch(`${url}/solve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'solve', problem: p }) });
let b = await r.json();
console.log('SOLVE', r.status, Date.now() - t, 'ms', b.message ?? '', b.trace?.map((x: { step: string; ms: number; where: string }) => `${x.step}:${Math.round(x.ms)}ms@${x.where}`), b.plan?.metrics?.hardViolations, 'hard', b.workflow?.savedVersion);
const late = lateFamily(p.guests);
t = Date.now();
r = await fetch(`${url}/solve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'repair', problem: { ...p, guests: [...p.guests, ...late] }, basePlan: { assignment: b.plan.assignment } }) });
b = await r.json();
console.log('REPAIR', r.status, Date.now() - t, 'ms', b.message ?? '', b.trace?.map((x: { detail: string }) => x.detail).join(' | '));
r = await fetch(`${url}/solve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'solve', problem: { ...p, guests: [] } }) });
console.log('INVALID', r.status, JSON.stringify(await r.json()).slice(0, 200));
r = await fetch(`${url}/plans/${p.eventId}`);
console.log('VERSIONS', r.status, JSON.stringify(await r.json()).slice(0, 300));
