# Security

## Protections

| Risk | Protection | Code |
| --- | --- | --- |
| Reading another user's data | The user ID from the token is part of every query. Foreign records return 404 | `api/src/repositories/` |
| Stolen password database | bcrypt with cost 12 | `api/src/utils/password.ts` |
| Guessing passwords | 10 logins per client every 15 minutes, counted in Redis | `api/src/middleware/rateLimit.ts` |
| Stealing an account with a reset link | One use, one hour, only a hash is stored, and every device is signed out | `shared/src/passwordReset.ts` |
| Sending in someone else's name | Nothing can be sent until the user types in a code from their inbox. Five tries per code, four codes in the first hour | `shared/src/emailVerification.ts` |
| Finding out who has an account at login | The same answer and similar timing for unknown emails | `api/src/utils/password.ts` |
| Forged login tokens | Signature, fixed algorithm, issuer and expiry are checked. Logout revokes the token | `api/src/services/token.service.ts` |
| Clients setting protected fields | Unknown fields such as `status` or `userId` are refused | `api/src/validators/` |
| SQL injection | Prisma sends values separately from the SQL, also in the one raw query | `api/src/repositories/` |
| Script injection | React shows all user text as text. Emails are plain text | `frontend/src/` |
| Extra email headers in a subject | Line breaks are refused | `api/src/validators/common.ts` |
| Forged unsubscribe links | HMAC signature, compared in constant time | `shared/src/unsubscribe.ts` |
| Forged or replayed webhooks | Signature, five-minute limit, each event ID stored once | `api/src/services/webhook.service.ts` |
| Forged IP addresses | `X-Forwarded-For` is ignored unless `TRUST_PROXY_HOPS` is set | `api/src/app.ts` |
| Other websites calling the API | Only the origins in `CORS_ORIGINS` | `api/src/app.ts` |
| Leaking details | Errors never contain stack traces. Logs hold IDs, not addresses, email text or tokens | `errorHandler.ts`, `shared/src/logger.ts` |
| Sending real email by accident | `simulated` is the default, and tests refuse to run with anything else | `workers/src/config/env.ts` |

## Known gaps

Fix the first four before opening the app to the public.

1. **One person can register several times.** Each account with its own confirmed address
   can send up to `DAILY_EMAIL_LIMIT` emails a day through the configured provider account.
2. **Only registration, login and test emails have a request limit.** A signed-in user can create
   records without one. The number of emails is limited per day.
3. **The login limit counts per client address,** so an attack from many addresses is
   slowed down less.
4. **A password can only be changed with a link sent by email.**
5. **Registration reveals whether an email is taken.** Hiding that needs a different
   sign-up, where the answer comes by email.
6. **The login token is in `sessionStorage`,** where a script on the page could read it.
   An `httpOnly` cookie would prevent that, but needs protection against forged requests.
7. **The address in an unsubscribe link is readable,** because the token is signed, not
   encrypted.
8. **`npm audit` reports 3 moderate problems** in Bull 4 and its dependencies
   `cron-parser` and `uuid`. The affected functions are not used here. Do not run
   `npm audit fix --force`: it installs Bull 2.

## Secrets

`.env` is ignored by Git and by Docker builds. `.env.example` holds placeholders only,
and the JWT placeholder is refused at startup. If a secret leaks, replace it: a new
`JWT_SECRET` signs everyone out, and a new `UNSUBSCRIBE_SECRET` breaks the links in
emails that were already sent.
