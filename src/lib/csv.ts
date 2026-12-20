import { defaultHall } from '../solver/hall';
import type { AgeGroup, Guest, Problem, Side } from '../solver/types';
import { seatMap } from './seating';
import type { Plan } from '../solver/types';

export const CSV_TEMPLATE = `name,family,side,age,wheelchair,vip,language,relation,keep_apart_from
Kamla Devi Sharma,Sharma,bride,elder,no,yes,Punjabi,Dadi,
Rakesh Sharma,Sharma (Chacha),bride,adult,no,no,Hindi,Uncle,Mukesh Malhotra
Mukesh Malhotra,Malhotra,bride,adult,no,no,Punjabi,Mama,
Meenakshi Iyer,Iyer,groom,elder,yes,yes,Tamil,Paati,
`;

function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') out.push(cur.trim()), (cur = '');
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const yes = (v?: string) => /^(y|yes|true|1)$/i.test(v ?? '');

export function parseGuestCsv(text: string): { problem: Problem; warnings: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('The CSV needs a header row and at least one guest.');
  const header = parseLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const col = (n: string) => header.indexOf(n);
  if (col('name') < 0) throw new Error('The CSV needs a "name" column.');
  const warnings: string[] = [];
  const guests: Guest[] = [];
  const fam = new Map<string, string>();
  const apartNames: [string, string][] = [];
  lines.slice(1).forEach((l, i) => {
    const r = parseLine(l);
    const get = (n: string) => (col(n) >= 0 ? r[col(n)] : '');
    const name = get('name');
    if (!name) return warnings.push(`Row ${i + 2}: empty name, skipped.`);
    const family = get('family') || name.split(' ').slice(-1)[0];
    if (!fam.has(family)) fam.set(family, `F${String(fam.size + 1).padStart(3, '0')}`);
    const sideRaw = get('side').toLowerCase();
    const side: Side = sideRaw.startsWith('b') && sideRaw !== 'both' ? 'bride' : sideRaw.startsWith('g') ? 'groom' : 'both';
    const ageRaw = get('age').toLowerCase();
    const age: AgeGroup = /elder|senior|grand|old|dadi|nani|dada|nana/.test(ageRaw) ? 'elder' : /infant|baby/.test(ageRaw) ? 'infant' : /child|kid/.test(ageRaw) ? 'child' : 'adult';
    guests.push({
      id: `G${String(guests.length + 1).padStart(3, '0')}`,
      name,
      familyId: fam.get(family)!,
      familyName: family,
      side,
      age,
      wheelchair: yes(get('wheelchair')) || undefined,
      vip: yes(get('vip')) || undefined,
      language: get('language') || undefined,
      relation: get('relation') || undefined,
    });
    const apart = get('keep_apart_from');
    if (apart) apartNames.push([name, apart]);
  });
  const byName = new Map(guests.map((g) => [g.name.toLowerCase(), g.id]));
  const apart: [string, string][] = [];
  for (const [a, b] of apartNames) {
    const ia = byName.get(a.toLowerCase()), ib = byName.get(b.toLowerCase());
    if (ia && ib) apart.push([ia, ib]);
    else warnings.push(`Keep-apart "${a}" / "${b}": guest not found.`);
  }
  const hall = defaultHall();
  const cap = hall.tables.reduce((s, t) => s + t.seats, 0);
  if (guests.length > cap) {
    // grow the hall with extra rows at the back of the courtyard side
    let extra = Math.ceil((guests.length - cap) / 10);
    let z = 18.5, x = -20;
    while (extra-- > 0) {
      hall.tables.push({ id: `T${hall.tables.length + 1}`, label: `Table ${hall.tables.length + 1}`, x, z, seats: 10, accessible: false });
      x += 5.5;
      if (x > 20) (x = -20), (z += 4.5);
    }
    warnings.push(`Added ${Math.ceil((guests.length - cap) / 10)} overflow tables to fit everyone.`);
  }
  return { problem: { eventId: `event-${Date.now().toString(36)}`, hall, guests, constraints: { apart, together: [] } }, warnings };
}

export function planToCsv(problem: Problem, plan: Plan): string {
  const seats = seatMap(problem, plan);
  const tables = new Map(problem.hall.tables.map((t) => [t.id, t]));
  const rows = [['table', 'seat', 'name', 'family', 'side', 'age', 'wheelchair', 'vip', 'why_here'].join(',')];
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const sorted = [...problem.guests].sort((a, b) => {
    const ta = seats.get(a.id), tb = seats.get(b.id);
    return (ta?.tableId ?? '').localeCompare(tb?.tableId ?? '', undefined, { numeric: true }) || (ta?.seat ?? 0) - (tb?.seat ?? 0);
  });
  for (const g of sorted) {
    const s = seats.get(g.id);
    const why = (plan.reasons[plan.guestUnit[g.id]] ?? []).join(' ');
    rows.push([s ? tables.get(s.tableId)?.label ?? s.tableId : 'UNSEATED', s ? String(s.seat + 1) : '', g.name, g.familyName, g.side, g.age, g.wheelchair ? 'yes' : '', g.vip ? 'yes' : '', why].map((v) => esc(String(v))).join(','));
  }
  return rows.join('\n');
}

export function download(name: string, content: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
