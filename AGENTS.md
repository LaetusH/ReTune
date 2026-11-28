# AGENTS.md

Guide for agents and contributors working on ReTune. `PLAN.md` holds the original foundation plan.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 (needs MariaDB, see below) |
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
