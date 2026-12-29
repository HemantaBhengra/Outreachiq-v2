# OutreachIQ

**Live link:** [outreachiq-landing.netlify.app](https://outreachiq-landing.netlify.app/)

[![OutreachIQ demo: importing recipients, writing a campaign and tracking the emails](docs/outreachiq-demo.gif)](https://outreachiq-landing.netlify.app/)

An email campaign platform built around a producer-consumer design: the API
queues email jobs and a separate worker sends them.

A user registers, adds recipients, writes a campaign and launches it. The API saves
the launch and queues one job per email. A separate worker sends the emails, retries
failures and records every result.

Email is simulated by default, so nothing is really sent. The Resend code is tested
with the real SDK against a local fake server, not yet with a real account.

**More:** [API specification](docs/openapi.yaml) · [Security](docs/security.md)

## Features

- Accounts with registration, login, logout, email confirmation and private data per user
- Recipients with groups, search and CSV import, and draft campaigns that lock when they are launched
- Personal emails with `{{first_name}}`, `{{name}}` and `{{email}}`, and a test email to yourself
- Background sending with Bull: retries, rate limit, crash recovery, dead-letter list
- Unsubscribe links, one-click unsubscribe, and a suppression list
- Resend support with signed webhooks for delivered, bounced and complained emails
- Analytics counted from stored deliveries, without open or click tracking
- Scheduled sending, a daily email limit per user, and password reset by email
- Stopping a campaign while it is being sent, and replies that go to the author

Not included: HTML emails, reply tracking, and continuing a stopped campaign.

## Technology

| Part | Used |
| --- | --- |
| Web app | React 19, TypeScript, Vite, Tailwind CSS, BoardUI, React Router, TanStack Query, React Hook Form, Zod, Recharts |
| API | Node.js, Express 5, TypeScript, Zod, Prisma, JWT, bcrypt |
| Worker | Bull 4, Resend SDK |
| Data | PostgreSQL 17 (permanent record), Redis 7 (queue, rate limits, revoked tokens) |
| Tests | Vitest, Supertest, Playwright |

## Structure

| Folder | Contents |
| --- | --- |
| `api/` | Express API, Prisma schema and migrations |
| `workers/` | Background worker, a separate process |
| `frontend/` | React app. `src/components/base`, `src/components/foundations` and `src/styles` come from [BoardUI](https://www.boardui.com); our colors are in `src/index.css` |
| `shared/` | Code both processes need: configuration checks, logging, database and Redis clients, health checks, shutdown |
| `tests/` | Tests of the whole system, and shared test helpers |
| `docs/` | API specification, security notes |

## Run it locally

You need Node.js 22.12 or newer and Docker Desktop. Run everything from this folder.

```powershell
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }   # then replace each change-me
npm run db:generate
npm run infra:up
npm run db:migrate
```

Then use three terminals:

```powershell
npm run dev:api        # http://localhost:3000/ready
npm run dev:worker
npm run dev:frontend   # http://localhost:5173
```

`npm run infra:down` stops PostgreSQL and Redis and keeps their data.

### Run everything in containers

```powershell
docker compose -f compose.yaml -f compose.app.yaml up --build   # http://localhost:8080
```

This applies the migrations, then starts the API, the worker and the web app from the
[Dockerfile](Dockerfile). It uses the same database as local development. Stop
`npm run dev:api` first, because both use port 3000.

## Configuration

[.env.example](.env.example) describes every variable. Both processes check their
settings at startup and stop with a list of the invalid ones.

| Used by | Variables |
| --- | --- |
| API and worker | `NODE_ENV`, `LOG_LEVEL`, `DATABASE_URL`, `REDIS_URL`, `UNSUBSCRIBE_SECRET`, `DAILY_EMAIL_LIMIT` |
| API | `API_PORT`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`, `JWT_SECRET`, `JWT_TTL_MINUTES`, `RESEND_WEBHOOK_SECRET` |
| Worker | `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`, `PUBLIC_API_URL`, `PUBLIC_WEB_URL`, `SIMULATED_DELAY_MS`, `WORKER_CONCURRENCY`, `EMAILS_PER_SECOND`, `RETRY_DELAY_SECONDS`, `STUCK_AFTER_SECONDS`, `SWEEP_INTERVAL_SECONDS` |
| Web app, at build time | `VITE_API_URL` |
| Docker Compose | `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `WEB_PORT` |

## Database

The schema is [api/prisma/schema.prisma](api/prisma/schema.prisma).

```mermaid
erDiagram
  User ||--o{ Campaign : owns
  User ||--o{ Recipient : owns
  User ||--o{ Suppression : owns
  User ||--o{ RecipientGroup : owns
  RecipientGroup }o--o{ Recipient : contains
  Campaign ||--o{ CampaignRecipient : targets
  Recipient ||--o{ CampaignRecipient : "is added to"
  Campaign ||--o{ EmailDelivery : produces
  Recipient |o--o{ EmailDelivery : receives
  EmailDelivery ||--o{ DeliveryEvent : "provider events"
```

- `npm run db:migrate` applies existing migrations and never deletes data.
- After editing the schema, create a migration with
  `npm run db:migrate:new --workspace api -- --name what_changed`. If it offers to
  reset the database, stop: a reset deletes all your data.

## API

[docs/openapi.yaml](docs/openapi.yaml) describes every route. To read it as a page, run
`npx @redocly/cli preview -d docs` or paste it into <https://editor.swagger.io>.

Lists return `{ data, pagination }` and errors return
`{ error: { code, message, details } }`. `GET /health` says the process runs, and
`GET /ready` says PostgreSQL and Redis answer too.

## Authentication

- Passwords are hashed with bcrypt. Its 72-byte limit is enforced, not ignored.
- Login returns a signed JWT that lasts `JWT_TTL_MINUTES`. Clients send it as
  `Authorization: Bearer <token>`.
- Logout stores the token's ID in Redis until the token would have expired.
- A password reset link works once, for one hour, and signs out every device.
- A new account can do everything except send. For that the user types in the 8-digit
  code from an email, which works for one hour and allows five tries.
- With the simulated provider nobody receives these emails. With `NODE_ENV=development`
  the worker writes the code or link to its log as `development_secret`.
- Registration and login each allow 10 requests per client every 15 minutes.
- If Redis is down, these checks cannot run, so the API answers 503.

## Recipients and campaigns

- Every query includes the signed-in user's ID. Another user's record returns 404,
  the same as one that does not exist.
- Two users can have the same contact. One user cannot add the same email twice.
- Whether a recipient is `SUPPRESSED` is worked out from the suppression list. A
  suppressed recipient cannot be added to a campaign.
- Adding a group to a campaign copies the people who are in it now and leaves out those
  who opted out. Later changes to the group do not change the campaign.
- Only a `DRAFT` campaign can be edited or have its recipients changed. A campaign
  that is being sent cannot be deleted. Clients can never set the status.

## Sending

```mermaid
flowchart LR
  API -->|"1. save launch and PENDING deliveries"| DB[(PostgreSQL)]
  API -->|"2. add jobs (IDs only)"| Q[(Bull queue in Redis)]
  Q -->|"3. take job"| W[Worker]
  W -->|"4. claim, then save result"| DB
  W -->|"5. send"| P[Simulated provider or Resend]
  P -.->|"signed webhook: delivered, bounced"| API
  W -.->|"sweep: queue what was left PENDING"| Q
```

- A launch is one transaction: the campaign becomes `QUEUED` and gets one `PENDING`
  delivery per eligible recipient, or nothing changes.
- PostgreSQL and Redis cannot share a transaction. If adding the jobs fails, the
  deliveries stay `PENDING` and the worker's sweep queues them later.
- A worker claims a delivery with one conditional update, so a duplicate job does
  not send a second email.
- Opt-outs are checked again just before sending.
- `ACCEPTED` means the provider took the email. It does not mean it was delivered.
- A campaign is `COMPLETED` when no delivery is unfinished, or `FAILED` when every
  delivery failed.

### Stopping and replies

- Stopping a campaign cancels every waiting delivery in one transaction and gives those
  emails back to the daily limit. An email that is being sent at that moment still goes
  out, but it is not tried again if it fails.
- A stopped campaign cannot be continued, and its failed emails cannot be retried.
- Campaign emails have the author's confirmed address as `Reply-To`. The sender address
  stays `EMAIL_FROM`.

### Scheduling and the daily limit

- A `SCHEDULED` campaign is locked. The worker's sweep launches it, so it starts within
  `SWEEP_INTERVAL_SECONDS` of its time, or as soon as a worker runs again.
- If it cannot start, it becomes a draft again and shows the reason.
- `DAILY_EMAIL_LIMIT` counts launches, retries from the dead-letter list and test emails
  for each user. The day changes at midnight UTC.

### Idempotency

Every step can run twice without harm:

| Repeated | Why it is harmless |
| --- | --- |
| Launch | Only one request can move the campaign out of `DRAFT` |
| Creating deliveries | The database allows one per campaign and recipient |
| Adding a job | Bull ignores a job ID it already has |
| Running a job | Only one worker can claim a delivery |
| Asking the provider to send | It recognises the idempotency key |
| A webhook | Its event ID is stored once |

### When something goes wrong

| Problem | What happens |
| --- | --- |
| Temporary provider error, or a send over 10 seconds | Tried 3 times in total, waiting 30 then 60 seconds |
| The provider refuses the email | `FAILED` at once, no retry |
| Redis is down after a launch | Deliveries stay `PENDING`; the sweep queues them later |
| Redis loses its jobs | The sweep queues waiting deliveries again after 15 minutes |
| A worker dies while sending | After 2 minutes the sweep retries with the same idempotency key |
| A worker dies and a retry could send twice | `UNKNOWN`, for a person to decide |
| The worker gets SIGTERM | It takes no new jobs, finishes current sends, then exits |

`FAILED` and `UNKNOWN` deliveries are the dead letters. `GET /api/dead-letters` lists
them from PostgreSQL and `POST /api/dead-letters/{id}/retry` sends one again.

Exactly-once sending is not possible: a crash can hide whether the provider took an
email. The idempotency key makes a repeat harmless while the provider remembers it.

To try it, use `ann+fail@example.com` (refused) or `ann+down@example.com` (temporary
error on every attempt).

### Unsubscribe and suppression

- Every email ends with an unsubscribe link and has the headers for the one-click
  button in mail apps (RFC 8058).
- Opening the link changes nothing, because mail scanners open links. The button does.
- The signed token holds the sender and the address, so links keep working after the
  recipient or campaign is deleted. It is signed, not encrypted: the address in it
  can be read by anyone who has the link.
- Unsubscribes, complaints and permanent bounces block the address for that user only.

### Sending real email with Resend

`EMAIL_PROVIDER=simulated` is the default. To send real email, set these in `.env`:

1. `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and `EMAIL_FROM` with a domain you
   verified in Resend.
2. `PUBLIC_API_URL`, an https address that recipients and Resend can reach.
3. In Resend, add a webhook for `<PUBLIC_API_URL>/api/webhooks/resend` with the events
   delivered, bounced, complained, failed and suppressed. Put its signing secret in
   `RESEND_WEBHOOK_SECRET`.

Keep `EMAILS_PER_SECOND` at or below your account's limit. Without webhooks,
deliveries stay `ACCEPTED`, because nothing confirms that they arrived.

`npm audit` reports `cron-parser` and `uuid`, which Bull 4 depends on. The affected
functions are not used here: Bull only parses cron expressions for repeating jobs,
and only calls `uuid.v4()`.

## Web app

| Folder in `frontend/src` | Contents |
| --- | --- |
| `features/` | One folder per page area: auth, dashboard, campaigns, recipients, analytics, failed emails, settings |
| `components/` | Reusable parts such as buttons, fields, dialogs and tables |
| `services/` | All API calls, with typed responses |
| `lib/` | HTTP client, login token, error texts, form rules |

- TanStack Query holds the server data. There is no other global state except the
  login token.
- The token is kept in `sessionStorage`: it survives a reload and disappears with the
  tab. Scripts on the page could read it, so the app never renders untrusted HTML.
- Form checks repeat the API's limits for faster feedback. The API always decides.
- While a campaign is being sent, its page asks for new numbers every two seconds.
- "Sent" means the provider took the email. "Delivered" needs a confirmation, so it
  stays 0 with the simulated provider.

## Tests

```powershell
npm run typecheck
npm run test:unit          # no Docker needed
npm run test:infra:up      # separate, in-memory PostgreSQL and Redis
npm run test:integration
npm run test:e2e           # the whole workflow in a real browser
npm run test:infra:down
```

`npm test` runs the unit and integration tests. The browser test uses the installed
Edge; set `BROWSER_CHANNEL=chrome` for Chrome.

Tests ignore `.env`. The integration tests refuse to run unless the database name
ends in `_test` and the email provider is simulated. Test files
run in parallel, each worker with its own copy of the test database.

## Troubleshooting

- **`Invalid environment configuration`**: fix the variables it lists in `.env`.
- **`PostgreSQL or Redis is unavailable`**: run `npm run infra:up` and check Docker Desktop is running.
- **`The table ... does not exist`**: run `npm run db:migrate`.
- **429 while testing login**: wait for the time in the `Retry-After` header.
- **Password errors after editing `.env`**: PostgreSQL keeps the password it was first created with. Use that one.
- **Cannot find `generated/prisma`**: run `npm run db:generate`.

## Cleanup

```powershell
npm run infra:down        # stops PostgreSQL and Redis, keeps the data
npm run test:infra:down   # removes the test containers; their data is only in memory
```

`docker compose down --volumes` also **deletes the development database** and the
queue. There is no way back.
