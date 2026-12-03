# SmartQueue · Patient desk

A final-year project frontend milestone for a simulated outpatient clinic. A patient compares four consultation rooms, takes a digital token and follows their position until the visit finishes. The demo controls move a room forward on demand, so a reviewer can reproduce the whole journey in two minutes.

## Run the demo

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open <http://localhost:8000>. On Windows use `py -m http.server 8000 --bind 127.0.0.1`. The frontend uses native browser modules and requires no package installation. The session survives refresh in the same browser tab. Closing the tab normally ends the demo.

## Two-minute review

1. Search for “Derma” and take a token for Dr. Meera Iyer, room 201.
2. On a fresh session the patient receives C-017. C-016 is in consultation. The patient is next, with an estimated 12-minute wait.
3. Refresh the page. The ticket persists. Under Demo controls select room 201 and advance the consultation. The ticket says “Your turn”.
4. Advance again to finish the visit. Close the token, choose a different room and try leaving its queue.
5. Clear the search and sort by shortest wait to compare rooms.

## Scope and provenance

The reference is [Abhaykauahal21/smartqueue](https://github.com/Abhaykauahal21/smartqueue/tree/9acfd9045da00d838467d29d4dc923a5d5cc056e), a Next.js/React project with PostgreSQL/PGlite, role-based dashboards, REST routes, QR intake and a rolling wait estimator. An exact Git bundle of the source and its history is included. Run `git clone reference/smartqueue.bundle smartqueue-reference` to inspect the original separately. This branch is a deliberately partial, standalone implementation. The doctor roster, rooms, default durations and token numbering follow the original seed and queue design. The responsive patient desk, local queue transitions and step-through review flow are the work in this milestone.

| File | Responsibility |
| --- | --- |
| index.html / styles.css | Responsive directory, patient ticket and accessible demo controls |
| queue.js | Sample room state, token lifecycle, estimated minutes |
| app.js | Search, sorting, rendering, actions and per-tab persistence |

For the demo, estimated wait equals the doctor's default duration multiplied by the number of queued patients ahead plus one if a consultation is active. Simulated time advances only when the presenter clicks. Use sample data. There is no shared queue across devices.

### Proposed project weighting

| Milestone | Share | Deliverable |
| --- | ---: | --- |
| Patient experience | 35% | Current frontend demo, queue comparison, booking, tracking and review controls |
| Connected clinic | 30% | Integrate database and APIs, staff authentication, atomic issuance and recall |
| Real-time service | 20% | Separate doctor and reception workflows, cross-device updates and notifications |
| Evaluation and release | 15% | Accessibility study, estimator evaluation, integration tests and deployment |

These are planning weights for this project's scope. The original repo already implements several candidate backend components.

### Distinctive future work

- **Calibrated wait windows.** Compare rolling estimates against the fixed baseline, then show an interval such as 12–19 minutes. Report both mean absolute error and the percentage of visits inside the predicted window.
- **Queue replay.** Replay anonymized arrival and completion events from a clinic day. Let a reviewer add a second consultation room at peak time and compare median and 90th-percentile waits.
- **Multilingual audio tickets.** Add opt-in Hindi and English token announcements, visible equivalents and a rehearsal mode. Test whether users can find the correct room without staff assistance.
