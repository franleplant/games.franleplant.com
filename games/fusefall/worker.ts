import module from "./engine.wasm";
import { Engine } from "./engine.ts";
import {
  Controls,
  advance,
  ceremony,
  champion,
  countdown,
  newScore,
  protocol,
  randomSeed,
  roomPattern,
  tally,
  type RoomStatus,
  type Score,
} from "./match.ts";

interface Env {
  ARCADE_ORIGIN: string;
  ROOMS: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
}
type Phase = "lobby" | "playing" | "results";
type Attachment = { seat: number; phase: Phase; ready: number; expires: number; score: Score };
interface Socket extends WebSocket {
  serializeAttachment(data: Attachment): void;
  deserializeAttachment(): Attachment | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
interface Context {
  getWebSockets(): Socket[];
  acceptWebSocket(ws: Socket): void;
  storage: { setAlarm(time: number): Promise<void> };
}

const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    if (
      !origin ||
      (origin !== env.ARCADE_ORIGIN && !(local.test(url.origin) && local.test(origin)))
    )
      return new Response("Forbidden", { status: 403 });
    const match = /^\/fusefall\/room\/([^/]+)\/(create|join)$/.exec(url.pathname);
    if (!match || !roomPattern.test(match[1]) || url.search)
      return new Response("Not found", { status: 404 });
    if (
      request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
      request.headers.get("Sec-WebSocket-Protocol") !== protocol
    )
      return new Response("WebSocket required", { status: 426 });
    return env.ROOMS.getByName(match[1]).fetch(request);
  },
};

function send(ws: Socket, message: RoomStatus) {
  if (ws.readyState === 1) ws.send(JSON.stringify(message));
}
function reject(ws: Socket, reason: string) {
  send(ws, { phase: "error", reason });
  if (ws.readyState === 1) ws.close(4000, reason);
}

// A Durable Object owns one four-seat match. Idle lobbies and scoreboards
// hibernate. A timer runs only from the countdown to the final podium.
export class Garden {
  private ctx: Context;
  private sockets: (Socket | null)[] = [null, null, null, null];
  private phase: Phase = "lobby";
  private ready = 0;
  private score = newScore();
  private expires = 0;
  private engine?: Engine;
  private timer?: ReturnType<typeof setTimeout>;
  private next = 0;
  private actions = new Controls();
  private fast = false;
  private counts = [0, 0, 0, 0];
  private rateStart = 0;
  constructor(ctx: Context) {
    this.ctx = ctx;
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a) continue;
      this.sockets[a.seat] = ws;
      this.ready = a.ready;
      this.phase = a.phase;
      this.score = a.score;
      this.expires = a.expires;
    }
    if (this.phase === "playing") this.close("restart");
  }
  private get present() {
    return this.sockets.reduce((mask, ws, i) => (ws ? mask | (1 << i) : mask), 0);
  }
  async fetch(request: Request) {
    const { 0: client, 1: server } = new WebSocketPair();
    const create = new URL(request.url).pathname.endsWith("/create");
    this.ctx.acceptWebSocket(server);
    if (this.present && this.phase !== "playing" && this.expires <= Date.now())
      this.close("expired");
    const seat = this.sockets.indexOf(null);
    if (create && this.present) reject(server, "used");
    else if (!create && !this.present) reject(server, "missing");
    else if (this.phase !== "lobby") reject(server, "started");
    else if (seat < 0) reject(server, "full");
    else {
      this.sockets[seat] = server;
      this.expires = Date.now() + 240000;
      this.publish();
      await this.ctx.storage.setAlarm(this.expires);
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": protocol },
    } as ResponseInit);
  }
  alarm() {
    if (this.phase !== "playing" && Date.now() >= this.expires) this.close("expired");
  }
  private publish() {
    this.sockets.forEach((ws, seat) => {
      if (!ws || ws.readyState !== 1) return;
      const { ready, phase, score, expires, present } = this;
      ws.serializeAttachment({ seat, phase, ready, score, expires });
      if (phase !== "playing") send(ws, { phase, ready, present, seat, score });
    });
  }
  private broadcast(message: RoomStatus) {
    for (const ws of this.sockets) if (ws) send(ws, message);
  }
  webSocketMessage(ws: Socket, data: string | ArrayBuffer) {
    const seat = this.sockets.indexOf(ws);
    if (seat < 0) return;
    const now = Date.now();
    if (now - this.rateStart >= 1000) {
      this.counts.fill(0);
      this.rateStart = now;
    }
    if (
      ++this.counts[seat] > 60 ||
      (typeof data === "string" ? data.length > 12 : data.byteLength !== 2)
    ) {
      reject(ws, "limit");
      this.leave(ws);
      return;
    }
    if (this.phase === "playing") {
      if (typeof data !== "string") this.actions.receive(seat, data, now);
    } else if (data === "ready" || data === "wait") {
      const previous = this.ready;
      this.ready = data === "ready" ? this.ready | (1 << seat) : this.ready & ~(1 << seat);
      if (previous === this.ready) return;
      if (this.ready === this.present && this.ready & (this.ready - 1)) {
        this.score = newScore();
        this.phase = "playing";
        this.ready = 0;
        this.publish();
        this.startRound();
      } else this.publish();
    }
  }
  private startRound() {
    const seed = randomSeed(),
      bots = 15 ^ this.present;
    // Wrangler supplies precompiled WASM modules. esbuild's browser loader
    // supplies bytes instead, compiled by the browser entry point.
    this.engine = new Engine(module as unknown as WebAssembly.Module);
    this.engine.reset(seed, bots, 1);
    this.actions = new Controls();
    this.actions.last.fill(Date.now());
    this.fast = false;
    this.broadcast({ phase: "round", seed, bots, round: this.score.round });
    this.next = Date.now() + countdown;
    this.schedule();
  }
  private schedule() {
    this.next = Math.max(Date.now() - 100, this.next + 1000 / 15);
    this.timer = setTimeout(() => this.tick(), Math.max(0, this.next - Date.now()));
  }
  private tick() {
    const now = Date.now();
    this.sockets.forEach((ws, i) => {
      if (ws && (ws.readyState !== 1 || now - this.actions.last[i] > 15000)) {
        reject(ws, "timeout");
        this.leave(ws);
      }
    });
    if (!this.engine) return;
    const packet = this.actions.packet(now, 15 ^ this.present, this.fast);
    const winner = advance(this.engine, packet);
    for (const ws of this.sockets) if (ws?.readyState === 1) ws.send(packet);
    if (winner === -2) {
      this.fast = !(this.engine.wasm.alive() & this.present);
      this.schedule();
    } else {
      this.score = tally(this.engine, this.score);
      const finished = champion(this.engine, this.score) >= 0;
      this.broadcast({ phase: "break", winner, score: this.score });
      this.engine = undefined;
      this.timer = setTimeout(() => this.finishRound(finished), ceremony);
    }
  }
  private async finishRound(finished: boolean) {
    if (finished) {
      this.phase = "results";
      this.expires = Date.now() + 180000;
      this.publish();
      await this.ctx.storage.setAlarm(this.expires);
    } else {
      this.score.round++;
      this.startRound();
    }
  }
  webSocketClose(ws: Socket) {
    if (ws.readyState === 2) ws.close(1000, "Left");
    this.leave(ws);
  }
  webSocketError(ws: Socket) {
    this.leave(ws);
  }
  private leave(ws: Socket) {
    const seat = this.sockets.indexOf(ws);
    if (seat < 0) return;
    this.sockets[seat] = null;
    this.ready = 0;
    if (!this.present) this.close("empty");
    else this.publish();
  }
  private close(reason: string) {
    clearTimeout(this.timer);
    for (const ws of this.sockets) if (ws) reject(ws, reason);
    this.sockets.fill(null);
    this.phase = "lobby";
    this.ready = 0;
    this.score = newScore();
    this.engine = undefined;
  }
}
