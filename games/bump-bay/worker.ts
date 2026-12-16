import { applyAction, enter, roles, roomPattern, view } from "./room.ts";
import type { Room, Role, Shot, Message } from "./room.ts";
import type { Pair, Side } from "./game.ts";

// Narrow runtime bindings keep the arcade's DOM and Node TS project independent
// of the Workers global declarations. No Worker code enters the browser bundle.
type Attachment = { room: Room; side: Side };
interface Socket extends WebSocket {
  serializeAttachment(value: Attachment): void;
  deserializeAttachment(): Attachment | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
interface Context {
  acceptWebSocket(socket: Socket): void;
  getWebSockets(): Socket[];
}
interface Env {
  BAYS: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
  ARCADE_ORIGIN: string;
}
const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export default {
  fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    if (
      !origin ||
      (origin !== env.ARCADE_ORIGIN && !(local.test(url.origin) && local.test(origin)))
    )
      return new Response("Forbidden", { status: 403 });
    const [, base, code, role, ...rest] = url.pathname.replace(/^\/bump-bay\//, "/").split("/");
    if (base !== "room" || !roomPattern.test(code) || !roles.includes(role as Role) || rest.length)
      return new Response("Not found", { status: 404 });
    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required", { status: 426 });
    if (!/^bay-v1,\s*key\.[a-f0-9]{32}$/.test(request.headers.get("Sec-WebSocket-Protocol") ?? ""))
      return new Response("Bad handshake", { status: 400 });
    return env.BAYS.getByName(code).fetch(request);
  },
};

function send(ws: Socket, msg: Message) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

// The two accepted sockets carry identical private snapshots. Hibernation
// restores them via getWebSockets. There is no database or timer to clean up.
export class Bay {
  private ctx: Context;
  private room?: Room;
  private sockets: Pair<Socket | null> = [null, null];
  constructor(ctx: Context) {
    this.ctx = ctx;
    for (const ws of ctx.getWebSockets()) {
      const saved = ws.deserializeAttachment();
      if (saved && ws.readyState === 1) {
        this.room = saved.room;
        this.sockets[saved.side] = ws;
      }
    }
  }
  fetch(request: Request) {
    const role = new URL(request.url).pathname.split("/").at(-1) as Role;
    const key = request.headers.get("Sec-WebSocket-Protocol")!.split("key.")[1];
    const { 0: client, 1: server } = new WebSocketPair();
    const result = enter(this.room, role, key);
    this.ctx.acceptWebSocket(server);
    if (typeof result === "string") {
      send(server, { type: "error", message: result });
      server.close(1000, "Unavailable");
    } else {
      this.room = result.room;
      const previous = this.sockets[result.side];
      this.sockets[result.side] = server;
      if (previous) {
        send(previous, { type: "error", message: "Your float is open in another tab." });
        previous.close(1000, "Reconnected elsewhere");
      }
      this.broadcast();
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": "bay-v1" },
    } as ResponseInit);
  }
  private broadcast(shot?: Shot) {
    const room = this.room;
    if (!room) return;
    const connected: Pair<boolean> = [
      this.sockets[0]?.readyState === 1,
      this.sockets[1]?.readyState === 1,
    ];
    for (const side of [0, 1] as const) {
      const ws = this.sockets[side];
      if (ws && connected[side]) {
        ws.serializeAttachment({ room, side });
        send(ws, view(room, side, connected, shot));
      }
    }
  }
  webSocketMessage(ws: Socket, raw: string | ArrayBuffer) {
    const side = this.sockets.indexOf(ws);
    if (side < 0 || !this.room || typeof raw !== "string" || raw.length > 256) return;
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      return;
    }
    const result = applyAction(this.room, side as Side, input);
    if (result === "leave") {
      for (const socket of this.sockets)
        if (socket) {
          if (socket !== ws)
            send(socket, {
              type: "error",
              message: "Your rival left the bay. Start a new room to play again.",
            });
          socket.close(1000, "Match ended");
        }
      this.room = undefined;
      this.sockets = [null, null];
    } else if (result) this.broadcast(result === "update" ? undefined : result);
  }
  webSocketClose(ws: Socket) {
    if (ws.readyState < 2) ws.close(1000, "Disconnected");
    const side = this.sockets.indexOf(ws);
    if (side < 0) return;
    this.sockets[side as Side] = null;
    if (!this.sockets[0] && !this.sockets[1]) this.room = undefined;
    else this.broadcast();
  }
  webSocketError(ws: Socket) {
    this.webSocketClose(ws);
  }
}
