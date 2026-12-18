import wasm from "./engine.wasm";
import { createSim, readState, type Input, type Simulation } from "./sim.ts";
import { difficultyOf, parseInput, protocol, roomPattern, type RoomInfo } from "./network.ts";

type Side = RoomInfo["side"];
type Phase = Exclude<RoomInfo["status"], "error">;
type Attachment = {
  side: Side;
  phase: Phase;
  ready: boolean;
  expires: number;
  difficulty: 0 | 1 | 2;
};
interface Socket extends WebSocket {
  serializeAttachment(data: Attachment): void;
  deserializeAttachment(): Attachment | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
interface Context {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
  storage: { setAlarm(time: number): Promise<void> };
}
interface Env {
  ROOMS: { getByName(code: string): { fetch(request: Request): Promise<Response> } };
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
    const [, game, base, code, role, ...rest] = url.pathname.split("/");
    if (
      game !== "stormline" ||
      base !== "room" ||
      !roomPattern.test(code) ||
      (role !== "create" && role !== "join") ||
      rest.length
    )
      return new Response("Not found", { status: 404 });
    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required", { status: 426 });
    if (request.headers.get("Sec-WebSocket-Protocol") !== protocol)
      return new Response("Bad handshake", { status: 400 });
    return env.ROOMS.getByName(code).fetch(request);
  },
};

const idle = () => ({ x: 0, y: 0, dash: false, overload: false });
const sides = [0, 1] as const;
const left = "Your wingmate disconnected. Create a new room to fly again.";
const expired = "Room expired. Create a new one to fly again.";

function disconnect(ws: Socket, message: string) {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify({ status: "error", message }));
  ws.close(4000, message);
}

// Lobby and rematch screens can hibernate. Only a running match has a tick
// timer and a live WASM instance. Each room accepts exactly two sockets.
export class Squadron {
  private ctx: Context;
  private sockets: [Socket?, Socket?] = [];
  private phase: Phase = "lobby";
  private difficulty: Attachment["difficulty"] = 0;
  private ready: [boolean, boolean] = [false, false];
  private expires = 0;
  private sim?: Simulation;
  private timer?: ReturnType<typeof setTimeout>;
  private next = 0;
  private controls: [Input, Input] = [idle(), idle()];
  private lastInput = [0, 0];
  private rateStart = 0;
  private received = [0, 0];

  constructor(ctx: Context) {
    this.ctx = ctx;
    for (const ws of ctx.getWebSockets()) {
      const saved = ws.deserializeAttachment();
      if (!saved) continue;
      this.sockets[saved.side] = ws;
      this.ready[saved.side] = saved.ready;
      this.phase = saved.phase;
      this.expires = saved.expires;
      this.difficulty = saved.difficulty;
    }
    // A runtime restart mid-match must never resume with a different world.
    if (this.phase === "playing") this.end("Room restarted. Create a new room to fly again.");
  }

  async fetch(request: Request) {
    const path = new URL(request.url).pathname;
    const side = path.endsWith("/create") ? 0 : 1;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.sim && Date.now() >= this.expires && this.sockets[0]) this.end(expired);
    if (side === 1 && !this.sockets[0]) {
      disconnect(server, "Room not found. Check your code or ask for a new invite.");
    } else if (this.sockets[side]) {
      disconnect(
        server,
        side === 0 ? "Code in use. Try a new room." : "Room full. Both pilots are aboard.",
      );
    } else {
      this.sockets[side] = server;
      this.difficulty = difficultyOf(path.split("/")[3]);
      await this.waitForPilots();
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": protocol },
    } as ResponseInit);
  }

  private async waitForPilots() {
    this.expires = Date.now() + 180_000;
    this.broadcast();
    await this.ctx.storage.setAlarm(this.expires);
  }

  alarm() {
    if (!this.sim && Date.now() >= this.expires) this.end(expired);
  }

  private broadcast() {
    for (const side of sides) {
      const ws = this.sockets[side];
      if (!ws || ws.readyState !== 1) continue;
      ws.serializeAttachment({
        side,
        phase: this.phase,
        ready: this.ready[side],
        expires: this.expires,
        difficulty: this.difficulty,
      });
      const info: RoomInfo = {
        side,
        status: this.phase,
        ready: this.ready,
        connected: [!!this.sockets[0], !!this.sockets[1]],
        message: "",
      };
      ws.send(JSON.stringify(info));
    }
  }

  webSocketMessage(ws: Socket, data: string | ArrayBuffer) {
    const side = this.sockets.indexOf(ws);
    if (side < 0) return;
    const now = Date.now();
    if (now - this.rateStart >= 1000) {
      this.rateStart = now;
      this.received = [0, 0];
    }
    if (++this.received[side] > 80) return this.end("Too many requests. Create a new room.");
    if (typeof data !== "string") return;
    if (data === "leave") return this.end(left);
    if (!this.sim) {
      if (data !== "ready" || this.ready[side]) return;
      this.ready[side] = true;
      if (this.ready[0] && this.ready[1]) {
        this.phase = "playing";
        this.ready = [false, false];
        this.controls = [idle(), idle()];
        this.lastInput = [now, now];
        this.sim = createSim(wasm, undefined, this.difficulty);
        this.next = now;
        this.sendFrame(this.sim.bytes());
        this.schedule();
      }
      this.broadcast();
      return;
    }
    const action = parseInput(data);
    if (!action) return;
    this.lastInput[side] = now;
    // Multiple input packets can arrive in one tick. Keep the last direction
    // but consume every pending action bit once.
    action.dash ||= this.controls[side].dash;
    action.overload ||= this.controls[side].overload;
    this.controls[side] = action;
  }

  private sendFrame(bytes: Uint8Array<ArrayBuffer>) {
    for (const ws of this.sockets) {
      if (ws?.readyState !== 1) return this.end(left);
      ws.send(bytes);
    }
  }

  private schedule() {
    // Three fixed steps per packet. Correct short timer drift and drop the
    // backlog after a longer stall to avoid simulating entire seconds at once.
    this.next = Math.max(this.next + 50, Date.now() - 100);
    this.timer = setTimeout(() => this.tick(), Math.max(0, this.next - Date.now()));
  }

  private async tick() {
    if (!this.sim) return;
    const now = Date.now();
    for (const side of sides) {
      if (now - this.lastInput[side] > 15000)
        return this.end("Pilot timed out. Create a new room.");
      if (now - this.lastInput[side] > 500) this.controls[side] = idle();
    }
    for (let i = 0; i < 3; i++) {
      this.sim.advance(...this.controls);
      for (const p of this.controls) p.dash = p.overload = false;
    }
    const frame = this.sim.bytes();
    this.sendFrame(frame);
    if (!this.sim) return;
    if (readState(frame.buffer).status === "playing") {
      this.schedule();
    } else {
      this.sim = undefined;
      this.phase = "ended";
      await this.waitForPilots();
    }
  }

  private end(message: string) {
    clearTimeout(this.timer);
    for (const ws of this.sockets) if (ws) disconnect(ws, message);
    this.sockets = [];
    this.ready = [false, false];
    this.phase = "lobby";
    this.sim = undefined;
  }

  webSocketClose(ws: Socket) {
    if (ws.readyState === 2) ws.close(1000, "Disconnected");
    if (this.sockets.includes(ws)) this.end(left);
  }

  webSocketError(ws: Socket) {
    this.webSocketClose(ws);
  }
}
