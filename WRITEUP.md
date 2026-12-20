# Shaadi Seat Solver: Writeup

**Live:** https://main.d33hwwq0bjutjl.amplifyapp.com · **Category idea:** Shaadi Seating Solver

## The problem

A winter wedding with 400 guests has a seating problem that nobody wants to own. The hall has a few heaters, a main door that lets in cold air every time it opens, and draughty windows. Grandparents and babies need the warm tables. Wheelchair users need step-free seats near the entrance. Two uncles must never share a table. Families want to sit together, and each side of the wedding wants its own tables. Then a family RSVPs the night before, and the whole spreadsheet has to be redone.

**Who it's for:** the cousin, wedding planner or banquet manager who gets handed the guest list this wedding season. Also every guest, who gets to see exactly where they're sitting before they arrive.

## What we built

- **A seating solver** that handles the hard part: competition for the warm tables. Each table gets a warmth score from a model of the hall's heaters, doors, windows and walls. Guests are grouped into family units. The most constrained and most vulnerable units are placed first (wheelchairs, then grandparents and infants). Simulated annealing (about 120k moves and swaps) then polishes the plan, and ejection chains fix any hard rule that's still broken. Result for 400 guests: **0 hard violations, 100% wheelchair access, feuds kept apart, families intact, and elders and infants at an average warmth of 0.81 vs 0.55 for everyone else.**
- **Late-RSVP repair:** the solver starts from the existing plan, and every guest it moves counts as a cost. A late family of 5 with a wheelchair user is seated with about 6 people moved, and the app lists each of those moves.
- **Explanations:** each family sees why it sits where it does ("#6 warmest of 46 tables, 3.7 m from Heater F"). Each problem comes with a suggested fix.
- **A 3D hall** (Three.js): guests walk in from the courtyard to their seats. It has a warmth heatmap, draught particles, flickering heaters and a mandap. Clicking a table shows who is there and why.
- **Guest view:** type your name, fly to your table, then see the view from your chair.
- **Planner tools:** keep-apart and seat-together rules, manual moves with instant rule checking, CSV import and export.

## Where AWS fits

| Service | Role |
|---|---|
| **AWS Amplify (Gen 2)** | Hosts the React and Three.js app. The whole backend is defined in TypeScript in `amplify/backend.ts`. |
| **AWS Step Functions (Express)** | The seating workflow: Validate → (Solve or Repair) → Explain → Save. The API runs it with a synchronous `StartSyncExecution` call. |
| **AWS Lambda** | Five functions: `validate`, `solve`, `repair`, `explain` (the workflow steps, all running the same shared solver code) and `api`. |
| **Amazon API Gateway (HTTP API)** | `POST /solve` and `GET /plans/{eventId}` |
| **Amazon DynamoDB** | Saves each plan version straight from Step Functions (`PutItem`, no Lambda in between) |

The UI shows the real Step Functions run: each Lambda reports its timing, and the pipeline bar animates the actual stages with real milliseconds. The same solver runs in a Web Worker in the browser if AWS can't be reached, so the app still works offline at the venue.

## AI tools used

- **Claude Code (Anthropic)** was used as an AI pair-programmer for architecture, the solver, the 3D scene, the UI, the AWS infrastructure code and the docs.

## Open-source credits

React, three.js, @react-three/fiber and drei, postprocessing, zustand, Motion, lucide-react and Tailwind CSS (MIT). AWS Amplify, AWS CDK and the AWS SDK (Apache-2.0). Fraunces and Inter fonts (OFL).
