# ClinicFlow Backend

Multi-tenant API for ClinicFlow clinic dashboards, platform admin, and public patient booking.

## Stack

- Node.js (ES Modules)
- Express 5
- MongoDB + Mongoose
- Zod validation
- JWT authentication
- bcryptjs password hashing

## Setup

```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

Health check:

```bash
GET http://localhost:5000/api/v1/health
```

## Seed accounts

After `npm run seed`:

- Clinic owner: `nora.saleh@sakina.clinic` / `clinicflow`
- Psychiatrist: `ahmed.samir@sakina.clinic` / `clinicflow`
- Therapist: `mariam.adel@sakina.clinic` / `clinicflow`
- Receptionist: `reception@sakina.clinic` / `clinicflow`
- Platform admin: `khloudayman96@gmail.com` / `clinicflow`
- Clinics: `sakina`, `hadaa`

## Authentication

1. `POST /api/v1/auth/register` or `POST /api/v1/auth/login`
2. Send `Authorization: Bearer <token>` on protected routes
3. Send `X-Clinic-Id: <clinicObjectId>` for clinic-scoped routes
4. `POST /api/v1/auth/select-clinic` verifies membership before activating a clinic

Clinic membership roles: `owner`, `admin`, `psychiatrist`, `therapist`, `receptionist`, `accountant`.

## Departments

ClinicFlow is built for mental health clinics with two fixed departments: `psychiatry` and `therapy`.

- Every specialty has a `department`. Services, clinicians (`/doctors`) and appointments copy the department from their specialty.
- A clinician can only offer services from their own department.
- A specialty or service that is in use cannot be moved to the other department.
- `GET /doctors`, `/specialties` and `/services` accept `?department=psychiatry|therapy`.

Platform admin is a separate `isPlatformAdmin` flag on the user, not a clinic membership role.

## Tenant isolation

- Clinic-owned collections always store `clinicId`
- Active clinic is resolved from the authenticated user + active membership
- Browser-provided clinic IDs are never trusted without membership verification
- Public booking resolves clinics by slug only

## API overview

### Auth
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `GET /api/v1/auth/memberships`
- `POST /api/v1/auth/select-clinic`
- `POST /api/v1/auth/logout`

### Clinics
- `POST /api/v1/clinics`
- `GET /api/v1/clinics/current`
- `GET /api/v1/clinics/current/settings`
- `PATCH /api/v1/clinics/current`

### Clinic resources
- `/api/v1/patients`
- `/api/v1/doctors`
- `/api/v1/specialties`
- `/api/v1/services`
- `/api/v1/appointments`
- `/api/v1/appointments/availability`
- `/api/v1/medical-records`
- `/api/v1/invoices`
- `/api/v1/payments`

### Public booking
- `GET /api/v1/public/clinics/:slug`
- `GET /api/v1/public/clinics/:slug/specialties`
- `GET /api/v1/public/clinics/:slug/services`
- `GET /api/v1/public/clinics/:slug/doctors`
- `GET /api/v1/public/clinics/:slug/doctors/:doctorId`
- `GET /api/v1/public/clinics/:slug/slots`
- `POST /api/v1/public/clinics/:slug/bookings`
- `GET /api/v1/public/bookings/:reference`

Public bookings are created with `source: online` and `status: pending`.

### Platform admin
- `GET /api/v1/platform/stats`
- `GET /api/v1/platform/clinics`
- `POST /api/v1/platform/clinics`
- `GET /api/v1/platform/clinics/:clinicId`
- `PATCH /api/v1/platform/clinics/:clinicId`
- `PATCH /api/v1/platform/clinics/:clinicId/status`

`POST /api/v1/platform/clinics` creates the clinic, owner user (or reuses an existing user with `owner.reuseExisting`), owner membership, and clinic-scoped specialties. MongoDB transactions are used when available; on standalone MongoDB the service cleans up partially created records if a later step fails.

## Appointment safety

- Doctor, patient, specialty, and service must belong to the same clinic
- Slot must fall inside doctor working hours
- Overlapping non-cancelled appointments for the same doctor are rejected
- The service prefers MongoDB transactions when available
- On standalone MongoDB without replica-set transactions, the API falls back to a pre-insert overlap check and documents that race conditions are still possible under extreme concurrency

## Tests

```bash
npm test
```

## Platform admin clinic creation

1. Start MongoDB and `npm run seed` (or keep existing data).
2. Start the API with `npm run dev`.
3. Start the Vite app and sign in as `khloudayman96@gmail.com` / `clinicflow`.
4. Open `/admin/clinics` → **Add New Clinic**.
5. Public booking URL for a clinic is always `/book/:clinicSlug`.

On standalone MongoDB (no replica set), clinic creation uses a cleanup strategy if a later step fails after earlier writes.

## Frontend connection

The Vite app talks to `/api/v1` (proxied to the backend in development).

- Auth login stores the JWT and active `clinicId`
- Clinic dashboard requests send `Authorization` + `X-Clinic-Id`
- Public booking uses `/api/v1/public/...`
- Platform admin uses `/api/v1/platform/...`

## Known limitations

- Notifications and activity feed are empty until a notifications module exists
- Refresh tokens are not issued; clients discard the access token on logout
- Online payment gateways are not integrated
- Dashboard/report charts are aggregated on the client from list APIs
- Break periods inside working hours are not modeled yet (day/start/end only)

## Clinical privacy

- **Authorship.** A clinical note is always written under the signed-in user's own clinician profile (`doctorId` is optional and must match it). Owners and admins without a clinician profile cannot write notes.
- **Drafts and signing.** Notes start as `draft` and only their author can edit them. `POST /medical-records/:id/sign` locks the note; after that it cannot be edited and `POST /medical-records/:id/addenda` (`{ text }`) adds dated, attributed addenda.
- **Care team.** Psychiatrists and therapists only see notes, treatment plans and prescriptions for patients on their care team: a non-cancelled appointment with the patient, or a note, plan or prescription they wrote. Owners and admins can read everything for oversight. Reception and accountants have no access to clinical notes.
- **Private process notes.** `privateNotes` on a therapy session is returned only to its author, never to other clinicians, owners or admins (`hasPrivateNotes` tells others it exists).
- **Treatment plans** can only be changed by the therapist who wrote them.

## Audit log

Every view, list (by patient), create, update, sign and addendum on patient files, clinical notes, treatment plans and prescriptions is written to an append-only audit log. Owners and admins read it with `GET /audit-logs?patientId=&userId=&action=&from=YYYY-MM-DD&to=YYYY-MM-DD`.

## Password reset

1. `POST /auth/forgot-password` `{ email }` always answers 200, and emails a single-use link to `${APP_URL}/reset-password?token=...` when the account exists. It expires after `PASSWORD_RESET_MINUTES` (default 30).
2. `POST /auth/reset-password` `{ token, password }` sets the new password and signs the user out of every existing session.

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` to send email. Without `SMTP_HOST`, development servers print the email (and link) to the console.

## Sessions: recurring, online, reminders and billing

- **Online sessions.** Appointments take `mode: in-person | online` and an optional `meetingUrl` (http/https only). The link is cleared when a session goes back to in-person.
- **Recurring series.** `POST /appointments/series` takes the usual appointment body plus `repeat: { every: 'week' | '2weeks', count: 2–12 }`. Every session shares a `seriesId`. Dates whose slot is taken are skipped and returned in `skipped`, the rest are booked. `POST /appointments/:id/cancel` with `{ scope: 'following' }` cancels the session and every later open session in its series (`meta.cancelled` gives the count).
- **Reminders.** Every 10 minutes the server emails patients whose pending or confirmed appointment starts within the clinic's window (`reminders: { enabled, hoursBefore }` on the clinic, 24h by default, compared in the clinic's timezone). Each appointment is reminded once (`reminderSentAt`), and again if it is moved. `POST /appointments/:id/remind` sends one immediately. Patients without an email are skipped; reception can use the WhatsApp shortcut in the app. Set `REMINDERS_ENABLED=false` to turn the scheduler off.
- **Session invoices.** `POST /invoices/from-appointment` `{ appointmentId }` bills one session at its service price. A session can have only one non-void invoice, and package-covered or cancelled sessions can't be billed. `GET /invoices/unbilled` lists completed sessions that still need one. Invoice numbers are generated per clinic and year (`INV-2026-0001`) when `number` is left out.

## Questionnaires (PHQ-9 and GAD-7)

- `POST /measures` `{ patientId, measure: 'phq9' | 'gad7', answers: [0–3, …], takenOn, notes? }` scores the answers and stores the severity band (PHQ-9: minimal / mild / moderate / moderately severe / severe; GAD-7: minimal / mild / moderate / severe). `GET /measures?patientId=&measure=` lists results, newest first.
- Questionnaires are clinical data: the same care-team rule and audit log as clinical notes apply, and reception and accountants have no access.
- **Patient links.** `POST /measures/requests` `{ patientId, measures }` returns a single-use token (stored only as a hash, valid 7 days). The patient opens `/q/<token>` in the web app without signing in. `GET /public/measures/:token` shows only the clinic name and the questionnaires, and `POST /public/measures/:token` `{ answers: { phq9: [...], gad7: [...] } }` records them once. `POST /measures/requests/:id/cancel` revokes a link.
- **Safety item.** A positive answer to PHQ-9 item 9 raises the patient's risk flag (to moderate, or high for "nearly every day"). It never lowers an existing flag. A patient who answers positively on the link is shown the clinic's phone number and the emergency number (123).
- The questions live in the web app's translation files. The Arabic wording is a careful translation, not the publisher's validated Arabic version; swap in the validated text if the clinic needs it.

## Importing patients from another system

Owners and admins can bring a clinic's patient list over from its previous
system at **Patients → Import from Excel** (`POST /api/v1/patients/import`).

- The browser reads the first sheet of an `.xlsx` file or a `.csv` (UTF-8 or
  Arabic Windows encoding), finds the header row, and matches column names in
  English or Arabic (for example "اسم المريض", "الموبايل", "تاريخ الميلاد").
  A blank template can be downloaded from the page.
- `dryRun: true` checks every row and saves nothing; the page shows this
  preview before the user confirms. Up to 2000 rows per request.
- A name and a phone number are required. Egyptian mobiles are stored as
  `01XXXXXXXXX` however they were written (`+20…`, `0020…`, or with the leading
  zero dropped by Excel), and Arabic digits are accepted.
- A phone number already in the clinic, or repeated in the file, is skipped,
  so running the same file twice adds nobody.
- Birth dates may be day-first (`21/05/1990`), ISO, or Excel date numbers.
  Patients without a birth date or gender are still imported and shown as
  "Incomplete" until staff fill them in.
- Each import is written to the audit log (`patient.import`). The normalising
  rules are unit tested in `test/patient-import.test.js`.

## Production

See [`docs/DEPLOY.ar.md`](../docs/DEPLOY.ar.md) for the step-by-step guide
(Render + MongoDB Atlas + Cloudflare Workers). In short:

- Never run `npm run seed` against a live database: it deletes everything,
  and refuses to run when `NODE_ENV=production`.
- Create the first platform admin with `npm run create-admin`
  (`ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PHONE`, optional `ADMIN_PASSWORD`).
  If that email already exists and `ADMIN_PASSWORD` is set, the password is replaced.
- Behind a proxy (Render, Railway, Nginx) set `TRUST_PROXY=1`.
- `JWT_SECRET` must be at least 32 random characters in production.
- `scripts/backup.sh` takes a compressed `mongodump`, keeping 14 days.
- CI (`.github/workflows/ci.yml`) lints and builds the app and runs these
  API tests against MongoDB on every push.
