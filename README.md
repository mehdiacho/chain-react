# Chain React

Turn-based multiplayer Chain Reaction built with **React + HTML5 Canvas + Web Audio** on the frontend and **Cloudflare Workers + Durable Objects (SQLite + WebSocket Hibernation)** on the backend.

## Local Development

```bash
npm install
npm run dev
```

- Frontend (Vite): http://localhost:5173
- Worker + Durable Objects (Wrangler): http://localhost:8787 (proxied via `/api`)

## Scripts

- `npm run dev` — Run Vite and Wrangler dev servers together
- `npm test` — Run deterministic game engine unit tests (Vitest)
- `npm run typecheck` — TypeScript check across shared, worker, and client
- `npm run build` — Build the client bundle into `dist/client`
- `npm run deploy` — Build client and deploy Worker + Durable Objects to Cloudflare (if you have multiple Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` in your environment first)
