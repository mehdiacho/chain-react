<div align="center">

# Chain React

**Turn-based multiplayer Chain Reaction strategy game with a Braun / Teenage Engineering industrial enamel aesthetic, local Hot Seat + AI bots, and real-time online rooms on Cloudflare Durable Objects.**

<p>
  <a href="https://games.mehdiacho.dev/chain-react/"><strong>Play Live</strong></a>
  ·
  <a href="https://games.mehdiacho.dev/">Games Hub</a>
  ·
  <a href="https://github.com/mehdiacho/chain-react/issues">Report Bug</a>
  ·
  <a href="https://github.com/mehdiacho/chain-react/issues">Request Feature</a>
</p>

[![Live](https://img.shields.io/badge/Live-games.mehdiacho.dev%2Fchain--react-E63E11?style=flat-square&logo=cloudflare&logoColor=white)](https://games.mehdiacho.dev/chain-react/)
[![Platform](https://img.shields.io/badge/Platform-Web%20%7C%20Mobile-334155?style=flat-square)](https://games.mehdiacho.dev/chain-react/)
[![Players](https://img.shields.io/badge/Players-2%E2%80%934P%20Hot%20Seat%20%7C%20Online%20%2B%20Bots-1557D6?style=flat-square)](https://games.mehdiacho.dev/chain-react/)

</div>

---

## Previews

| Games Hub Key Art | Live Match Board (`CR-01` Hot Seat) |
| :---: | :---: |
| ![Chain React Key Art](public/art/hub-chain-react.jpg) | ![Chain React Live Gameplay](docs/assets/gameplay.png) |

<details>
  <summary><strong>Table of Contents</strong></summary>

- [Previews](#previews)
- [Features](#features)
- [Grid Presets](#grid-presets)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Repo Layout](#repo-layout)
- [Quick Start](#quick-start)
- [Related Repositories](#related-repositories)
- [Contributing](#contributing)
- [License](#license)

</details>

---

## Features

- **Online Rooms & Hot Seat (2–4 Players):** Create shareable 4-character room codes (`?room=CODE`) for real-time multiplayer over WebSockets, or play locally in **Hot Seat** mode on one device.
- **Built-In AI Bots:** Fill any open seat with a deterministic AI opponent (`chooseBotMove`) for solo practice or mixed human + bot matches.
- **Deterministic Cascade Engine (`src/shared/engine.ts`):** Shared pure-TypeScript critical-mass explosion & chain-reaction resolver used identically by the browser client and the authoritative Durable Object room.
- **Industrial Enamel Canvas & Web Audio:** Custom HTML5 2D Canvas renderer (`BoardCanvas.tsx`) with four high-contrast pigment channels (`Vermilion`, `Cobalt`, `Pine`, `Ochre`) and synthesized Web Audio sound effects + independent SFX/Music mixer.
- **Games Hub Gateway (`games.mehdiacho.dev`):** Serves the unified Games Hub landing page at `/` and routes `/redline/*` (including WebSockets) to the standalone `redline` Worker via a Cloudflare Service Binding.

---

## Grid Presets

| Preset | Dimensions | Recommended |
| :--- | :---: | :--- |
| **Classic** | `9 × 6` | 2P Classic |
| **Medium** | `10 × 7` | 2–3P Standard |
| **Large** | `12 × 8` | 3–4P Arena |

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser Client (React 19 + Canvas)"]
        UI["App.tsx & Lobby.tsx<br/>Hot Seat · Online Rooms · Audio Mixer"]
        Canvas["BoardCanvas.tsx<br/>Orb Rendering & Cascade Animation"]
        Audio["audio.ts<br/>Web Audio Synth"]
        UI <--> Canvas
        Canvas --> Audio
    end

    subgraph Shared["Shared Engine (src/shared)"]
        Engine["engine.ts<br/>Critical-Mass Rules & Bot AI"]
        Types["types.ts<br/>Board, Palette & WS Protocol"]
    end

    subgraph Edge["Cloudflare Workers (games.mehdiacho.dev)"]
        Worker["Worker Router<br/>/ (Hub) · /chain-react/* · /api/rooms/*"]
        DO["GameRoom Durable Object<br/>SQLite Storage + WS Hibernation"]
        Redline["Service Binding: REDLINE<br/>/redline/*"]
        Worker <--> DO
        Worker -->|Forward| Redline
    end

    Client --> Shared
    DO --> Shared
    UI <-->|HTTP / WebSocket| Worker
```

---

## Tech Stack

<p align="center">
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite_6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Durable_Objects-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare Durable Objects" />
  <img src="https://img.shields.io/badge/HTML5_Canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5 Canvas" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
</p>

- **Frontend:** React 19, TypeScript 5.8, Vite 6, HTML5 2D Canvas, Web Audio API
- **Backend & Hosting:** Cloudflare Workers + SQLite-backed Durable Objects with WebSocket Hibernation (Wrangler 4)
- **Testing:** Vitest 3 (`src/shared/engine.test.ts` and `src/worker/journey.test.ts`)

---

## Repo Layout

```text
chain-react/
├── public/art/                  # Games Hub key-art banners
├── docs/assets/                 # Live gameplay screenshots
├── src/
│   ├── client/
│   │   ├── components/
│   │   │   ├── BoardCanvas.tsx  # 2D Canvas grid, orb stacks & cascade animations
│   │   │   └── Lobby.tsx        # Home screen, Hot Seat setup & online room lobby
│   │   ├── App.tsx              # Mode state, WebSocket client & audio mixer
│   │   └── audio.ts             # Procedural Web Audio synthesizer
│   ├── shared/
│   │   ├── engine.ts            # Deterministic chain-reaction rules & bot AI
│   │   ├── engine.test.ts       # Engine unit tests
│   │   └── types.ts             # Grid presets, enamel color palette & WS messages
│   └── worker/
│       ├── hub.ts               # Games Hub landing page (games.mehdiacho.dev/)
│       ├── index.ts             # Worker router, /redline/* service binding & API
│       ├── room.ts              # GameRoom Durable Object (SQLite + WS Hibernation)
│       └── journey.test.ts      # End-to-end room lifecycle tests
├── vite.config.ts
└── wrangler.jsonc
```

---

## Quick Start

### Prerequisites

- **Node.js** (LTS recommended) and **npm**
- **Cloudflare account** (only required for `npm run deploy`)

### Install & Run Locally

```bash
npm install
npm run dev
```

- **Frontend (Vite):** http://localhost:5173
- **Worker + Durable Objects (Wrangler):** http://localhost:8787 (proxied via `/api`)

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run Vite and Wrangler dev servers together |
| `npm test` | Run deterministic game engine & room tests (Vitest) |
| `npm run typecheck` | TypeScript check across shared, worker, and client |
| `npm run build` | Build production client bundle into `dist/client` |
| `npm run deploy` | Build client and deploy Worker + Durable Objects to Cloudflare |

*If you have multiple Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` in your environment before running `npm run deploy`.*

---

## Related Repositories

<div align="center">

[![mehdiacho/redline](https://github-stats-extended.vercel.app/api/pin/?username=mehdiacho&repo=redline&bg_color=161B22&text_color=c9d1d9&title_color=58a6ff&icon_color=58a6ff&border_radius=8&hide_border=true&description_lines_count=2)](https://github.com/mehdiacho/redline)

</div>

---

## Artwork

The Games Hub key-art banners (`public/art/hub-chain-react.jpg`, `hub-redline.jpg`, `hub-adventure.jpg`) are **AI-generated**. This is a solo hobby project built for fun with no art budget, so AI art is used as a free placeholder for now.

If you're an artist who would like to contribute original artwork or collaborate on replacing the AI-generated art in this project, feel free to reach out at [mehdiacho@gmail.com](mailto:mehdiacho@gmail.com) — I'm very open to replacing it with real human-made art.

## Contributing

Issues and pull requests are welcome. For major gameplay or protocol changes, please open an issue first to discuss what you would like to change.

## License

All Rights Reserved.
