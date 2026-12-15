import type {
  Cell,
  CellExplosion,
  ExplosionWave,
  Player,
  PlayerColor,
  RoomState,
} from "./types";

const MAX_WAVES = 400;

export function criticalMass(
  row: number,
  col: number,
  rows: number,
  cols: number
): number {
  let neighbors = 0;
  if (row > 0) neighbors++;
  if (row < rows - 1) neighbors++;
  if (col > 0) neighbors++;
  if (col < cols - 1) neighbors++;
  return neighbors;
}

export function getNeighbors(
  row: number,
  col: number,
  rows: number,
  cols: number
): Array<{ row: number; col: number }> {
  const result: Array<{ row: number; col: number }> = [];
  if (row > 0) result.push({ row: row - 1, col });
  if (row < rows - 1) result.push({ row: row + 1, col });
  if (col > 0) result.push({ row, col: col - 1 });
  if (col < cols - 1) result.push({ row, col: col + 1 });
  return result;
}

export function createEmptyBoard(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      ownerId: null,
      color: null,
      count: 0,
    }))
  );
}

export function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

export function countOrbsByPlayer(board: Cell[][]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of board) {
    for (const cell of row) {
      if (cell.ownerId && cell.count > 0) {
        counts.set(cell.ownerId, (counts.get(cell.ownerId) ?? 0) + cell.count);
      }
    }
  }
  return counts;
}

export function canPlaceOrb(
  state: RoomState,
  playerId: string,
  row: number,
  col: number
): boolean {
  if (state.phase !== "playing") return false;
  if (!Number.isInteger(row) || !Number.isInteger(col)) return false;
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) {
    return false;
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId || activePlayer.eliminated) {
    return false;
  }
  const cell = state.board[row][col];
  return cell.ownerId === null || cell.ownerId === playerId;
}

/**
 * Applies a single ExplosionWave to a board copy (used client-side for
 * compact wave playback without shipping a full board snapshot per wave).
 */
export function applyWaveToBoard(
  board: Cell[][],
  wave: ExplosionWave,
  rows: number,
  cols: number
): Cell[][] {
  const next = cloneBoard(board);
  for (const exp of wave.explosions) {
    const cell = next[exp.row][exp.col];
    const mass = criticalMass(exp.row, exp.col, rows, cols);
    cell.count -= mass;
    if (cell.count <= 0) {
      cell.count = 0;
      cell.ownerId = null;
      cell.color = null;
    }
  }
  for (const exp of wave.explosions) {
    for (const target of exp.targets) {
      const dst = next[target.row][target.col];
      dst.ownerId = exp.ownerId;
      dst.color = exp.color;
      dst.count += 1;
    }
  }
  return next;
}

export interface ApplyMoveResult {
  nextBoard: Cell[][];
  boardAfterPlace: Cell[][];
  waves: ExplosionWave[];
  players: Player[];
  eliminatedPlayerIds: string[];
  winnerId: string | null;
  nextTurnIndex: number;
  phase: "playing" | "finished";
}

export function applyMove(
  state: RoomState,
  playerId: string,
  row: number,
  col: number
): ApplyMoveResult {
  if (!canPlaceOrb(state, playerId, row, col)) {
    throw new Error("Illegal move");
  }

  const players: Player[] = state.players.map((p) => ({ ...p }));
  const moverIndex = state.currentTurnIndex;
  const mover = players[moverIndex];
  const color: PlayerColor = mover.color;
  mover.turnsTaken += 1;

  const board = cloneBoard(state.board);
  const startCell = board[row][col];
  startCell.ownerId = playerId;
  startCell.color = color;
  startCell.count += 1;

  const boardAfterPlace = cloneBoard(board);
  const waves: ExplosionWave[] = [];
  const allHavePlayed = players.every((p) => p.eliminated || p.turnsTaken > 0);

  let waveIndex = 0;
  while (waveIndex < MAX_WAVES) {
    const exploding: Array<{ row: number; col: number; mass: number }> = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const mass = criticalMass(r, c, state.rows, state.cols);
        if (board[r][c].count >= mass) {
          exploding.push({ row: r, col: c, mass });
        }
      }
    }

    if (exploding.length === 0) break;

    const waveExplosions: CellExplosion[] = [];
    const incoming: Array<{ row: number; col: number; ownerId: string; color: PlayerColor }> = [];

    for (const item of exploding) {
      const cell = board[item.row][item.col];
      const cellOwner = cell.ownerId ?? playerId;
      const cellColor = cell.color ?? color;
      const neighbors = getNeighbors(item.row, item.col, state.rows, state.cols);

      cell.count -= item.mass;
      if (cell.count <= 0) {
        cell.count = 0;
        cell.ownerId = null;
        cell.color = null;
      }

      waveExplosions.push({
        row: item.row,
        col: item.col,
        ownerId: cellOwner,
        color: cellColor,
        targets: neighbors,
      });

      for (const n of neighbors) {
        incoming.push({
          row: n.row,
          col: n.col,
          ownerId: cellOwner,
          color: cellColor,
        });
      }
    }

    for (const inc of incoming) {
      const target = board[inc.row][inc.col];
      target.ownerId = inc.ownerId;
      target.color = inc.color;
      target.count += 1;
    }

    waves.push({
      waveIndex,
      explosions: waveExplosions,
    });

    waveIndex++;

    // Stop immediately if only one active player holds orbs (prevents infinite loops)
    if (allHavePlayed) {
      const counts = countOrbsByPlayer(board);
      const ownersWithOrbs = players.filter(
        (p) => !p.eliminated && (counts.get(p.id) ?? 0) > 0
      );
      if (ownersWithOrbs.length <= 1) {
        break;
      }
    }
  }

  // Recompute orb counts & eliminations
  const finalCounts = countOrbsByPlayer(board);
  const eliminatedPlayerIds: string[] = [];

  for (const p of players) {
    p.orbCount = finalCounts.get(p.id) ?? 0;
    if (!p.eliminated && p.turnsTaken > 0 && p.orbCount === 0) {
      p.eliminated = true;
      eliminatedPlayerIds.push(p.id);
    }
  }

  const alivePlayers = players.filter((p) => !p.eliminated);
  let winnerId: string | null = null;
  let phase: "playing" | "finished" = "playing";

  if (alivePlayers.length === 1 && allHavePlayed) {
    winnerId = alivePlayers[0].id;
    phase = "finished";
  }

  // Advance to next alive player
  let nextTurnIndex = moverIndex;
  if (phase === "playing") {
    for (let step = 1; step <= players.length; step++) {
      const idx = (moverIndex + step) % players.length;
      if (!players[idx].eliminated) {
        nextTurnIndex = idx;
        break;
      }
    }
  }

  return {
    nextBoard: board,
    boardAfterPlace,
    waves,
    players,
    eliminatedPlayerIds,
    winnerId,
    nextTurnIndex,
    phase,
  };
}

/**
 * Simple tactical bot heuristic for solo/practice testing.
 */
export function chooseBotMove(
  state: RoomState,
  botId: string
): { row: number; col: number } | null {
  const candidates: Array<{ row: number; col: number; score: number }> = [];

  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (!canPlaceOrb(state, botId, r, c)) continue;

      const cell = state.board[r][c];
      const mass = criticalMass(r, c, state.rows, state.cols);
      const neighbors = getNeighbors(r, c, state.rows, state.cols);

      let score = Math.random() * 2;

      // Corners and edges are strong early positions
      if (mass === 2) score += 6;
      else if (mass === 3) score += 3;

      // Prefer triggering explosions that capture enemy cells
      const willExplode = cell.count + 1 >= mass;
      let enemyNeighbors = 0;
      let criticalEnemyNeighbors = 0;

      for (const n of neighbors) {
        const nc = state.board[n.row][n.col];
        if (nc.ownerId && nc.ownerId !== botId) {
          enemyNeighbors++;
          const nMass = criticalMass(n.row, n.col, state.rows, state.cols);
          if (nc.count === nMass - 1) {
            criticalEnemyNeighbors++;
          }
        }
      }

      if (willExplode && enemyNeighbors > 0) {
        score += 18 + enemyNeighbors * 6 + criticalEnemyNeighbors * 10;
      } else if (willExplode) {
        score += 4;
      } else if (cell.count === mass - 2 && criticalEnemyNeighbors > 0) {
        // Avoid feeding a critical enemy unless we can blow them up first
        score -= 10;
      } else if (cell.ownerId === botId) {
        score += 2.5;
      }

      candidates.push({ row: r, col: c, score });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { row: candidates[0].row, col: candidates[0].col };
}
