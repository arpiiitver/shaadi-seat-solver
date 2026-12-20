import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Eye, Map as MapIcon, Search, Sparkles } from 'lucide-react';
import { useApp } from '../store';
import { Hall3D } from '../three/Hall3D';
import { seatMap, warmthColor } from '../lib/seating';

/** What a guest sees: type your name, fly to your seat, look around. */
export function GuestView() {
  const problem = useApp((s) => s.problem);
  const plan = useApp((s) => s.plan ?? s.previewPlan);
  const quickPreview = useApp((s) => s.quickPreview);
  const selectGuest = useApp((s) => s.selectGuest);
  const selectedGuest = useApp((s) => s.selectedGuest);
  const overview = useApp((s) => s.overview);
  const [q, setQ] = useState('');
  const [pov, setPov] = useState(false);

  useEffect(() => {
    quickPreview();
    overview();
  }, [quickPreview, overview]);

  const seats = useMemo(() => seatMap(problem, plan), [problem, plan]);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return problem.guests.filter((g) => g.name.toLowerCase().includes(s)).slice(0, 6);
  }, [q, problem.guests]);

  const guest = problem.guests.find((g) => g.id === selectedGuest);
  const seat = guest ? seats.get(guest.id) : undefined;
  const table = seat ? problem.hall.tables.find((t) => t.id === seat.tableId) : undefined;
  const tablemates = seat ? problem.guests.filter((g) => g.id !== guest?.id && seats.get(g.id)?.tableId === seat.tableId) : [];
  const reasons = guest && plan ? plan.reasons[plan.guestUnit[guest.id]] ?? [] : [];

  const pick = (id: string) => {
    setQ('');
    setPov(false);
    selectGuest(id, false);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <Hall3D variant="guest" />
      </div>

      <div className="absolute left-3 top-3 z-20 flex items-center gap-2">
        <a href="#/" className="glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
          <span>🪷</span> <span className="font-display font-semibold">Priya & Arjun</span>
        </a>
        <a href="#/planner" className="glass rounded-xl px-3 py-2 text-xs text-white/70 hover:text-white">Planner →</a>
      </div>

      <div className="absolute inset-x-0 top-16 z-20 mx-auto w-full max-w-md px-3 sm:top-6">
        <div className="glass rounded-2xl p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
            <input autoFocus className="input !border-transparent !bg-transparent pl-9 !text-base" placeholder="Type your name to find your seat…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <AnimatePresence>
            {matches.length > 0 && (
              <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                {matches.map((g) => (
                  <li key={g.id}>
                    <button onClick={() => pick(g.id)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-white/8">
                      <span>
                        <span className="block text-sm font-medium">{g.name}</span>
                        <span className="block text-[11px] text-white/45">{g.relation ?? g.familyName}</span>
                      </span>
                      <span className="text-xs text-marigold">{seats.get(g.id) ? `Table ${seats.get(g.id)!.tableId.slice(1)}` : ''}</span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
          {!plan && <div className="px-3 pb-2 text-xs text-white/50">Preparing the seating plan…</div>}
        </div>
        {!guest && plan && (
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {['Kamla Devi Sharma', 'Om Prakash Sharma', 'Meenakshi Iyer', 'Rakesh Sharma'].map((n) => {
              const g = problem.guests.find((x) => x.name === n);
              return g ? (
                <button key={n} onClick={() => pick(g.id)} className="chip text-white/70 hover:text-white">Try “{n}”</button>
              ) : null;
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {guest && seat && table && (
          <motion.div
            key={guest.id}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30, delay: 0.3 }}
            className="absolute inset-x-0 bottom-3 z-20 mx-auto w-full max-w-md px-3"
          >
            <div className="glass rounded-3xl p-5">
              <div className="text-xs uppercase tracking-[0.2em] text-white/50">Welcome, {guest.name.split(' ')[0]} ji</div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div>
                  <div className="font-display text-4xl font-semibold text-gold">{table.label}</div>
                  <div className="text-sm text-white/70">Seat {seat.seat + 1} · {table.accessible ? 'step-free table' : guest.side === 'groom' ? "groom's side" : guest.side === 'bride' ? "bride's side" : 'friends of the couple'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-white/45">Warmth</div>
                  <div className="text-lg font-bold" style={{ color: warmthColor(plan!.warmth[table.id] ?? 0) }}>{Math.round((plan!.warmth[table.id] ?? 0) * 100)}%</div>
                </div>
              </div>
              {reasons.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {reasons.slice(0, 3).map((r, i) => (
                    <li key={i} className="flex gap-1.5 text-xs text-white/65"><Sparkles className="mt-0.5 size-3 shrink-0 text-marigold" /> {r}</li>
                  ))}
                </ul>
              )}
              {tablemates.length > 0 && (
                <div className="mt-3 text-xs text-white/55">
                  Sitting with {tablemates.slice(0, 4).map((g) => g.name.split(' ')[0]).join(', ')}{tablemates.length > 4 ? ` and ${tablemates.length - 4} others` : ''}.
                </div>
              )}
              <div className="mt-4 flex gap-2">
                <button className="btn btn-primary flex-1 justify-center" onClick={() => { setPov(!pov); selectGuest(guest.id, !pov); }}>
                  {pov ? <MapIcon className="size-4" /> : <Eye className="size-4" />} {pov ? 'Back to table view' : 'View from my seat'}
                </button>
                <button className="btn btn-ghost" onClick={() => { useApp.getState().set({ selectedGuest: undefined, selectedTable: undefined }); overview(); }} aria-label="Search again">
                  <ArrowLeft className="size-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
