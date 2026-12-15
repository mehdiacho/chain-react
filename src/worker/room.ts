import { DurableObject } from "cloudflare:workers";
import { applyMove, canPlaceOrb, chooseBotMove, createEmptyBoard } from "../shared/engine";
import {
  GRID_PRESETS,
  PLAYER_COLORS,
  type ClientMessage,
  type GridPresetId,
  type MoveEvent,
  type Player,
  type RoomState,
  type ServerMessage,
} from "../shared/types";

export interface Env {
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
  ASSETS: Fetcher;
}

interface SocketAttachment {
  playerId: string | null;
}

const MAX_PLAYERS = 4;

export class GameRoom extends DurableObject<Env> {
  private state: RoomState | null = null;
  private moveCounter = 0;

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
      .exec<{ value: string }>("SELECT value FROM room_kv WHERE key = 'state'")
      .toArray();
    if (rows.length > 0) {
      this.state = JSON.parse(rows[0].value) as RoomState;
    }
    const moveRows = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM room_kv WHERE key = 'moveCounter'")
      .toArray();
    if (moveRows.length > 0) {
      this.moveCounter = Number(moveRows[0].value) || 0;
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
  }

  private ensureState(code: string): RoomState {
    if (!this.state) {
      const preset = GRID_PRESETS.classic;
      this.state = {
        code: code.toUpperCase(),
        phase: "lobby",
        gridPreset: preset.id,
        rows: preset.rows,
        cols: preset.cols,
        players: [],
        currentTurnIndex: 0,
        turnNumber: 1,
        board: createEmptyBoard(preset.rows, preset.cols),
        winnerId: null,
      };
      this.saveState();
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
    const url = new URL(request.url);
    const code = url.searchParams.get("code") ?? "ROOM";
    this.ensureState(code);

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null } satisfies SocketAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== "string") return;

    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.send(ws, { type: "error", message: "Invalid JSON message" });
      return;
    }

    if (msg.type === "ping") {
      this.send(ws, { type: "pong" });
      return;
    }

    const state = this.ensureState("ROOM");
    const attachment = (ws.deserializeAttachment() as SocketAttachment | null) ?? {
      playerId: null,
    };

    switch (msg.type) {
      case "join":
        this.handleJoin(ws, state, msg.sessionId, msg.name);
        break;
      case "set_grid":
        this.handleSetGrid(ws, state, attachment.playerId, msg.gridPreset);
        break;
      case "add_bot":
        this.handleAddBot(ws, state, attachment.playerId);
        break;
      case "remove_bot":
        this.handleRemoveBot(ws, state, attachment.playerId, msg.playerId);
        break;
      case "start_game":
        await this.handleStartGame(ws, state, attachment.playerId);
        break;
      case "place_orb":
        await this.handlePlaceOrb(ws, state, attachment.playerId, msg.row, msg.col);
        break;
      case "restart_game":
        await this.handleRestart(ws, state, attachment.playerId);
        break;
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async alarm(): Promise<void> {
    const state = this.state;
    if (!state || state.phase !== "playing") return;

    const current = state.players[state.currentTurnIndex];
    if (!current || !current.isBot || current.eliminated) return;

    const choice = chooseBotMove(state, current.id);
    if (!choice) return;

    await this.executeMove(state, current.id, choice.row, choice.col);
  }

  private handleJoin(
    ws: WebSocket,
    state: RoomState,
    rawSessionId: string,
    rawName: string
  ): void {
    const sessionId = rawSessionId.trim().slice(0, 48);
    const cleanName = rawName.trim().slice(0, 18) || "Player";
    if (!sessionId) {
      this.send(ws, { type: "error", message: "Missing session ID" });
      return;
    }

    // Reconnect to existing seat if present
    let player = state.players.find((p) => p.id === sessionId);
    if (player) {
      player.connected = true;
      if (cleanName && state.phase === "lobby") {
        player.name = cleanName;
      }
      ws.serializeAttachment({ playerId: player.id } satisfies SocketAttachment);
      this.saveState();
      this.send(ws, { type: "welcome", playerId: player.id, state });
      this.broadcast({ type: "state", state }, ws);
      return;
    }

    // New player joining in lobby
    if (state.phase === "lobby" && state.players.length < MAX_PLAYERS) {
      const usedColors = new Set(state.players.map((p) => p.color));
      const color =
        PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];

      const hasHumanHost = state.players.some((p) => p.isHost && !p.isBot);
      const newPlayer: Player = {
        id: sessionId,
        name: cleanName,
        color,
        isHost: !hasHumanHost,
        isBot: false,
        connected: true,
        eliminated: false,
        turnsTaken: 0,
        orbCount: 0,
      };
      state.players.push(newPlayer);
      ws.serializeAttachment({ playerId: newPlayer.id } satisfies SocketAttachment);
      this.saveState();
      this.send(ws, { type: "welcome", playerId: newPlayer.id, state });
      this.broadcast({ type: "state", state }, ws);
      return;
    }

    // Spectator fallback (room full or game already in progress)
    ws.serializeAttachment({ playerId: `spectator:${sessionId}` } satisfies SocketAttachment);
    this.send(ws, { type: "welcome", playerId: `spectator:${sessionId}`, state });
  }

  private handleDisconnect(ws: WebSocket): void {
    const state = this.state;
    if (!state) return;
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.playerId) return;

    const player = state.players.find((p) => p.id === attachment.playerId);
    if (!player) return;

    // Check if another socket is still open for this same player
    const remaining = this.ctx.getWebSockets().filter((other) => {
      if (other === ws) return false;
      const att = other.deserializeAttachment() as SocketAttachment | null;
      return att?.playerId === player.id;
    });

    if (remaining.length === 0) {
      player.connected = false;
      this.saveState();
      this.broadcast({ type: "state", state });
    }
  }

  private isHost(state: RoomState, playerId: string | null): boolean {
    if (!playerId) return false;
    return state.players.some((p) => p.id === playerId && p.isHost);
  }

  private handleSetGrid(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null,
    gridPreset: GridPresetId
  ): void {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    const preset = GRID_PRESETS[gridPreset];
    if (!preset) {
      this.send(ws, { type: "error", message: "Unknown grid preset" });
      return;
    }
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
    if (state.players.length >= MAX_PLAYERS) {
      this.send(ws, { type: "error", message: "Room is full (max 4 players)" });
      return;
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

  private async handleStartGame(
    ws: WebSocket,
    state: RoomState,
    playerId: string | null
  ): Promise<void> {
    if (state.phase !== "lobby" || !this.isHost(state, playerId)) return;
    if (state.players.length < 2) {
      this.send(ws, {
        type: "error",
        message: "Need at least 2 players (or add a CPU bot) to start",
      });
      return;
    }

    state.phase = "playing";
    state.currentTurnIndex = 0;
    state.turnNumber = 1;
    state.winnerId = null;
    state.board = createEmptyBoard(state.rows, state.cols);
    for (const p of state.players) {
      p.eliminated = false;
      p.turnsTaken = 0;
      p.orbCount = 0;
    }

    this.saveState();
    this.broadcast({ type: "state", state });
    await this.maybeScheduleBotTurn(state, 650);
  }

  private async handleRestart(
    _ws: WebSocket,
    state: RoomState,
    playerId: string | null
  ): Promise<void> {
    if (!this.isHost(state, playerId)) return;
    await this.ctx.storage.deleteAlarm();
    state.phase = "lobby";
    state.currentTurnIndex = 0;
    state.turnNumber = 1;
    state.winnerId = null;
    state.board = createEmptyBoard(state.rows, state.cols);
    for (const p of state.players) {
      p.eliminated = false;
      p.turnsTaken = 0;
      p.orbCount = 0;
    }
    this.saveState();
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
    this.moveCounter += 1;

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

    this.saveState();
    this.broadcast({ type: "move_result", move: moveEvent, state });

    // Give clients time to watch the explosion cascade before a bot moves
    const animationMs = 550 + result.waves.length * 260;
    await this.maybeScheduleBotTurn(state, Math.min(animationMs, 3500));
  }

  private async maybeScheduleBotTurn(
    state: RoomState,
    delayMs: number
  ): Promise<void> {
    if (state.phase !== "playing") return;
    const next = state.players[state.currentTurnIndex];
    if (next && next.isBot && !next.eliminated) {
      await this.ctx.storage.setAlarm(Date.now() + delayMs);
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed sockets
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
