import { useState } from "react";
import {
  COLOR_PALETTE,
  GRID_PRESETS,
  PLAYER_COLORS,
  type GridPresetId,
  type RoomState,
} from "../../shared/types";

export interface HotSeatSeat {
  name: string;
  isBot: boolean;
}

interface HomeScreenProps {
  initialName: string;
  initialCode: string;
  initialMode?: "online" | "hotseat";
  loading: boolean;
  error: string | null;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  onStartHotSeat: (seats: HotSeatSeat[], gridPreset: GridPresetId) => void;
}

export function HomeScreen({
  initialName,
  initialCode,
  initialMode,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
  onStartHotSeat,
}: HomeScreenProps) {
  const [mode, setMode] = useState<"online" | "hotseat">(
    initialMode ?? (initialCode ? "online" : "hotseat")
  );
  const [name, setName] = useState(initialName || "Player 1");
  const [code, setCode] = useState(initialCode);

  // Hot Seat setup state
  const [seats, setSeats] = useState<HotSeatSeat[]>([
    { name: initialName || "Player 1", isBot: false },
    { name: "Player 2", isBot: false },
  ]);
  const [hotGrid, setHotGrid] = useState<GridPresetId>("classic");

  const addSeat = () => {
    if (seats.length >= 4) return;
    setSeats([...seats, { name: `Player ${seats.length + 1}`, isBot: false }]);
  };

  const removeSeat = (idx: number) => {
    if (seats.length <= 2) return;
    setSeats(seats.filter((_, i) => i !== idx));
  };

  const updateSeat = (idx: number, patch: Partial<HotSeatSeat>) => {
    setSeats(seats.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  return (
    <div className="home-wrap">
      <div className="chassis-header">
        <div className="serial-row">
          <span className="serial-code">UNIT CR-01</span>
          <span className="serial-meta">CRITICAL MASS ENGINE · 2–4P</span>
        </div>
        <h1 className="device-title">CHAIN REACT</h1>
        <p className="device-sub">
          Tactile grid strategy. Overload corners at 2, edges at 3, interior at
          4 to convert neighbors and sweep the board.
        </p>
      </div>

      {/* Physical 2-way mode rocker switch */}
      <div className="mode-rocker" role="tablist" aria-label="Game Mode">
        <button
          role="tab"
          aria-selected={mode === "hotseat"}
          className={`rocker-btn ${mode === "hotseat" ? "active" : ""}`}
          onClick={() => setMode("hotseat")}
        >
          <span className="led-dot" />
          <span>HOT SEAT</span>
          <small>Pass &amp; Play</small>
        </button>
        <button
          role="tab"
          aria-selected={mode === "online"}
          className={`rocker-btn ${mode === "online" ? "active" : ""}`}
          onClick={() => setMode("online")}
        >
          <span className="led-dot" />
          <span>ONLINE ROOM</span>
          <small>Share Link</small>
        </button>
      </div>

      {mode === "hotseat" ? (
        <div className="panel">
          <div className="panel-head">
            <span>LOCAL PLAYERS ({seats.length}/4)</span>
            {seats.length < 4 && (
              <button className="key-btn key-sm" onClick={addSeat}>
                + ADD SEAT
              </button>
            )}
          </div>

          <div className="seat-list">
            {seats.map((seat, idx) => {
              const color = PLAYER_COLORS[idx];
              const pal = COLOR_PALETTE[color];
              return (
                <div key={idx} className="seat-row">
                  <span
                    className="enamel-pip"
                    style={{ background: pal.primary }}
                    title={pal.name}
                  />
                  <span className="mono-tag">{pal.code}</span>
                  <input
                    className="seat-input"
                    value={seat.name}
                    maxLength={14}
                    aria-label={`Player ${idx + 1} name`}
                    onChange={(e) => updateSeat(idx, { name: e.target.value })}
                  />
                  <button
                    className={`mini-toggle ${seat.isBot ? "is-bot" : ""}`}
                    onClick={() => updateSeat(idx, { isBot: !seat.isBot })}
                    title="Switch between Human and CPU"
                  >
                    {seat.isBot ? "CPU" : "HUM"}
                  </button>
                  {seats.length > 2 && (
                    <button
                      className="icon-x"
                      onClick={() => removeSeat(idx)}
                      aria-label={`Remove player ${idx + 1}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="panel-head" style={{ marginTop: 18 }}>
            <span>GRID MATRIX</span>
            <span className="mono-hint">PORTRAIT FIT</span>
          </div>
          <div className="grid-selector">
            {(Object.keys(GRID_PRESETS) as GridPresetId[]).map((id) => {
              const preset = GRID_PRESETS[id];
              return (
                <button
                  key={id}
                  className={`matrix-key ${hotGrid === id ? "active" : ""}`}
                  onClick={() => setHotGrid(id)}
                >
                  <span className="matrix-dim">{preset.label}</span>
                  <span className="matrix-sub">{preset.recommended}</span>
                </button>
              );
            })}
          </div>

          <button
            className="key-btn key-primary key-full"
            onClick={() =>
              onStartHotSeat(
                seats.map((s, i) => ({
                  name: s.name.trim() || `Player ${i + 1}`,
                  isBot: s.isBot,
                })),
                hotGrid
              )
            }
          >
            START HOT SEAT MATCH
          </button>
        </div>
      ) : (
        <div className="panel">
          <label className="field-label" htmlFor="player-name">
            CALLSIGN
          </label>
          <input
            id="player-name"
            className="hw-input"
            value={name}
            maxLength={18}
            placeholder="ENTER NAME"
            onChange={(e) => setName(e.target.value)}
          />

          <button
            className="key-btn key-primary key-full"
            style={{ marginTop: 14 }}
            disabled={loading || !name.trim()}
            onClick={() => onCreateRoom(name.trim())}
          >
            {loading ? "INITIALIZING..." : "CREATE ONLINE ROOM"}
          </button>

          <div className="hw-divider">
            <span>OR JOIN BY CODE</span>
          </div>

          <div className="join-row">
            <input
              className="hw-input code-input"
              value={code}
              maxLength={8}
              placeholder="ABCD"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter" && code.trim() && name.trim()) {
                  onJoinRoom(code.trim(), name.trim());
                }
              }}
            />
            <button
              className="key-btn"
              disabled={loading || !code.trim() || !name.trim()}
              onClick={() => onJoinRoom(code.trim(), name.trim())}
            >
              JOIN
            </button>
          </div>

          {error && <div className="error-strip">{error}</div>}
        </div>
      )}

      <RulesManual />
    </div>
  );
}

interface RoomLobbyProps {
  state: RoomState;
  myPlayerId: string | null;
  error: string | null;
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceError: string | null;
  speakingIds: Set<string>;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onSetGrid: (preset: GridPresetId) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onRemoveOfflinePlayer: (playerId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export function RoomLobby({
  state,
  myPlayerId,
  error,
  voiceJoined,
  voiceMuted,
  voiceError,
  speakingIds,
  onToggleVoice,
  onToggleMute,
  onSetGrid,
  onAddBot,
  onRemoveBot,
  onRemoveOfflinePlayer,
  onStartGame,
  onLeave,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const me = state.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);

  const onlinePlayers = state.players.filter((p) => p.connected || p.isBot);
  const offlinePlayers = state.players.filter((p) => !p.connected && !p.isBot);
  const voiceCount = state.players.filter((p) => p.voiceJoined).length;

  const shareUrl = `${window.location.origin}${import.meta.env.BASE_URL}?room=${state.code}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="home-wrap">
      <div className="panel">
        <div className="lobby-top">
          <div>
            <div className="mono-hint">ROOM CHANNEL</div>
            <div className="room-code-display">{state.code}</div>
          </div>
          <div className="lobby-actions">
            <button className="key-btn key-sm" onClick={copyInvite}>
              {copied ? "COPIED" : "COPY LINK"}
            </button>
            <button className="key-btn key-sm key-ghost" onClick={onLeave}>
              EXIT
            </button>
          </div>
        </div>

        {/* Voice Chat Control Bar */}
        <div className="voice-bar">
          <div className="voice-info">
            <span className={`voice-led ${voiceJoined ? (voiceMuted ? "muted" : "live") : ""}`} />
            <span className="mono-hint">
              VOICE COMMS {voiceCount > 0 ? `· ${voiceCount} LIVE` : "· STANDBY"}
            </span>
          </div>
          <div className="voice-actions">
            {voiceJoined && (
              <button
                className={`key-btn key-xs ${voiceMuted ? "key-ghost" : ""}`}
                onClick={onToggleMute}
              >
                {voiceMuted ? "UNMUTE" : "MUTE"}
              </button>
            )}
            <button
              className={`key-btn key-xs ${voiceJoined ? "key-ghost" : "key-primary"}`}
              onClick={onToggleVoice}
            >
              {voiceJoined ? "LEAVE VOICE" : "JOIN VOICE"}
            </button>
          </div>
        </div>
        {voiceError && <div className="error-strip">{voiceError}</div>}

        <div className="panel-head" style={{ marginTop: 18 }}>
          <span>ONLINE UNITS ({onlinePlayers.length}/4)</span>
          {isHost && onlinePlayers.length < 4 && (
            <button className="key-btn key-sm" onClick={onAddBot}>
              + ADD CPU
            </button>
          )}
        </div>

        <div className="seat-list">
          {onlinePlayers.map((p) => {
            const pal = COLOR_PALETTE[p.color];
            const isSpeaking = speakingIds.has(p.id);
            return (
              <div key={p.id} className="seat-row">
                <span
                  className={`enamel-pip ${isSpeaking ? "speaking" : ""}`}
                  style={{ background: pal.primary }}
                />
                <span className="mono-tag">{pal.code}</span>
                <span className="roster-name">
                  {p.name}
                  {p.id === myPlayerId && <span className="chip">YOU</span>}
                  {p.isHost && <span className="chip">HOST</span>}
                  {p.isBot && <span className="chip chip-cpu">CPU</span>}
                  {p.voiceJoined && (
                    <span className={`chip ${p.voiceMuted ? "" : "chip-voice"}`}>
                      {p.voiceMuted ? "MUTED" : "MIC"}
                    </span>
                  )}
                </span>
                <span className="roster-status">
                  {p.isBot ? (
                    isHost ? (
                      <button
                        className="icon-x"
                        onClick={() => onRemoveBot(p.id)}
                        aria-label={`Remove ${p.name}`}
                      >
                        ×
                      </button>
                    ) : (
                      "RDY"
                    )
                  ) : (
                    "ON"
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {offlinePlayers.length > 0 && (
          <div className="offline-section">
            <div className="panel-head" style={{ marginTop: 14 }}>
              <span>OFFLINE ({offlinePlayers.length})</span>
              <span className="mono-hint">REJOINS VIA LINK</span>
            </div>
            <div className="seat-list">
              {offlinePlayers.map((p) => {
                const pal = COLOR_PALETTE[p.color];
                return (
                  <div key={p.id} className="seat-row seat-offline">
                    <span
                      className="enamel-pip"
                      style={{ background: pal.primary, opacity: 0.4 }}
                    />
                    <span className="mono-tag">{pal.code}</span>
                    <span className="roster-name">{p.name}</span>
                    <span className="roster-status">
                      {isHost ? (
                        <button
                          className="icon-x"
                          onClick={() => onRemoveOfflinePlayer(p.id)}
                          aria-label={`Remove offline player ${p.name}`}
                          title="Remove from lobby"
                        >
                          ×
                        </button>
                      ) : (
                        "OFFLINE"
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="panel-head" style={{ marginTop: 18 }}>
          <span>GRID MATRIX</span>
          {!isHost && <span className="mono-hint">HOST LOCKED</span>}
        </div>
        <div className="grid-selector">
          {(Object.keys(GRID_PRESETS) as GridPresetId[]).map((id) => {
            const preset = GRID_PRESETS[id];
            return (
              <button
                key={id}
                disabled={!isHost}
                className={`matrix-key ${state.gridPreset === id ? "active" : ""}`}
                onClick={() => onSetGrid(id)}
              >
                <span className="matrix-dim">{preset.label}</span>
                <span className="matrix-sub">{preset.recommended}</span>
              </button>
            );
          })}
        </div>

        {error && <div className="error-strip">{error}</div>}

        {isHost ? (
          <button
            className="key-btn key-primary key-full"
            disabled={onlinePlayers.length < 2}
            onClick={onStartGame}
          >
            {onlinePlayers.length < 2
              ? "NEED 2+ ONLINE PLAYERS (OR ADD CPU)"
              : `START MATCH (${onlinePlayers.length}P)`}
          </button>
        ) : (
          <div className="wait-strip">WAITING FOR HOST SIGNAL...</div>
        )}
      </div>

      <RulesManual />
    </div>
  );
}

function RulesManual() {
  return (
    <details className="manual-box">
      <summary className="manual-summary">
        <span>FIELD MANUAL · RULES</span>
        <span className="mono-hint">02 / 03 / 04</span>
      </summary>
      <div className="manual-body">
        <p>
          <strong>01. PLACE:</strong> Tap any empty socket or one holding your
          own marbles.
        </p>
        <p>
          <strong>02. CRITICAL MASS:</strong> Corners split at <strong>2</strong>,
          edges at <strong>3</strong>, interior sockets at <strong>4</strong>{" "}
          (shown by corner pips).
        </p>
        <p>
          <strong>03. CONVERT:</strong> Exploding marbles shoot orthogonally and{" "}
          <strong>flip enemy sockets to your color</strong>, chaining across the
          board.
        </p>
        <p>
          <strong>04. ELIMINATE:</strong> Clear all opponent marbles to win.
        </p>
      </div>
    </details>
  );
}
