export function renderGamesHubHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <meta name="theme-color" content="#0A0B0E" />
    <title>games.mehdiacho.dev</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,700;1,800&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=IBM+Plex+Mono:wght@500;600;700&family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        --bg: #0a0b0e;
        --text: #f8fafc;
        --muted: rgba(248, 250, 252, 0.72);
        --accent: #ef233c;
        --pad-x: clamp(20px, 4.5vw, 64px);
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        background: var(--bg);
        color: var(--text);
        font-family: "Inter", system-ui, -apple-system, sans-serif;
        overflow: hidden;
        -webkit-font-smoothing: antialiased;
        user-select: none;
      }

      /* Full-bleed cross-fading key art backdrops */
      .stage {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        overflow: hidden;
      }

      .backdrop {
        position: absolute;
        inset: 0;
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        opacity: 0;
        transform: scale(1.04);
        transition: opacity 0.45s ease, transform 0.9s ease;
        z-index: 0;
        will-change: opacity, transform;
      }

      .backdrop.active {
        opacity: 1;
        transform: scale(1);
      }

      /* Atmospheric vignette so hero copy is always razor-sharp */
      .scrim {
        position: absolute;
        inset: 0;
        z-index: 1;
        background:
          linear-gradient(90deg, rgba(8, 9, 12, 0.9) 0%, rgba(8, 9, 12, 0.58) 46%, rgba(8, 9, 12, 0.16) 100%),
          linear-gradient(0deg, rgba(8, 9, 12, 0.95) 0%, rgba(8, 9, 12, 0.45) 36%, rgba(8, 9, 12, 0.35) 100%);
        pointer-events: none;
      }

      /* Top launcher bar — full width, zero side gaps */
      .topbar {
        position: relative;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: max(18px, env(safe-area-inset-top)) var(--pad-x) 14px;
      }

      .launcher-brand {
        display: flex;
        align-items: center;
        font-family: "Fraunces", Georgia, serif;
        font-size: 1.25rem;
        font-weight: 700;
        letter-spacing: -0.02em;
      }

      .launcher-brand span {
        color: var(--muted);
        font-weight: 500;
      }

      .top-right {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .pad-badge {
        display: none;
        align-items: center;
        gap: 6px;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        font-weight: 700;
        padding: 5px 10px;
        border-radius: 999px;
        background: rgba(34, 197, 94, 0.18);
        border: 1px solid rgba(34, 197, 94, 0.55);
        color: #86efac;
        letter-spacing: 0.06em;
      }

      .pad-badge.visible {
        display: inline-flex;
      }

      .gh-link {
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        color: var(--muted);
        text-decoration: none;
        padding: 5px 10px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(0, 0, 0, 0.25);
        transition: color 0.15s ease, border-color 0.15s ease;
      }

      .gh-link:hover {
        color: #fff;
        border-color: rgba(255, 255, 255, 0.45);
      }

      /* Left-aligned hero spotlight */
      .hero {
        position: relative;
        z-index: 4;
        padding: 0 var(--pad-x);
        max-width: 780px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        transition: opacity 0.22s ease;
      }

      .hero-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.74rem;
        font-weight: 700;
        letter-spacing: 0.1em;
      }

      .status-tag {
        padding: 3px 9px;
        border-radius: 4px;
        background: var(--accent);
        color: #fff;
      }

      .status-tag.soon {
        background: rgba(255, 255, 255, 0.14);
        color: #e2e8f0;
      }

      .hero-title {
        margin: 0;
        font-size: clamp(3rem, 8.5vw, 6.2rem);
        line-height: 0.92;
        letter-spacing: -0.02em;
      }

      .hero-title.font-redline {
        font-family: "Barlow Condensed", sans-serif;
        font-style: italic;
        font-weight: 800;
        letter-spacing: 0.03em;
      }

      .hero-title.font-cr {
        font-family: "Space Grotesk", sans-serif;
        font-weight: 700;
        letter-spacing: -0.03em;
      }

      .hero-title.font-adv {
        font-family: "Fraunces", Georgia, serif;
        font-weight: 700;
      }

      .hero-desc {
        margin: 0;
        font-size: clamp(0.98rem, 1.5vw, 1.18rem);
        line-height: 1.55;
        color: var(--muted);
        max-width: 560px;
      }

      .hero-actions {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-top: 6px;
      }

      .play-btn {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 14px 28px;
        border-radius: 10px;
        background: var(--accent);
        color: #fff;
        text-decoration: none;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.92rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        border: 2px solid rgba(255, 255, 255, 0.25);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        cursor: pointer;
        transition: transform 0.12s ease, filter 0.15s ease;
      }

      .play-btn:hover {
        transform: translateY(-2px);
        filter: brightness(1.08);
      }

      .play-btn.disabled {
        background: rgba(255, 255, 255, 0.12);
        color: rgba(255, 255, 255, 0.55);
        pointer-events: none;
        box-shadow: none;
      }

      .hero-specs {
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.72rem;
        color: var(--muted);
        letter-spacing: 0.05em;
      }

      /* Bottom full-width launcher dock */
      .dock-wrap {
        position: relative;
        z-index: 5;
        padding: 16px var(--pad-x) max(22px, env(safe-area-inset-bottom));
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .dock {
        display: flex;
        align-items: flex-end;
        gap: 22px;
        overflow-x: auto;
        padding: 8px 4px;
        scrollbar-width: none;
      }

      .dock::-webkit-scrollbar {
        display: none;
      }

      .tier-group {
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex-shrink: 0;
      }

      .tier-group-head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: rgba(255, 255, 255, 0.52);
        padding-left: 2px;
      }

      .tier-group-head.tier-2 {
        color: #ff6b81;
      }

      .tier-group-head::after {
        content: "";
        flex: 1;
        height: 1px;
        background: rgba(255, 255, 255, 0.12);
      }

      .tier-group-tiles {
        display: flex;
        gap: 16px;
      }

      .tier-divider {
        width: 1px;
        align-self: stretch;
        margin: 22px 2px 6px;
        background: linear-gradient(180deg, transparent, rgba(255, 255, 255, 0.22), transparent);
        flex-shrink: 0;
      }

      .tile-tier-pill {
        position: absolute;
        top: 10px;
        right: 10px;
        z-index: 2;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.6rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        padding: 3px 7px;
        border-radius: 5px;
        background: rgba(5, 7, 19, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #fff;
        backdrop-filter: blur(6px);
      }

      .tile-tier-pill.t2 {
        border-color: rgba(255, 45, 85, 0.65);
        color: #ff6b81;
        box-shadow: 0 0 12px rgba(255, 45, 85, 0.3);
      }

      .tile {
        position: relative;
        flex: 0 0 clamp(220px, 24vw, 310px);
        aspect-ratio: 16 / 9;
        border-radius: 14px;
        overflow: hidden;
        border: 2.5px solid rgba(255, 255, 255, 0.18);
        background-size: cover;
        background-position: center;
        cursor: pointer;
        padding: 0;
        text-align: left;
        transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
      }

      .tile::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(0deg, rgba(0, 0, 0, 0.84) 0%, rgba(0, 0, 0, 0.12) 60%);
      }

      .tile.selected {
        transform: translateY(-6px) scale(1.03);
        border-color: #ffffff;
        box-shadow: 0 0 0 3px var(--tile-accent, #ef233c), 0 18px 34px rgba(0, 0, 0, 0.65);
      }

      .tile-label {
        position: absolute;
        left: 14px;
        right: 14px;
        bottom: 12px;
        z-index: 2;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 8px;
      }

      .tile-title {
        font-size: 1.25rem;
        font-weight: 800;
        color: #fff;
        line-height: 1;
      }

      .tile-sub {
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.62rem;
        font-weight: 700;
        color: rgba(255, 255, 255, 0.78);
        letter-spacing: 0.06em;
        margin-top: 3px;
      }

      .tile-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #4ade80;
        box-shadow: 0 0 10px #4ade80;
        flex-shrink: 0;
      }

      .tile-dot.soon {
        background: rgba(255, 255, 255, 0.35);
        box-shadow: none;
      }

      /* Console legend bar */
      .legend {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-family: "IBM Plex Mono", monospace;
        font-size: 0.7rem;
        color: var(--muted);
        letter-spacing: 0.05em;
      }

      .prompts {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
      }

      .glyph {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 20px;
        height: 20px;
        padding: 0 5px;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.28);
        color: #fff;
        font-weight: 700;
        font-size: 0.66rem;
        margin-right: 5px;
      }

      @media (max-width: 680px) {
        .tile {
          flex: 0 0 72vw;
        }
        .legend-right {
          display: none;
        }
        .hero-actions {
          flex-direction: column;
          align-items: flex-start;
        }
      }
    </style>
  </head>
  <body>
    <div class="stage" id="stage">
      <!-- Cross-fading full-bleed backdrops -->
      <div class="backdrop active" id="bg-0" style="background-image:url('/art/hub-shunt.svg')"></div>
      <div class="backdrop" id="bg-1" style="background-image:url('/art/hub-redline.jpg')"></div>
      <div class="backdrop" id="bg-2" style="background-image:url('/art/hub-chain-react.jpg')"></div>
      <div class="backdrop" id="bg-3" style="background-image:url('/art/hub-adventure.jpg')"></div>
      <div class="scrim"></div>

      <header class="topbar">
        <div class="launcher-brand">games<span>.mehdiacho.dev</span></div>
        <div class="top-right">
          <span class="pad-badge" id="pad-badge">● XBOX CONTROLLER</span>
          <a class="gh-link" href="https://github.com/mehdiacho" target="_blank" rel="noreferrer">
            github.com/mehdiacho
          </a>
        </div>
      </header>

      <main class="hero" id="hero">
        <div class="hero-meta">
          <span class="status-tag" id="h-status">PLAYABLE NOW</span>
          <span id="h-tier">TIER 01 · RACING</span>
        </div>
        <h1 class="hero-title font-redline" id="h-title">REDLINE</h1>
        <p class="hero-desc" id="h-desc">
          Top-down arcade drift racer across three distinct visual worlds — Valle Rally, Midnight Touge, and GP-01 Pit-Wall.
        </p>
        <div class="hero-actions">
          <a class="play-btn" id="h-play" href="/redline/">
            <span class="glyph" id="h-play-glyph">A</span>
            <span id="h-play-text">LAUNCH GAME</span>
          </a>
          <span class="hero-specs" id="h-specs">SOLO · 1–3P LOCAL · 8P ONLINE · XBOX PAD</span>
        </div>
      </main>

      <footer class="dock-wrap">
        <div class="dock" id="dock" role="listbox" aria-label="Games"></div>
        <div class="legend">
          <div class="prompts" id="prompts">
            <span><span class="glyph">◀▶</span>BROWSE</span>
            <span><span class="glyph">ENTER</span>LAUNCH</span>
          </div>
          <span class="legend-right">MULTIPLAYER GAME LAUNCHER · MEHDI ACHO</span>
        </div>
      </footer>
    </div>

    <script>
      const GAMES = [
        {
          id: "shunt",
          tierGroup: "tier-2",
          tierGroupLabel: "TIER 02 · 3D BROWSER",
          tierBadge: "3D · T2",
          title: "SHUNT",
          titleClass: "font-redline",
          tileFont: "'Barlow Condensed', sans-serif",
          tileStyle: "italic",
          tier: "TIER 02 · 3D COMBAT RACING",
          status: "PLAYABLE NOW",
          playable: true,
          href: "/shunt/",
          accent: "#ff2d55",
          image: "/art/hub-shunt.svg",
          desc: "Full 3D neon street combat racer inspired by Blur. Stack 3 power-ups—Shunt, Nitro, Barge, Bolt, Mine, Shield, Repair, and Shock—fire forward or backward, and battle in 3D split-screen or 8-player online rooms.",
          specs: "3D THREE.JS · 8 POWER-UPS · 2P SPLIT-SCREEN · 8P ONLINE",
          tileSub: "3D COMBAT · 1–8P"
        },
        {
          id: "redline",
          tierGroup: "tier-1",
          tierGroupLabel: "TIER 01 · 2D ARCADE",
          tierBadge: "2D · T1",
          title: "REDLINE",
          titleClass: "font-redline",
          tileFont: "'Barlow Condensed', sans-serif",
          tileStyle: "italic",
          tier: "TIER 01 · RACING",
          status: "PLAYABLE NOW",
          playable: true,
          href: "/redline/",
          accent: "#ef233c",
          image: "/art/hub-redline.jpg",
          desc: "Top-down arcade drift racer across three visual worlds. Drift to charge nitro, beat your saved ghost, race 1–3 players locally, or host an 8-player online room.",
          specs: "SOLO · 1–3P LOCAL · 8P ONLINE · XBOX PAD",
          tileSub: "RACING · 1–8P"
        },
        {
          id: "chain-react",
          tierGroup: "tier-1",
          tierGroupLabel: "TIER 01 · 2D ARCADE",
          tierBadge: "2D · T1",
          title: "CHAIN REACT",
          titleClass: "font-cr",
          tileFont: "'Space Grotesk', sans-serif",
          tileStyle: "normal",
          tier: "TIER 01 · STRATEGY",
          status: "PLAYABLE NOW",
          playable: true,
          href: "/chain-react/",
          accent: "#e63e11",
          image: "/art/hub-chain-react.jpg",
          desc: "Tactile critical-mass grid strategy inspired by Braun & Teenage Engineering hardware. Overload corners, edges, and centers to flip opponent marbles in cascading explosions.",
          specs: "2–4P · HOT SEAT · ONLINE · CPU BOTS",
          tileSub: "STRATEGY · 2–4P"
        },
        {
          id: "lanternkeep",
          tierGroup: "tier-1",
          tierGroupLabel: "TIER 01 · 2D ARCADE",
          tierBadge: "2D · T1",
          title: "LANTERNKEEP",
          titleClass: "font-adv",
          tileFont: "'Fraunces', Georgia, serif",
          tileStyle: "normal",
          tier: "TIER 01 · ADVENTURE",
          status: "PLAYABLE NOW",
          playable: true,
          href: "/lanternkeep/",
          accent: "#10b981",
          image: "/art/hub-adventure.jpg",
          desc: "Five 16-bit twilight ruin chambers built for two explorers—wired pressure seals, crystal light beams, Shadow Wisps, and an asymmetric chasm puzzle with built-in voice chat.",
          specs: "16-BIT 2P CO-OP · LOCAL 2P · ONLINE + VOICE",
          tileSub: "CO-OP ADVENTURE · 2P"
        }
      ];

      let selected = -1;
      let gamepadMode = false;

      const dock = document.getElementById("dock");
      const hStatus = document.getElementById("h-status");
      const hTier = document.getElementById("h-tier");
      const hTitle = document.getElementById("h-title");
      const hDesc = document.getElementById("h-desc");
      const hPlay = document.getElementById("h-play");
      const hPlayGlyph = document.getElementById("h-play-glyph");
      const hPlayText = document.getElementById("h-play-text");
      const hSpecs = document.getElementById("h-specs");
      const padBadge = document.getElementById("pad-badge");
      const prompts = document.getElementById("prompts");

      // Build bottom launcher tiles grouped cleanly by Tier
      const tierBuckets = [];
      GAMES.forEach((g, idx) => {
        let bucket = tierBuckets.find((b) => b.key === g.tierGroup);
        if (!bucket) {
          bucket = { key: g.tierGroup, label: g.tierGroupLabel, items: [] };
          tierBuckets.push(bucket);
        }
        bucket.items.push({ g, idx });
      });

      tierBuckets.forEach((bucket, bIdx) => {
        if (bIdx > 0) {
          const div = document.createElement("div");
          div.className = "tier-divider";
          dock.appendChild(div);
        }
        const grp = document.createElement("div");
        grp.className = "tier-group";

        const head = document.createElement("div");
        head.className = "tier-group-head " + bucket.key;
        head.textContent = bucket.label;
        grp.appendChild(head);

        const row = document.createElement("div");
        row.className = "tier-group-tiles";

        bucket.items.forEach(({ g, idx }) => {
          const btn = document.createElement("button");
          btn.className = "tile";
          btn.dataset.gameIdx = String(idx);
          btn.style.backgroundImage = "url('" + g.image + "')";
          btn.style.setProperty("--tile-accent", g.accent);
          btn.innerHTML =
            '<span class="tile-tier-pill ' + (g.tierGroup === "tier-2" ? "t2" : "t1") + '">' + g.tierBadge + '</span>' +
            '<div class="tile-label">' +
              '<div>' +
                '<div class="tile-title" style="font-family:' + g.tileFont + ';font-style:' + g.tileStyle + '">' + g.title + '</div>' +
                '<div class="tile-sub">' + g.tileSub + '</div>' +
              '</div>' +
              '<span class="tile-dot' + (g.playable ? '' : ' soon') + '"></span>' +
            '</div>';
          btn.addEventListener("mouseenter", () => selectGame(idx));
          btn.addEventListener("click", () => {
            if (selected === idx && g.playable) {
              window.location.href = g.href;
            } else {
              selectGame(idx);
            }
          });
          row.appendChild(btn);
        });

        grp.appendChild(row);
        dock.appendChild(grp);
      });

      function updatePrompts() {
        hPlayGlyph.textContent = gamepadMode ? "A" : "▶";
        prompts.innerHTML = gamepadMode
          ? '<span><span class="glyph">◀▶</span>BROWSE</span><span><span class="glyph">LB/RB</span>JUMP</span><span><span class="glyph">A</span>LAUNCH</span>'
          : '<span><span class="glyph">◀▶</span>BROWSE</span><span><span class="glyph">ENTER</span>LAUNCH</span>';
      }

      function selectGame(idx) {
        const clamped = Math.max(0, Math.min(GAMES.length - 1, idx)); // NO looping
        if (clamped === selected) return;
        selected = clamped;
        const g = GAMES[selected];

        document.documentElement.style.setProperty("--accent", g.accent);
        GAMES.forEach((_, i) => {
          document.getElementById("bg-" + i).classList.toggle("active", i === selected);
        });

        const tiles = dock.querySelectorAll(".tile");
        tiles.forEach((t, i) => t.classList.toggle("selected", i === selected));
        const activeTile = tiles[selected];
        if (activeTile) {
          const targetLeft =
            activeTile.offsetLeft - (dock.clientWidth - activeTile.clientWidth) / 2;
          dock.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
        }

        hStatus.textContent = g.status;
        hStatus.classList.toggle("soon", !g.playable);
        hTier.textContent = g.tier;
        hTitle.textContent = g.title;
        hTitle.className = "hero-title " + g.titleClass;
        hDesc.textContent = g.desc;
        hSpecs.textContent = g.specs;
        hPlay.href = g.href;
        hPlay.classList.toggle("disabled", !g.playable);
        hPlayText.textContent = g.playable ? "LAUNCH GAME" : "COMING SOON";
      }

      selectGame(0);

      function launchSelected() {
        const g = GAMES[selected];
        if (g && g.playable) window.location.href = g.href;
      }

      window.addEventListener("keydown", (e) => {
        if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          gamepadMode = false;
          updatePrompts();
          selectGame(selected + 1);
        } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          gamepadMode = false;
          updatePrompts();
          selectGame(selected - 1);
        } else if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          launchSelected();
        }
      });

      // Xbox controller support starting right on the Hub
      let prevA = false, prevLB = false, prevRB = false;
      let heldDir = 0, nextRepeat = 0;

      function pollGamepad(now) {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        let pad = null;
        for (const p of pads) {
          if (p && p.connected) { pad = p; break; }
        }
        padBadge.classList.toggle("visible", Boolean(pad));

        if (pad) {
          const ax = pad.axes[0] || 0;
          let dir = 0;
          if (pad.buttons[15]?.pressed || ax > 0.58) dir = 1;
          else if (pad.buttons[14]?.pressed || ax < -0.58) dir = -1;

          const a = Boolean(pad.buttons[0]?.pressed);
          const lb = Boolean(pad.buttons[4]?.pressed);
          const rb = Boolean(pad.buttons[5]?.pressed);

          if ((dir || a || lb || rb) && !gamepadMode) {
            gamepadMode = true;
            updatePrompts();
          }

          if (dir !== 0) {
            if (dir !== heldDir) {
              heldDir = dir;
              nextRepeat = now + 290;
              selectGame(selected + dir);
            } else if (now >= nextRepeat) {
              nextRepeat = now + 150;
              selectGame(selected + dir);
            }
          } else {
            heldDir = 0;
          }

          if (rb && !prevRB) selectGame(selected + 1);
          if (lb && !prevLB) selectGame(selected - 1);
          if (a && !prevA) launchSelected();

          prevA = a; prevLB = lb; prevRB = rb;
        }
        requestAnimationFrame(pollGamepad);
      }

      updatePrompts();
      requestAnimationFrame(pollGamepad);
    </script>
  </body>
</html>`;
}
