import { DurableObject } from "cloudflare:workers";
import { applyMove, canPlaceOrb, chooseBotMove, createEmptyBoard } from "../shared/engine";
import {
  GRID_PRESETS,
  PLAYER_COLORS,
  type GridPresetId,
  type MoveEvent,
  type Player,
  type RoomState,
  type RtcSignalPayload,
  type ServerMessage,
} from "../shared/types";

export interface Env {
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
  ASSETS: Fetcher;
  REDLINE?: Fetcher;
  LANTERNKEEP?: Fetcher;
  SHUNT?: Fetcher;
}

interface SocketAttachment {
  playerId: string | null;
}

const MAX_PLAYERS = 4;
const MAX_WS_PAYLOAD_BYTES = 512 * 1024;
const OFFLINE_TURN_GRACE_MS = 15_000;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isValidRtcSignal(v: unknown): v is RtcSignalPayload {
  if (!isPlainObject(v) || typeof v.kind !== "string") return false;
  if (v.kind === "offer" || v.kind === "answer") {
    return typeof v.sdp === "string" && v.sdp.length < 32_000;
  }
  if (v.kind === "ice") {
    return isPlainObject(v.candidate);
  }
  return false;
}

export class GameRoom extends DurableObject<Env> {
  private state: RoomState | null = null;
  private roomCode = "ROOM";
  private moveCounter = 0;
  /** Server-only secret map: client sessionId -> public playerId. Never broadcast. */
  private sessionToPlayerId: Record<string, string> = {};

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_kv (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `);
      this.loadState();
    });
  }

  private loadState(): void {
    const rows = this.ctx.storage.sql
      .exec<{ key: string; value: string }>("SELECT key, value FROM room_kv")
      .toArray();
    for (const row of rows) {
      if (row.key === "state") {
        this.state = JSON.parse(row.value) as RoomState;
        this.roomCode = this.state.code;
      } else if (row.key === "moveCounter") {
        this.moveCounter = Number(row.value) || 0;
      } else if (row.key === "sessions") {
        this.sessionToPlayerId = JSON.parse(row.value) as Record<string, string>;
      }
    }
  }

  private saveState(): void {
    if (!this.state) return;
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO room_kv (key, value) VALUES ('state', ?)",
      JSON.stringify(this.state)
    );
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO room_kv (key, value) VALUES ('moveCounter', ?)",
      String(this.moveCounter)
    );
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO room_kv (key, value) VALUES ('sessions', ?)",
      JSON.stringify(this.sessionToPlayerId)
    );
  }

  private ensureState(code?: string): RoomState {
    if (code) {
      this.roomCode = code.toUpperCase();
    }
    if (!this.state) {
      const preset = GRID_PRESETS.classic;
      this.state = {
        code: this.roomCode,
        phase: "lobby",
        gridPreset: preset.id,
        rows: preset.rows,
        cols: preset.cols,
        players: [],
        currentTurnIndex: 0,
        turnNumber: 1,
        board: createEmptyBoard(preset.rows, preset.cols),
        winnerId: null,
        turnSkipAt: null,
      };
    }
    return this.state;
  }

  async getSummary(): Promise<{
    exists: boolean;
    code: string | null;
    phase: RoomState["phase"] | null;
    playerCount: number;
  }> {
    if (!this.state) {
      return { exists: false, code: null, phase: null, playerCount: 0 };
    }
    return {
      exists: true,
      code: this.state.code,
      phase: this.state.phase,
      playerCount: this.state.players.length,
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    if (code) {
      this.roomCode = code.toUpperCase();
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null } satisfies SocketAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== "string") return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.send(ws, { type: "error", message: "Invalid JSON message" });
      return;
    }

    if (!isPlainObject(parsed) || typeof parsed.type !== "string") {
      this.send(ws, { type: "error", message: "Malformed message" });
      return;
    }

    if (parsed.type === "ping") {
      this.send(ws, { type: "pong" });
      return;
    }

    const attachment = (ws.deserializeAttachment() as SocketAttachment | null) ?? {
      playerId: null,
    };

    switch (parsed.type) {
      case "join": {
        if (typeof parsed.sessionId !== "string" || typeof parsed.name !== "string") {
          this.send(ws, { type: "error", message: "Invalid join payload" });
          return;
        }
        const state = this.ensureState();
        await this.handleJoin(ws, state, parsed.sessionId, parsed.name);
        break;
      }
      case "set_grid": {
        if (!this.state || typeof parsed.gridPreset !== "string") return;
        this.handleSetGrid(
          ws,
          this.state,
          attachment.playerId,
          parsed.gridPreset as GridPresetId
        );
        break;
      }
      case "add_bot": {
        if (!this.state) return;
        this.handleAddBot(ws, this.state, attachment.playerId);
        break;
      }
      case "remove_bot": {
        if (!this.state || typeof parsed.playerId !== "string") return;
        this.handleRemoveBot(ws, this.state, attachment.playerId, parsed.playerId);
        break;
      }
      case "remove_player": {
        if (!this.state || typeof parsed.playerId !== "string") return;
        this.handleRemoveOfflinePlayer(
          this.state,
          attachment.playerId,
          parsed.playerId
        );
        break;
      }
      case "start_game": {
        if (!this.state) return;
        await this.handleStartGame(ws, this.state, attachment.playerId);
        break;
      }
      case "place_orb": {
        if (
          !this.state ||
          typeof parsed.row !== "number" ||
          typeof parsed.col !== "number" ||
          !Number.isInteger(parsed.row) ||
          !Number.isInteger(parsed.col)
        ) {
          this.send(ws, { type: "error", message: "Invalid move" });
          return;
        }
        await this.handlePlaceOrb(
          ws,
          this.state,
          attachment.playerId,
          parsed.row,
          parsed.col
        );
        break;
      }
      case "skip_offline_turn": {
        if (!this.state) return;
        await this.handleSkipOfflineTurn(this.state, attachment.playerId);
        break;
      }
      case "restart_game": {
        if (!this.state) return;
        await this.handleRestart(ws, this.state, attachment.playerId);
        break;
      }
      case "voice_state": {
        if (
          !this.state ||
          !attachment.playerId ||
          typeof parsed.joined !== "boolean" ||
          typeof parsed.muted !== "boolean"
        ) {
          return;
        }
        this.handleVoiceState(
          this.state,
          attachment.playerId,
          parsed.joined,
          parsed.muted
        );
        break;
      }
      case "rtc_signal": {
        if (
          !this.state ||
          !attachment.playerId ||
          typeof parsed.to !== "string" ||
          !isValidRtcSignal(parsed.signal)
        ) {
          return;
        }
        this.handleRtcSignal(attachment.playerId, parsed.to, parsed.signal);
        break;
      }
      default:
        this.send(ws, { type: "error", message: "Unknown message type" });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async alarm(): Promise<void> {
    const state = this.state;
    if (!state || state.phase !== "playing") return;

    const current = state.players[state.currentTurnIndex];
    if (!current || current.eliminated) return;

    // 1. CPU bot move
    if (current.isBot) {
      const choice = chooseBotMove(state, current.id);
      if (!choice) return;
      await this.executeMove(state, current.id, choice.row, choice.col);
      return;
    }

    // 2. Offline player turn auto-skip after grace period
    if (!current.connected && state.turnSkipAt && Date.now() >= state.turnSkipAt - 200) {
      await this.advancePastOfflinePlayer(state);
    }
  }

  private async handleJoin(
    ws: WebSocket,
    state: RoomState,
    rawSessionId: string,
    rawName: string
  ): Promise<void> {
    const sessionId = rawSessionId.trim().slice(0, 64);
    const cleanName = rawName.trim().slice(0, 18) || "Player";
    if (!sessionId) {
      this.send(ws, { type: "error", message: "Missing session ID" });
      return;
    }

    const mappedPlayerId = this.sessionToPlayerId[sessionId];
    const existing = mappedPlayerId
      ? state.players.find((p) => p.id === mappedPlayerId && !p.isBot)
      : undefined;

    if (existing) {
      existing.connected = true;
      if (cleanName && state.phase === "lobby") {
        existing.name = cleanName;
      }
      if (
        state.phase === "lobby" &&
        !state.players.some((p) => p.isHost && !p.isBot && p.connected)
      ) {
        for (const p of state.players) p.isHost = false;
        existing.isHost = true;
      }

      // If this player reconnected during their own offline grace timer, cancel skip!
      if (
        state.phase === "playing" &&
        state.players[state.currentTurnIndex]?.id === existing.id &&
        state.turnSkipAt
      ) {
        state.turnSkipAt = null;
        await this.ctx.storage.deleteAlarm();
      }

      ws.serializeAttachment({ playerId: existing.id } satisfies SocketAttachment);
      this.saveState();
      this.send(ws, { type: "welcome", playerId: existing.id, state });
      this.broadcast({ type: "state", state }, ws);
      return;
    }

    // Count active (online + bot) seats in lobby; allow joining if < MAX_PLAYERS
    const activeCount = state.players.filter((p) => p.connected || p.isBot).length;
    if (state.phase === "lobby" && activeCount < MAX_PLAYERS) {
      // If offline players are occupying color slots beyond MAX_PLAYERS, prune oldest offline seat
      if (state.players.length >= MAX_PLAYERS) {
        const offIdx = state.players.findIndex((p) => !p.connected && !p.isBot);
        if (offIdx !== -1) {
          state.players.splice(offIdx, 1);
        }
      }

      const usedColors = new Set(state.players.map((p) => p.color));
      const color =
        PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];

      const hasConnectedHumanHost = state.players.some(
        (p) => p.isHost && !p.isBot && p.connected
      );
      if (!hasConnectedHumanHost) {
        for (const p of state.players) p.isHost = false;
      }

      const publicPlayerId = `p-${crypto.randomUUID().slice(0, 8)}`;
      const newPlayer: Player = {
        id: publicPlayerId,
        name: cleanName,
        color,
        isHost: !hasConnectedHumanHost,
        isBot: false,
        connected: true,
        eliminated: false,
        turnsTaken: 0,
        orbCount: 0,
        voiceJoined: false,
        voiceMuted: false,
      };
      this.sessionToPlayerId[sessionId] = publicPlayerId;
      state.players.push(newPlayer);
      ws.serializeAttachment({ playerId: publicPlayerId } satisfies SocketAttachment);
      this.saveState();
      this.send(ws, { type: "welcome", playerId: publicPlayerId, state });
      this.broadcast({ type: "state", state }, ws);
      return;
    }

    // Spectator fallback
    const spectatorId = `spectator-${crypto.randomUUID().slice(0, 8)}`;
    ws.serializeAttachment({ playerId: spectatorId } satisfies SocketAttachment);
    this.send(ws, { type: "welcome", playerId: spectatorId, state });
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    const state = this.state;
    if (!state) return;
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.playerId) return;

    const player = state.players.find((p) => p.id === attachment.playerId);
    if (!player) return;

    const remaining = this.ctx.getWebSockets().filter((other) => {
      if (other === ws) return false;
      const att = other.deserializeAttachment() as SocketAttachment | null;
      return att?.playerId === player.id;
    });

    if (remaining.length === 0) {
      player.connected = false;
      player.voiceJoined = false;
      player.voiceMuted = false;

      // Transfer host to next connected human player
      if (player.isHost) {
        const nextHost = state.players.find(
          (p) => p.id !== player.id && !p.isBot && p.connected
        );
        if (nextHost) {
          player.isHost = false;
          nextHost.isHost = true;
        }
      }

      // If it is currently this disconnected player's turn in an active match, start grace timer
      if (
        state.phase === "playing" &&
        state.players[state.currentTurnIndex]?.id === player.id
      ) {
        await this.scheduleOfflineTurnSkip(state);
      }

      this.saveState();
      this.broadcast({ type: "state", state });
    }
  }

  private isHost(state: RoomState, playerId: string | null): boolean {
    if (!playerId) return false;
    return state.players.some((p) => p.id === playerId && p.isHost && !p.isBot);
  }

  private handleSetGrid(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null,
    gridPreset: GridPresetId
  ): void {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    if (!Object.prototype.hasOwnProperty.call(GRID_PRESETS, gridPreset)) {
      this.send(ws, { type: "error", message: "Unknown grid preset" });
      return;
    }
    const preset = GRID_PRESETS[gridPreset];
    state.gridPreset = preset.id;
    state.rows = preset.rows;
    state.cols = preset.cols;
    state.board = createEmptyBoard(preset.rows, preset.cols);
    this.saveState();
    this.broadcast({ type: "state", state });
  }

  private handleAddBot(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null
  ): void {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    const activeCount = state.players.filter((p) => p.connected || p.isBot).length;
    if (activeCount >= MAX_PLAYERS) {
      this.send(ws, { type: "error", message: "Room is full (max 4 active players)" });
      return;
    }
    if (state.players.length >= MAX_PLAYERS) {
      const offIdx = state.players.findIndex((p) => !p.connected && !p.isBot);
      if (offIdx !== -1) state.players.splice(offIdx, 1);
    }

    const usedColors = new Set(state.players.map((p) => p.color));
    const color =
      PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
    const botNum = state.players.filter((p) => p.isBot).length + 1;

    state.players.push({
      id: `bot-${crypto.randomUUID().slice(0, 8)}`,
      name: `CPU ${botNum}`,
      color,
      isHost: false,
      isBot: true,
      connected: true,
      eliminated: false,
      turnsTaken: 0,
      orbCount: 0,
      voiceJoined: false,
      voiceMuted: false,
    });

    this.saveState();
    this.broadcast({ type: "state", state });
  }

  private handleRemoveBot(
    _ws: WebSocket,
    state: RoomState,
    playerId: string | null,
    botId: string
  ): void {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    const idx = state.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx === -1) return;
    state.players.splice(idx, 1);
    this.saveState();
    this.broadcast({ type: "state", state });
  }

  private handleRemoveOfflinePlayer(
    state: RoomState,
    hostId: string | null,
    targetId: string
  ): void {
    if (state.phase !== "lobby" || !this.isHost(state, hostId)) return;
    const idx = state.players.findIndex(
      (p) => p.id === targetId && !p.connected && !p.isBot
    );
    if (idx === -1) return;
    state.players.splice(idx, 1);
    this.saveState();
    this.broadcast({ type: "state", state });
  }

  private async handleStartGame(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null
  ): Promise<void> {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    const readyPlayers = state.players.filter((p) => p.connected || p.isBot);
    if (readyPlayers.length < 2) {
      this.send(ws, {
        type: "error",
        message: "Need at least 2 online players (or add a CPU bot) to start",
      });
      return;
    }

    // Only online/bot players enter the active match so offline lobby seats don't block turns
    state.players = readyPlayers;
    state.phase = "playing";
    state.currentTurnIndex = 0;
    state.turnNumber = 1;
    state.winnerId = null;
    state.turnSkipAt = null;
    state.board = createEmptyBoard(state.rows, state.cols);
    for (const p of state.players) {
      p.eliminated = false;
      p.turnsTaken = 0;
      p.orbCount = 0;
    }

    this.saveState();
    this.broadcast({ type: "state", state });
    await this.maybeScheduleNextAction(state, 650);
  }

  private async handleRestart(
    _ws: WebSocket,
    state: RoomState,
    playerId: string | null
  ): Promise<void> {
    if (!this.isHost(state, playerId)) return;
    state.phase = "lobby";
    state.currentTurnIndex = 0;
    state.turnNumber = 1;
    state.winnerId = null;
    state.turnSkipAt = null;
    state.board = createEmptyBoard(state.rows, state.cols);
    for (const p of state.players) {
      p.eliminated = false;
      p.turnsTaken = 0;
      p.orbCount = 0;
    }
    this.saveState();
    await this.ctx.storage.deleteAlarm();
    this.broadcast({ type: "state", state });
  }

  private async handlePlaceOrb(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null,
    row: number,
    col: number
  ): Promise<void> {
    if (!playerId || !canPlaceOrb(state, playerId, row, col)) {
      this.send(ws, { type: "error", message: "Invalid move" });
      return;
    }
    await this.executeMove(state, playerId, row, col);
  }

  private async handleSkipOfflineTurn(
    state: RoomState,
    playerId: string | null
  ): Promise<void> {
    if (state.phase !== "playing" || !this.isHost(state, playerId)) return;
    const current = state.players[state.currentTurnIndex];
    if (!current || current.connected || current.isBot) return;
    await this.advancePastOfflinePlayer(state);
  }

  private async advancePastOfflinePlayer(state: RoomState): Promise<void> {
    const n = state.players.length;
    let nextIdx = -1;
    for (let step = 1; step < n; step++) {
      const idx = (state.currentTurnIndex + step) % n;
      const cand = state.players[idx];
      if (!cand.eliminated && (cand.connected || cand.isBot)) {
        nextIdx = idx;
        break;
      }
    }

    state.turnSkipAt = null;
    if (nextIdx !== -1) {
      state.currentTurnIndex = nextIdx;
      state.turnNumber += 1;
    }
    this.saveState();
    await this.ctx.storage.deleteAlarm();
    this.broadcast({ type: "state", state });
    await this.maybeScheduleNextAction(state, 500);
  }

  private async executeMove(
    state: RoomState,
    playerId: string,
    row: number,
    col: number
  ): Promise<void> {
    const mover = state.players[state.currentTurnIndex];
    const result = applyMove(state, playerId, row, col);

    state.board = result.nextBoard;
    state.players = result.players;
    state.currentTurnIndex = result.nextTurnIndex;
    state.turnNumber += 1;
    state.winnerId = result.winnerId;
    state.phase = result.phase;
    state.turnSkipAt = null;
    this.moveCounter += 1;

    const animationMs = 550 + result.waves.length * 240;
    const nextPlayer = state.players[state.currentTurnIndex];
    if (
      state.phase === "playing" &&
      nextPlayer &&
      !nextPlayer.isBot &&
      !nextPlayer.connected
    ) {
      await this.scheduleOfflineTurnSkip(state);
    }

    this.saveState();
    const moveEvent: MoveEvent = {
      moveId: this.moveCounter,
      playerId,
      color: mover.color,
      row,
      col,
      boardAfterPlace: result.boardAfterPlace,
      waves: result.waves,
      eliminatedPlayerIds: result.eliminatedPlayerIds,
      winnerId: result.winnerId,
    };
    this.broadcastMoveOrState(moveEvent, state);

    if (state.phase === "playing" && nextPlayer?.isBot) {
      await this.maybeScheduleNextAction(state, Math.min(animationMs, 3500));
    }
  }

  private async scheduleOfflineTurnSkip(state: RoomState): Promise<void> {
    const anyOtherOnline = state.players.some(
      (p, idx) =>
        idx !== state.currentTurnIndex &&
        !p.eliminated &&
        (p.connected || p.isBot)
    );
    if (!anyOtherOnline) {
      state.turnSkipAt = null;
      return;
    }
    state.turnSkipAt = Date.now() + OFFLINE_TURN_GRACE_MS;
    await this.ctx.storage.setAlarm(state.turnSkipAt);
  }

  private async maybeScheduleNextAction(
    state: RoomState,
    botDelayMs: number
  ): Promise<void> {
    if (state.phase !== "playing") return;
    const next = state.players[state.currentTurnIndex];
    if (!next || next.eliminated) return;
    if (next.isBot) {
      await this.ctx.storage.setAlarm(Date.now() + botDelayMs);
    } else if (!next.connected) {
      await this.scheduleOfflineTurnSkip(state);
      this.saveState();
      this.broadcast({ type: "state", state });
    }
  }

  private handleVoiceState(
    state: RoomState,
    playerId: string,
    joined: boolean,
    muted: boolean
  ): void {
    const player = state.players.find((p) => p.id === playerId && !p.isBot);
    if (!player) return;
    player.voiceJoined = joined;
    player.voiceMuted = joined ? muted : false;
    this.saveState();
    this.broadcast({ type: "state", state });
  }

  private handleRtcSignal(
    fromId: string,
    toId: string,
    signal: RtcSignalPayload
  ): void {
    if (fromId === toId) return;
    const payload = JSON.stringify({
      type: "rtc_signal",
      from: fromId,
      signal,
    } satisfies ServerMessage);

    for (const socket of this.ctx.getWebSockets()) {
      const att = socket.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId === toId) {
        try {
          socket.send(payload);
        } catch {
          // Ignore closed socket
        }
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed sockets
    }
  }

  private broadcastMoveOrState(move: MoveEvent, state: RoomState): void {
    const movePayload = JSON.stringify({
      type: "move_result",
      move,
      state,
    } satisfies ServerMessage);

    const payload =
      movePayload.length > MAX_WS_PAYLOAD_BYTES
        ? JSON.stringify({ type: "state", state } satisfies ServerMessage)
        : movePayload;

    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(payload);
      } catch {
        // Ignore closed sockets
      }
    }
  }

  private broadcast(msg: ServerMessage, exclude?: WebSocket): void {
    const payload = JSON.stringify(msg);
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === exclude) continue;
      try {
        socket.send(payload);
      } catch {
        // Ignore closed sockets
      }
    }
  }
}
