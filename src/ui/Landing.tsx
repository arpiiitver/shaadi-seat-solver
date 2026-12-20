import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Accessibility, ArrowRight, Flame, GitBranch, Search, Swords, UserPlus } from 'lucide-react';
import { useApp } from '../store';
import { Hall3D } from '../three/Hall3D';

const fade = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.09, type: 'spring' as const, stiffness: 120, damping: 20 } }),
};

export function Landing() {
  const quickPreview = useApp((s) => s.quickPreview);
  const plan = useApp((s) => s.plan ?? s.previewPlan);
  useEffect(() => {
    quickPreview();
  }, [quickPreview]);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      {/* HERO */}
      <section className="relative h-[100svh] min-h-[640px] overflow-hidden">
        <div className="absolute inset-0">
          <Hall3D variant="landing" interactive={false} />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />

        <nav className="absolute inset-x-0 top-0 z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🪷</span>
            <span className="font-display text-xl font-semibold">Shaadi <span className="text-gold">Seat Solver</span></span>
          </div>
          <div className="flex items-center gap-2">
            <a href="#/seat" className="btn btn-ghost"><Search className="size-4" /> Find my seat</a>
            <a href="#/planner" className="btn btn-primary">Open planner <ArrowRight className="size-4" /></a>
          </div>
        </nav>

        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-6">
          <motion.div initial="hidden" animate="show" className="max-w-xl">
            <motion.div custom={0} variants={fade} className="chip text-marigold-soft">❄️ Built for winter weddings · AWS Winter Hacks</motion.div>
            <motion.h1 custom={1} variants={fade} className="mt-4 font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              400 guests.<br />46 tables.<br /><span className="text-gold">Zero drama.</span>
            </motion.h1>
            <motion.p custom={2} variants={fade} className="mt-5 max-w-lg text-lg leading-relaxed text-white/70">
              Dadi gets the warm spot by the heater. Dadaji's wheelchair gets a step-free table. Rakesh Chacha and Mukesh Mama end up on opposite sides of the hall. And when the Kohlis RSVP the night before, we fit them in without reshuffling everyone.
            </motion.p>
            <motion.div custom={3} variants={fade} className="mt-8 flex flex-wrap gap-3">
              <a href="#/planner" className="btn btn-primary !px-6 !py-3 !text-base">Plan the seating <ArrowRight className="size-4" /></a>
              <a href="#/seat" className="btn btn-ghost !px-6 !py-3 !text-base">I'm a guest</a>
            </motion.div>
            <motion.div custom={4} variants={fade} className="mt-8 flex gap-6 text-sm text-white/55">
              <Stat n={plan ? `${plan.metrics.hardViolations}` : '0'} l="rules broken" />
              <Stat n={plan ? `${plan.metrics.vulnerableWarmPct}%` : '—'} l="grandparents warm" />
              <Stat n="< 2s" l="to seat 400" />
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* THE HARD PART */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-marigold">The hard part</div>
          <h2 className="mt-2 font-display text-4xl font-semibold">Everyone wants the same warm tables.</h2>
          <p className="mt-3 text-white/60">There are only so many seats near the heaters, and the main entrance lets in a blast of cold air every time someone walks in. A spreadsheet can't settle that fairly. Our solver can.</p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card icon={Flame} title="Warmth goes to those who need it" body="Every table gets a warmth score from the heaters, doors and windows. Grandparents get first pick, then infants. Young cousins can sit by the door." />
          <Card icon={Accessibility} title="Step-free by default" body="Wheelchair users are only ever seated at accessible tables near the entrance, with their chair removed and a heater close by." />
          <Card icon={Swords} title="Feuds, respected" body="Keep-apart rules are hard rules. The two uncles will never share a table, and you can see exactly how far apart they ended up." />
          <Card icon={UserPlus} title="Late RSVPs, minimal drama" body="A repair solve keeps the existing plan, seats the new family, and moves as few people as possible. It shows every move it made." />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-6 pb-20">
        <div className="glass rounded-3xl p-8">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-marigold">How it works</div>
              <h2 className="mt-2 font-display text-3xl font-semibold">An AWS Step Functions workflow</h2>
              <ol className="mt-5 space-y-3 text-sm text-white/70">
                <li><b className="text-white">1. Group.</b> Families and "seat together" requests become units. Feuds become hard edges between units.</li>
                <li><b className="text-white">2. Prioritise.</b> The most constrained and most vulnerable units are placed first: wheelchairs, then grandparents and infants.</li>
                <li><b className="text-white">3. Anneal.</b> More than 100,000 simulated-annealing moves and swaps, scored table by table, polish the plan in under a second on Lambda.</li>
                <li><b className="text-white">4. Repair.</b> For a late RSVP, every moved guest adds a cost, and ejection chains free up a step-free seat when one is needed.</li>
                <li><b className="text-white">5. Explain.</b> Every family gets a plain-English reason for its seat, and every problem comes with a suggested fix.</li>
              </ol>
            </div>
            <Architecture />
          </div>
        </div>
      </section>

      <footer className="border-t border-white/8 px-6 py-8 text-center text-xs text-white/40">
        Shaadi Seat Solver · AWS Winter Hacks 2026 · AWS Amplify, AWS Lambda, AWS Step Functions, Amazon DynamoDB and Amazon API Gateway
      </footer>
    </div>
  );
}

const Stat = ({ n, l }: { n: string; l: string }) => (
  <div>
    <div className="text-2xl font-bold text-white tabular-nums">{n}</div>
    <div className="text-xs">{l}</div>
  </div>
);

function Card({ icon: Icon, title, body }: { icon: typeof Flame; title: string; body: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} className="glass rounded-2xl p-5">
      <div className="flex size-10 items-center justify-center rounded-xl bg-marigold/15"><Icon className="size-5 text-marigold" /></div>
      <div className="mt-4 font-semibold">{title}</div>
      <p className="mt-1.5 text-sm leading-relaxed text-white/60">{body}</p>
    </motion.div>
  );
}

function Architecture() {
  const Box = ({ title, sub, accent = false }: { title: string; sub: string; accent?: boolean }) => (
    <div className={`rounded-xl border px-3 py-2.5 ${accent ? 'border-marigold/40 bg-marigold/10' : 'border-white/10 bg-white/[0.04]'}`}>
      <div className="text-sm font-semibold">{title}</div>
      <div className="text-[11px] text-white/50">{sub}</div>
    </div>
  );
  const Arrow = () => <div className="flex justify-center py-1 text-white/30">↓</div>;
  return (
    <div className="text-center">
      <Box title="AWS Amplify Hosting" sub="React + Three.js app, deployed from Git" />
      <Arrow />
      <Box title="Amazon API Gateway (HTTP API)" sub="POST /solve · GET /plans/{eventId}" />
      <Arrow />
      <Box title="AWS Lambda: api" sub="StartSyncExecution" />
      <Arrow />
      <div className="rounded-2xl border border-marigold/30 p-3">
        <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-marigold"><GitBranch className="size-3.5" /> AWS Step Functions · Express</div>
        <div className="grid grid-cols-4 items-center gap-2">
          <Box title="Validate" sub="Lambda" accent />
          <div className="grid gap-2">
            <Box title="Solve" sub="Lambda" accent />
            <Box title="Repair" sub="Lambda" accent />
          </div>
          <Box title="Explain" sub="Lambda" accent />
          <Box title="Save" sub="DynamoDB" accent />
        </div>
      </div>
      <p className="mt-3 text-[11px] text-white/45">The same TypeScript solver runs in Lambda and, if AWS can't be reached, in a Web Worker in the browser.</p>
    </div>
  );
}
