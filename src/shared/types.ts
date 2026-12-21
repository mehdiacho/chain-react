export type PlayerColor = "red" | "blue" | "emerald" | "amber";

export const PLAYER_COLORS: readonly PlayerColor[] = [
  "red",
  "blue",
  "emerald",
  "amber",
] as const;

/**
 * Braun / Teenage Engineering inspired industrial enamel palette.
 * High-contrast pigment colors designed for a warm matte stone surface.
 */
export const COLOR_PALETTE: Record<
  PlayerColor,
  {
    name: string;
    code: string;
    primary: string;
    light: string;
    dark: string;
    glow: string;
    bg: string;
  }
> = {
  red: {
    name: "Vermilion",
    code: "CH-1",
    primary: "#E63E11",
    light: "#FF8460",
    dark: "#8F2004",
    glow: "rgba(230, 62, 17, 0.28)",
    bg: "rgba(230, 62, 17, 0.11)",
  },
  blue: {
    name: "Cobalt",
    code: "CH-2",
    primary: "#1557D6",
    light: "#6FA3FF",
    dark: "#0B2F7A",
    glow: "rgba(21, 87, 214, 0.28)",
    bg: "rgba(21, 87, 214, 0.11)",
  },
  emerald: {
    name: "Pine",
    code: "CH-3",
    primary: "#0E8558",
    light: "#5BD1A0",
    dark: "#064930",
    glow: "rgba(14, 133, 88, 0.28)",
    bg: "rgba(14, 133, 88, 0.11)",
  },
  amber: {
    name: "Ochre",
    code: "CH-4",
    primary: "#D69000",
    light: "#FFD166",
    dark: "#7E5200",
    glow: "rgba(214, 144, 0, 0.3)",
    bg: "rgba(214, 144, 0, 0.14)",
  },
};

export type GridPresetId = "classic" | "medium" | "large";

export interface GridPreset {
  id: GridPresetId;
  label: string;
  shortLabel: string;
  rows: number;
  cols: number;
  recommended: string;
}

export const GRID_PRESETS: Record<GridPresetId, GridPreset> = {
  classic: {
    id: "classic",
    label: "09 × 06",
    shortLabel: "9×6",
    rows: 9,
    cols: 6,
    recommended: "2P Classic",
  },
  medium: {
    id: "medium",
    label: "10 × 07",
    shortLabel: "10×7",
    rows: 10,
    cols: 7,
    recommended: "2–3P Standard",
  },
  large: {
    id: "large",
    label: "12 × 08",
    shortLabel: "12×8",
    rows: 12,
    cols: 8,
    recommended: "3–4P Arena",
  },
};

export interface Cell {
  ownerId: string | null;
  color: PlayerColor | null;
  count: number;
}

export interface Player {
  id: string;
  name: string;
  color: PlayerColor;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  eliminated: boolean;
  turnsTaken: number;
  orbCount: number;
  voiceJoined?: boolean;
  voiceMuted?: boolean;
}

export type RoomPhase = "lobby" | "playing" | "finished";

export interface RoomState {
  code: string;
  phase: RoomPhase;
  gridPreset: GridPresetId;
  rows: number;
  cols: number;
  players: Player[];
  currentTurnIndex: number;
  turnNumber: number;
  board: Cell[][];
  winnerId: string | null;
  /** Epoch ms when an offline player's turn will automatically be skipped */
  turnSkipAt?: number | null;
}

export interface CellExplosion {
  row: number;
  col: number;
  ownerId: string;
  color: PlayerColor;
  targets: Array<{ row: number; col: number }>;
}

export interface ExplosionWave {
  waveIndex: number;
  explosions: CellExplosion[];
}

export interface MoveEvent {
  moveId: number;
  playerId: string;
  color: PlayerColor;
  row: number;
  col: number;
  boardAfterPlace: Cell[][];
  waves: ExplosionWave[];
  eliminatedPlayerIds: string[];
  winnerId: string | null;
}

export type RtcSignalPayload =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit };

export type ClientMessage =
  | { type: "join"; sessionId: string; name: string }
  | { type: "set_grid"; gridPreset: GridPresetId }
  | { type: "add_bot" }
  | { type: "remove_bot"; playerId: string }
  | { type: "remove_player"; playerId: string }
  | { type: "start_game" }
  | { type: "place_orb"; row: number; col: number }
  | { type: "skip_offline_turn" }
  | { type: "restart_game" }
  | { type: "voice_state"; joined: boolean; muted: boolean }
  | { type: "rtc_signal"; to: string; signal: RtcSignalPayload }
  | { type: "ping" };

export type ServerMessage =
  | { type: "welcome"; playerId: string; state: RoomState }
  | { type: "state"; state: RoomState }
  | { type: "move_result"; move: MoveEvent; state: RoomState }
  | { type: "rtc_signal"; from: string; signal: RtcSignalPayload }
  | { type: "error"; message: string }
  | { type: "pong" };
