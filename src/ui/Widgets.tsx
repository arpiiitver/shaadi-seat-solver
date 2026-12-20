import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, CircleDashed, Cloud, ExternalLink, Info, Loader2, Monitor, X, XCircle } from 'lucide-react';
import { useApp } from '../store';
import { AWS_REGION } from '../lib/api';

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="glass pointer-events-auto flex gap-3 rounded-2xl p-3.5"
          >
            <div className="mt-0.5">
              {t.tone === 'success' && <CheckCircle2 className="size-5 text-mint" />}
              {t.tone === 'warning' && <AlertTriangle className="size-5 text-marigold" />}
              {t.tone === 'error' && <XCircle className="size-5 text-sindoor" />}
              {t.tone === 'info' && <Info className="size-5 text-sky" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold leading-snug">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs leading-relaxed text-white/65">{t.body}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} className="self-start text-white/40 hover:text-white" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Live view of the AWS Step Functions workflow (or the offline equivalent). */
export function Pipeline({ compact = false }: { compact?: boolean }) {
  const stages = useApp((s) => s.stages);
  const source = useApp((s) => s.source);
  const running = useApp((s) => s.running);
  const workflow = useApp((s) => s.workflow);
  const consoleUrl = workflow?.stateMachineArn && workflow.region
    ? `https://${workflow.region}.console.aws.amazon.com/states/home?region=${workflow.region}#/statemachines/view/${encodeURIComponent(workflow.stateMachineArn)}`
    : undefined;
  return (
    <div className="glass rounded-2xl p-3">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/55">
          {source === 'browser' ? <Monitor className="size-3.5" /> : <Cloud className="size-3.5 text-marigold" />}
          {source === 'browser' ? 'Offline engine · Web Worker' : `AWS Step Functions · Express${AWS_REGION ? ` · ${AWS_REGION}` : ''}`}
        </div>
        {workflow && source === 'aws' && !running && (
          <div className="flex items-center gap-2 text-[11px] text-white/50">
            <span>{Math.round(workflow.totalMs)} ms round trip</span>
            {consoleUrl && (
              <a href={consoleUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-marigold-soft hover:underline">
                Console <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}
      </div>
      <div className="flex items-stretch gap-1.5">
        {stages.map((s, i) => (
          <div key={s.key + i} className="flex min-w-0 flex-1 items-center gap-1.5">
            <div
              title={s.detail}
              className={`relative min-w-0 flex-1 overflow-hidden rounded-xl border px-2.5 py-2 transition-colors duration-300 ${
                s.status === 'done' ? 'border-mint/30 bg-mint/10' : s.status === 'running' ? 'border-marigold/50 bg-marigold/10' : s.status === 'error' ? 'border-sindoor/50 bg-sindoor/10' : 'border-white/8 bg-white/[0.03]'
              }`}
            >
              {s.status === 'running' && <div className="shimmer absolute inset-0" />}
              <div className="relative flex items-center gap-1.5">
                {s.status === 'done' && <CheckCircle2 className="size-3.5 shrink-0 text-mint" />}
                {s.status === 'running' && <Loader2 className="size-3.5 shrink-0 animate-spin text-marigold" />}
                {s.status === 'error' && <XCircle className="size-3.5 shrink-0 text-sindoor" />}
                {(s.status === 'pending' || s.status === 'skipped') && <CircleDashed className="size-3.5 shrink-0 text-white/30" />}
                <span className="truncate text-xs font-semibold">{s.label}</span>
              </div>
              {!compact && (
                <div className="relative mt-0.5 flex items-center justify-between gap-1 text-[10px] text-white/50">
                  <span className="truncate">{s.service}</span>
                  {s.ms !== undefined && s.status === 'done' && <span className="tabular-nums text-white/70">{s.ms < 1 ? '<1' : Math.round(s.ms)} ms</span>}
                </div>
              )}
            </div>
            {i < stages.length - 1 && <div className={`h-px w-2 shrink-0 ${s.status === 'done' ? 'bg-mint/50' : 'bg-white/15'}`} />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Metric({ label, value, sub, tone = 'default' }: { label: string; value: string; sub?: string; tone?: 'default' | 'good' | 'bad' | 'warm' }) {
  const color = tone === 'good' ? 'text-mint' : tone === 'bad' ? 'text-sindoor' : tone === 'warm' ? 'text-marigold' : 'text-white';
  return (
    <div className="min-w-0 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/45">{label}</div>
      <motion.div key={value} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`text-lg font-bold tabular-nums leading-tight ${color}`}>
        {value}
      </motion.div>
      {sub && <div className="truncate text-[10px] text-white/45">{sub}</div>}
    </div>
  );
}

export function Metrics() {
  const plan = useApp((s) => s.plan);
  const stale = useApp((s) => s.stale);
  if (!plan) return null;
  const m = plan.metrics;
  return (
    <div className="glass rounded-2xl p-2.5">
      {stale && <div className="mb-2 rounded-lg bg-marigold/15 px-2 py-1 text-[11px] text-marigold-soft">Rules changed since this plan was made. Run the solver again.</div>}
      <div className="grid grid-cols-3 gap-1.5">
        <Metric label="Seated" value={`${m.seated}/${m.guests}`} sub={`${m.tablesUsed} tables`} tone={m.seated === m.guests ? 'good' : 'bad'} />
        <Metric label="Rules broken" value={String(m.hardViolations)} sub="hard rules" tone={m.hardViolations ? 'bad' : 'good'} />
        <Metric label="Warm & cosy" value={`${m.vulnerableWarmPct}%`} sub="elders+infants in warm third" tone="warm" />
        <Metric label="Wheelchair" value={`${m.accessiblePct}%`} sub="at step-free tables" tone={m.accessiblePct === 100 ? 'good' : 'bad'} />
        <Metric label="Feuds" value={`${m.feudsRespected}/${m.feudsTotal}`} sub="kept apart" tone={m.feudsRespected === m.feudsTotal ? 'good' : 'bad'} />
        <Metric label="Families" value={`${m.familiesIntactPct}%`} sub="sitting together" tone={m.familiesIntactPct > 95 ? 'good' : 'default'} />
      </div>
    </div>
  );
}
