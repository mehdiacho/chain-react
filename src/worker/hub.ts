export function renderGamesHubHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <meta name="theme-color" content="#0B0C0F" />
    <title>games.mehdiacho.dev</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,700;1,800&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=IBM+Plex+Mono:wght@500;600;700&family=Inter:wght@400;500;600&family=Space+Grotesk:wght@600;700&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        --bg: #0b0c0f;
        --bg-elev: #14161b;
        --text: #f3f4f6;
        --muted: #8b909c;
        --hairline: rgba(255, 255, 255, 0.1);
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        min-height: 100%;
        background: var(--bg);
        color: var(--text);
        font-family: "Inter", system-ui, -apple-system, sans-serif;
        -webkit-font-smoothing: antialiased;
      }

      .shell {
        max-width: 980px;
        margin: 0 auto;
        padding: 28px 18px 64px;
      }

      /* Neutral editorial gallery header */
      .site-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 16px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--hairline);
      }

      .site-wordmark {
        font-family: "Fraunces", Georgia, serif;
        font-size: 1.35rem;
        font-weight: 700;
        letter-spacing: -0.02em;
      }

      .site-wordmark span {
        color: var(--muted);
        font-weight: 600;
      }

      .site-meta {
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        color: var(--muted);
        letter-spacing: 0.04em;
      }

      .intro {
        padding: 36px 0 28px;
        max-width: 600px;
      }

      .intro h1 {
        margin: 0;
        font-family: "Fraunces", Georgia, serif;
        font-size: clamp(2rem, 6vw, 3.1rem);
        font-weight: 600;
        line-height: 1.08;
        letter-spacing: -0.025em;
      }

      .intro p {
        margin: 14px 0 0;
        color: var(--muted);
        font-size: 1rem;
        line-height: 1.6;
      }

      .shelf-label {
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        letter-spacing: 0.1em;
        color: var(--muted);
        text-transform: uppercase;
        margin: 12px 0 16px;
      }

      .gallery {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
        gap: 20px;
      }

      /* --------------------------------------------------------
         CARD 1: CHAIN REACT — Braun / Teenage Engineering World
         -------------------------------------------------------- */
      .card-chain-react {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 18px;
        padding: 20px;
        border-radius: 14px;
        background: #eae7df;
        background-image: radial-gradient(rgba(25, 25, 24, 0.06) 1px, transparent 0);
        background-size: 14px 14px;
        color: #191918;
        border: 2px solid #191918;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
        text-decoration: none;
        font-family: "Space Grotesk", system-ui, sans-serif;
        transition: transform 0.18s ease, box-shadow 0.18s ease;
      }

      .card-chain-react:hover {
        transform: translateY(-4px);
        box-shadow: 0 18px 38px rgba(0, 0, 0, 0.55);
      }

      .cr-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.08em;
      }

      .cr-serial {
        background: #191918;
        color: #f5f2eb;
        padding: 2px 7px;
        border-radius: 3px;
      }

      .cr-live {
        color: #0e8558;
      }

      /* Miniature ceramic pegboard preview inside the Chain React card */
      .cr-preview {
        background: #f5f2eb;
        border: 1.5px solid #191918;
        border-radius: 8px;
        padding: 12px;
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 8px;
      }

      .cr-socket {
        aspect-ratio: 1;
        border-radius: 50%;
        background: #e3dfd4;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 1px 1px 2px rgba(25, 25, 24, 0.12);
      }

      .cr-marble {
        width: 62%;
        height: 62%;
        border-radius: 50%;
        border: 1px solid rgba(25, 25, 24, 0.3);
        box-shadow: 1px 2px 3px rgba(25, 25, 24, 0.25),
          inset -2px -2px 3px rgba(0, 0, 0, 0.22),
          inset 2px 2px 3px rgba(255, 255, 255, 0.5);
      }

      .cr-title {
        margin: 0;
        font-size: 1.55rem;
        letter-spacing: -0.02em;
        line-height: 1.05;
      }

      .cr-desc {
        margin: 6px 0 0;
        font-size: 0.88rem;
        line-height: 1.45;
        color: #5b584f;
      }

      .cr-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 12px;
        border-top: 1px solid #cbc6b9;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .cr-cta {
        background: #e63e11;
        color: #fff;
        padding: 5px 10px;
        border-radius: 5px;
        border: 1.5px solid #191918;
        box-shadow: 0 2px 0 #191918;
      }

      /* --------------------------------------------------------
         CARD 2: REDLINE — Motorsport Drift Poster World (LIVE)
         -------------------------------------------------------- */
      .card-redline {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 18px;
        padding: 20px;
        border-radius: 14px;
        background: #14171c;
        color: #f3f4f6;
        border: 2px solid #ef233c;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
        text-decoration: none;
        font-family: "Inter", system-ui, sans-serif;
        transition: transform 0.18s ease, box-shadow 0.18s ease;
      }

      .card-redline:hover {
        transform: translateY(-4px);
        box-shadow: 0 18px 38px rgba(239, 35, 60, 0.22);
      }

      .rl-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.08em;
      }

      .rl-tag {
        color: #ef233c;
      }

      .rl-live {
        color: #4ade80;
      }

      .rl-preview {
        height: 92px;
        border-radius: 10px;
        background: linear-gradient(120deg, #dfd7bc 0%, #dfd7bc 33%, #111620 33%, #111620 66%, #1b2024 66%, #1b2024 100%);
        border: 1px solid rgba(255, 255, 255, 0.14);
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        padding: 10px 12px;
        position: relative;
        overflow: hidden;
      }

      .rl-worlds {
        display: flex;
        width: 100%;
        justify-content: space-between;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.6rem;
        font-weight: 700;
        letter-spacing: 0.06em;
      }

      .rl-title {
        margin: 0;
        font-family: "Barlow Condensed", sans-serif;
        font-style: italic;
        font-weight: 800;
        font-size: 2rem;
        line-height: 0.95;
        letter-spacing: 0.04em;
      }

      .rl-cta {
        background: #ef233c;
        color: #fff;
        padding: 5px 10px;
        border-radius: 5px;
        font-family: "Barlow Condensed", sans-serif;
        font-style: italic;
        font-weight: 800;
        font-size: 0.95rem;
        letter-spacing: 0.06em;
      }

      .card-title-alt {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        letter-spacing: -0.01em;
      }

      .card-desc-alt {
        margin: 6px 0 0;
        font-size: 0.86rem;
        line-height: 1.5;
        color: var(--muted);
      }

      .card-foot-alt {
        display: flex;
        justify-content: space-between;
        padding-top: 12px;
        border-top: 1px solid var(--hairline);
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        color: var(--muted);
      }

      /* --------------------------------------------------------
         CARD 3: 2D CO-OP — Phosphor Tactical Radar Preview (Queued)
         -------------------------------------------------------- */
      .card-coop {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 18px;
        padding: 20px;
        border-radius: 14px;
        background: #0d1714;
        border: 1px dashed rgba(52, 211, 153, 0.3);
        color: #e6f4ee;
      }

      .coop-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        color: #34d399;
        letter-spacing: 0.08em;
      }

      .coop-radar {
        height: 92px;
        border-radius: 10px;
        background:
          linear-gradient(rgba(52, 211, 153, 0.08) 1px, transparent 1px),
          linear-gradient(90deg, rgba(52, 211, 153, 0.08) 1px, transparent 1px),
          #08110e;
        background-size: 18px 18px;
        border: 1px solid rgba(52, 211, 153, 0.22);
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.75rem;
        color: rgba(52, 211, 153, 0.8);
        letter-spacing: 0.1em;
      }

      .site-foot {
        margin-top: 44px;
        padding-top: 16px;
        border-top: 1px solid var(--hairline);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 10px;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        color: var(--muted);
      }

      .site-foot a {
        color: var(--text);
        text-decoration: none;
        border-bottom: 1px solid var(--hairline);
      }
    </style>
  </head>
  <body>
    <div class="shell">
      <header class="site-head">
        <div class="site-wordmark">games<span>.mehdiacho.dev</span></div>
        <div class="site-meta">MULTIPLAYER SANDBOX</div>
      </header>

      <section class="intro">
        <h1>Small multiplayer games, each with its own world.</h1>
        <p>
          A progressive series of browser games — starting with turn-based
          tactics, moving into party games, 2D co-op, and 3D experiments. Pick
          a cartridge below and play straight in the browser.
        </p>
      </section>

      <div class="shelf-label">Level 1 · Browser Trilogy</div>

      <section class="gallery">
        <!-- Chain React in its own Braun / Teenage Engineering design language -->
        <a class="card-chain-react" href="/chain-react/">
          <div>
            <div class="cr-top">
              <span class="cr-serial">UNIT CR-01</span>
              <span class="cr-live">● PLAYABLE</span>
            </div>

            <div class="cr-preview" style="margin: 14px 0" aria-hidden="true">
              <div class="cr-socket"><div class="cr-marble" style="background:#E63E11"></div></div>
              <div class="cr-socket"></div>
              <div class="cr-socket"><div class="cr-marble" style="background:#1557D6"></div></div>
              <div class="cr-socket"></div>
              <div class="cr-socket"><div class="cr-marble" style="background:#0E8558"></div></div>
              <div class="cr-socket"></div>
              <div class="cr-socket"><div class="cr-marble" style="background:#E63E11"></div></div>
              <div class="cr-socket"><div class="cr-marble" style="background:#E63E11"></div></div>
              <div class="cr-socket"><div class="cr-marble" style="background:#D69000"></div></div>
              <div class="cr-socket"></div>
            </div>

            <h2 class="cr-title">CHAIN REACT</h2>
            <p class="cr-desc">
              Tactile critical-mass grid strategy. Overload sockets to flip
              opponent marbles and set off chain explosions.
            </p>
          </div>
          <div class="cr-foot">
            <span>2–4P · ONLINE &amp; HOT SEAT</span>
            <span class="cr-cta">PLAY →</span>
          </div>
        </a>

        <!-- REDLINE in its own motorsport design language -->
        <a class="card-redline" href="/redline/">
          <div>
            <div class="rl-top">
              <span class="rl-tag">TIER 01 · RACING</span>
              <span class="rl-live">● PLAYABLE</span>
            </div>
            <div class="rl-preview" style="margin: 14px 0" aria-hidden="true">
              <div class="rl-worlds">
                <span style="color:#231F1B">RALLY</span>
                <span style="color:#F59E0B">MIDNIGHT</span>
                <span style="color:#EF233C">PIT-WALL</span>
              </div>
            </div>
            <h2 class="rl-title">REDLINE</h2>
            <p class="card-desc-alt">
              Top-down 2D arcade drift racer across 3 visual worlds. Drift to
              charge nitro, race your PB ghost, 1–3P local keyboard/Xbox pads,
              or 2–8P online rooms.
            </p>
          </div>
          <div class="card-foot-alt" style="align-items:center">
            <span>SOLO · 1–3P LOCAL · 8P ONLINE</span>
            <span class="rl-cta">RACE →</span>
          </div>
        </a>

        <!-- Upcoming Short Adventure Game -->
        <div class="card-coop">
          <div>
            <div class="coop-top">
              <span>TIER 01 · ADVENTURE</span>
              <span>UP NEXT</span>
            </div>
            <div class="coop-radar" style="margin: 14px 0">
              2D CO-OP PUZZLE ADVENTURE
            </div>
            <h2 class="card-title-alt">Short Adventure</h2>
            <p class="card-desc-alt">
              Compact top-down tile &amp; puzzle adventure — explore rooms,
              flip switches, unlock keys, and solve puzzles solo or co-op.
            </p>
          </div>
          <div class="card-foot-alt">
            <span>1–2P · BROWSER</span>
            <span>IN QUEUE</span>
          </div>
        </div>
      </section>

      <footer class="site-foot">
        <span>Built on Cloudflare Workers + Durable Objects</span>
        <a href="https://github.com/mehdiacho/chain-react" target="_blank" rel="noreferrer">
          github.com/mehdiacho/chain-react
        </a>
      </footer>
    </div>
  </body>
</html>`;
}
