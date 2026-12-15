export function renderGamesHubHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <meta name="theme-color" content="#EAE7DF" />
    <title>GAMES · mehdiacho.dev</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        --chassis: #eae7df;
        --panel: #f5f2eb;
        --recess: #dedad0;
        --ink: #191918;
        --muted: #646158;
        --line: #cbc6b9;
        --signal: #e63e11;
        --cobalt: #1557d6;
        --pine: #0e8558;
        --ochre: #d69000;
        --font-display: "Space Grotesk", system-ui, -apple-system, sans-serif;
        --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        min-height: 100%;
        background: var(--chassis);
        background-image: radial-gradient(
          rgba(25, 25, 24, 0.045) 1px,
          transparent 0
        );
        background-size: 16px 16px;
        color: var(--ink);
        font-family: var(--font-display);
      }

      .page {
        max-width: 860px;
        margin: 0 auto;
        padding: 20px 16px 48px;
      }

      .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        background: var(--panel);
        border: 1.5px solid var(--ink);
        border-radius: 10px;
        box-shadow: 0 3px 0 rgba(25, 25, 24, 0.14);
        margin-bottom: 24px;
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .badge-dark {
        font-family: var(--font-mono);
        font-size: 0.72rem;
        font-weight: 700;
        padding: 3px 7px;
        background: var(--ink);
        color: var(--panel);
        border-radius: 3px;
        letter-spacing: 0.08em;
      }

      .brand-title {
        font-weight: 700;
        font-size: 0.95rem;
        letter-spacing: 0.06em;
      }

      .status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-family: var(--font-mono);
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: var(--muted);
      }

      .led {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--pine);
      }

      .hero {
        padding: 8px 2px 24px;
      }

      .hero-kicker {
        font-family: var(--font-mono);
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: var(--signal);
        margin-bottom: 8px;
      }

      .hero h1 {
        margin: 0;
        font-size: clamp(2.1rem, 7vw, 3.2rem);
        line-height: 1;
        letter-spacing: -0.025em;
      }

      .hero p {
        margin: 12px 0 0;
        max-width: 560px;
        font-size: 0.98rem;
        line-height: 1.5;
        color: var(--muted);
      }

      .section-label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-family: var(--font-mono);
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: var(--muted);
        margin: 8px 0 12px;
        padding-bottom: 6px;
        border-bottom: 1px solid var(--line);
      }

      .deck-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 14px;
      }

      .unit-card {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 16px;
        padding: 18px;
        background: var(--panel);
        border: 1.5px solid var(--ink);
        border-radius: 10px;
        box-shadow: 0 4px 0 var(--ink);
        text-decoration: none;
        color: inherit;
        transition: transform 0.08s ease, box-shadow 0.08s ease;
      }

      a.unit-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 0 var(--ink);
      }

      a.unit-card:active {
        transform: translateY(2px);
        box-shadow: 0 2px 0 var(--ink);
      }

      .unit-card.bay {
        background: var(--recess);
        border-style: dashed;
        border-color: var(--line);
        box-shadow: none;
        opacity: 0.85;
      }

      .unit-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-family: var(--font-mono);
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.08em;
      }

      .unit-id {
        color: var(--signal);
      }

      .unit-pill {
        padding: 2px 7px;
        border-radius: 3px;
        background: var(--pine);
        color: #fff;
        font-size: 0.64rem;
      }

      .unit-pill.queue {
        background: transparent;
        border: 1px solid var(--line);
        color: var(--muted);
      }

      .unit-title {
        margin: 10px 0 6px;
        font-size: 1.45rem;
        line-height: 1.1;
        letter-spacing: -0.01em;
      }

      .unit-desc {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.45;
        color: var(--muted);
      }

      .pips {
        display: flex;
        gap: 7px;
        margin-top: 12px;
      }

      .pip {
        width: 13px;
        height: 13px;
        border-radius: 50%;
        border: 1px solid rgba(25, 25, 24, 0.3);
        box-shadow: inset -2px -2px 3px rgba(0, 0, 0, 0.25),
          inset 2px 2px 3px rgba(255, 255, 255, 0.45);
      }

      .unit-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 12px;
        border-top: 1px solid var(--line);
        font-family: var(--font-mono);
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.06em;
      }

      .play-cta {
        color: var(--signal);
      }

      .footer {
        margin-top: 32px;
        padding-top: 14px;
        border-top: 1px solid var(--line);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        font-family: var(--font-mono);
        font-size: 0.72rem;
        color: var(--muted);
      }

      .footer a {
        color: var(--ink);
        text-decoration: none;
        border-bottom: 1px solid var(--line);
      }
    </style>
  </head>
  <body>
    <div class="page">
      <header class="topbar">
        <div class="brand">
          <span class="badge-dark">ARCADE</span>
          <span class="brand-title">GAMES.MEHDIACHO.DEV</span>
        </div>
        <div class="status">
          <span class="led"></span>
          <span>01 LIVE</span>
        </div>
      </header>

      <section class="hero">
        <div class="hero-kicker">MULTIPLAYER LAB · PROGRESSIVE SERIES</div>
        <h1>BROWSER GAMES DECK</h1>
        <p>
          Small, playable multiplayer games built progressively from turn-based
          tactics to real-time 2D co-op and 3D browser experiments. Zero
          install — open a link and play.
        </p>
      </section>

      <div class="section-label">
        <span>LEVEL 01 · 2D &amp; TURN-BASED TRILOGY</span>
        <span>BROWSER / WORKERS</span>
      </div>

      <section class="deck-grid">
        <a class="unit-card" href="/chain-react/">
          <div>
            <div class="unit-top">
              <span class="unit-id">UNIT CR-01</span>
              <span class="unit-pill">LIVE</span>
            </div>
            <h2 class="unit-title">CHAIN REACT</h2>
            <p class="unit-desc">
              Turn-based critical-mass grid strategy. Overload sockets to
              convert opponent marbles and trigger board-sweeping cascades.
            </p>
            <div class="pips" aria-hidden="true">
              <span class="pip" style="background: var(--signal)"></span>
              <span class="pip" style="background: var(--cobalt)"></span>
              <span class="pip" style="background: var(--pine)"></span>
              <span class="pip" style="background: var(--ochre)"></span>
            </div>
          </div>
          <div class="unit-foot">
            <span>2–4P · ONLINE + HOT SEAT</span>
            <span class="play-cta">LAUNCH →</span>
          </div>
        </a>

        <div class="unit-card bay">
          <div>
            <div class="unit-top">
              <span class="unit-id" style="color: var(--muted)">UNIT 02</span>
              <span class="unit-pill queue">IN QUEUE</span>
            </div>
            <h2 class="unit-title">PARTY MODULE</h2>
            <p class="unit-desc">
              4–8 player timed phases, simultaneous secret inputs, and shared
              reveal rounds.
            </p>
          </div>
          <div class="unit-foot">
            <span>LEVEL 01 · GAME 2</span>
            <span>BAY EMPTY</span>
          </div>
        </div>

        <div class="unit-card bay">
          <div>
            <div class="unit-top">
              <span class="unit-id" style="color: var(--muted)">UNIT 03</span>
              <span class="unit-pill queue">IN QUEUE</span>
            </div>
            <h2 class="unit-title">2D CO-OP ARENA</h2>
            <p class="unit-desc">
              Slow-paced real-time co-op with a 20 Hz authoritative server tick
              loop and client interpolation.
            </p>
          </div>
          <div class="unit-foot">
            <span>LEVEL 01 · GAME 3</span>
            <span>BAY EMPTY</span>
          </div>
        </div>
      </section>

      <footer class="footer">
        <span>CLOUDFLARE WORKERS + DURABLE OBJECTS</span>
        <a href="https://github.com/mehdiacho/chain-react" target="_blank" rel="noreferrer">
          GITHUB · MEHDIACHO/CHAIN-REACT
        </a>
      </footer>
    </div>
  </body>
</html>`;
}
