# SmartQueue · Live clinic workspace

SmartQueue manages outpatient queues using real accounts and manually entered clinic records. MongoDB is the source of truth for accounts, sessions, consultation rooms, visits and queue activity. On first sign-in, two clearly labelled sample rooms start with persistent MongoDB visits. Staff actions update the same records that patients and monitoring screens read. Earlier browser-demo data is intentionally ignored.

## What each account can do

| Account | Workflow |
| --- | --- |
| Patient | Sign up with a name, email and password. Search registered doctors, compare estimated waits, check in, print a ticket, cancel a waiting visit and review personal visit history. Link a reception-issued walk-in using its one-time code. |
| Doctor | Register with a doctor invitation, specialty, unique room code and usual consultation time. Manage your assigned room, pause intake, hold or recall a token, call the next patient and complete consultations. Edit the specialty and consultation duration. |
| Receptionist | Register with a reception invitation. Select any room, enter a walk-in’s name, issue a token and private claim code, and coordinate active and held queues. |

All three roles sign in through one form. The server loads the role saved at registration and checks permissions on each write. The waiting-room screen shows token numbers and upcoming calls. Patient accounts receive their own history. Staff-only queue lists show names to receptionists and the assigned doctor.

## Run with MongoDB Atlas

1. Install Node.js 22.12 or newer and run `npm ci`.
2. Copy `.env.example` to `.env` in the repository root. Set `MONGODB_URI` to your Atlas connection string and `MONGODB_DB` to your application database, for example `smartqueue`. The database user needs read/write access to that database. Permit the application host in Atlas Network Access.
3. Set separate, random `DOCTOR_SIGNUP_CODE` and `RECEPTION_SIGNUP_CODE` values. Run `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"` twice to generate them locally. Share each code privately with its respective staff group. Patient registration needs no code.
4. Run `npm start` and open <http://localhost:3000>. The local Node server runs both the frontend and API. Queue mutations use transactions and require Atlas or a MongoDB replica set.

| Server setting | Purpose |
| --- | --- |
| MONGODB_URI | MongoDB connection string, including credentials |
| MONGODB_DB | Application database name, defaults to smartqueue |
| DOCTOR_SIGNUP_CODE | Invitation for doctor registration |
| RECEPTION_SIGNUP_CODE | Invitation for receptionist registration |

For Vercel, import this repository with the root directory set to the repository root. Add these four values as server environment variables before deploying. The checked-in configuration serves the frontend from `public/` and `api/clinic.js` provides the Node API. Redeploy after changing environment values. The MongoDB password and staff codes belong outside Git and browser code.

## Automatic sample queues

Use your usual signup and login. No import command or demo password is needed. On the first authenticated dashboard load, DEMO-101 and DEMO-202 each receive five visits: one completed, one in consultation, two waiting and one on hold. An untouched registered doctor’s room also receives a starter queue on that doctor’s first dashboard visit. Existing active rooms keep their records. Returning to the dashboard leaves completed, held and recalled tokens where you left them.

For a quick review, sign in as reception and open DEMO-101. Open a patient account in a second browser profile, take a token for DEMO-101, then finish the current consultation from reception. The patient’s position and the waiting-room board update within the usual 2.5-second refresh interval. A doctor can demonstrate the same workflow in their assigned room.

To run a clean clinic, set `SEED_SAMPLE_DATA=false` before first use with a fresh database. Changing this setting later stops new sample inserts and preserves existing records.

## First live walkthrough

1. Register one doctor, filling in the real specialty, room and minutes per visit. The room becomes available to patients and reception.
2. Using separate browser profiles for separate roles, register a receptionist and a patient. The patient can either take a token online or link a walk-in.
3. At reception choose the doctor’s room, select **Register walk-in**, enter the patient's name and hand them the displayed token and single-use claim code.
4. In the patient account choose **Link a walk-in ticket** and enter the code. Reception or the assigned doctor can put the token on hold, recall it and call the patient.
5. Watch the ticket and waiting-room board from the other sessions. Complete the consultation to move it into the patient’s history. Open Queue insights to view room workloads, completions and recent actions.

## Data and update model

- Signed-in pages fetch a fresh snapshot every 2.5 seconds while visible, immediately after local actions, and when the browser regains focus. Hosting the API allows different devices to see the same records. Active and held visits remain open until staff or the patient takes an action.
- Each room has a monotonically increasing token number and a version. MongoDB transactions update room counters, visits and activity together. Stale staff actions receive a conflict response and the screen refreshes. A unique index permits one active visit per patient.
- Wait estimates combine the current consultation’s remaining time with the number of people ahead. The duration starts from the doctor’s manually entered default. Up to five recent completed consultations refine it. Durations below one minute are ignored, and samples are capped at twice the room default.
- Passwords use salted scrypt hashes. Opaque seven-day sessions use HttpOnly cookies and server-side token hashes. Signing out revokes the session. Staff codes are checked on the server. Email verification and password recovery are future additions.

## Tests

Run `npm test` for validation and unauthenticated API checks. To also exercise the three-role integration test, supply `TEST_MONGODB_URI` for a disposable replica set. The test creates and removes its own randomly named database. It verifies registration, staff invitations, login and logout, ownership, private walk-in linking, mutations, cross-account visibility and concurrent queue updates.

## Project layout

| Path | Purpose |
| --- | --- |
| public/ | Patient and staff screens, forms, ticket printing and browser polling |
| api/clinic.js | HTTP request handling for Vercel and local use |
| server/auth.js | Registration, password validation, sessions and sign-in throttling |
| server/clinic.js | Queue actions, walk-in claims and role-aware monitoring |
| server/db.js | MongoDB connection, indexes and transaction scope |
| server/local.js | Local API and static file server |

The original [SmartQueue project](https://github.com/Abhaykauahal21/smartqueue/tree/9acfd9045da00d838467d29d4dc923a5d5cc056e) is preserved in `reference/smartqueue.bundle`. The active application uses MongoDB and the live workflows above.

## Render deployment and signup troubleshooting

Use a **Web Service**, with `npm ci` as its build command and `npm start` as its start command. In the service’s **Environment** panel, set `MONGODB_URI` to the complete Atlas driver connection string and `MONGODB_DB` to the intended database. The runtime also accepts `MONGO_URI` or `MONGODB_URL` when the primary setting is empty. Staff registration additionally uses the invitation codes listed above. Save and deploy the change.

The signup and login forms display a reference code for unexpected failures. Look for the same code in Render **Logs**. A missing URI, invalid template, failed database login, DNS error, network timeout, or insufficient database permissions each produces a separate diagnostic. For a connection timeout, check that the cluster is active and that Atlas allows the service’s **Connect → Outbound** IP ranges. The service can serve the form even when MongoDB is unavailable.
