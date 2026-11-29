# Course Management MongoDB API

The API stores accounts in `users`, courses in `courses`, and per-account course
enrollments in `enrollments`. Passwords are hashed before they are stored.
Enrollment records reference the account and course and keep a course snapshot
so the learner's enrollment remains readable if course details later change.
Clicking **Enroll Now** records an enrollment; it does not charge a payment.
Learners can cancel their enrollment from **My Courses**; after confirmation the
Atlas enrollment is retained with `status: "cancelled"` and a `cancelledAt`
timestamp. Re-enrolling changes the record back to `status: "enrolled"`.
Enrollment records also store the learner's email. The `activity_logs` collection
records app sign-in/sign-out, enrollment/cancellation, and course session
enter/exit events with the account email and timestamp. `course_sessions` stores
each enrolled learner's session start, last heartbeat, end, duration, and exit
reason. Opening an enrolled course starts a session automatically; leaving its
details page closes it. A browser page-hide beacon records tab/window closes,
and 30-second heartbeats let the API reconcile stale sessions if the browser or
network prevents that beacon from arriving. Learners can also choose
**Exit course and save session** for an immediate, confirmed exit.

Every successful login now creates one `app_sessions` record containing
`userId`, `username`, `email`, `startedAt`, `lastSeenAt`, `endedAt`,
`durationSeconds`, `status`, and `exitReason`. The frontend sends an app-session
heartbeat every 30 seconds; logout or a page-hide beacon closes the matching
login session. If a browser cannot send its exit beacon, the API closes stale
sessions on the next activity request, login, or admin access-session report.
The recorded end time for a timed-out session is its last heartbeat, so the
duration does not include the timeout-detection delay.

`enrollments` represents the current state for each learner/course pair and
keeps the latest username, email, course snapshot, status, enrollment date, and
cancellation date. `enrollment_events` is an append-only history of each
enrollment, cancellation, and re-enrollment, with identity, course, event type,
and timestamp. On startup, the API fills missing identity fields on existing
enrollment records and imports available enrollment/cancellation events from
`activity_logs`. A current record can supply a missing baseline event, but
historical cycles that were deleted and have no corresponding activity log
cannot be reconstructed. Existing sign-in/sign-out log entries remain in
`activity_logs`; their exact session durations cannot be reliably inferred
retroactively.

Admin-only reporting endpoints return up to 100 records per request:

- `GET /api/admin/access-sessions` — latest app login sessions; accepts `limit`
  and `skip` query parameters.
- `GET /api/admin/enrollments` — current enrollment records; accepts `status`,
  `limit`, and `skip`.
- `GET /api/admin/enrollment-events` — enrollment lifecycle history; accepts
  `limit` and `skip`.

## Set up MongoDB Atlas

1. Create a free MongoDB Atlas cluster and a database user.
2. In Atlas Network Access, allow the IP address of the computer running this API.
3. Copy the cluster connection string. Replace its username/password placeholders
   with the database user's credentials; URL-encode special characters in them.
4. Copy `.env.example` to `.env` in this directory. Put the URI in `MONGODB_URI`,
   and generate a private token secret with `openssl rand -hex 32` for `JWT_SECRET`.
   Do not commit or share `.env`.
5. Optionally set `ADMIN_EMAIL` to an existing account's email to give that account
   course-management access when importing the existing data.

## Import existing data and run

From this directory:

```sh
npm install
npm start
```

If you have your own local `db.json` legacy data file, run
`npm run migrate:json` before `npm start`. It imports valid accounts and courses,
hashing legacy passwords on import. It is safe to rerun: matching account/course
IDs are left unchanged. Incomplete legacy accounts are skipped. The legacy data
file is intentionally not included in this repository because it can contain
personal account information. The API listens on port 5000 by default.

Start the frontend separately from `course-management-frontend 2`:

```sh
npm run dev
```

In Atlas Data Explorer, choose the `course_management` database (or the value of
`MONGODB_DB`) and inspect `users`, `courses`, `enrollments`, `enrollment_events`,
`app_sessions`, `activity_logs`, and `course_sessions`. The API never returns
password hashes to the frontend.
