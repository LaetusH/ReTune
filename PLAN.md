# ReTune — Foundation Implementation Plan

> **Audience:** the coding agent that sets up the foundation of ReTune.
> Read the whole document before you start. Work through the milestones in order. Each milestone ends with green tests and a commit.

## 1. Product summary

ReTune is a live-feedback tool for lectures.

- **Greeting screen:** a person enters a unique name, picks the role **lecturer** or **student**, and can optionally set a PIN.
- **Courses:** a lecturer creates a course. Students join it **once** with a join code and stay enrolled for every later lecture date of that course.
- **Lectures:** a lecturer starts a live lecture (one session/date) of a course. Enrolled students see it as "live" and can open it.
- **Feedback:** students have buttons for **Too fast**, **Too slow**, **Need an example** and **Ask a question** (free text). The lecturer sees the feedback live.
- **Slides:** the lecturer uploads a PDF to a course and presents from it:
  - **Presenter view** (lecturer's laptop): current slide, next slide, live feedback panel and slide controls.
  - **Presentation view** (beamer): only the current slide, fullscreen, kept in sync with the presenter.

## 2. Scope of this task

**In scope (the foundation):**

1. Project scaffold (Nuxt 4), tooling, linting, type checking, CI.
2. Docker deployment (`Dockerfile` + `compose.yml` with app + MariaDB).
3. Database schema, migrations, and test-database infrastructure.
4. Identity: greeting screen, name + optional PIN, cookie session.
5. Courses: create (lecturer), join by code once (student), role-specific dashboards.
6. Lectures: start/end a live lecture. Realtime push infrastructure (WebSocket).
7. Feedback: student buttons, lecturer live feed with aggregates, question list.
8. Slides: PDF upload, presenter view, fullscreen presentation view, slide sync.

**Explicitly out of scope** (do not build; keep the architecture open for them):

- Analytics/history dashboards (store data so they can be built later: feedback carries the slide index).
- Students viewing the slides, question upvoting, anonymous mode, QR codes for join links.
- Lecturer verification (anyone can pick "lecturer" for now).
- Horizontal scaling (single app instance is assumed; see §6.3).
- Locales other than English, and a language switcher. The i18n setup itself **is** in scope (see §6.8).

## 3. Tech stack (fixed decisions)

| Concern | Choice |
|---|---|
| Framework | **Nuxt 4** (latest 4.x), TypeScript strict, Nuxt 4 directory layout (`app/`, `server/`, `shared/`) |
| Runtime | Node.js 24 LTS, **npm** (commit `package-lock.json`; do not use pnpm or yarn) |
| UI | **@nuxt/ui** (v4) — use its components (`UButton`, `UCard`, `UForm`, `UInput`, `UModal`, `UBadge`, `UToast`…) instead of hand-rolled ones |
| i18n | **@nuxtjs/i18n** (v10+). English is the default and fallback locale and the only one shipped for now |
| Auth/session | **nuxt-auth-utils** (sealed cookie sessions, `hashPassword`/`verifyPassword`, WebSocket session support) |
| Database | **MariaDB 11.8 LTS** in its own container |
| ORM / migrations | **Drizzle ORM** (`drizzle-orm/mysql2`, `mysql2` driver) + **drizzle-kit** (generated SQL migrations are committed) |
| Validation | **zod**. Schemas live in `shared/` and are used by both client forms and server handlers (`readValidatedBody`, `getValidatedRouterParams`) |
| Realtime | Nitro WebSockets (`nitro.experimental.websocket: true`, `defineWebSocketHandler`). Server → client push only |
| PDF rendering | **pdfjs-dist** on the client (canvas). **pdf-lib** on the server to validate uploads and count pages |
| Tests | **Vitest** (projects: `unit`, `nuxt`, `e2e`), **@nuxt/test-utils**, **@testcontainers/mariadb**, **Playwright** for browser E2E |
| Lint/format | **@nuxt/eslint** (flat config, stylistic rules on; no Prettier) |
| CI | GitHub Actions |

**MariaDB/Drizzle compatibility rules:**
- Use the `mysql` dialect.
- Do not use `.returning()`. Use `$returningId()` or re-select instead.
- Avoid JSON column features.
- Use `varchar` with explicit lengths and `datetime(fsp: 3)` for timestamps.
- Use `utf8mb4` with a case-insensitive collation (the MariaDB default). The unique index on user names is then case-insensitive automatically.

## 4. Working agreements

- **Test-first.** For every feature, write or extend the tests first (or at least in the same commit). Each milestone must leave `npm test` green. Never mark a milestone done with skipped or failing tests.
- **Reuse before adding.**
  - Shared types, zod schemas and pure logic go in `shared/` (auto-imported in both app and server in Nuxt 4).
  - Server helpers go in `server/utils/`, client logic in `app/composables/`, and UI building blocks in `app/components/`.
  - If two places need the same thing, extract it. §8 lists the reusable units that must exist.
- **No hard-coded UI text.** Every user-facing string (labels, buttons, toasts, errors, page titles, `aria-label`s) goes through i18n (`$t` / `useI18n().t`) with a key in `i18n/locales/en.json`. English is written first, and it is the reference for every future locale.
- **Small commits**, at least one per milestone, with clear messages.
- Create an **`AGENTS.md`** (and a `CLAUDE.md` that just says `See AGENTS.md`). It documents commands, the architecture overview, conventions and how to run tests. Keep it updated as you go.
- Keep `README.md` short: what it is, quick start with Docker, dev setup.
- Do not add dependencies beyond §3 without a clear reason. Note the reason in the commit message.

## 5. Repository layout (target)

```
.
├─ app/
│  ├─ app.vue
│  ├─ app.config.ts
│  ├─ assets/css/main.css
│  ├─ components/
│  │  ├─ course/        CourseCard.vue, JoinCodeDisplay.vue, CreateCourseForm.vue, JoinCourseForm.vue
│  │  ├─ lecture/       LiveBadge.vue, LectureControls.vue
│  │  ├─ feedback/      FeedbackButtons.vue, FeedbackPanel.vue, FeedbackMeter.vue, QuestionList.vue, QuestionForm.vue
│  │  ├─ slides/        PdfSlide.client.vue, DeckUpload.vue, DeckList.vue, SlideControls.vue
│  │  └─ AppHeader.vue
│  ├─ composables/      useRealtime.ts, usePdfDocument.ts, useLectureFeedback.ts, useSlideControl.ts, useFullscreen.ts
│  ├─ layouts/          default.vue, bare.vue   (bare = no chrome, for presentation view)
│  ├─ middleware/       auth.global.ts, role.ts
│  └─ pages/
│     ├─ index.vue                       greeting
│     ├─ dashboard.vue                   role-specific dashboard
│     ├─ join/[code].vue                 join via link
│     ├─ courses/[courseId]/index.vue    course detail (role-specific)
│     └─ lectures/[lectureId]/
│        ├─ index.vue                    student: feedback buttons; lecturer: redirect to presenter
│        ├─ presenter.vue
│        └─ screen.vue                   presentation (beamer), layout: bare
├─ server/
│  ├─ api/…                              see §7
│  ├─ routes/_ws.ts                      WebSocket endpoint
│  ├─ database/
│  │  ├─ schema.ts
│  │  └─ migrations/                     generated by drizzle-kit, committed
│  ├─ plugins/migrate.ts                 run migrations on startup
│  └─ utils/                             db.ts, auth.ts, access.ts, realtime.ts, storage.ts, rateLimit.ts
├─ shared/
│  ├─ types/                             realtime.ts (message union), domain.ts
│  ├─ schemas/                           auth.ts, course.ts, lecture.ts, feedback.ts (zod)
│  └─ utils/                             feedbackAggregate.ts, joinCode.ts, slides.ts
├─ i18n/
│  ├─ i18n.config.ts                     vue-i18n options (fallbackLocale 'en', number/date formats)
│  └─ locales/en.json                    all UI strings, nested by feature
├─ tests/
│  ├─ unit/                              pure shared/server logic
│  ├─ nuxt/                              component/composable tests (nuxt env)
│  ├─ e2e/                               API + WebSocket tests against built server, Playwright flows
│  ├─ fixtures/                          makePdf.ts (generates PDFs via pdf-lib), users.ts helpers
│  └─ setup/                             globalSetup.ts (MariaDB testcontainer + migrations)
├─ Dockerfile
├─ compose.yml
├─ compose.dev.yml                       only MariaDB (+ optional adminer) for local dev
├─ .env.example
├─ drizzle.config.ts
├─ vitest.config.ts
├─ playwright.config.ts
├─ eslint.config.mjs
├─ nuxt.config.ts
├─ AGENTS.md, CLAUDE.md, README.md
└─ .github/workflows/ci.yml
```

## 6. Architecture

### 6.1 Data model (`server/database/schema.ts`)

All ids are `varchar(26)` ULIDs or `bigint` auto-increment. Pick **ULIDs** (string ids are easier to put in URLs and safer to expose). All tables have `createdAt datetime(3) default now(3)`.

| Table | Columns | Notes |
|---|---|---|
| `users` | `id`, `name varchar(32)` **unique**, `role enum('lecturer','student')`, `pinHash varchar(255) null`, `createdAt` | Name is trimmed. Uniqueness is case-insensitive via collation |
| `courses` | `id`, `title varchar(120)`, `joinCode char(6)` **unique**, `ownerId → users.id`, `createdAt` | |
| `enrollments` | `courseId`, `userId`, `createdAt`; **PK (courseId, userId)** | Join once → persists across lectures |
| `decks` | `id`, `courseId`, `title varchar(160)`, `fileKey varchar(255)`, `pageCount int`, `sizeBytes int`, `createdAt` | PDFs on disk, metadata here |
| `lectures` | `id`, `courseId`, `title varchar(160) null`, `status enum('live','ended')`, `deckId null → decks.id`, `currentSlide int default 0`, `startedAt`, `endedAt null` | At most one `live` lecture per course (enforced in a transaction in the service layer) |
| `feedback_events` | `id`, `lectureId`, `userId`, `type enum('too_fast','too_slow','need_example','question')`, `slideIndex int null`, `text varchar(500) null`, `answeredAt null`, `createdAt` | `text` only for `question`. Index `(lectureId, createdAt)` |

The slide index is 0-based internally and shown 1-based in the UI.

### 6.2 Identity and sessions

`POST /api/auth/enter` with body `{ name, role, pin? }` (zod schema in `shared/schemas/auth.ts`). Rules:

| Case | Result |
|---|---|
| Name is new | Create the user with the role and hash the PIN if one is given (`hashPassword` from nuxt-auth-utils). Start a session |
| Name exists and has a PIN | The PIN is required and must verify. On success start a session; the user's role is the **stored** role, and `400` if the selected role differs |
| Name exists, has no PIN, and the request comes from that user's own session | Just return the user |
| Name exists, has no PIN, and the request comes from anyone else | `409 name_taken` ("This name is already in use") |

Further rules:
- Name: 2–32 characters, letters/digits/space/`-_.`, trimmed, collapsed whitespace.
- PIN: 4–8 digits.
- PIN attempts are rate-limited in memory: 5 failures per name per 5 minutes → `429` (`server/utils/rateLimit.ts`, generic and reusable).
- The session cookie lasts 1 year (`runtimeConfig.session.maxAge`). Session payload: `{ user: { id, name, role } }`.
- `POST /api/auth/pin` lets a logged-in user set or change their PIN, so a name can be reclaimed on another device later. Ship a minimal UI for it in the header user menu.
- `POST /api/auth/logout` clears the session. If the user has no PIN, warn in the UI that they will lose the name.
- Server helpers in `server/utils/auth.ts`:
  - `requireUser(event)`
  - `requireRole(event, 'lecturer' | 'student')`
- Access helpers in `server/utils/access.ts`:
  - `requireCourseOwner(event, courseId)`
  - `requireCourseMember(event, courseId)` (owner or enrolled)
  - `requireLectureAccess(event, lectureId, mode)`
- Client side:
  - `middleware/auth.global.ts` redirects unauthenticated users to `/` (except `/` and `/join/*`, which keep the code as a `redirect` query).
  - `/` redirects logged-in users to `/dashboard`.

### 6.3 Realtime

- One WebSocket endpoint: `server/routes/_ws.ts`.
  - In `upgrade`, authenticate with `requireUserSession(request)` (nuxt-auth-utils supports this).
  - In `open`, read the user with `requireUserSession(peer)`.
- **Client → server messages are limited to subscribe/unsubscribe:** `{ type: 'subscribe', topic }`. The server checks access per topic before subscribing. **All mutations go through REST endpoints.** This keeps mutations easy to test and validate. The REST handler then calls `publish(topic, message)`.
- `server/utils/realtime.ts` holds an in-process registry `Map<topic, Set<peer>>` with `subscribe(peer, topic)`, `unsubscribe`, `removePeer`, `publish(topic, msg)`. Keep it independent of crossws types where possible so it can be unit-tested with fake peers. It is single-instance only; note in `AGENTS.md` that it would need Redis pub/sub to scale out.
- Topics and authorisation:
  - `course:{courseId}` — owner or enrolled. Carries `lecture.started`, `lecture.ended`.
  - `lecture:{lectureId}:feedback` — course owner only. Carries `feedback.created`, `question.answered`.
  - `lecture:{lectureId}:slides` — course owner, plus enrolled students (harmless; useful later). Carries `slide.changed`, `deck.changed`, `lecture.ended`.
- Message types are a discriminated union in `shared/types/realtime.ts` with zod schemas for validation on both ends.
- Client: `useRealtime()` keeps **one shared socket per tab**.
  - It reconnects automatically with backoff and re-subscribes after reconnect.
  - It exposes `subscribe(topic, handler)`, which returns an unsubscribe function and cleans up automatically in `onScopeDispose`.
  - After a reconnect, the consumers re-fetch their state over REST, because pushes are not replayed.

### 6.4 Feedback

- `POST /api/lectures/:id/feedback` (enrolled student, lecture `live`) with body `{ type, text? }`.
  - The server stamps `slideIndex = lecture.currentSlide`.
  - Server-side cooldown per (user, lecture, type): 20 s for the three signals (returns `429`, and the UI shows the button disabled with a countdown). Questions are limited to 3 per minute.
- Aggregation is a pure function in `shared/utils/feedbackAggregate.ts`:
  - `aggregate(events, now, windowMs = 120_000)` → for each signal type, the count of **distinct students** within the window, plus a total of enrolled/active students where known.
  - It is used by the lecturer UI (recomputed every few seconds and on each push) and is fully unit-tested.
- Lecturer data:
  - `GET /api/lectures/:id/feedback?since=` returns the events for the initial load and after a reconnect.
  - `PATCH /api/lectures/:id/questions/:eventId` with `{ answered: true }` marks a question as answered.
- UI:
  - `FeedbackPanel` combines `FeedbackMeter` (too fast vs. too slow shown on one balance bar, need-example count) and `QuestionList`.
  - The same `FeedbackPanel` is used in the presenter view and in the "no slides" presenter mode (feedback-only).

### 6.5 Slides

- **Upload:** `POST /api/courses/:id/decks` (owner, multipart, field `file`, optional `title`).
  - Validate the `%PDF-` magic bytes and the size (`MAX_UPLOAD_MB`, default 50).
  - Load the file with pdf-lib to verify it and get `pageCount`.
  - Store it via `server/utils/storage.ts` at `${UPLOADS_DIR}/decks/{deckId}.pdf`. Use a small interface (`put`, `getStream`, `delete`) so S3 can replace it later.
- **List/delete:**
  - `GET /api/courses/:id/decks`
  - `DELETE /api/decks/:id` (owner; blocked if a live lecture uses the deck)
- **File:** `GET /api/decks/:id/file` — course member only. Stream it with `Content-Type: application/pdf` and `Cache-Control: private, max-age=3600`.
- **Choosing a deck:** when starting a lecture, or later via `PATCH /api/lectures/:id` with `{ deckId }`. The server resets `currentSlide` to 0 and publishes `deck.changed`.
- **Navigation:** `PUT /api/lectures/:id/slide` with `{ index }` (owner).
  - Clamp the index to `[0, pageCount-1]`, persist it, and publish `slide.changed { index }`. The server is the single source of truth.
- **Client reuse:**
  - `usePdfDocument(url)` loads a document once with pdfjs-dist and caches it by URL. Set up the worker with `pdfjs-dist/build/pdf.worker.min.mjs?url`.
  - `PdfSlide.client.vue` takes props `doc`, `pageIndex`, `fit: 'contain'`. It renders into a canvas at `devicePixelRatio`, re-renders on resize (ResizeObserver), cancels in-flight render tasks, and shows a placeholder for an out-of-range index ("End of presentation").
  - The **same** `PdfSlide` is used for the presenter current slide, the presenter next slide, and the beamer screen.
  - `useSlideControl(lectureId)` provides reactive `index`, `pageCount`, and `next()/prev()/goTo()`. It sends optimistic updates, calls REST, and reconciles with `slide.changed` pushes. Keyboard bindings: →, ↓, Space, PageDown = next; ←, ↑, PageUp = prev; Home/End. Presentation clickers send PageUp/PageDown. The bindings are registered in **both** the presenter and the screen view, so a clicker works whichever window has focus.
- **Presenter view** (`/lectures/:id/presenter`, lecturer):
  - Layout: large current slide, smaller next slide, `FeedbackPanel`, `SlideControls` (prev/next, "3 / 24", jump to slide), lecture timer, "Open presentation window" and "End lecture" buttons.
  - "Open presentation window" runs `window.open('/lectures/:id/screen', 'retune-screen', 'popup')`.
  - Without a deck, show the deck picker/upload and the feedback panel.
- **Screen view** (`/lectures/:id/screen`, lecturer, `bare` layout):
  - Black background and only `PdfSlide`.
  - The browser requires a user gesture for fullscreen, so show a "Click to go fullscreen" overlay first.
  - `useFullscreen()` wraps the Fullscreen API. `F` toggles fullscreen.
  - Hide the cursor after 2 s of no mouse movement.

### 6.6 Courses and lectures API

| Method & path | Who | Purpose |
|---|---|---|
| `GET /api/me` | any | Current user or 401 |
| `POST /api/courses` | lecturer | Create course `{ title }`. Generate the join code (`shared/utils/joinCode.ts`: 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, retry on collision) |
| `GET /api/courses` | any | Lecturer: owned courses. Student: enrolled courses. Each includes `liveLecture` (id or null) |
| `GET /api/courses/:id` | member | Course detail, and for the owner the join code, decks and recent lectures |
| `POST /api/courses/join` | student | `{ code }` → enrollment (idempotent: joining twice is fine and returns the course) |
| `POST /api/courses/:id/lectures` | owner | Start a live lecture `{ title?, deckId? }`. `409` if one is already live. Publishes `lecture.started` |
| `POST /api/lectures/:id/end` | owner | End the lecture. Publishes `lecture.ended` on the course and slides topics |
| `GET /api/lectures/:id` | member | Lecture state (status, deck, currentSlide, course) |
| `GET /api/health` | public | `{ ok: true }` after `SELECT 1`. Used by the Docker healthcheck |

Error responses use `createError({ statusCode, statusMessage, data: { code } })` with stable `code` strings (`name_taken`, `invalid_pin`, `rate_limited`, `already_live`, `not_found`, `forbidden`…). Put them in `shared/types/errors.ts`.
- The server never sends text that is shown to users. `statusMessage` is a developer-facing English message.
- The UI translates errors by code via `errors.<code>` keys, using a reusable `useApiError()` composable. Unknown codes fall back to `errors.unknown`.
- The same applies to zod validation errors: map zod issues to i18n keys (`validation.<field>.<rule>`) in one shared helper. Do not show zod's own messages.

### 6.7 Pages and flows

- **`/` Greeting:**
  - Fields: name input, role selector (two large cards), "I have a PIN / set a PIN" disclosure with a PIN input, and submit.
  - Error messages: name taken → suggest entering the PIN if the name has one, otherwise choose another name.
- **`/dashboard`:**
  - Lecturer: `CreateCourseForm` plus a grid of `CourseCard`s (with a `LiveBadge`).
  - Student: `JoinCourseForm` (code input) plus a grid of `CourseCard`s. A live course shows a "Join live lecture" button. The student dashboard subscribes to the `course:*` topics to update the live state.
- **`/join/:code`:** auto-joins if the user is logged in as a student. Otherwise go to the greeting and come back afterwards.
- **`/courses/:id`:**
  - Lecturer: `JoinCodeDisplay` (large code plus copyable link), `DeckUpload` + `DeckList`, "Start lecture" (with optional deck selection), and a list of past lectures.
  - Student: course title plus the live lecture state.
- **`/lectures/:id` (student):**
  - Four large `FeedbackButtons` (mobile-first, big touch targets, cooldown state) and a `QuestionForm`.
  - Shows "Lecture ended" when `lecture.ended` arrives.

### 6.8 Internationalisation

- Use the `@nuxtjs/i18n` module with these settings:
  - `defaultLocale: 'en'`, `locales: [{ code: 'en', language: 'en-US', file: 'en.json' }]`, `strategy: 'no_prefix'` (no `/en/` in URLs).
  - `detectBrowserLanguage: false`, so the app always starts in English.
  - Lazy-load the locale files.
  - `fallbackLocale: 'en'` in `i18n/i18n.config.ts`.
- Adding a language later should only mean adding a locale file and an entry in `locales`, plus a switcher. Write the code with that in mind:
  - No string concatenation for sentences. Use named interpolation (`{count}`) and vue-i18n pluralisation (`"{n} student | {n} students"`).
  - Format dates, times and numbers via `$d` / `$n` with formats defined in `i18n.config.ts`, never `toLocaleString()` with a hard-coded locale.
  - Set `<html lang>` and page titles via `useLocaleHead` / `useHead` with translated titles.
- Key structure: nested by feature (`greeting.*`, `dashboard.*`, `course.*`, `lecture.*`, `feedback.*`, `slides.*`, `presenter.*`, `errors.*`, `validation.*`, `common.*`). Share generic words such as `common.save` or `common.cancel` instead of duplicating them.
- Feedback types are translated via `feedback.types.<type>` and reused by `FeedbackButtons`, `FeedbackMeter` and `QuestionList`.
- Tests:
  - A unit test checks that every key used in `app/` exists in `en.json`. Implement it as a static scan for `t('…')` / `$t('…')` literals, with dynamic keys like `feedback.types.*` and `errors.*` checked against their enums.
  - A unit test checks that every `ErrorCode` and every feedback type has an English translation.
  - Component tests mount with the real English messages and assert on the English text.

## 7. Infrastructure

### 7.1 Configuration (`.env.example`)

```
NUXT_SESSION_PASSWORD=change-me-to-at-least-32-characters-long
DATABASE_URL=mysql://retune:retune@db:3306/retune
UPLOADS_DIR=/data/uploads
MAX_UPLOAD_MB=50
MARIADB_ROOT_PASSWORD=change-me
MARIADB_DATABASE=retune
MARIADB_USER=retune
MARIADB_PASSWORD=retune
```

Read the values via `runtimeConfig` (`NUXT_*` overrides) wherever possible.

### 7.2 Docker

- `Dockerfile`: multi-stage build.
  - Stage 1 (`node:24-alpine`): `npm ci`, `npm run build`.
  - Stage 2: copy `.output` plus `server/database/migrations`, run as a non-root user, `EXPOSE 3000`, `CMD ["node", ".output/server/index.mjs"]`.
  - Add a `HEALTHCHECK` that requests `/api/health` with `wget`.
- `compose.yml` services:
  - `db`: `mariadb:11.8`, named volume `db-data`, healthcheck `healthcheck.sh --connect --innodb_initialized`.
  - `app`: built from the Dockerfile, `depends_on: db: condition: service_healthy`, named volume `uploads:/data/uploads`, port `3000:3000`, `env_file: .env`.
- `compose.dev.yml`: only `db`, with port 3306 exposed for `npm run dev`.
- **Migrations:** `server/plugins/migrate.ts` runs Drizzle's `migrate()` from the migrations folder on startup.
  - Retry the DB connection for up to 30 s.
  - The migrations folder path comes from runtime config, so it works both in dev and in the built output. Verify this inside the container.
- `.dockerignore`: `node_modules`, `.output`, `.nuxt`, `tests`, `.git`, etc.
- **Done when** `cp .env.example .env && docker compose up --build` gives a working app on `http://localhost:3000` after a fresh clone.

### 7.3 Scripts (`package.json`)

`dev`, `build`, `preview`, `lint`, `lint:fix`, `typecheck` (`nuxt typecheck`), `test` (all Vitest projects except Playwright), `test:unit`, `test:e2e:browser` (Playwright), `db:generate` (drizzle-kit generate), `db:migrate`, `db:studio`.

### 7.4 Testing infrastructure

- `vitest.config.ts` uses Vitest **projects**:
  - `unit`: node environment, `tests/unit/**`.
  - `nuxt`: `defineVitestProject` from `@nuxt/test-utils/config`, environment `nuxt`, `tests/nuxt/**`. Use `mountSuspended` and `mockNuxtImport` as needed.
  - `e2e`: node environment, `tests/e2e/**/*.test.ts`. Uses `setup({ server: true, build: true })` from `@nuxt/test-utils/e2e` and `$fetch` / `fetch` / `url`.
- **Database for tests:** `tests/setup/globalSetup.ts`.
  - If `TEST_DATABASE_URL` is set (CI service container), use it.
  - Otherwise start `@testcontainers/mariadb` (`mariadb:11.8`).
  - Run the migrations, then expose the URL via `process.env.DATABASE_URL`.
  - Provide a `resetDb()` helper that truncates all tables (FK checks off) for use in `beforeEach` of DB-backed tests.
- **Helpers:**
  - `tests/fixtures/users.ts`: `createSession(name, role, pin?)` returns a cookie header, plus fetch helpers that carry the cookie.
  - `tests/fixtures/makePdf.ts`: builds an N-page PDF with pdf-lib, with large page numbers on each page. Do not commit binary fixtures.
  - A `wsClient(url, cookie)` helper (Node 24 global `WebSocket`, or `ws` if headers are needed) with `waitFor(type)`.
- **Required test coverage for the foundation (minimum):**
  - Unit:
    - `feedbackAggregate` (window edges, distinct students, mixed types)
    - `joinCode` (alphabet, length)
    - zod schemas (name normalisation, PIN rules)
    - `rateLimit`
    - the realtime registry (subscribe/publish/removePeer with fake peers)
    - slide index clamping
  - Nuxt:
    - `FeedbackButtons` (emits, cooldown disabled state)
    - `FeedbackPanel` (renders aggregate, marks a question answered)
    - `SlideControls` (keyboard → next/prev)
    - `useSlideControl` reconciliation logic (with a mocked `$fetch` and realtime)
  - API e2e:
    - auth (new name, taken name, PIN login, wrong PIN, rate limit, role mismatch)
    - course create/join (idempotent)/list per role
    - access control (a student cannot read another course, a student cannot start a lecture, etc.)
    - start/end lecture (`already_live`)
    - feedback (cooldown, only when live, only enrolled, slideIndex stamped)
    - deck upload (rejects non-PDF and oversize, stores pageCount) and the file route access control
    - the slide endpoint clamps the index
  - WebSocket e2e:
    - unauthenticated upgrade rejected
    - subscribing to an unauthorised topic refused
    - the lecturer receives `feedback.created` after a student posts
    - the screen receives `slide.changed`
  - Playwright (`tests/e2e/browser/`, run against the built app + DB):
    - Two browser contexts. The lecturer enters, creates a course and starts a lecture. The student enters, joins by code and clicks "Too fast". The lecturer's presenter shows the count.
    - The lecturer uploads the generated PDF, opens the presenter, presses →, and the slide counter shows "2 / N".
- **CI** (`.github/workflows/ci.yml`):
  - On push/PR. Uses a `mariadb:11.8` service container and sets `TEST_DATABASE_URL`.
  - Steps: `npm ci` (with `actions/setup-node` npm cache) → lint → typecheck → `npm test` → Playwright (install browsers) → `docker build`.

## 8. Reusable units (must exist and be used in more than one place)

| Unit | Used by |
|---|---|
| `PdfSlide.client.vue` + `usePdfDocument` | presenter current, presenter next, screen view (later: deck preview thumbnails) |
| `FeedbackPanel` (→ `FeedbackMeter`, `QuestionList`) | presenter with deck, presenter feedback-only mode |
| `useRealtime` | dashboards (live badges), student lecture page, presenter, screen |
| `useSlideControl` | presenter, screen (clicker in either window) |
| `CourseCard`, `LiveBadge` | lecturer and student dashboards, course page |
| zod schemas in `shared/schemas` | client `UForm` validation + server `readValidatedBody` |
| `feedbackAggregate` | presenter UI (later: analytics) |
| `server/utils/access.ts` guards | every course/lecture/deck/feedback endpoint and WS topic authorisation |
| `server/utils/rateLimit.ts` | PIN attempts, feedback cooldowns |
| `server/utils/storage.ts` | deck upload, file streaming, delete |
| `useApiError` + zod→i18n helper | every form and every API call that can fail |
| `feedback.types.*` i18n keys | `FeedbackButtons`, `FeedbackMeter`, `QuestionList` |

## 9. Milestones

Finish each milestone completely (code + tests + docs) before starting the next.

1. **M0 – Scaffold and tooling**
   - Create the Nuxt 4 app with npm (`npm create nuxt@latest`). Add @nuxt/ui, @nuxtjs/i18n (English locale file and config as described in §6.8), @nuxt/eslint, nuxt-auth-utils and @nuxt/test-utils.
   - Strict TS, ESLint config, Vitest projects with one trivial test per project, and a Playwright config.
   - Add `AGENTS.md`, `CLAUDE.md`, `README.md` and the CI workflow.
   - *Done:* lint, typecheck and tests pass locally and in CI.
2. **M1 – Database and Docker**
   - Drizzle schema (all tables from §6.1), the first migration, `server/utils/db.ts`, the migrate plugin and `/api/health`.
   - Testcontainers global setup and `resetDb`.
   - `Dockerfile`, `compose.yml`, `compose.dev.yml`, `.env.example`.
   - *Done:* an e2e health test passes against the testcontainer, and `docker compose up --build` serves a healthy app.
3. **M2 – Identity**
   - Auth endpoints, schemas, rate limiter, middleware, greeting page, header with user menu (set PIN, log out).
   - *Done:* the auth tests from §7.4.
4. **M3 – Courses**
   - Course create/list/detail/join, the join link page, dashboards, `CourseCard`, `JoinCodeDisplay`, access guards.
   - *Done:* course and access tests.
5. **M4 – Lectures and realtime**
   - Realtime registry, WS route, `useRealtime`, start/end lecture, live badges updating live.
   - *Done:* lecture and WS tests.
6. **M5 – Feedback**
   - Feedback endpoints, cooldowns, `feedbackAggregate`, student lecture page, `FeedbackPanel` in the presenter (feedback-only mode first).
   - *Done:* feedback tests and the first Playwright flow.
7. **M6 – Slides and presenting**
   - Storage, deck upload/list/delete/file, deck selection, the slide endpoint, `usePdfDocument`, `PdfSlide`, `useSlideControl`, `useFullscreen`, the full presenter view and the screen view.
   - *Done:* slides tests and the second Playwright flow, plus a manual check in Docker: upload a real PDF, present, change slides in both windows.

## 10. Notes and pitfalls

- **pdfjs-dist** must only run on the client (`.client.vue` component, dynamic `import()` inside `onMounted`/composable). Configure `GlobalWorkerOptions.workerSrc`. Check that the worker is copied into the build output.
- **Nitro WebSocket:** enable it with `nitro: { experimental: { websocket: true } }`. Verify that it works in `npm run dev`, in the built server, and behind the Docker port mapping.
- **Fullscreen** needs a user gesture. Do not call it on mount.
- **Clock skew:** compute aggregate windows from server `createdAt` and use a server time offset (`/api/me` can return `serverTime`), not raw client time.
- **Session cookie:** `secure` should follow the request protocol / an env flag. Otherwise logins break on plain-HTTP local deployments.
- **Multipart uploads:** use h3 `readMultipartFormData`. Check the size from `Content-Length` early and again on the buffer.
- **Lecture start** checks for "only one live lecture per course" inside a transaction (`SELECT … FOR UPDATE` on the course row).
- Everything user-facing must work at phone width (students use phones). The presenter targets laptop screens ≥ 1280 px.

## 11. Future extensions (for orientation only — do not implement)

Additional locales (for example German) with a language switcher, feedback analytics per slide/lecture, students following the slides on their device, question upvotes and moderation, anonymous feedback, lecturer verification/invite codes, QR join codes, speaker notes, multiple lecturers per course, Redis pub/sub for multi-instance deployment, S3 storage.
