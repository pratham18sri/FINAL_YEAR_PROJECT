# SmartQueue · Clinic workspace

A final-year project demonstration for City Care Clinic. Four connected views share one simulated outpatient clinic in the same browser profile. Patients take a digital ticket, reception handles the queue, the waiting room displays calls, and the insights screen summarizes the session.

![SmartQueue patient desk with the digital pass, room statistics and specialist directory](assets/patient-desk.webp)

## Start locally

From the repository root, run `py -m http.server 8000 --bind 127.0.0.1` on Windows or `python3 -m http.server 8000 --bind 127.0.0.1` on macOS/Linux. Open <http://localhost:8000>. Serve all tabs from the same address and port. The frontend needs no dependency installation.

| View | What you can demonstrate |
| --- | --- |
| Patient desk, `#patient` | Compare specialists, search and sort by estimated wait, take one ticket, track your position, print or leave the queue. |
| Reception, `#reception` | Choose a room, register walk-ins, finish consultations, call the next patient, hold and recall tokens, pause or reopen intake. |
| Waiting room, `#board` | Show the current token and up to three upcoming tokens per room. Fullscreen mode is suitable for a waiting-room display. |
| Queue insights, `#insights` | Compare the four queue lengths and see completed consultations, held tokens and the 12 latest actions. |

## Three-minute review

1. On a fresh demo open the patient desk and take Dr. Meera Iyer’s token. C-016 is in consultation and you receive C-017. The estimated wait is 12 minutes.
2. Open Reception in a second tab at the same address. Select room 201. Place C-017 on hold. Return to the patient tab to see its new status, then recall it at reception.
3. Open Waiting room in a third tab. In reception select **Finish & call next**. The board now calls C-017 and the patient ticket shows “It’s your turn.”
4. Finish the consultation. Open Queue insights to inspect the completion count and action history. The patient can archive the completed ticket.
5. Pause intake for a room. New tokens are disabled there while its existing queue can continue.

State persists through refresh and browser restart. For repeat demonstrations the token numbers continue from the previous visit. The first launch imports this tab’s previous patient-desk demo when available. The workspace uses fictitious tokens and a single shared demo patient. The role switcher is open for presentations.

## Engineering scope

| Milestone | Planned project share |
| --- | ---: |
| Patient experience, ticket lifecycle, responsive layout and print | 20% |
| Reception workflow, room calls, browser persistence and cross-tab updates | 20% |
| Queue insights, review scenario and lifecycle regression tests | 10% |
| Next phase: server APIs, authentication, shared database and cross-device delivery | 30% |
| Final phase: deployment, measured wait predictions, accessibility and user evaluation | 20% |

The current milestone covers the first 50% of this proposed rubric. The queue estimate is deterministic: each active consultation and each waiting patient ahead adds one default consultation duration for that specialist. A held token loses its active place; recall places it first among waiting tokens. Queue changes use serialized IndexedDB transactions. BroadcastChannel informs peer tabs, with a polling fallback. Separate browsers and devices have independent state.

Run `node --test tests/queue.test.mjs` with Node 22.7+ for the queue regression suite. No app build step is required.

## Source and future work

The four sample doctors, room defaults and numbering follow [Abhaykauahal21/smartqueue](https://github.com/Abhaykauahal21/smartqueue/tree/9acfd9045da00d838467d29d4dc923a5d5cc056e). An exact Git bundle of the original Next.js project is included. Run `git clone reference/smartqueue.bundle smartqueue-reference` to inspect its database, API routes, staff authentication, simulator and estimator.

A distinctive next milestone is **queue replay**. Replay the same anonymized arrival and consultation events with one or two active rooms, then compare median and 90th-percentile waits. The current activity log is a UI history. A replay study would need a complete event stream, consultation timings and a repeatable simulation.
