# AGENTS.md

Guide for agents and contributors working on ReTune. `PLAN.md` holds the original foundation plan.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 (needs MariaDB, see below) |
| `npm run db:dev` | Start the dev MariaDB (`compose.dev.yml`, host port from `DEV_DB_PORT` in `.env.dev`) |
| `npm run start:local` | Production build + server with `.env.dev`. Use this behind a Cloudflare quick tunnel: `nuxt dev` loads ~1000 module files per page and hits the tunnel limit (429) |
| `npm run dev:local` | Dev server with `.env.dev`, reachable from other devices on the network (`--host 0.0.0.0`) |
| `npm run build` / `npm run preview` | Production build / run it locally |
| `npm run lint` / `npm run lint:fix` | ESLint (flat config, stylistic rules, no Prettier) |
| `npm run typecheck` | `nuxt typecheck` (vue-tsc, strict) |
| `npm test` | All Vitest projects: `unit`, `nuxt`, `e2e` |
| `npm run test:unit` / `test:nuxt` / `test:e2e` | A single Vitest project |
| `npm run test:e2e:browser` | Playwright flows (builds the app, starts DB + server) |
| `npm run db:generate` | Generate a SQL migration from `server/database/schema.ts` |
| `npm run db:migrate` / `db:studio` | Apply migrations / open Drizzle Studio against `DATABASE_URL` |

Local database for `npm run dev`: `docker compose -f compose.dev.yml up -d`, then copy `.env.example` to `.env` and set `DATABASE_URL=mysql://retune:retune@localhost:3306/retune`.

## Stack

Nuxt 4 (TypeScript strict, `app/`, `server/`, `shared/`), @nuxt/ui v4, @nuxtjs/i18n, nuxt-auth-utils (sealed cookie sessions),
MariaDB 11.8 + Drizzle ORM (`mysql` dialect), zod, Nitro WebSockets, pdfjs-dist (client) / pdf-lib (server), Vitest + @nuxt/test-utils + Testcontainers, Playwright.

Notes on versions:
- nuxt-auth-utils ≥ 0.6 seals sessions with a key derived from `NUXT_APP_SECRET` (not `NUXT_SESSION_PASSWORD`, which is ignored).
- Nitro 2 / h3 1 is used, so h3 helpers (`readValidatedBody`, `getValidatedRouterParams`, `readMultipartFormData`, `defineWebSocketHandler`) are auto-imported in `server/`.

## Conventions

- **Test-first.** Every feature ships with tests; `npm test` must be green on every commit.
- **Reuse before adding.** Shared types/zod schemas/pure logic in `shared/`, server helpers in `server/utils/`, client logic in `app/composables/`, UI blocks in `app/components/`.
- **No hard-coded UI text.** Every user-facing string goes through i18n with a key in `i18n/locales/en.json` (nested by feature, generic words under `common.*`). Use named interpolation and pluralisation, `$d`/`$n` with formats from `i18n/i18n.config.ts`.
- **Errors**: the server throws `createError({ statusCode, statusMessage, data: { code } })` with a stable `ErrorCode` from `shared/types/errors.ts`; `statusMessage` is developer-facing. The UI translates by code (`errors.<code>`) via `useApiError()`.
- **MariaDB/Drizzle**: no `.returning()`, no JSON columns, `varchar` with explicit lengths, `datetime(fsp: 3)`. Generated migrations are committed.
- Do not add dependencies beyond the plan's stack without a reason in the commit message.

## Architecture

### Database
- Schema: `server/database/schema.ts` (ULID string ids, `datetime(3)` timestamps, snake_case columns). Change it, then `npm run db:generate` and commit the SQL in `server/database/migrations/`.
- `server/utils/db.ts` exposes `useDb()` (Drizzle over a mysql2 pool) and `schema`.
- `server/plugins/migrate.ts` applies migrations on startup (retrying the connection for 30 s). Nitro does not await async plugins, so `server/middleware/0.db-ready.ts` makes requests wait for it.
- Settings come from `server/utils/config.ts`: `runtimeConfig` (`NUXT_DATABASE_URL`, `NUXT_MIGRATIONS_DIR`, `NUXT_UPLOADS_DIR`, `NUXT_MAX_UPLOAD_MB`, `NUXT_OPENROUTER_API_KEY`, `NUXT_OPENROUTER_MODEL`, `NUXT_OPENROUTER_BASE_URL`, `NUXT_WIKIPEDIA_API_URL`) with the plain `.env.example` names as fallback.

### Docker
- Nitro pre-compresses the built JS/CSS (`compressPublicAssets`, gzip + brotli); without it a first visit transfers ~1 MB instead of ~300 kB.
- `Dockerfile` (multi-stage, non-root, healthcheck on `/api/health`) and `compose.yml` (app + MariaDB). `compose.dev.yml` runs only MariaDB on port 3306 (`--profile tools` adds adminer on 8080).

### AI (OpenRouter)
- `server/utils/openRouter.ts`: `completeJson({ name, system, user, jsonSchema, schema })` sends one chat completion with a strict `json_schema` response format (plain `fetch`, timeout) and validates the reply with zod; every failure throws `AiError` so callers can fall back. `aiEnabled()` is false without an API key.
- Keep the JSON schemas sent to the model simple (no length constraints); trim/cap in the zod schema instead.

## Testing

- Vitest projects (`vitest.config.ts`): `unit` (node, `tests/unit`), `nuxt` (nuxt env + happy-dom, `tests/nuxt`; `tests/setup/nuxt.ts` renders `UTooltip` as its trigger, since components are mounted without `UApp`), `e2e` (node, `tests/e2e/*.test.ts`).
- `tests/setup/globalSetup.ts` (e2e only) builds the app **once** into `.nuxt/test/e2e` in a child process and starts the database: `TEST_DATABASE_URL` if set (CI), otherwise a `mariadb:11.8` testcontainer (Docker must run). Migrations are applied and the URL is exported as `DATABASE_URL`.
  - `E2E_SKIP_BUILD=1 npm run test:e2e` reuses the previous build when iterating on tests only.
- Each e2e file calls `setupE2e()` (`tests/setup/e2e.ts`), which starts a server from the shared build. Use `resetDb()` from `tests/setup/database.ts` in `beforeEach` for DB-backed tests. In-memory server state (rate limits, cooldowns) is per server process, so use unique names per test.
- AI: `globalSetup` (and the Playwright global setup, with a key) starts an OpenRouter mock (`tests/fixtures/openRouterMock.ts`, deterministic answers per schema name (moderation: "meme"/"lol" → spam, "pizza" → low value, "exam" → administrative; proofreading: "teh" → typo, "2 + 2 = 5" → content note, plus one invented excerpt that must be dropped; examples: a source with `EXAMPLE:` yields an example, `REJECT` in it fails review, `QUERY: word` in the topic is the search query; question grouping: the first group sharing a word of 5+ letters matches, summary "Summary of n questions about <word>", re-summary "Resummary of n questions"), `MOCK_FAIL` / `MOCK_GARBAGE` / `MOCK_SLOW` markers in the prompt, request log via `mockRequests(inject('openRouterMockUrl'))`) and points every server at it with an empty key. `setupE2e({ ai: true })` sets a key for that suite.
- Web: a Wikipedia mock (`tests/fixtures/wikipediaMock.ts`: articles `Photosynthesis` (usable) and `Stub` (too short), `MOCKFAIL` query → 500, request log via `wikiRequests(inject('wikipediaMockUrl'))`) is set as `WIKIPEDIA_API_URL`, so no test reaches the internet.
- Playwright: `tests/e2e/browser`, its own global setup builds the app, starts the DB and a server on port 3100.

### Identity
- `POST /api/auth/enter` (`server/api/auth/enter.post.ts`) creates a user or logs in by name (+ PIN). `POST /api/auth/pin`, `POST /api/auth/logout`, `GET /api/me` (includes `hasPin`, `serverTime`).
- Session payload `{ user: { id, name, role } }` (typed in `shared/types/auth.d.ts`), cookie lives 1 year. `NUXT_SESSION_COOKIE_SECURE=true` when served over HTTPS.
- Server guards: `requireUser`, `requireRole` (`server/utils/auth.ts`). PIN failures are limited with `createRateLimiter` (`server/utils/rateLimit.ts`, generic).
- Errors: `apiError(status, code, message, extra?)` and `validateWith(schema)` (for `readValidatedBody` etc.) in `server/utils/errors.ts`. Validation failures return `data: { code: 'validation', issues: [{ path, key }] }`.
- Client: `auth.global.ts` sends anonymous users to `/?redirect=…` (except `/` and `/join/*`), `role.ts` + `definePageMeta({ middleware: 'role', role })` restricts pages by role.
- `useApiError()` translates `errors.<code>`, `useFormValidation(schema)` gives a `UForm` `validate` function with translated `validation.*` messages.
- Schemas in `shared/schemas/` are imported explicitly via `#shared/schemas/...` (only `shared/utils` and `shared/types` are auto-imported).

### i18n
- `tests/unit/i18n.test.ts` scans `app/` for `t('…')`/`$t('…')` literals. Template-literal keys must be registered in its `dynamicKeys` map with the enum they iterate.

### Courses and access
- Endpoints: `POST/GET /api/courses`, `GET /api/courses/:id`, `POST /api/courses/join` (idempotent, `INSERT IGNORE`). Join codes: `shared/utils/joinCode.ts`, unique index + retry on collision.
- **Join link / QR**: `joinUrl` + `isLocalOnlyHost` (`shared/utils/joinLink.ts`), `useJoinLink(code)` (request origin with X-Forwarded-*, `localOnly` for localhost). `CourseJoinQrCode` renders the link via `qrcode` (`app/utils/joinQr.ts`, also `downloadJoinQr` PNG 1024 px / SVG). The QR shows in the screen's join overlay; `CourseJoinQrPopover` (preview, PNG/SVG downloads, warning when the app runs on localhost) is used in the presenter header and in `CourseJoinCodeDisplay` on the course page. Students scan with the phone camera. Anonymous `/join/:code` is redirected to the greeting by `auth.global.ts` during SSR; the greeting then joins directly (`joinCourse`, `app/utils/joinCourse.ts`, in parallel with the session refresh) and goes to the live lecture, so the join page only runs for logged-in students or on errors. The join page joins in `useAsyncData` during SSR (`joinCourse(code, useRequestFetch())`) and answers with a 302 to the lecture/course; only errors render a page.
- `server/utils/access.ts`: `getCourseAccess(user, courseId)` / `getLectureAccess(user, lectureId)` are event-free (also used for WebSocket topics); `requireCourseOwner`, `requireCourseMember`, `requireLectureAccess(event, id, 'owner' | 'member' | 'student')` wrap them. Unknown resource → 404 `not_found`, no access → 403 `forbidden`.
- Response mapping helpers (`toCourseSummary`, `toDeckInfo`, `toLectureSummary`) live in `server/utils/courses.ts`. Only the owner gets `joinCode`, decks and lectures.
- Components are auto-imported with their folder prefix: `components/course/CreateCourseForm.vue` → `<CourseCreateCourseForm>`, `components/lecture/LiveBadge.vue` → `<LectureLiveBadge>`.

### Lectures and realtime
- `POST /api/courses/:id/lectures` (owner, `startLecture` in `server/utils/lectures.ts`: course row `FOR UPDATE` in a transaction → one live lecture per course, `409 already_live`), `POST /api/lectures/:id/end` (idempotent), `GET /api/lectures/:id` (member; `LectureState`).
- **WebSocket** `server/routes/_ws.ts` (`/_ws`): the upgrade requires a session; clients only send `{ type: 'subscribe' | 'unsubscribe', topic }`. Topic auth is `canSubscribe()` in `server/utils/access.ts`. Server frames: `{ kind: 'event', topic, message }`, `{ kind: 'subscribed', topic }`, `{ kind: 'error', topic?, code }`.
- Topics and message union (zod): `shared/types/realtime.ts` (`topics.course(id)`, `topics.lectureFeedback(id)`, `topics.lectureSlides(id)`).
- `server/utils/realtime.ts`: in-process registry (`subscribe`, `unsubscribe`, `removePeer`, `publish`). **Single instance only** – running several app instances needs Redis (or similar) pub/sub behind `publish()`.
- All mutations are REST; handlers call `publish(topic, message)` after writing.
- Client: `app/utils/realtimeClient.ts` (framework-free, unit-tested: lazy connect, backoff reconnect, re-subscribe, ref-counted topics) wrapped by `useRealtime()` (one socket per tab, auto-cleanup in `onScopeDispose`). Consumers re-fetch over REST in `onReconnect`.
- `useLiveCourses(coursesRef, refresh)` keeps `liveLecture` badges live; `useLecture(id)` loads `LectureState` and applies `lecture.ended`/`slide.changed`/`deck.changed`; `useServerClock()` gives a server-aligned `now`.
- Nuxt 4 `useFetch` data is shallow: pass `deep: true` when pushes mutate nested fields.

### Feedback
- `POST /api/lectures/:id/feedback` (enrolled student, lecture live; `slideIndex` stamped from `lecture.currentSlide`, or for `question`/`need_example` an optional `slideIndex` ≤ the current slide that the student picked in `FeedbackSlidePicker` (earlier slides with preview; later ones → 400 `validation`); moderation, grouping and the example lookup then use that slide), `GET /api/lectures/:id/feedback?since=` (owner; `{ events, enrolled, serverTime }`), `PATCH /api/lectures/:id/questions/:eventId` `{ answered?: true, moderation?: category }`.
- Cooldowns (`server/utils/feedback.ts`, built on `createRateLimiter`): 1 per signal type per student/lecture per 20 s, 3 questions per minute → `429 rate_limited` with `retryAfter`.
- `aggregate(events, now, windowMs = 120 000, enrolled)` in `shared/utils/feedbackAggregate.ts` (pure, unit-tested): distinct students per signal, active students, pace balance, open questions.
- Client: `useFeedbackSender` (student: send + cooldown countdowns), `useLectureFeedback` (lecturer: load, live pushes, re-sync, aggregate on the server clock). Components in `components/feedback/` are prop-driven: `FeedbackButtons`, `FeedbackQuestionForm`, `FeedbackMeter`, `FeedbackQuestionList`, `FeedbackPanel`. Icons/colours per type: `app/utils/feedbackUi.ts`.
- **Question moderation**: questions are stored `pending` (with AI) and classified after the response via `event.waitUntil(moderateQuestion(id))` (`server/utils/questionModeration.ts`): course, lecture title, deck topic and slide go into the prompt, the model answers `useful` (on-topic) / `administrative` (exams, deadlines, organisation) / `low_value` / `spam` + a short reason, then `question.moderated` is published. Only a still-`pending` row is updated, so a lecturer override (`moderationSource: lecturer`) wins. Without AI, or after two failed attempts (10 s timeout each; `max_tokens` 1000, because reasoning models such as Claude Haiku spend hidden tokens from it and a cut-off reply is a failure), questions are `useful` with `moderationSource: fallback`. The mock marker `MOCK_CUTOFF_ONCE` cuts off the first reply to a prompt. Signals have `moderation: null`.
- Visibility is `questionVisibility(question, now)` (`shared/utils/questionModeration.ts`): `useful` (or legacy null) and `administrative` questions show by default, administrative ones in their own section; `low_value` / `spam` only with "show all"; `pending` ones appear after 30 s (fail open). `aggregate().openQuestions` counts visible ones only. `FeedbackQuestionList` has the "Show all (n hidden)" toggle, low-value/spam sections and per-group override buttons (`FeedbackQuestionGroup`).
- **Question groups** (`server/utils/questionGroups.ts`, pure parts in `shared/utils/questionGroups.ts`): similar questions are shown to the lecturer as one summarised question. After moderation (or at insert without AI) `assignQuestionGroup` puts every `useful`/`administrative`/`low_value` question into a `question_groups` row (`feedback_events.question_group_id`, groups of one included): one `question_grouping` request gets the lecture's **open** groups of the same category (≤ 25, ≤ 6 questions each, labelled `G1…`) and answers a group id + a new summary, or `none`. No request for the first question; without AI or on failure, `bestLexicalMatch` (content-word Jaccard ≥ 0.5, EN/DE stop words) groups near-identical ones and keeps the summary. Runs are serialised per lecture in process (`withLectureLock`). Answered groups take no new questions, so a question asked again after the answer shows up as open. `spam` and `pending` questions stay ungrouped.
  - `questionGroup.updated` `{ group: { id, summary }, eventIds }` carries the full member list (questions not listed have left). `GET …/feedback` includes `groups`.
  - Lecturer: `PATCH …/questions/:eventId` with `wholeGroup: true` answers/moderates the whole group (the UI always sends it); a moderation change without it takes the question out of its group (`regroupAfterModeration`). `POST …/questions/:eventId/split` ("Doesn't belong here") moves it into a group of its own (`409 not_grouped` if it is alone); the rest is re-summarised (`question_group_summary`) via `refreshGroup`.
  - UI: `buildQuestionGroups` (open first, then distinct students, then age) → `FeedbackQuestionGroup` (summary, "Asked by n students", "AI summary" badge, originals behind "Show n original questions"). A single question shows its own text; a group without summary shows its first question. `aggregate().openQuestions` counts an open group once.
- **Need an example** (`server/utils/examples.ts` pure pipeline, `server/utils/exampleRequests.ts` DB/realtime): a `need_example` signal is recorded exactly like the others (same cooldown, aggregation), and its row also gets `example_status`: `pending` (lookup started via `event.waitUntil(resolveExampleRequest(id))`), `escalated` right away without AI, or null when the student's example budget is used up (`exampleStudentLimiter`, 3 per 10 min; the lecture-wide `exampleLectureLimiter` escalates instead).
  - Tiers in order: 1. the current slide plus the next 8 / previous 2 slides of the same deck (`current_deck`: examples usually follow the concept) → 2. related slides of all course decks (`rankCourseSlides`, distinctive-term overlap, bonus for example-like slides) plus links written on them → 3. Wikipedia (`server/utils/wikipedia.ts`, MediaWiki API, one-concept `searchQuery` from the model, sanitised to its first list item). Each tier = `example_generation` (cite one source id) + `example_review` against the exact cited text; rejection/unknown source → next tier. A source without a clear title/slide/URL is never cited.
  - A `ready` example also has a `title` (short AI headline: what the example is) and a `concept` (what on the slide it illustrates), both in the review prompt so the reviewer checks them; stored in `example_title` / `example_concept`, shown above the example ("Example for: …") to the student and lecturer.
  - Real lecture PDFs repeat a header on every slide (lecturers, faculty, course): `deckBoilerplate` drops terms on ≥ 50 % of a deck's slides, so image-only slides count as empty (`hasContent`) and ranking is not driven by the header.
  - AI: one unusable reply (`AiError`, e.g. `finish_reason: length`) moves on to the next tier, the second stops the lookup. Reasoning models spend hidden tokens from `max_tokens`, hence 2000/1000 for generation/review. Escalations carry `example_reason`: `ai_unavailable` (no API key, set at insert) or `ai_failed`; the student sees it as an error, the lecturer as a note. **Reuse**: a ready example stored for the same deck + slide (any lecture; a used deck cannot change) is written into the new row at insert (`initialExampleColumns`: no lookup, no polling, no example budget), except one the same student already got: then the pipeline runs with those texts in `<avoid>` for a different example. Running lookups/outcomes are also cached in memory per deck revision + slide (ready 10 min, "no example" 2 min, AI failures not cached).
  - Links from slides are fetched only via `fetchPublicPage` (`server/utils/safeFetch.ts`): http(s), default ports, no credentials, every resolved address must be public (checked inside the socket `lookup`, so no DNS rebinding), redirects re-checked, 5 s / 512 KB caps.
  - Slide text: `deckSlideTexts(deck)` (`server/utils/slideText.ts`) caches pdf.js extraction per deck in memory.
  - `GET /api/lectures/:id/examples/:eventId`: the requesting student only (others 404), polled by `useExampleRequest` while `pending`. It and `GET …/feedback` escalate requests pending longer than `EXAMPLE_STALE_MS` (lost after a restart). `example.updated` goes to the lecturer topic.
  - **Ask the lecturer**: after an AI example, `POST /api/lectures/:id/examples/:eventId/lecturer` (own `ready` row, live lecture, idempotent) sets `example_lecturer_requested_at` (`FeedbackExample.lecturerRequestedAt`) and pushes `example.updated`. `isEscalatedExampleRequest` includes these rows, so they appear (per slide, distinct students, with the AI example that did not help) in `FeedbackExampleRequests`, count as open and are answered via the questions PATCH like passed-on ones.
- Meter: `aggregate().examples` (`recentRequests`, per student's latest request in the window `ai` / `lecturer` (waiting, unanswered) / `pending`, lecture `total`) is shown under the "Need an example" count in `FeedbackMeter`.
- `GET /api/lectures/:id/examples?slideIndex=` (student): their own examples for a slide of the current deck (any lecture, newest first, each text once, plus running lookups). The student page's "Need an example" first shows these again if none of that slide are on screen (nothing is sent); `FeedbackExampleList` keeps all examples of the slide visible ("Shown to you before" badge) with a deliberate "Request another example" (same cooldown). State: `useExampleRequest` (`shown`, `showPrevious`, `track`).
- UI: `FeedbackExampleCard` (student; AI badge + disclaimer, model text only via interpolation, links through `safeExternalUrl`), `FeedbackExampleRequests` in `FeedbackPanel` (escalated requests with "Mark answered" via the questions PATCH, which accepts escalated need_example rows for `answered` only; AI examples shown to students, grouped). Escalated, unanswered requests count in `aggregate().openQuestions`.
- Icons come from `@iconify-json/lucide`, bundled by `@nuxt/icon` (no runtime requests to the Iconify API).

### Slides
- Upload `POST /api/courses/:id/decks` (owner, multipart `file` + optional `title`): `Content-Length` checked early and the buffer again (`MAX_UPLOAD_MB`), `%PDF-` magic + pdf-lib parse for `pageCount` (`server/utils/decks.ts`). Files go through `server/utils/storage.ts` (`BlobStorage`: `put`/`getStream`/`delete`, local FS at `${UPLOADS_DIR}/decks/{id}.pdf`; swap for S3 later). Named `useBlobStorage()` because Nitro already auto-imports `useStorage`.
- `GET /api/courses/:id/decks`, `DELETE /api/decks/:id` (409 `deck_in_use` while a live lecture uses it), `GET /api/decks/:id/file` (members, `private, max-age=3600`).
- `PATCH /api/lectures/:id { deckId | null }` → `switchLectureDeck` (`server/utils/lectures.ts`): remembers the slide left in the outgoing deck (`lecture_deck_slides`) and resumes a deck shown before in the same lecture on its last slide (else 0), then `deck.changed`. `PUT /api/lectures/:id/slide { index }` → `clampSlide` (`shared/utils/slides.ts`), persist, `slide.changed`. Feedback is stamped with `currentSlide` **and the lecture's deck** (`feedback_events.deck_id`), so slide numbers stay unambiguous after a deck switch; moderation, example lookup and "answer all requests on this slide" use the event's deck. Lecturer UI labels slides of another deck with its title (`provideSlideDecks` in the presenter, `useSlideLabels`).
- **Topic analysis** (`server/utils/deckTopic.ts`): on upload, `extractPdfText` (`server/utils/pdfText.ts`, pdfjs-dist legacy build, worker on the main thread via `globalThis.pdfjsWorker`) reads the slide text, which goes with course/deck title to the model; `summary` + `keywords` are stored on the deck (`topic_*` columns, keywords newline-separated) and returned as `DeckInfo.topic` with a status (`ready` / `no_text` / `failed` / `disabled`). Failures never fail the upload. `POST /api/decks/:id/topic` (owner) re-runs it. UI: `SlidesDeckTopic` in `SlidesDeckList`.
- **Proofreading** (`server/utils/deckProofread.ts`): after upload, `proofreadInBackground` sets `proofread_status = pending` with a run token and checks the slide text in `event.waitUntil` (one `deck_proofread` request, same slide prompt as the topic, 90 s timeout). `normaliseIssues` drops no-ops, duplicates and typos whose excerpt is on no slide, and moves issues to the slide that contains the excerpt. Issues (`deck_issues`: `typo` = spelling/grammar/obvious, `content` = substance, shown less prominently) replace the previous ones only if the run token is still current; issues ignored before (`ignored_at`, `ignored_scope = deck`, matched by excerpt + suggestion) stay ignored, and excerpts that are ignored terms of the course (`course_ignored_terms`, case-insensitive) are ignored with `ignored_scope = course`. Status `unchecked` marks decks from before proofreading (they get a "Check slides" button). Open counts are denormalised on the deck (`proofread_typos/content`) for `DeckInfo.proofread`. Then `deck.updated` goes to `course:{id}:decks` (owner only). Stale `pending` rows become `failed` on startup.
  - The PDF is never modified: `GET /api/decks/:id/issues`, `PATCH /api/decks/:id/issues/:issueId { ignored, scope: 'deck' | 'course' }` (course: adds the excerpt as an ignored term; restoring a course-ignored issue removes the term everywhere), `POST /api/decks/:id/proofread` (check; a no-op while `proofread_revision` = `revision` and the status is pending/ready/no_text, i.e. `DeckProofread.current`: the same file finds nothing new, so the UI only offers "Check again" for changed slides), `PUT /api/decks/:id/file` (multipart, upload a corrected version: same deck, `revision + 1`, re-checked).
  - **Used decks**: `markDeckUsed` (`server/utils/lectures.ts`) sets `decks.used_at` when a lecture starts with a deck or switches to it (sticky, `DeckInfo.used`). A used deck can never be replaced (409 `deck_used`), because questions and feedback refer to its slides; the UI hides "Upload corrected version" and suggests a new deck.
  - **Ignored terms**: `GET/POST /api/courses/:id/ignored-terms`, `DELETE …?term=` (`server/utils/ignoredTerms.ts`); changes push `ignoredTerms.changed` and `deck.updated` for affected decks. UI: `SlidesIgnoredTerms` on the course page.
  - **Topic after a new version**: the topic is kept (`topic_revision` < `revision` → `DeckTopic.outdated`); `SlidesDeckTopic` offers "Re-analyse topic" (`POST /api/decks/:id/topic` stores the current revision).
  - UI: `SlidesDeckProofread` (course page via `SlidesDeckList proofread`, live via `useLiveDecks`), `SlidesDeckIssueItem`, `SlidesIssuePreview` (slide with the excerpt highlighted: `PdfSlide highlight`, positions from `excerptRanges` in `shared/utils/pdfTextLayout.ts`, which also builds the server's page text), `SlidesDeckReplace`.
  - File URLs carry `?v=revision` (`deckFileUrl(deck)`), so caches and `loadPdf` pick up a replaced file.
- Client: `usePdfDocument(url)` / `loadPdf` (pdfjs-dist loaded client-only, worker via `?url` import, cached per URL), `SlidesPdfSlide` (`PdfSlide.client.vue`: canvas at devicePixelRatio, ResizeObserver, cancels stale renders, "End of presentation" placeholder, exposes `data-page` = requested and `data-rendered` = drawn page). The same component renders presenter current/next and the beamer.
- `useSlideControl(lectureId, { initial, pageCount })`: optimistic index, one `PUT` in flight with coalescing, pushes applied when idle. `useSlideKeyboard` (→ ↓ Space PageDown / ← ↑ PageUp / Home / End) is used by `SlidesSlideControls` (presenter) and the screen view, so a clicker works in either window. `useFullscreen` needs a user gesture (overlay click or `F`).

## Gotchas
- MariaDB 11.8 (`innodb_snapshot_isolation`) fails a transaction with `ER_CHECKREAD` when it locks a row changed after its read snapshot (e.g. an FK check on a deck updated by the background proofreading). Use `retryTransaction` (`server/utils/db.ts`) for transactions that read before writing.
- pdf.js continues display renders via `requestAnimationFrame`; hidden windows/tabs only finish rendering when visible again.
- In `PdfSlide.client.vue` the container ref is watched (not read in `onMounted`): on a direct page load the element attaches after the component's mount hook.
- The greeting form sets `data-hydrated="true"` after mount; browser tests wait for it, because typing before hydration is reset.
- `compose.dev.yml` uses its own project name (`retune-dev`) so it never replaces the `compose.yml` database. If a local MySQL/MariaDB already listens on 3306, start it with `DEV_DB_PORT=3307` and use `127.0.0.1:3307` in `DATABASE_URL`.
- Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:3000`): `nuxt dev` only accepts `*.trycloudflare.com` because of `vite.server.allowedHosts` in `nuxt.config.ts`. The join link uses `X-Forwarded-Host/Proto`, so it shows the public `https://` URL behind the tunnel.
