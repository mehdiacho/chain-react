import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ClientMessage, ServerMessage } from "../shared/types";

const PORT = 8791;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const WS_BASE = `ws://127.0.0.1:${PORT}`;

async function waitForServer(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for wrangler dev at ${url}`);
}

class TestClient {
  private ws: WebSocket;
  private queue: ServerMessage[] = [];
  private waiters: Array<(msg: ServerMessage) => void> = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      if (typeof ev.data !== "string") return;
      const parsed = JSON.parse(ev.data) as ServerMessage;
      const waiter = this.waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        this.queue.push(parsed);
      }
    });
  }

  static async connect(code: string): Promise<TestClient> {
    const ws = new WebSocket(`${WS_BASE}/chain-react/api/rooms/${code}/ws`);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", (e) => reject(e), { once: true });
    });
    return new TestClient(ws);
  }

  send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  sendRaw(raw: string): void {
    this.ws.send(raw);
  }

  async nextMessage(timeoutMs = 5000): Promise<ServerMessage> {
    if (this.queue.length > 0) {
      return this.queue.shift()!;
    }
    return new Promise<ServerMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(onMsg);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error("Timed out waiting for WebSocket message"));
      }, timeoutMs);
      const onMsg = (msg: ServerMessage) => {
        clearTimeout(timer);
        resolve(msg);
      };
      this.waiters.push(onMsg);
    });
  }

  async nextOfType<T extends ServerMessage["type"]>(
    type: T,
    timeoutMs = 5000
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const msg = await this.nextMessage(Math.max(100, deadline - Date.now()));
      if (msg.type === type) {
        return msg as Extract<ServerMessage, { type: T }>;
      }
    }
    throw new Error(`Did not receive message of type "${type}"`);
  }

  close(): void {
    this.ws.close();
  }
}

describe("Chain React full-stack Worker + Durable Object journey", () => {
  let proc: ChildProcess | null = null;

  beforeAll(async () => {
    proc = spawn(
      process.platform === "win32" ? "npx.cmd" : "npx",
      [
        "wrangler",
        "dev",
        "--port",
        String(PORT),
        "--local",
        "--persist-to",
        ".wrangler/test-state",
      ],
      {
        stdio: "ignore",
        shell: process.platform === "win32",
      }
    );
    await waitForServer(`${BASE_URL}/`);
  }, 30_000);

  afterAll(() => {
    if (proc && !proc.killed) {
      if (process.platform === "win32" && proc.pid) {
        spawn("taskkill", ["/pid", String(proc.pid), "/f", "/t"]);
      } else {
        proc.kill("SIGTERM");
      }
    }
  });

  it("serves Games Hub at /, redirects /chain-react, returns 404 on unknown /api/*, and avoids SQLite allocation on non-WS /ws GET", async () => {
    const hubRes = await fetch(`${BASE_URL}/`);
    expect(hubRes.status).toBe(200);
    const hubHtml = await hubRes.text();
    expect(hubHtml).toContain("CHAIN REACT");
    expect(hubHtml).toContain("/chain-react/");

    const redirRes = await fetch(`${BASE_URL}/chain-react`, {
      redirect: "manual",
    });
    expect(redirRes.status).toBe(302);
    expect(redirRes.headers.get("location")).toContain("/chain-react/");

    // Unmatched API routes return 404 (not SPA 200)
    const missingApi = await fetch(`${BASE_URL}/chain-react/api/nonexistent`);
    expect(missingApi.status).toBe(404);

    // Plain HTTP GET to /ws returns 426 without persisting a room
    const badWs = await fetch(`${BASE_URL}/chain-react/api/rooms/NOPE99/ws`);
    expect(badWs.status).toBe(426);
    const summaryRes = await fetch(`${BASE_URL}/chain-react/api/rooms/NOPE99`);
    const summary = (await summaryRes.json()) as { exists: boolean };
    expect(summary.exists).toBe(false);
  });

  it("enforces secret sessionId isolation, payload validation, host transfer, turn order, elimination, and persistence", async () => {
    const createRes = await fetch(`${BASE_URL}/chain-react/api/rooms`, {
      method: "POST",
    });
    expect(createRes.status).toBe(200);
    const { code } = (await createRes.json()) as { code: string };
    expect(code).toMatch(/^[A-Z0-9]{4}$/);

    // 1. P1 joins; public playerId must NOT leak the private sessionId
    const p1 = await TestClient.connect(code);
    p1.send({ type: "join", sessionId: "secret-alice", name: "Alice" });
    const w1 = await p1.nextOfType("welcome");
    expect(w1.playerId).not.toBe("secret-alice");
    expect(w1.state.players[0].id).toBe(w1.playerId);
    expect(w1.state.players[0].isHost).toBe(true);
    const alicePublicId = w1.playerId;

    // 2. Attacker tries to hijack Alice's seat using Alice's public playerId
    const attacker = await TestClient.connect(code);
    attacker.send({ type: "join", sessionId: alicePublicId, name: "Mallory" });
    const [wAttacker] = await Promise.all([
      attacker.nextOfType("welcome"),
      p1.nextOfType("state"),
    ]);
    expect(wAttacker.playerId).not.toBe(alicePublicId);
    expect(wAttacker.state.players[1].isHost).toBe(false);
    const bobPublicId = wAttacker.playerId;

    // 3. Malformed WS payloads return clean errors without crashing the DO
    attacker.sendRaw("null");
    expect((await attacker.nextOfType("error")).message).toMatch(/malformed/i);
    attacker.sendRaw('{"type":"join","sessionId":123,"name":null}');
    expect((await attacker.nextOfType("error")).message).toMatch(/invalid join/i);
    attacker.sendRaw('{"type":"place_orb","row":1.5,"col":0}');
    expect((await attacker.nextOfType("error")).message).toMatch(/invalid move/i);
    attacker.sendRaw('{"type":"place_orb","row":"0","col":"0"}');
    expect((await attacker.nextOfType("error")).message).toMatch(/invalid move/i);

    // 4. Non-host cannot start game or change grid
    attacker.send({ type: "set_grid", gridPreset: "large" });
    attacker.send({ type: "start_game" });
    await new Promise((r) => setTimeout(r, 120));
    const midSummary = (await (
      await fetch(`${BASE_URL}/chain-react/api/rooms/${code}`)
    ).json()) as { phase: string };
    expect(midSummary.phase).toBe("lobby");

    // 5. Host starts game
    p1.send({ type: "start_game" });
    const [s1, s2] = await Promise.all([
      p1.nextOfType("state"),
      attacker.nextOfType("state"),
    ]);
    expect(s1.state.phase).toBe("playing");
    expect(s2.state.phase).toBe("playing");

    // 6. Out-of-turn & out-of-bounds rejected
    attacker.send({ type: "place_orb", row: 0, col: 0 });
    expect((await attacker.nextOfType("error")).message).toMatch(/invalid move/i);
    p1.send({ type: "place_orb", row: 99, col: -1 });
    expect((await p1.nextOfType("error")).message).toMatch(/invalid move/i);

    // 7. Play turns through explosion & elimination
    p1.send({ type: "place_orb", row: 0, col: 0 });
    await Promise.all([
      p1.nextOfType("move_result"),
      attacker.nextOfType("move_result"),
    ]);

    // P2 cannot place on P1's cell
    attacker.send({ type: "place_orb", row: 0, col: 0 });
    expect((await attacker.nextOfType("error")).message).toMatch(/invalid move/i);

    // P2 places at (0,1)
    attacker.send({ type: "place_orb", row: 0, col: 1 });
    await Promise.all([
      p1.nextOfType("move_result"),
      attacker.nextOfType("move_result"),
    ]);

    // P1 places at (0,0) -> corner explodes -> P2 eliminated -> P1 wins!
    p1.send({ type: "place_orb", row: 0, col: 0 });
    const winMove = await p1.nextOfType("move_result");
    expect(winMove.move.waves.length).toBeGreaterThanOrEqual(1);
    expect(winMove.move.eliminatedPlayerIds).toEqual([bobPublicId]);
    expect(winMove.state.winnerId).toBe(alicePublicId);
    expect(winMove.state.phase).toBe("finished");

    // 8. Spectator joining finished room gets spectator-* id
    const spec = await TestClient.connect(code);
    spec.send({ type: "join", sessionId: "secret-spec", name: "Watcher" });
    const wSpec = await spec.nextOfType("welcome");
    expect(wSpec.playerId.startsWith("spectator-")).toBe(true);
    expect(wSpec.state.players).toHaveLength(2);

    // 9. Host restarts to lobby, then disconnects -> host transfers to P2!
    p1.send({ type: "restart_game" });
    await Promise.all([
      p1.nextOfType("state"),
      attacker.nextOfType("state"),
    ]);

    p1.close();
    const afterHostLeft = await attacker.nextOfType("state");
    const bobAfter = afterHostLeft.state.players.find((p) => p.id === bobPublicId);
    expect(bobAfter?.isHost).toBe(true);

    // 10. Host cannot start match with only 1 online + 1 offline player
    attacker.send({ type: "start_game" });
    const startErr = await attacker.nextOfType("error");
    expect(startErr.message).toMatch(/2 online players/i);

    // 11. Reconnect Alice, test voice_state + rtc_signal relay
    const p1Back = await TestClient.connect(code);
    p1Back.send({ type: "join", sessionId: "secret-alice", name: "Alice" });
    await Promise.all([
      p1Back.nextOfType("welcome"),
      attacker.nextOfType("state"),
    ]);

    p1Back.send({ type: "voice_state", joined: true, muted: false });
    const voiceUpdate = await attacker.nextOfType("state");
    expect(
      voiceUpdate.state.players.find((p) => p.id === alicePublicId)?.voiceJoined
    ).toBe(true);

    p1Back.send({
      type: "rtc_signal",
      to: bobPublicId,
      signal: { kind: "offer", sdp: "v=0-test-sdp" },
    });
    const relayed = await attacker.nextOfType("rtc_signal");
    expect(relayed.from).toBe(alicePublicId);
    expect(relayed.signal.kind).toBe("offer");

    p1Back.close();
    attacker.close();
    spec.close();
  }, 25_000);
});
