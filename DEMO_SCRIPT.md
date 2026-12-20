# Demo video script (2:50 max, keep it under 3:00)

Record at 1080p. Before recording, open the planner and click **Reset demo wedding** (bottom of the left panel) so the guests start outside. Have the AWS console open in a second tab: Step Functions → the `SeatingWorkflow…` state machine (region ap-south-1).

| Time | Show | Say |
|---|---|---|
| 0:00–0:15 | Landing page, the 3D hall slowly orbiting | "This is a winter wedding: 400 guests, 46 tables, and one hall with draughty doors and only six heaters. Everyone wants the warm tables." |
| 0:15–0:30 | Click **Open planner**. Guests are waiting in the courtyard. Toggle **Heatmap** on. | "Here's the hall's warmth as our solver sees it. Warm near the heaters, cold by the main door and the old windows. Dadi needs warmth, Dadaji needs a step-free table, and Rakesh Chacha can't sit with Mukesh Mama." |
| 0:30–0:55 | Click **Seat everyone**. Watch the pipeline bar and the guests walking to their tables. | "One click calls API Gateway, which starts an AWS Step Functions workflow: Validate, Solve, Explain, Save, each step a Lambda. That's real timing from AWS: the solve takes about 300 ms for 400 people. Zero rules broken, every wheelchair user at a step-free table, both feuds kept apart." |
| 0:55–1:15 | Click **Kamla Devi Sharma** in the guest list. The camera flies to Table 35 and the panel shows the reasons. | "Every seat comes with an explanation. Dadi is at the 6th-warmest table, 3.7 metres from a heater, at an accessible table because Dadaji uses a wheelchair." |
| 1:15–1:30 | **Rules** tab. Point at the Rakesh / Mukesh rule. Then click Rakesh in the list to show his table, far away. | "Feuds are hard rules. These two uncles are on opposite sides of the hall." |
| 1:30–2:00 | Click **Late RSVP** → **Fit them in**. Watch the Repair stage, the new family appearing, and a few guests hopping to new seats. Open the **Changes** tab. | "The night before the wedding, the Kohlis call. Five people, including a grandmother in a wheelchair. The Repair Lambda keeps the existing plan and moves as few people as possible. Six guests moved, everyone else keeps their seat, still zero rules broken." |
| 2:00–2:20 | Switch to the AWS console tab: Step Functions state machine graph, then the DynamoDB table with saved versions. Optionally the CloudWatch logs for the solve Lambda. | "Here's the Express state machine in the AWS console, and every plan version saved in DynamoDB. All of it is defined in code with Amplify Gen 2." |
| 2:20–2:45 | Go back to the app → **Guest view**. Type "Meenakshi", pick her, then click **View from my seat**. | "And for guests: type your name, fly to your table, and see the mandap from your own chair before you even arrive." |
| 2:45–2:55 | Landing page with the live URL on screen | "Shaadi Seat Solver: warm grandparents, happy uncles, zero drama. Built on AWS Amplify, Step Functions and Lambda." |

Upload to YouTube as **Unlisted**, then check that the link opens in a signed-out browser before you submit.
