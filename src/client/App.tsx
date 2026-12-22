import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyMove,
  canPlaceOrb,
  chooseBotMove,
  createEmptyBoard,
} from "../shared/engine";
import {
  COLOR_PALETTE,
  GRID_PRESETS,
  PLAYER_COLORS,
  type ClientMessage,
  type GridPresetId,
  type MoveEvent,
  type RoomState,
  type ServerMessage,
} from "../shared/types";
import { soundEngine } from "./audio";
import { BoardCanvas } from "./components/BoardCanvas";
import { HomeScreen, RoomLobby, type HotSeatSeat } from "./components/Lobby";
import { VoiceManager } from "./voice";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function safeStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted/private contexts
  }
}

function getOrCreateSessionId(): string {
  const key = "chain-react-session-id";
  let id = safeStorageGet(key);
  if (!id) {
    id = crypto.randomUUID();
    safeStorageSet(key, id);
  }
  return id;
}

function getSavedName(): string {
  return safeStorageGet("chain-react-name") ?? "";
}

function getSavedVolume(key: string, fallback = 50): number {
  const raw = safeStorageGet(key);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) return fallback;
  return Math.max(0, Math.min(100, Math.round(parsed / 10) * 10));
}

function getRoomCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get("room") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function setRoomCodeInUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set("room", code);
  } else {
    url.searchParams.delete("room");
  }
  window.history.replaceState({}, "", url.toString());
}

export function App() {
  const [sessionMode, setSessionMode] = useState<"none" | "online" | "hotseat">(
    () => (getRoomCodeFromUrl() ? "online" : "none")
  );
  const [roomCode, setRoomCode] = useState<string | null>(() => {
    const fromUrl = getRoomCodeFromUrl();
    return fromUrl || null;
  });
  const [playerName, setPlayerName] = useState<string>(() => getSavedName());
  const [state, setState] = useState<RoomState | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<MoveEvent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [sfxVol, setSfxVol] = useState<number>(() =>
    getSavedVolume("chain-react-sfx-vol", 50)
  );
  const [musicVol, setMusicVol] = useState<number>(() =>
    getSavedVolume("chain-react-music-vol", 50)
  );
  const [mixerOpen, setMixerOpen] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [homeMode, setHomeMode] = useState<"online" | "hotseat">(() =>
    getRoomCodeFromUrl() ? "online" : "hotseat"
  );
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingIds, setSpeakingIds] = useState<Set<string>>(() => new Set());
  const [nowTick, setNowTick] = useState(() => Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceManager | null>(null);
  const prevPlayersRef = useRef<
    Map<string, { connected: boolean; voiceJoined: boolean }> | null
  >(null);
  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const localMoveCounterRef = useRef<number>(0);
  const stateRef = useRef<RoomState | null>(state);
  stateRef.current = state;
  const hotSeatConfigRef = useRef<{
    seats: HotSeatSeat[];
    gridPreset: GridPresetId;
  } | null>(null);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // Initialize WebRTC VoiceManager once
  useEffect(() => {
    const vm = new VoiceManager(
      (to, signal) => sendMessage({ type: "rtc_signal", to, signal }),
      (ids) => setSpeakingIds(ids)
    );
    voiceRef.current = vm;
    return () => {
      vm.leave();
      voiceRef.current = null;
    };
  }, [sendMessage]);

  // Play presence chimes when players join the room or join/leave voice chat
  useEffect(() => {
    if (!state || sessionMode !== "online") {
      prevPlayersRef.current = null;
      return;
    }

    const prev = prevPlayersRef.current;
    const nextMap = new Map<string, { connected: boolean; voiceJoined: boolean }>();
    for (const p of state.players) {
      nextMap.set(p.id, {
        connected: p.connected,
        voiceJoined: Boolean(p.voiceJoined),
      });
    }

    if (prev) {
      let anyPlayerJoined = false;
      let anyVoiceJoined = false;
      let anyVoiceLeft = false;

      for (const p of state.players) {
        const old = prev.get(p.id);
        if (!old) {
          if (p.connected && p.id !== myPlayerId) anyPlayerJoined = true;
          if (p.voiceJoined) anyVoiceJoined = true;
        } else {
          if (!old.connected && p.connected && p.id !== myPlayerId) {
            anyPlayerJoined = true;
          }
          if (!old.voiceJoined && p.voiceJoined) anyVoiceJoined = true;
          if (old.voiceJoined && !p.voiceJoined) anyVoiceLeft = true;
        }
      }

      for (const [oldId, oldInfo] of prev) {
        if (!nextMap.has(oldId) && oldInfo.voiceJoined) {
          anyVoiceLeft = true;
        }
      }

      if (anyVoiceJoined) soundEngine.playVoiceJoin();
      else if (anyVoiceLeft) soundEngine.playVoiceLeave();
      else if (anyPlayerJoined) soundEngine.playPlayerJoin();
    }

    prevPlayersRef.current = nextMap;
  }, [state, sessionMode, myPlayerId]);

  // Keep WebRTC peers in sync with players who have voiceJoined === true
  useEffect(() => {
    const vm = voiceRef.current;
    if (!vm || !voiceJoined || !myPlayerId || !state) return;
    const voicePeers = state.players
      .filter((p) => p.voiceJoined && p.connected && !p.isBot)
      .map((p) => p.id);
    vm.syncPeers(myPlayerId, voicePeers);
  }, [voiceJoined, myPlayerId, state]);

  // 1-second tick for offline-turn auto-skip countdown display
  useEffect(() => {
    if (!state?.turnSkipAt) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [state?.turnSkipAt]);

  const handleToggleVoice = async () => {
    const vm = voiceRef.current;
    if (!vm || !myPlayerId || !state) return;
    setVoiceError(null);
    if (voiceJoined) {
      vm.leave();
      setVoiceJoined(false);
      setVoiceMuted(false);
      sendMessage({ type: "voice_state", joined: false, muted: false });
      return;
    }
    try {
      const voicePeers = state.players
        .filter((p) => p.voiceJoined && p.connected && !p.isBot)
        .map((p) => p.id);
      await vm.join(myPlayerId, voicePeers);
      setVoiceJoined(true);
      setVoiceMuted(false);
      sendMessage({ type: "voice_state", joined: true, muted: false });
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : "Could not access microphone"
      );
    }
  };

  const handleToggleMute = () => {
    const vm = voiceRef.current;
    if (!vm || !voiceJoined) return;
    const next = !voiceMuted;
    vm.setMuted(next);
    setVoiceMuted(next);
    sendMessage({ type: "voice_state", joined: true, muted: next });
  };

  const connectToRoom = useCallback((rawCode: string, name: string) => {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 3 || code.length > 8) {
      setError("Room code must be 3–8 letters/numbers.");
      return;
    }
    soundEngine.unlock();
    safeStorageSet("chain-react-name", name);
    setPlayerName(name);
    setError(null);
    setLoading(true);
    setSessionMode("online");
    setRoomCode(code);
    setRoomCodeInUrl(code);
  }, []);

  // Online WebSocket lifecycle with bounded exponential backoff
  useEffect(() => {
    if (sessionMode !== "online" || !roomCode || !playerName.trim()) {
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let openedOnce = false;
    let attempts = 0;
    const MAX_RETRIES = 6;

    const openSocket = () => {
      if (cancelled) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}${BASE}/api/rooms/${encodeURIComponent(
        roomCode
      )}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        if (cancelled) return;
        openedOnce = true;
        attempts = 0;
        setConnected(true);
        setLoading(false);
        setError(null);
        ws.send(
          JSON.stringify({
            type: "join",
            sessionId: sessionIdRef.current,
            name: playerName.trim(),
          } satisfies ClientMessage)
        );
      });

      ws.addEventListener("message", (event) => {
        if (cancelled || typeof event.data !== "string") return;
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          if (msg.type === "welcome") {
            setMyPlayerId(msg.playerId);
            setState(msg.state);
            setLastMove(null);
          } else if (msg.type === "state") {
            setState(msg.state);
            if (msg.state.phase === "lobby") {
              setLastMove(null);
            }
          } else if (msg.type === "move_result") {
            setState(msg.state);
            setLastMove(msg.move);
          } else if (msg.type === "rtc_signal") {
            void voiceRef.current?.handleSignal(msg.from, msg.signal);
          } else if (msg.type === "error") {
            setError(msg.message);
          }
        } catch {
          // Ignore malformed payloads
        }
      });

      ws.addEventListener("close", () => {
        if (cancelled) return;
        setConnected(false);
        attempts += 1;
        if (!openedOnce && attempts >= 2) {
          setLoading(false);
          setError("Could not connect to room. Check the room code and try again.");
          return;
        }
        if (attempts > MAX_RETRIES) {
          setLoading(false);
          setError("Connection lost. Refresh or rejoin the room.");
          return;
        }
        const delay = Math.min(1000 * Math.pow(1.6, attempts - 1), 8000);
        reconnectTimer = window.setTimeout(openSocket, delay);
      });

      ws.addEventListener("error", () => {
        setLoading(false);
      });
    };

    openSocket();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
    };
  }, [sessionMode, roomCode, playerName]);

  // Hot Seat local engine helpers
  const buildHotSeatState = useCallback(
    (seats: HotSeatSeat[], gridPreset: GridPresetId): RoomState => {
      const preset = GRID_PRESETS[gridPreset];
      return {
        code: "LOCAL",
        phase: "playing",
        gridPreset,
        rows: preset.rows,
        cols: preset.cols,
        players: seats.map((s, idx) => ({
          id: `local-${idx}`,
          name: s.name,
          color: PLAYER_COLORS[idx],
          isHost: idx === 0,
          isBot: s.isBot,
          connected: true,
          eliminated: false,
          turnsTaken: 0,
          orbCount: 0,
        })),
        currentTurnIndex: 0,
        turnNumber: 1,
        board: createEmptyBoard(preset.rows, preset.cols),
        winnerId: null,
      };
    },
    []
  );

  const handleStartHotSeat = useCallback(
    (seats: HotSeatSeat[], gridPreset: GridPresetId) => {
      soundEngine.unlock();
      hotSeatConfigRef.current = { seats, gridPreset };
      localMoveCounterRef.current = 0;
      setError(null);
      setAnimating(false);
      setRoomCode(null);
      setRoomCodeInUrl(null);
      setSessionMode("hotseat");
      setLastMove(null);
      setState(buildHotSeatState(seats, gridPreset));
    },
    [buildHotSeatState]
  );

  const executeLocalMove = useCallback((row: number, col: number) => {
    const prev = stateRef.current;
    if (!prev || prev.phase !== "playing") return;
    const current = prev.players[prev.currentTurnIndex];
    if (!current || !canPlaceOrb(prev, current.id, row, col)) return;

    const result = applyMove(prev, current.id, row, col);
    localMoveCounterRef.current += 1;

    const moveEvent: MoveEvent = {
      moveId: localMoveCounterRef.current,
      playerId: current.id,
      color: current.color,
      row,
      col,
      boardAfterPlace: result.boardAfterPlace,
      waves: result.waves,
      eliminatedPlayerIds: result.eliminatedPlayerIds,
      winnerId: result.winnerId,
    };

    const nextState: RoomState = {
      ...prev,
      board: result.nextBoard,
      players: result.players,
      currentTurnIndex: result.nextTurnIndex,
      turnNumber: prev.turnNumber + 1,
      winnerId: result.winnerId,
      phase: result.phase,
    };

    setState(nextState);
    setLastMove(moveEvent);
  }, []);

  // Trigger CPU bot turn automatically in Hot Seat mode once animation finishes
  useEffect(() => {
    if (sessionMode !== "hotseat" || !state || state.phase !== "playing" || animating) {
      return;
    }
    const current = state.players[state.currentTurnIndex];
    if (!current || !current.isBot || current.eliminated) return;

    const timer = window.setTimeout(() => {
      const choice = chooseBotMove(state, current.id);
      if (choice) {
        executeLocalMove(choice.row, choice.col);
      }
    }, 480);

    return () => window.clearTimeout(timer);
  }, [sessionMode, state, animating, executeLocalMove]);

  const handleCreateRoom = async (name: string) => {
    soundEngine.unlock();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${BASE}/api/rooms`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to create room");
      const data = (await res.json()) as { code: string };
      connectToRoom(data.code, name);
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Could not create room");
    }
  };

  const handleLeave = () => {
    if (sessionMode === "online") {
      setHomeMode("online");
    } else if (sessionMode === "hotseat") {
      setHomeMode("hotseat");
    }
    voiceRef.current?.leave();
    setVoiceJoined(false);
    setVoiceMuted(false);
    setVoiceError(null);
    wsRef.current?.close();
    wsRef.current = null;
    setSessionMode("none");
    setRoomCode(null);
    setState(null);
    setLastMove(null);
    setMyPlayerId(null);
    setError(null);
    setAnimating(false);
    setRoomCodeInUrl(null);
  };

  const handleRestartHotSeat = () => {
    const cfg = hotSeatConfigRef.current;
    if (!cfg) {
      handleLeave();
      return;
    }
    handleStartHotSeat(cfg.seats, cfg.gridPreset);
  };

  // Keep sound engine synced with saved volumes
  useEffect(() => {
    soundEngine.setSfxVolume(sfxVol / 100);
    safeStorageSet("chain-react-sfx-vol", String(sfxVol));
  }, [sfxVol]);

  useEffect(() => {
    soundEngine.setMusicVolume(musicVol / 100);
    safeStorageSet("chain-react-music-vol", String(musicVol));
  }, [musicVol]);

  const updateSfxVol = (next: number) => {
    const clamped = Math.max(0, Math.min(100, next));
    soundEngine.unlock();
    setSfxVol(clamped);
    soundEngine.setSfxVolume(clamped / 100);
    if (clamped > 0) soundEngine.playPlace(0);
  };

  const updateMusicVol = (next: number) => {
    const clamped = Math.max(0, Math.min(100, next));
    soundEngine.unlock();
    setMusicVol(clamped);
    soundEngine.setMusicVolume(clamped / 100);
  };

  const activePlayer = state ? state.players[state.currentTurnIndex] : null;
  const winner =
    state && state.winnerId
      ? state.players.find((p) => p.id === state.winnerId) ?? null
      : null;
  const me = state ? state.players.find((p) => p.id === myPlayerId) ?? null : null;

  const isPlaying = Boolean(
    state && (state.phase === "playing" || state.phase === "finished")
  );

  // Determine which player ID can currently tap the board
  const activeControlPlayerId =
    sessionMode === "hotseat"
      ? activePlayer && !activePlayer.isBot
        ? activePlayer.id
        : null
      : myPlayerId;

  const isMyTurn = Boolean(
    state &&
      state.phase === "playing" &&
      activePlayer &&
      activePlayer.id === activeControlPlayerId &&
      !animating
  );

  const handlePlaceOrb = (row: number, col: number) => {
    if (sessionMode === "hotseat") {
      executeLocalMove(row, col);
    } else {
      sendMessage({ type: "place_orb", row, col });
    }
  };

  return (
    <div className={`app-shell ${isPlaying ? "in-match" : ""}`}>
      <header className="topbar">
        <div className="topbar-left">
          <a className="hub-back-link" href="/" title="Back to Games Hub">
            ← HUB
          </a>
          <button className="brand-btn" onClick={handleLeave}>
            <span className="brand-mark" />
            <span className="brand-code">CR-01</span>
            <span className="brand-name">CHAIN REACT</span>
          </button>
        </div>

        <div className="topbar-controls">
          {sessionMode === "online" && state && (
            <span className={`status-pill ${connected ? "online" : "offline"}`}>
              <span className="status-led" />
              {connected ? state.code : "SYNC"}
            </span>
          )}
          {sessionMode === "hotseat" && state && (
            <span className="status-pill local">
              <span className="status-led" />
              HOT SEAT
            </span>
          )}
          {sessionMode === "online" && state && isPlaying && (
            <>
              {voiceJoined && (
                <button
                  className={`hw-toggle ${voiceMuted ? "" : "on"}`}
                  onClick={handleToggleMute}
                  title="Mute / Unmute microphone"
                >
                  {voiceMuted ? "MUTED" : "MIC ON"}
                </button>
              )}
              <button
                className={`hw-toggle ${voiceJoined ? "on" : ""}`}
                onClick={handleToggleVoice}
                title="Join / Leave voice chat"
              >
                {voiceJoined ? "VOICE OFF" : "VOICE"}
              </button>
            </>
          )}
          <button
            className={`hw-toggle ${mixerOpen ? "on" : ""}`}
            onClick={() => {
              soundEngine.unlock();
              setMixerOpen((o) => !o);
            }}
            aria-expanded={mixerOpen}
            aria-label="Audio volume controls"
          >
            VOL {sfxVol === 0 && musicVol === 0 ? "OFF" : `${Math.max(sfxVol, musicVol)}%`}
          </button>
        </div>
      </header>

      {mixerOpen && (
        <div className="mixer-tray" role="region" aria-label="Audio mixer">
          <div className="mixer-inner">
            <div className="rocker-channel">
              <button
                className="channel-label"
                onClick={() => updateSfxVol(sfxVol > 0 ? 0 : 50)}
                title="Click to mute/unmute SFX"
              >
                SFX
              </button>
              <button
                className="step-btn"
                onClick={() => updateSfxVol(sfxVol - 10)}
                aria-label="Decrease SFX volume"
              >
                −
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={sfxVol}
                onChange={(e) => updateSfxVol(Number(e.target.value))}
                className="vol-slider"
                aria-label="SFX volume"
              />
              <button
                className="step-btn"
                onClick={() => updateSfxVol(sfxVol + 10)}
                aria-label="Increase SFX volume"
              >
                +
              </button>
              <span className="vol-pct">{String(sfxVol).padStart(3, " ")}%</span>
            </div>

            <div className="rocker-channel">
              <button
                className="channel-label"
                onClick={() => updateMusicVol(musicVol > 0 ? 0 : 50)}
                title="Click to mute/unmute BGM"
              >
                BGM
              </button>
              <button
                className="step-btn"
                onClick={() => updateMusicVol(musicVol - 10)}
                aria-label="Decrease BGM volume"
              >
                −
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={musicVol}
                onChange={(e) => updateMusicVol(Number(e.target.value))}
                className="vol-slider"
                aria-label="BGM volume"
              />
              <button
                className="step-btn"
                onClick={() => updateMusicVol(musicVol + 10)}
                aria-label="Increase BGM volume"
              >
                +
              </button>
              <span className="vol-pct">{String(musicVol).padStart(3, " ")}%</span>
            </div>
          </div>
        </div>
      )}

      <main className={`main-area ${isPlaying ? "main-match" : ""}`}>
        {!state ? (
          <HomeScreen
            initialName={playerName}
            initialCode={roomCode ?? ""}
            initialMode={homeMode}
            loading={loading}
            error={error}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={connectToRoom}
            onStartHotSeat={handleStartHotSeat}
          />
        ) : state.phase === "lobby" ? (
          <RoomLobby
            state={state}
            myPlayerId={myPlayerId}
            error={error}
            voiceJoined={voiceJoined}
            voiceMuted={voiceMuted}
            voiceError={voiceError}
            speakingIds={speakingIds}
            onToggleVoice={handleToggleVoice}
            onToggleMute={handleToggleMute}
            onSetGrid={(gridPreset: GridPresetId) =>
              sendMessage({ type: "set_grid", gridPreset })
            }
            onAddBot={() => sendMessage({ type: "add_bot" })}
            onRemoveBot={(playerId: string) =>
              sendMessage({ type: "remove_bot", playerId })
            }
            onRemoveOfflinePlayer={(playerId: string) =>
              sendMessage({ type: "remove_player", playerId })
            }
            onStartGame={() => sendMessage({ type: "start_game" })}
            onLeave={handleLeave}
          />
        ) : (
          <div className="match-layout">
            {/* Active turn telemetry bar */}
            <div className="telemetry-bar">
              <div className="turn-readout">
                {state.phase === "finished" && winner ? (
                  <>
                    <span
                      className="enamel-pip lg"
                      style={{
                        background: COLOR_PALETTE[winner.color].primary,
                      }}
                    />
                    <div className="turn-text">
                      <span className="turn-kicker">VICTORY</span>
                      <strong>{winner.name} wins</strong>
                    </div>
                  </>
                ) : activePlayer ? (
                  <>
                    <span
                      className="enamel-pip lg"
                      style={{
                        background: COLOR_PALETTE[activePlayer.color].primary,
                      }}
                    />
                    <div className="turn-text">
                      <span className="turn-kicker">
                        TURN {String(state.turnNumber).padStart(2, "0")}
                      </span>
                      <strong>
                        {sessionMode === "hotseat"
                          ? activePlayer.isBot
                            ? `${activePlayer.name} thinking...`
                            : `${activePlayer.name}'s turn`
                          : isMyTurn
                          ? "Your turn"
                          : `${activePlayer.name}'s turn`}
                      </strong>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="telemetry-actions">
                {sessionMode === "hotseat" ? (
                  <button
                    className="key-btn key-xs"
                    onClick={handleRestartHotSeat}
                  >
                    {state.phase === "finished" ? "REMATCH" : "RESET"}
                  </button>
                ) : me?.isHost ? (
                  <button
                    className="key-btn key-xs"
                    onClick={() => sendMessage({ type: "restart_game" })}
                  >
                    {state.phase === "finished" ? "REMATCH" : "LOBBY"}
                  </button>
                ) : null}
                <button
                  className="key-btn key-xs key-ghost"
                  onClick={handleLeave}
                >
                  EXIT
                </button>
              </div>
            </div>

            {/* Offline active-player turn skip banner */}
            {sessionMode === "online" &&
              state.phase === "playing" &&
              activePlayer &&
              !activePlayer.connected &&
              !activePlayer.isBot && (
                <div className="offline-turn-banner">
                  <span>
                    {activePlayer.name} IS OFFLINE
                    {state.turnSkipAt
                      ? ` · AUTO-SKIP IN ${Math.max(
                          0,
                          Math.ceil((state.turnSkipAt - nowTick) / 1000)
                        )}S`
                      : ""}
                  </span>
                  {me?.isHost && (
                    <button
                      className="key-btn key-xs"
                      onClick={() => sendMessage({ type: "skip_offline_turn" })}
                    >
                      SKIP NOW
                    </button>
                  )}
                </div>
              )}

            {/* Compact horizontal scoreboard */}
            <div className="meter-strip">
              {state.players.map((p, idx) => {
                const pal = COLOR_PALETTE[p.color];
                const isTurn =
                  state.phase === "playing" && idx === state.currentTurnIndex;
                const isSpeaking = speakingIds.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={`meter-cell ${isTurn ? "active" : ""} ${
                      p.eliminated || (!p.connected && !p.isBot) ? "out" : ""
                    }`}
                    style={
                      isTurn
                        ? {
                            borderColor: pal.primary,
                            boxShadow: `inset 0 -3px 0 ${pal.primary}`,
                          }
                        : undefined
                    }
                  >
                    <span
                      className={`enamel-pip sm ${isSpeaking ? "speaking" : ""}`}
                      style={{ background: pal.primary }}
                    />
                    <span className="meter-name">
                      {p.name}
                      {!p.connected && !p.isBot ? " (OFF)" : ""}
                    </span>
                    <span className="meter-val">
                      {p.eliminated ? "OUT" : String(p.orbCount).padStart(2, "0")}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Main pegboard canvas */}
            <BoardCanvas
              state={state}
              activeControlPlayerId={activeControlPlayerId}
              lastMove={lastMove}
              onPlaceOrb={handlePlaceOrb}
              onAnimatingChange={setAnimating}
            />

            {error && <div className="error-strip">{error}</div>}
          </div>
        )}
      </main>
    </div>
  );
}
