import { useState } from 'react';
import { motion } from 'motion/react';
import { Accessibility, Baby, Minus, Plus, UserPlus, X } from 'lucide-react';
import { useApp } from '../store';
import type { Side } from '../solver/types';

export function LateRsvpDialog({ onClose }: { onClose: () => void }) {
  const lateRsvp = useApp((s) => s.lateRsvp);
  const [surname, setSurname] = useState('Kohli');
  const [size, setSize] = useState(5);
  const [elders, setElders] = useState(1);
  const [wheelchair, setWheelchair] = useState(true);
  const [infant, setInfant] = useState(true);
  const [side, setSide] = useState<Side>('bride');

  const submit = () => {
    onClose();
    lateRsvp({ surname: surname.trim() || 'Kohli', size, elders, wheelchair: wheelchair && elders > 0, infant, side });
  };

  return (
    <motion.div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rsvp-title"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        className="glass w-full max-w-md rounded-3xl p-5"
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="chip text-marigold-soft">📞 Ring ring, it's the day before the wedding</div>
            <h2 id="rsvp-title" className="mt-2 font-display text-2xl">A family just RSVP'd</h2>
            <p className="mt-1 text-sm text-white/60">The solver fits them in while moving as few people as possible. Everyone else keeps their seat.</p>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white" aria-label="Close"><X className="size-5" /></button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-white/70">Family surname</span>
            <input className="input mt-1" value={surname} onChange={(e) => setSurname(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="People" value={size} min={1} max={8} onChange={(v) => { setSize(v); if (elders > v) setElders(v); }} />
            <Stepper label="Grandparents" value={elders} min={0} max={Math.min(2, size)} onChange={setElders} />
          </div>
          <div>
            <span className="text-xs font-semibold text-white/70">Guest of</span>
            <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1">
              {(['bride', 'groom', 'both'] as Side[]).map((s) => (
                <button key={s} onClick={() => setSide(s)} className={`rounded-lg py-1.5 text-xs font-semibold capitalize ${side === s ? 'bg-white/15' : 'text-white/50'}`}>{s}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Check on={wheelchair && elders > 0} disabled={elders === 0} onClick={() => setWheelchair(!wheelchair)}><Accessibility className="size-3.5" /> Grandparent uses a wheelchair</Check>
            <Check on={infant} onClick={() => setInfant(!infant)}><Baby className="size-3.5" /> Bringing an infant</Check>
          </div>
        </div>

        <button className="btn btn-primary mt-5 w-full justify-center" onClick={submit}>
          <UserPlus className="size-4" /> Fit them in
        </button>
      </motion.div>
    </motion.div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div>
      <span className="text-xs font-semibold text-white/70">{label}</span>
      <div className="mt-1 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-1">
        <button className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-30" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}><Minus className="size-4" /></button>
        <span className="text-lg font-bold tabular-nums">{value}</span>
        <button className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}><Plus className="size-4" /></button>
      </div>
    </div>
  );
}

function Check({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className={`chip !px-2.5 !py-1.5 !text-xs transition-colors disabled:opacity-40 ${on ? 'border-sky/50 bg-sky/15 text-sky' : 'text-white/60'}`}>
      {children}
    </button>
  );
}
