# 🪷 Shaadi Seat Solver

**Seat 400 wedding guests in seconds.** Grandparents get the warm tables, wheelchair users get step-free seats, feuding uncles never share a table, and when a family RSVPs the night before, the plan is repaired with the fewest possible moves. Every guest can walk through the hall in 3D to find their seat.

Built for **AWS Winter Hacks 2026** on AWS Amplify, AWS Step Functions, AWS Lambda, Amazon API Gateway and Amazon DynamoDB.

- **Live app:** https://main.d33hwwq0bjutjl.amplifyapp.com
- **Planner:** `/#/planner` · **Guest "find my seat":** `/#/seat`

---

## The problem

Indian winter weddings are huge, the halls are cold, and seating is political.

- Everyone wants the tables near the heaters. The main door lets in cold air every time it opens.
- Dadi and Nana need warmth. Dadaji's wheelchair needs a step-free route. Babies shouldn't sit in a draught.
- *Rakesh Chacha and Mukesh Mama must not sit at the same table.*
- Families want to sit together. Bride's side and groom's side mostly prefer their own tables.
- Then the phone rings the night before: the Kohlis are coming after all, with Pushpa Nani in her wheelchair.

Families usually solve this with a spreadsheet, an argument and a late night. Shaadi Seat Solver does it in under a second and explains each decision.

## What it does

| | |
|---|---|
| **Solve** | Seats 400 guests at 46 tables with 0 hard-rule violations in about 0.3 s on Lambda |
| **Warmth model** | Every table gets a warmth score from the heaters, doors, windows and walls. Vulnerable guests get the warm tables first. |
| **Hard rules** | Table capacity, wheelchair → accessible table, keep-apart pairs, seat-together groups |
| **Soft goals** | Warmth for elders and infants, VIPs near the mandap, keep bride and groom sides separate, no lonely child, shared language |
| **Late RSVP repair** | Seats a new family and moves as few existing guests as possible. Shows each move made. |
| **Explanations** | Every family gets plain-English reasons for its table. Every problem comes with a suggested fix. |
| **Manual edits** | Move anyone by hand. Rules are re-checked immediately, with a warning if one breaks. |
| **3D hall** | Guests walk in from the courtyard to their seats. Warmth heatmap, draught particles, heaters, mandap. |
| **Guest view** | Type your name, fly to your table, then see the view from your own chair |
| **CSV in and out** | Import a guest list. Export the plan with seat numbers and reasons. |

## Architecture

```
 Browser (React + Three.js)                         AWS (ap-south-1)
 ─────────────────────────                          ─────────────────────────────────────────────
  AWS Amplify Hosting  ──POST /solve──▶  API Gateway (HTTP API) ──▶ Lambda "api"
                                                                       │ StartSyncExecution
                                                                       ▼
                                   ┌──────── Step Functions (Express) ─────────────────┐
                                   │ Validate ─▶ Mode? ─┬▶ Solve  ─┐                    │
                                   │  (Lambda)          └▶ Repair ─┴▶ Explain ─▶ Save    │
                                   │                       (Lambda)    (Lambda)  (DynamoDB│
                                   │                                             PutItem) │
                                   └────────────────────────────────────────────────────┘
                     GET /plans/{eventId} ──▶ Lambda "api" ──▶ DynamoDB (plan version history)
```

- **Infrastructure as code:** everything is defined in [`amplify/backend.ts`](amplify/backend.ts) (Amplify Gen 2 + CDK).
- **One solver, two runtimes.** [`src/solver`](src/solver) is plain TypeScript. It runs inside Lambda as the Step Functions tasks, and in a Web Worker in the browser if AWS can't be reached.
- **Real timings in the UI.** Each Lambda appends its timing to a `trace` in the workflow state, and the UI animates the actual Step Functions run with those numbers.

## The algorithm (the hard part)

1. **Units.** Families are merged with "seat together" requests using union-find. Oversized groups are split into table-sized chunks, with wheelchair users and elders kept in the same chunk.
2. **Thermal field.** `warmth(x, z) = Σ heaters·gauss(5.5 m) − Σ doors·gauss(8 m) − Σ windows·gauss(6 m) + stage − wall loss`, normalised across tables. The heatmap in the UI draws exactly this field.
3. **Cost.** The cost is decomposed per table, so each move is evaluated in O(table size):
   - Hard rules (×1000): over capacity, keep-apart broken, wheelchair at a non-accessible table
   - Soft goals: `Σ need·(1 − warmth)·4` where need is elder 6, infant 5, wheelchair +1.5, child 0.6, adult 0.25. Plus VIP distance to the stage, mixing of the two sides, a lone child, a lone language, and nearly empty tables.
4. **Greedy by priority.** Wheelchairs first, then units with feuds, then by warmth need. This is how the fight over the warm tables gets settled fairly.
5. **Simulated annealing.** About 120k unit moves and unit swaps with geometric cooling, keeping the best plan found.
6. **Ejection chains.** For anything still breaking a hard rule, the solver tries "move A to table X and bump B from X to its best other table". Annealing alone rarely finds these, because the first half of the move looks worse.
7. **Repair mode.** Starts from the current plan. Every guest moved from their table costs 3, and annealing runs cooler. The result: a late family of 5 that includes a wheelchair user gets seated with about 6 people moved instead of a full reshuffle.

Results on the 400-guest demo: **0 hard violations, 100% wheelchair access, 2/2 feuds kept apart, 100% families intact, about 80% of elders and infants at the warmest third of tables** (average warmth 0.81 vs 0.55 for other guests).

## Run it locally

```bash
npm install
npm run dev          # http://localhost:5173. Without AWS it uses the in-browser engine.
npm test             # 14 solver tests (capacity, feuds, wheelchairs, warmth, repair, determinism)
npm run bench        # solve + late-RSVP repair benchmark in the terminal
```

### Deploy the backend to your AWS account

```bash
npx ampx sandbox --once      # deploys Lambda + Step Functions + DynamoDB + API, writes amplify_outputs.json
npm run build                # the frontend picks up the API URL from amplify_outputs.json
```

For full CI/CD, connect the repo in the Amplify console. `amplify.yml` deploys the backend with `ampx pipeline-deploy` and then builds the frontend.

## Project layout

```
amplify/                 AWS backend (Amplify Gen 2 + CDK)
  backend.ts             Step Functions state machine, DynamoDB, HTTP API
  functions/             validate · solve · repair · explain · api Lambdas
src/solver/              the seating engine (shared by Lambda and browser)
  engine.ts              units, cost model, greedy, annealing, ejection chains, repair
  analyze.ts             validation, metrics, violations + suggested fixes, reasons
  hall.ts                venue model + thermal field
  demo.ts                400-guest "Priya weds Arjun" Punjabi–Tamil wedding
src/three/               3D hall (react-three-fiber)
src/ui/                  landing, planner, guest view
```

## Built with AI assistance

Claude Code (Anthropic) was used as an AI pair-programmer throughout this project: architecture, solver, 3D scene, UI and AWS infrastructure.

## Credits and licences

React, three.js, @react-three/fiber and drei, postprocessing, zustand, Motion, lucide-react and Tailwind CSS (all MIT). AWS Amplify, AWS CDK and the AWS SDK for JavaScript (Apache-2.0). Fonts: Fraunces and Inter (SIL OFL), via Google Fonts.
