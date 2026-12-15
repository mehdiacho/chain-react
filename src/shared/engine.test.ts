import { describe, expect, it } from "vitest";
import {
  applyMove,
  applyWaveToBoard,
  canPlaceOrb,
  createEmptyBoard,
  criticalMass,
} from "./engine";
import type { RoomState } from "./types";

function makeState(rows = 4, cols = 4): RoomState {
  return {
    code: "TEST",
    phase: "playing",
    gridPreset: "classic",
    rows,
    cols,
    players: [
      {
        id: "p1",
        name: "Red",
        color: "red",
        isHost: true,
        isBot: false,
        connected: true,
        eliminated: false,
        turnsTaken: 0,
        orbCount: 0,
      },
      {
        id: "p2",
        name: "Blue",
        color: "blue",
        isHost: false,
        isBot: false,
        connected: true,
        eliminated: false,
        turnsTaken: 0,
        orbCount: 0,
      },
    ],
    currentTurnIndex: 0,
    turnNumber: 1,
    board: createEmptyBoard(rows, cols),
    winnerId: null,
  };
}

describe("Chain React engine", () => {
  it("computes critical mass for corners, edges, and interior", () => {
    expect(criticalMass(0, 0, 9, 6)).toBe(2);
    expect(criticalMass(8, 5, 9, 6)).toBe(2);
    expect(criticalMass(0, 3, 9, 6)).toBe(3);
    expect(criticalMass(4, 0, 9, 6)).toBe(3);
    expect(criticalMass(4, 3, 9, 6)).toBe(4);
  });

  it("prevents placing on an opponent cell", () => {
    const state = makeState();
    state.board[1][1] = { ownerId: "p2", color: "blue", count: 1 };
    expect(canPlaceOrb(state, "p1", 1, 1)).toBe(false);
    expect(canPlaceOrb(state, "p1", 0, 0)).toBe(true);
  });

  it("explodes a corner at 2 orbs and converts adjacent opponent cells", () => {
    const state = makeState();
    state.players[0].turnsTaken = 1;
    state.players[1].turnsTaken = 1;
    state.board[0][0] = { ownerId: "p1", color: "red", count: 1 };
    state.board[0][1] = { ownerId: "p2", color: "blue", count: 1 };
    state.board[3][3] = { ownerId: "p2", color: "blue", count: 1 };

    const res = applyMove(state, "p1", 0, 0);

    expect(res.waves).toHaveLength(1);
    expect(res.nextBoard[0][0].count).toBe(0);
    expect(res.nextBoard[0][0].ownerId).toBeNull();
    // Opponent cell at (0,1) converted to p1 and incremented to 2
    expect(res.nextBoard[0][1]).toEqual({
      ownerId: "p1",
      color: "red",
      count: 2,
    });
    // Empty cell at (1,0) claimed by p1
    expect(res.nextBoard[1][0]).toEqual({
      ownerId: "p1",
      color: "red",
      count: 1,
    });
    expect(res.winnerId).toBeNull();
  });

  it("cascades across multiple waves and eliminates opponent", () => {
    const state = makeState(3, 3);
    state.players[0].turnsTaken = 1;
    state.players[1].turnsTaken = 1;
    // Corner (0,0) has 1 red; edge (0,1) has 2 blue; corner (0,2) has 1 blue
    state.board[0][0] = { ownerId: "p1", color: "red", count: 1 };
    state.board[0][1] = { ownerId: "p2", color: "blue", count: 2 };
    state.board[0][2] = { ownerId: "p2", color: "blue", count: 1 };

    const res = applyMove(state, "p1", 0, 0);

    // Wave 0: (0,0) explodes -> (0,1) becomes 3 red (edge critical mass = 3)
    // Wave 1: (0,1) explodes -> (0,2) becomes 2 red (corner critical mass = 2) -> all blue gone!
    expect(res.waves.length).toBeGreaterThanOrEqual(2);
    expect(res.eliminatedPlayerIds).toEqual(["p2"]);
    expect(res.winnerId).toBe("p1");
    expect(res.phase).toBe("finished");

    // Replaying waves client-side via applyWaveToBoard matches server nextBoard exactly
    let replayed = res.boardAfterPlace;
    for (const wave of res.waves) {
      replayed = applyWaveToBoard(replayed, wave, 3, 3);
    }
    expect(replayed).toEqual(res.nextBoard);
  });

  it("rejects non-integer coordinates in canPlaceOrb", () => {
    const state = makeState();
    expect(canPlaceOrb(state, "p1", 1.5, 0)).toBe(false);
    expect(canPlaceOrb(state, "p1", Number.NaN, 0)).toBe(false);
  });
});
