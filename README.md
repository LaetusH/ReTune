# ReTune

Live feedback for lectures. Students tell the lecturer "too fast", "too slow" or "need an example", or they ask a question. The lecturer sees all of it live, next to their slides.

## Features

**For students** (on their phone, no account, just a name and an optional PIN)
- Join a course by scanning the QR code on the projector or by typing the join code.
- Send "too fast", "too slow" or "need an example" with one tap, or ask a question. A question or example request can refer to an earlier slide.
- "Need an example" first tries to answer with an AI example. The example is based on a source: the current slide, the other slides of the course (and links on them), or Wikipedia. The AI checks each example against the source it cites. If no example passes, or the student asks for the lecturer, the request goes to the lecturer.

**For lecturers**
- Upload PDF slides and present them. The presenter view shows the current and next slide plus a live feedback panel. The presentation window opens on the second screen (Chromium), and a clicker or the keyboard works in both windows.
- A feedback meter shows the pace balance and the active students, and a list shows the open questions and the example requests, grouped per slide.
- The AI sorts questions into on-topic, administrative, low value and spam, and hides low value and spam by default. It shows similar questions as one summarised question ("Asked by 4 students"), with the original questions one click away.
- Each uploaded deck is checked for typos and content issues before the lecture. A deck that has not been presented yet can be replaced by a corrected version, and terms can be ignored for the whole course.
- Several decks per lecture: slide numbers stay tied to their deck, and switching back resumes on the slide where you left that deck.

All AI features are optional. Without an API key, every question is shown and every example request goes straight to the lecturer.

## Quick start (Docker)

```bash
cp .env.example .env   # set NUXT_APP_SECRET to a random string of at least 32 characters
docker compose up --build
```

Open http://localhost:3000. Enter a name, choose "Lecturer", create a course and upload a PDF. Then start a lecture and let students join through the QR code or the join code.

## Configuration

All settings go in `.env` (see [.env.example](.env.example)). Every name also works with a `NUXT_` prefix.

| Variable | Purpose |
|---|---|
| `NUXT_APP_SECRET` | Seals the session cookie (at least 32 random characters, e.g. `openssl rand -base64 32`) |
| `NUXT_SESSION_COOKIE_SECURE` | `true` when the app is served over HTTPS |
| `DATABASE_URL` | MariaDB connection string |
| `UPLOADS_DIR` / `MAX_UPLOAD_MB` | Where slide PDFs are stored / the largest accepted upload (default 50 MB) |
| `OPENROUTER_API_KEY` | Turns the AI features on ([OpenRouter](https://openrouter.ai/keys)). Leave it empty to turn them off |
| `OPENROUTER_MODEL` | Model for all AI features (default `anthropic/claude-haiku-5.5`) |
| `WIKIPEDIA_API_URL` | Wikipedia fallback for "Need an example" (public API, no key; only a short, generic topic query is sent). `off` turns it off |
| `MARIADB_*` | Database credentials for `compose.yml` |

The app runs as a single instance: realtime updates are sent in-process over WebSockets.

## Development

Requires Node.js 24 and Docker (for MariaDB and the test database).

```bash
npm install
docker compose -f compose.dev.yml up -d     # MariaDB on localhost:3306 (DEV_DB_PORT=3307 if 3306 is taken)
cp .env.example .env                        # set DATABASE_URL=mysql://retune:retune@localhost:3306/retune
npm run dev
```

### Testing with phones and other devices

Put your dev settings in `.env.dev` (e.g. `DATABASE_URL=mysql://retune:retune@127.0.0.1:3307/retune` and `DEV_DB_PORT=3307`). Then run `npm run db:dev` and `npm run dev:local`, and open `http://<your-LAN-IP>:3000` on every device.

Through a Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:3000`), use `npm run start:local` instead of `dev:local`: the dev server sends too many requests for the tunnel. The join link and QR code then show the public `https://` URL.

### Checks

| Command | What it runs |
|---|---|
| `npm test` | Unit, component and API/WebSocket e2e tests (starts a MariaDB testcontainer; OpenRouter and Wikipedia are mocked) |
| `npm run test:e2e:browser` | Playwright browser flows |
| `npm run lint` / `npm run typecheck` | ESLint / strict type check |

## Stack

Nuxt 4 (TypeScript), Nuxt UI, MariaDB with Drizzle ORM, Nitro WebSockets, pdf.js, Vitest and Playwright.

See [AGENTS.md](AGENTS.md) for the architecture, the API and the conventions.
