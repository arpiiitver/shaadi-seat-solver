import { demoProblem, lateFamily, runLocal } from '../src/solver';

const p = demoProblem();
const t = Date.now();
const s = runLocal({ mode: 'solve', eventId: p.eventId, problem: p });
console.log('solve wall ms', Date.now() - t);
for (const tr of s.trace) console.log(' ', tr.step, tr.ms.toFixed(0) + 'ms', tr.detail);
console.log(s.plan!.metrics);
console.log('violations:', s.plan!.violations.map((v) => `${v.hard ? 'HARD' : 'soft'} ${v.kind}: ${v.message}`).slice(0, 12));
const wc = p.guests.filter((g) => g.wheelchair).length, el = p.guests.filter((g) => g.age === 'elder').length, inf = p.guests.filter((g) => g.age === 'infant').length;
console.log({ guests: p.guests.length, families: new Set(p.guests.map((g) => g.familyId)).size, wc, el, inf, tables: p.hall.tables.length });
const dadi = p.guests.find((g) => g.name === 'Kamla Devi Sharma')!;
console.log('Dadi ->', s.plan!.assignment[dadi.id], s.plan!.reasons[s.plan!.guestUnit[dadi.id]]);

// late RSVP
const late = lateFamily(p.guests);
const p2 = { ...p, guests: [...p.guests, ...late] };
const t2 = Date.now();
const r = runLocal({ mode: 'repair', eventId: p.eventId, problem: p2, basePlan: { assignment: s.plan!.assignment } });
console.log('repair wall ms', Date.now() - t2, r.trace.map((x) => x.detail));
console.log('late family at', late.map((g) => r.plan!.assignment[g.id]), 'moved', r.plan!.diff!.moved.length, 'hard', r.plan!.metrics.hardViolations);
console.log(r.plan!.reasons[r.plan!.guestUnit[late[0].id]]);
