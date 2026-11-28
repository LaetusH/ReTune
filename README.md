# ReTune

Live feedback for lectures. Students tell the lecturer "too fast", "too slow", "need an example" or ask a question; the lecturer sees it live next to their slides.

## Quick start (Docker)

```bash
cp .env.example .env   # set NUXT_APP_SECRET to a random string of at least 32 characters
docker compose up --build
```

Open http://localhost:3000.

## Development

Requires Node.js 24 and Docker (for MariaDB and the test database).

```bash
npm install
docker compose -f compose.dev.yml up -d     # MariaDB on localhost:3306 (DEV_DB_PORT=3307 if 3306 is taken)
cp .env.example .env                        # set DATABASE_URL=mysql://retune:retune@localhost:3306/retune
npm run dev
```

For testing with phones/other devices, put your dev settings into `.env.dev` (e.g. `DATABASE_URL=mysql://retune:retune@127.0.0.1:3307/retune` and `DEV_DB_PORT=3307`), then run `npm run db:dev` and `npm run dev:local`. Open `http://<your-LAN-IP>:3000` on all devices. Through a Cloudflare tunnel use `npm run start:local` instead of `dev:local` (the dev server makes too many requests for the tunnel).

AI features (slide topic analysis, filtering spam and meme questions, examples for "Need an example") use [OpenRouter](https://openrouter.ai): set `OPENROUTER_API_KEY` in `.env` (optional `OPENROUTER_MODEL`, default `anthropic/claude-haiku-5.5`). Without a key the app works, just without AI (all questions are shown, example requests go straight to the lecturer).

"Need an example" looks for a source-grounded example in the current slide, the other course slides (and links on them), then Wikipedia via its public API (no key; only a short generic topic query is sent). `WIKIPEDIA_API_URL=off` disables the Wikipedia step.

Tests: `npm test` (unit, component and API/WebSocket e2e; starts a MariaDB testcontainer) and `npm run test:e2e:browser` (Playwright).

See [AGENTS.md](AGENTS.md) for architecture and conventions.
