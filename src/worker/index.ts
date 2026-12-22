import { renderGamesHubHtml } from "./hub";
import { GameRoom, type Env } from "./room";

export { GameRoom };

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BASE_PREFIX = "/chain-react";

function generateRoomCode(length = 4): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function normalizeCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 3 || cleaned.length > 8) return null;
  return cleaned;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Forward /redline and /redline/* (including WebSockets) to the standalone redline Worker
    if (
      (url.pathname === "/redline" || url.pathname.startsWith("/redline/")) &&
      env.REDLINE
    ) {
      return env.REDLINE.fetch(request);
    }

    // Forward /lanternkeep and /lanternkeep/* (including WebSockets) to the standalone lanternkeep Worker
    if (
      (url.pathname === "/lanternkeep" ||
        url.pathname.startsWith("/lanternkeep/")) &&
      env.LANTERNKEEP
    ) {
      return env.LANTERNKEEP.fetch(request);
    }

    // Forward /shunt and /shunt/* (including WebSockets) to the standalone shunt Worker
    if (
      (url.pathname === "/shunt" || url.pathname.startsWith("/shunt/")) &&
      env.SHUNT
    ) {
      return env.SHUNT.fetch(request);
    }

    // Serve the Games Hub landing page at /
    if (url.pathname === "/") {
      return new Response(renderGamesHubHtml(), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }

    // Redirect bare /chain-react to /chain-react/
    if (url.pathname === BASE_PREFIX) {
      const target = new URL(`${BASE_PREFIX}/${url.search}`, url.origin);
      return Response.redirect(target.toString(), 302);
    }

    // Strip /chain-react prefix for unified API + asset routing
    const strippedPath = url.pathname.startsWith(`${BASE_PREFIX}/`)
      ? url.pathname.slice(BASE_PREFIX.length)
      : url.pathname;

    // POST /api/rooms -> create a new room code
    if (strippedPath === "/api/rooms" && request.method === "POST") {
      const code = generateRoomCode(4);
      return Response.json({ code });
    }

    // GET /api/rooms/:code/ws -> connect to Durable Object WebSocket
    const wsMatch = strippedPath.match(/^\/api\/rooms\/([^/]+)\/ws$/);
    if (wsMatch) {
      const code = normalizeCode(wsMatch[1]);
      if (!code) {
        return new Response("Invalid room code", { status: 400 });
      }
      const stub = env.GAME_ROOM.getByName(code);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set("code", code);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    // GET /api/rooms/:code -> lightweight room status
    const infoMatch = strippedPath.match(/^\/api\/rooms\/([^/]+)$/);
    if (infoMatch && request.method === "GET") {
      const code = normalizeCode(infoMatch[1]);
      if (!code) {
        return Response.json({ error: "Invalid room code" }, { status: 400 });
      }
      const stub = env.GAME_ROOM.getByName(code);
      const summary = await stub.getSummary();
      return Response.json(summary);
    }

    // Any unmatched /api/* route must 404 (never fall through to SPA index.html)
    if (strippedPath.startsWith("/api/")) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    // Serve Vite static assets with /chain-react prefix stripped
    if (env.ASSETS) {
      const assetUrl = new URL(request.url);
      assetUrl.pathname = strippedPath;
      return env.ASSETS.fetch(new Request(assetUrl.toString(), request));
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
