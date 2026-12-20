import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Accessibility, ArrowRight, Baby, Crown, Download, Eye, Flame, Home, LocateFixed, Play, Plus, RefreshCw, Search, Sparkles, Thermometer, Trash2, Upload, UserPlus, Users, Wind, X,
} from 'lucide-react';
import { useApp } from '../store';
import { Hall3D } from '../three/Hall3D';
import { Metrics, Pipeline } from './Widgets';
import { LateRsvpDialog } from './LateRsvp';
import { guestTags, seatMap, warmthColor } from '../lib/seating';
import { CSV_TEMPLATE, download, parseGuestCsv, planToCsv } from '../lib/csv';
import { API_URL } from '../lib/api';
import { nearestFeature } from '../solver/hall';
import type { Guest } from '../solver/types';

type Tab = 'guests' | 'rules' | 'issues' | 'changes';

export function Planner() {
  const problem = useApp((s) => s.problem);
  const plan = useApp((s) => s.plan);
  const running = useApp((s) => s.running);
  const solve = useApp((s) => s.solve);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('guests');
  const fileRef = useRef<HTMLInputElement>(null);
  const setProblem = useApp((s) => s.setProblem);
  const toast = useApp((s) => s.toast);
  const resetDemo = useApp((s) => s.resetDemo);

  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const { problem: p, warnings } = parseGuestCsv(await f.text());
      setProblem(p);
      toast({ tone: warnings.length ? 'warning' : 'success', title: `Imported ${p.guests.length} guests`, body: warnings.slice(0, 3).join(' ') || 'Press Solve to seat them.' });
    } catch (e) {
      toast({ tone: 'error', title: 'Could not read that CSV', body: (e as Error).message });
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <Hall3D variant="planner" />
      </div>

      {/* top bar */}
      <header className="glass absolute inset-x-3 top-3 z-20 flex h-14 items-center gap-3 rounded-2xl px-3">
        <a href="#/" className="flex items-center gap-2 pr-2">
          <span className="text-xl">🪷</span>
          <span className="font-display text-lg font-semibold tracking-tight">Shaadi <span className="text-gold">Seat Solver</span></span>
        </a>
        <div className="hidden h-6 w-px bg-white/10 md:block" />
        <div className="hidden min-w-0 md:block">
          <div className="truncate text-sm font-semibold">{problem.eventId === 'priya-weds-arjun' ? 'Priya weds Arjun' : 'Your event'}</div>
          <div className="truncate text-[11px] text-white/50">{problem.guests.length} guests · {problem.hall.tables.length} tables · {problem.hall.name}</div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className={`chip hidden lg:inline-flex ${API_URL ? 'text-marigold-soft' : 'text-white/60'}`}>
            <span className={`size-1.5 rounded-full ${API_URL ? 'bg-mint' : 'bg-white/40'}`} />
            {API_URL ? 'Connected to AWS' : 'Offline engine'}
          </span>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <button className="btn btn-ghost hidden sm:inline-flex" onClick={() => fileRef.current?.click()} title="Import a guest list (CSV)">
            <Upload className="size-4" /> <span className="hidden xl:inline">Import</span>
          </button>
          <button className="btn btn-ghost hidden sm:inline-flex" disabled={!plan} onClick={() => plan && download('seating-plan.csv', planToCsv(problem, plan))} title="Download the seating plan">
            <Download className="size-4" /> <span className="hidden xl:inline">Export</span>
          </button>
          <a className="btn btn-ghost" href="#/seat" title="What guests see">
            <Eye className="size-4" /> <span className="hidden xl:inline">Guest view</span>
          </a>
          <button className="btn btn-ghost" disabled={!plan || running} onClick={() => setRsvpOpen(true)}>
            <UserPlus className="size-4" /> <span className="hidden md:inline">Late RSVP</span>
          </button>
          <button className="btn btn-primary" disabled={running} onClick={() => solve()}>
            {running ? <RefreshCw className="size-4 animate-spin" /> : plan ? <RefreshCw className="size-4" /> : <Play className="size-4" />}
            {running ? 'Solving…' : plan ? 'Re-solve' : 'Solve seating'}
          </button>
        </div>
      </header>

      {/* left panel */}
      <aside className="glass absolute bottom-3 left-3 top-20 z-10 hidden w-[330px] flex-col overflow-hidden rounded-2xl lg:flex">
        <div className="flex gap-1 border-b border-white/8 p-1.5">
          {(['guests', 'rules', 'issues', 'changes'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`relative flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold capitalize transition-colors ${tab === t ? 'text-white' : 'text-white/50 hover:text-white/80'}`}>
              {tab === t && <motion.div layoutId="tab" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="relative">
                {t}
                {t === 'issues' && plan && plan.violations.length > 0 && <span className="ml-1 rounded-full bg-marigold/25 px-1.5 text-[10px] text-marigold-soft">{plan.violations.length}</span>}
                {t === 'changes' && plan?.diff && <span className="ml-1 rounded-full bg-sky/25 px-1.5 text-[10px] text-sky">{plan.diff.moved.length + plan.diff.added.length}</span>}
              </span>
            </button>
          ))}
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {tab === 'guests' && <GuestList />}
          {tab === 'rules' && <Rules />}
          {tab === 'issues' && <Issues />}
          {tab === 'changes' && <Changes />}
        </div>
        <div className="flex items-center justify-between border-t border-white/8 px-3 py-2 text-[11px] text-white/45">
          <button className="hover:text-white" onClick={() => download('guest-template.csv', CSV_TEMPLATE)}>CSV template</button>
          <button className="hover:text-white" onClick={() => resetDemo()}>Reset demo wedding</button>
        </div>
      </aside>

      {/* right column */}
      <div className="absolute right-3 top-20 bottom-[118px] z-10 flex w-[370px] max-w-[calc(100vw-1.5rem)] flex-col gap-2">
        <Metrics />
        <DetailPanel />
      </div>

      {/* bottom: pipeline + view controls */}
      <div className="absolute bottom-3 right-3 z-10 w-[calc(100%-1.5rem)] lg:left-[345px] lg:w-auto">
        <div className="mb-2 flex justify-end">
          <ViewControls />
        </div>
        <Pipeline />
      </div>

      {!plan && !running && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="glass pointer-events-auto rounded-3xl px-8 py-6">
            <div className="font-display text-2xl">{problem.guests.length} guests are waiting outside</div>
            <p className="mt-1 max-w-sm text-sm text-white/60">Grandparents want the warm tables, Dadaji needs step-free access, and Rakesh Chacha can't sit with Mukesh Mama.</p>
            <button className="btn btn-primary mt-4" onClick={() => solve()}>
              <Sparkles className="size-4" /> Seat everyone
            </button>
          </div>
        </motion.div>
      )}

      <AnimatePresence>{rsvpOpen && <LateRsvpDialog onClose={() => setRsvpOpen(false)} />}</AnimatePresence>
    </div>
  );
}

function ViewControls() {
  const s = useApp();
  const Toggle = ({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title: string }) => (
    <button title={title} onClick={onClick} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${on ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'}`}>
      {children}
    </button>
  );
  return (
    <div className="glass flex flex-wrap items-center gap-0.5 rounded-xl p-1">
      <Toggle title="Show the warmth heatmap the solver uses" on={s.showHeatmap} onClick={() => s.set({ showHeatmap: !s.showHeatmap })}><Thermometer className="size-3.5" /> Heatmap</Toggle>
      <Toggle title="Show cold air from doors and windows" on={s.showDraught} onClick={() => s.set({ showDraught: !s.showDraught })}><Wind className="size-3.5" /> Draughts</Toggle>
      <div className="mx-1 h-4 w-px bg-white/10" />
      {(['side', 'age', 'need'] as const).map((m) => (
        <Toggle key={m} title={`Colour guests by ${m}`} on={s.colorMode === m} onClick={() => s.set({ colorMode: m })}>
          {m === 'side' ? 'Side' : m === 'age' ? 'Age' : 'Needs'}
        </Toggle>
      ))}
      <div className="mx-1 h-4 w-px bg-white/10" />
      <Toggle title="Slowly orbit the hall" on={s.autoRotate} onClick={() => s.set({ autoRotate: !s.autoRotate })}><RefreshCw className="size-3.5" /></Toggle>
      <Toggle title="Back to overview" on={false} onClick={() => s.overview()}><Home className="size-3.5" /></Toggle>
      <Legend />
    </div>
  );
}

function Legend() {
  const mode = useApp((s) => s.colorMode);
  const items =
    mode === 'side' ? [['#f472b6', 'Bride'], ['#38bdf8', 'Groom'], ['#a78bfa', 'Both']]
    : mode === 'age' ? [['#f6a623', 'Elder'], ['#cbd5e1', 'Adult'], ['#34d399', 'Child'], ['#fb7185', 'Infant']]
    : [['#ff9f1c', 'Needs warmth'], ['#38bdf8', 'Wheelchair'], ['#e879f9', 'VIP']];
  return (
    <div className="ml-1 hidden items-center gap-2 pr-1.5 xl:flex">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1 text-[10px] text-white/60">
          <span className="size-2 rounded-full" style={{ background: c }} /> {l}
        </span>
      ))}
    </div>
  );
}

const FILTERS = [
  { key: 'all', label: 'All', icon: Users, f: () => true },
  { key: 'elder', label: 'Elders', icon: Flame, f: (g: Guest) => g.age === 'elder' },
  { key: 'wc', label: 'Wheelchair', icon: Accessibility, f: (g: Guest) => !!g.wheelchair },
  { key: 'vip', label: 'VIP', icon: Crown, f: (g: Guest) => !!g.vip },
  { key: 'kids', label: 'Kids', icon: Baby, f: (g: Guest) => g.age === 'child' || g.age === 'infant' },
] as const;

function GuestList() {
  const problem = useApp((s) => s.problem);
  const plan = useApp((s) => s.plan);
  const selectGuest = useApp((s) => s.selectGuest);
  const selected = useApp((s) => s.selectedGuest);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all');
  const tables = useMemo(() => new Map(problem.hall.tables.map((t) => [t.id, t])), [problem.hall]);
  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter)!.f;
    const s = q.trim().toLowerCase();
    return problem.guests.filter((g) => f(g) && (!s || g.name.toLowerCase().includes(s) || g.familyName.toLowerCase().includes(s) || (g.relation ?? '').toLowerCase().includes(s)));
  }, [problem.guests, q, filter]);

  return (
    <div className="p-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/35" />
        <input className="input pl-9" placeholder="Search guests, families, relations…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {FILTERS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setFilter(key)} className={`chip transition-colors ${filter === key ? 'border-marigold/50 bg-marigold/15 text-marigold-soft' : 'text-white/60 hover:text-white'}`}>
            <Icon className="size-3" /> {label}
          </button>
        ))}
      </div>
      <div className="mt-2 text-[11px] text-white/40">{list.length} guests</div>
      <ul className="mt-1 space-y-0.5">
        {list.slice(0, 250).map((g) => {
          const t = plan?.assignment[g.id];
          const w = t ? plan?.warmth[t] ?? 0 : undefined;
          return (
            <li key={g.id}>
              <button
                onClick={() => selectGuest(g.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${selected === g.id ? 'bg-marigold/15' : 'hover:bg-white/5'}`}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: g.side === 'bride' ? '#f472b6' : g.side === 'groom' ? '#38bdf8' : '#a78bfa' }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">
                    {g.name} {g.wheelchair && <Accessibility className="inline size-3 text-sky" />} {g.vip && <Crown className="inline size-3 text-marigold" />}
                  </span>
                  <span className="block truncate text-[11px] text-white/45">{g.relation ?? g.familyName}</span>
                </span>
                {t && (
                  <span className="chip shrink-0" style={{ borderColor: 'transparent', background: `${warmthColor(w ?? 0).replace('rgb', 'rgba').replace(')', ',0.18)')}` }}>
                    {tables.get(t)?.id}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {list.length > 250 && <div className="py-2 text-center text-[11px] text-white/40">Showing 250 of {list.length}. Refine your search.</div>}
    </div>
  );
}

function GuestPicker({ value, onChange, placeholder }: { value: string; onChange: (id: string) => void; placeholder: string }) {
  const guests = useApp((s) => s.problem.guests);
  const [text, setText] = useState('');
  const id = useMemo(() => `dl-${placeholder.replace(/\W/g, '')}`, [placeholder]);
  return (
    <>
      <input
        className="input"
        list={id}
        placeholder={placeholder}
        value={text || guests.find((g) => g.id === value)?.name || ''}
        onChange={(e) => {
          setText(e.target.value);
          const g = guests.find((x) => x.name.toLowerCase() === e.target.value.toLowerCase());
          onChange(g?.id ?? '');
        }}
      />
      <datalist id={id}>
        {guests.map((g) => <option key={g.id} value={g.name}>{g.relation ?? g.familyName}</option>)}
      </datalist>
    </>
  );
}

function Rules() {
  const problem = useApp((s) => s.problem);
  const addApart = useApp((s) => s.addApart);
  const addTogether = useApp((s) => s.addTogether);
  const removeRule = useApp((s) => s.removeRule);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [kind, setKind] = useState<'apart' | 'together'>('apart');
  const name = (id: string) => problem.guests.find((g) => g.id === id)?.name ?? id;
  const [k, setK] = useState(0);
  return (
    <div className="space-y-4 p-3">
      <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
        <div className="mb-2 text-xs font-semibold">Add a rule</div>
        <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-1">
          {(['apart', 'together'] as const).map((x) => (
            <button key={x} onClick={() => setKind(x)} className={`rounded-md py-1 text-xs font-semibold ${kind === x ? 'bg-white/15' : 'text-white/50'}`}>
              {x === 'apart' ? 'Keep apart' : 'Seat together'}
            </button>
          ))}
        </div>
        <div className="space-y-1.5" key={k}>
          <GuestPicker value={a} onChange={setA} placeholder="First guest" />
          <GuestPicker value={b} onChange={setB} placeholder="Second guest" />
        </div>
        <button
          className="btn btn-primary mt-2 w-full justify-center"
          disabled={!a || !b || a === b}
          onClick={() => {
            if (kind === 'apart') addApart(a, b);
            else addTogether(a, b);
            setA('');
            setB('');
            setK(k + 1);
          }}
        >
          <Plus className="size-4" /> Add rule
        </button>
      </div>
      <RuleList title="Keep apart (hard rule)" items={problem.constraints.apart.map(([x, y]) => `${name(x)}  ✕  ${name(y)}`)} onRemove={(i) => removeRule('apart', i)} />
      <RuleList title="Seat together (hard rule)" items={problem.constraints.together.map((grp) => grp.map(name).join('  +  '))} onRemove={(i) => removeRule('together', i)} />
      <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/55">
        <div className="mb-1 font-semibold text-white/80">Always applied</div>
        Tables never go over capacity · wheelchair users only at step-free tables · families stay together · warmth goes first to grandparents, then infants · VIPs near the mandap · bride and groom sides mostly at separate tables · no child left alone at a table of adults.
      </div>
    </div>
  );
}

function RuleList({ title, items, onRemove }: { title: string; items: string[]; onRemove: (i: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">{title}</div>
      {items.length === 0 && <div className="text-xs text-white/35">None yet.</div>}
      <ul className="space-y-1">
        {items.map((t, i) => (
          <li key={i} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs">
            <span className="flex-1">{t}</span>
            <button className="text-white/35 hover:text-sindoor" onClick={() => onRemove(i)} aria-label="Remove rule"><Trash2 className="size-3.5" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Issues() {
  const plan = useApp((s) => s.plan);
  const selectTable = useApp((s) => s.selectTable);
  if (!plan) return <Empty text="Solve the hall to see any problems here." />;
  if (plan.violations.length === 0)
    return (
      <div className="p-6 text-center">
        <div className="text-3xl">🎉</div>
        <div className="mt-2 text-sm font-semibold">No problems</div>
        <div className="text-xs text-white/50">Every hard rule is met and every grandparent is warm.</div>
      </div>
    );
  return (
    <ul className="space-y-1.5 p-2.5">
      {plan.violations.map((v, i) => (
        <li key={i}>
          <button onClick={() => v.tableId && selectTable(v.tableId)} className="w-full rounded-xl border border-white/8 bg-white/[0.03] p-2.5 text-left hover:bg-white/[0.06]">
            <div className="flex items-center gap-2">
              <span className={`chip ${v.hard ? 'text-sindoor' : 'text-marigold-soft'}`}>{v.hard ? 'Must fix' : 'Could improve'}</span>
              <span className="text-[10px] uppercase tracking-wider text-white/40">{v.kind.replace('-', ' ')}</span>
            </div>
            <div className="mt-1 text-xs leading-relaxed">{v.message}</div>
            {v.suggestion && <div className="mt-1 flex gap-1 text-[11px] text-mint"><ArrowRight className="mt-0.5 size-3 shrink-0" /> {v.suggestion}</div>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Changes() {
  const plan = useApp((s) => s.plan);
  const problem = useApp((s) => s.problem);
  const selectGuest = useApp((s) => s.selectGuest);
  if (!plan?.diff) return <Empty text="When a family RSVPs late, every change the solver makes shows up here." />;
  const g = (id: string) => problem.guests.find((x) => x.id === id);
  const label = (id: string | null) => problem.hall.tables.find((t) => t.id === id)?.label ?? id ?? '—';
  return (
    <div className="space-y-3 p-3">
      <div className="rounded-xl bg-sky/10 p-3 text-xs leading-relaxed">
        <span className="font-semibold">{plan.diff.added.length} added</span>, <span className="font-semibold">{plan.diff.moved.length} moved</span>. Everyone else ({problem.guests.length - plan.diff.added.length - plan.diff.moved.length} guests) keeps their seat.
      </div>
      <Section title="Seated (new)">
        {plan.diff.added.map((id) => (
          <Row key={id} onClick={() => selectGuest(id)} name={g(id)?.name ?? id} detail={`→ ${label(plan.assignment[id])}`} tone="text-mint" />
        ))}
      </Section>
      <Section title="Moved to make room">
        {plan.diff.moved.length === 0 && <div className="text-xs text-white/40">Nobody had to move.</div>}
        {plan.diff.moved.map((m) => (
          <Row key={m.guestId} onClick={() => selectGuest(m.guestId)} name={g(m.guestId)?.name ?? m.guestId} detail={`${label(m.from)} → ${label(m.to)}`} tone="text-sky" />
        ))}
      </Section>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">{title}</div>
    <div className="space-y-0.5">{children}</div>
  </div>
);
const Row = ({ name, detail, tone, onClick }: { name: string; detail: string; tone: string; onClick: () => void }) => (
  <button onClick={onClick} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/5">
    <span className="truncate">{name}</span>
    <span className={`shrink-0 ${tone}`}>{detail}</span>
  </button>
);
const Empty = ({ text }: { text: string }) => <div className="p-6 text-center text-xs text-white/45">{text}</div>;

function DetailPanel() {
  const problem = useApp((s) => s.problem);
  const plan = useApp((s) => s.plan);
  const tableId = useApp((s) => s.selectedTable);
  const selectedGuest = useApp((s) => s.selectedGuest);
  const selectGuest = useApp((s) => s.selectGuest);
  const moveGuest = useApp((s) => s.moveGuest);
  const selectTable = useApp((s) => s.selectTable);
  const seats = useMemo(() => seatMap(problem, plan), [problem, plan]);
  const table = problem.hall.tables.find((t) => t.id === tableId);
  if (!table || !plan) return null;
  const members = problem.guests.filter((g) => plan.assignment[g.id] === table.id).sort((a, b) => (seats.get(a.id)?.seat ?? 0) - (seats.get(b.id)?.seat ?? 0));
  const groups = new Map<string, Guest[]>();
  for (const g of members) {
    const k = plan.guestUnit[g.id];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(g);
  }
  const w = plan.warmth[table.id] ?? 0;
  const heater = nearestFeature(problem.hall, table, ['heater']);
  const draught = nearestFeature(problem.hall, table, ['door', 'entrance', 'window']);
  const free = problem.hall.tables.map((t) => ({ t, free: t.seats - problem.guests.filter((g) => plan.assignment[g.id] === t.id).length }));

  return (
    <motion.div key={table.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }} className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
      <div className="border-b border-white/8 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display text-xl font-semibold">{table.label}</div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              <span className="chip">{members.length}/{table.seats} seated</span>
              {table.accessible && <span className="chip text-sky"><Accessibility className="size-3" /> Step-free</span>}
            </div>
          </div>
          <button onClick={() => selectTable(undefined, false)} className="text-white/40 hover:text-white" aria-label="Close"><X className="size-4" /></button>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[11px] text-white/55">
            <span>Warmth</span>
            <span className="tabular-nums">{Math.round(w * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gradient-to-r from-[#386eff] via-[#8b5cf6] to-[#ffd65c]">
            <div className="h-full bg-black/60" style={{ marginLeft: `${w * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] text-white/45">
            {heater && <span>🔥 {heater.feature.label} · {heater.d.toFixed(1)} m</span>}
            {draught && <span>🌬 {draught.feature.label} · {draught.d.toFixed(1)} m</span>}
          </div>
        </div>
      </div>
      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {[...groups.entries()].map(([key, gs]) => (
          <div key={key} className="rounded-xl border border-white/8 bg-white/[0.03] p-2.5">
            <div className="text-xs font-semibold">{gs[0].familyName}</div>
            <ul className="mt-1.5 space-y-1">
              {gs.map((g) => (
                <li key={g.id} className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${selectedGuest === g.id ? 'bg-marigold/15' : ''}`}>
                  <span className="w-5 text-center text-[10px] tabular-nums text-white/40">{(seats.get(g.id)?.seat ?? 0) + 1}</span>
                  <button className="min-w-0 flex-1 text-left" onClick={() => selectGuest(g.id)}>
                    <div className="truncate text-[13px]">{g.name}</div>
                    <div className="flex flex-wrap gap-1">
                      {guestTags(g).map((t) => <span key={t} className="text-[10px] text-marigold-soft/80">{t}</span>)}
                      {g.relation && <span className="truncate text-[10px] text-white/40">{g.relation}</span>}
                    </div>
                  </button>
                  <select
                    className="input w-[78px] shrink-0 !px-1.5 !py-1 text-[11px]"
                    value=""
                    onChange={(e) => e.target.value && moveGuest(g.id, e.target.value)}
                    title="Move this guest by hand"
                  >
                    <option value="">Move…</option>
                    {free.filter((x) => x.t.id !== table.id).map((x) => (
                      <option key={x.t.id} value={x.t.id}>{x.t.id} ({x.free} free{x.t.accessible ? ', step-free' : ''})</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
            <ul className="mt-2 space-y-1 border-t border-white/6 pt-2">
              {(plan.reasons[key] ?? []).map((r, i) => (
                <li key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-white/65">
                  <Sparkles className="mt-0.5 size-3 shrink-0 text-marigold" /> {r}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {members.length === 0 && <Empty text="This table is empty. Spare capacity for late RSVPs." />}
      </div>
      {selectedGuest && plan.assignment[selectedGuest] === table.id && (
        <div className="border-t border-white/8 p-2.5">
          <button className="btn btn-ghost w-full justify-center" onClick={() => selectGuest(selectedGuest, true)}>
            <LocateFixed className="size-4" /> See the view from this seat
          </button>
        </div>
      )}
    </motion.div>
  );
}
