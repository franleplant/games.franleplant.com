import wasm from "./engine.wasm";
import { createSim, readState, type Input, type Simulation } from "./sim.ts";
import {
  applyVote,
  dailyMission,
  difficultyOf,
  legacyProtocol,
  newLobby,
  parseInput,
  protocol,
  roomPattern,
  type RoomInfo,
} from "./network.ts";

type Side = RoomInfo["side"];
type Phase = Exclude<RoomInfo["status"], "error">;
type Attachment = {
  side: Side;
  phase: Phase;
  ready: boolean;
  expires: number;
  difficulty: number;
  // Missing on hibernating V1 sockets created before the campaign release.
  legacy?: boolean;
  kit?: number;
  next?: boolean;
  won?: boolean;
};
interface Socket extends WebSocket {
  accept(): void;
  serializeAttachment(data: Attachment): void;
  deserializeAttachment(): Attachment | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
interface Context {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
  storage: { setAlarm(time: number): Promise<void> };
}
type Namespace = { getByName(code: string): { fetch(request: Request): Promise<Response> } };
interface Env {
  ROOMS: Namespace;
  MATCHES: Namespace;
  ARCADE_ORIGIN: string;
}

const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const seatKey = new RegExp("^" + protocol + ",\\s*key\\.([a-f0-9]{32})$");
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    if (
      !origin ||
      (origin !== env.ARCADE_ORIGIN && !(local.test(url.origin) && local.test(origin)))
    )
      return new Response("Forbidden", { status: 403 });
    const [, game, base, code, role, ...rest] = url.pathname.split("/");
    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required", { status: 426 });
    const version = request.headers.get("Sec-WebSocket-Protocol");
    if (url.pathname === "/stormline/room/daily" && version === protocol && !url.search)
      return env.MATCHES.getByName("daily").fetch(request);
    if (
      game !== "stormline" ||
      base !== "room" ||
      (!roomPattern.test(code) && code !== "pair") ||
      (role !== "create" && role !== "join") ||
      rest.length
    )
      return new Response("Not found", { status: 404 });
    if (url.search && (version === legacyProtocol || !/^\?kit=[0-5]$/.test(url.search)))
      return new Response("Bad kit", { status: 400 });
    if (code === "pair") {
      const token = seatKey.exec(version ?? "")?.[1];
      if (!token) return new Response("Seat required", { status: 403 });
      const auth = await env.MATCHES.getByName("daily").fetch(
        new Request("https://queue.internal/" + role, {
          method: "POST",
          body: token,
        }),
      );
      if (!auth.ok) return new Response("Seat unavailable", { status: 403 });
      const { pair, mission } = (await auth.json()) as { pair: string; mission: number };
      // Only this Worker can contact a Squadron stub. Discard the single-use
      // token before forwarding the upgrade to the reserved room.
      url.searchParams.set("mission", String(mission));
      const seat = new Request(url, request);
      seat.headers.set("Sec-WebSocket-Protocol", protocol);
      return env.ROOMS.getByName("daily:" + pair).fetch(seat);
    }
    if (version !== protocol && version !== legacyProtocol)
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

type Seeker = {
  socket: Socket;
  expires: number;
  timer?: ReturnType<typeof setTimeout>;
  mission: number;
  stage: "waiting" | "held" | "invited" | "reserved" | "closed";
  other?: Seeker;
  pair?: string;
  ticket?: string;
  host?: boolean;
};
const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

// This queue owns only transient search sockets. No account identity, IP,
// score, control packet or game state enters a persistent store here.
export class DailyQueue {
  private waiting?: Seeker;
  private tickets = new Map<string, Seeker>();

  async fetch(request: Request) {
    if (request.method === "POST")
      return this.redeem(await request.text(), new URL(request.url).pathname === "/create");
    const { 0: client, 1: socket } = new WebSocketPair();
    socket.accept();
    const now = Date.now();
    const seeker: Seeker = {
      socket,
      expires: now + 60000,
      mission: dailyMission(now),
      stage: "waiting",
    };
    const cancel = () => this.cancel(seeker, "Your wingmate left. Search again or play solo.");
    socket.addEventListener("close", cancel);
    socket.addEventListener("error", cancel);
    socket.addEventListener("message", ({ data }) => {
      if (seeker.stage === "closed") return;
      if (
        data === "seated" &&
        seeker.host &&
        seeker.stage === "reserved" &&
        seeker.other?.stage === "held"
      )
        this.invite(seeker.other);
      else cancel();
    });
    const host = this.waiting;
    if (host && host.socket.readyState === 1 && host.expires > now) {
      this.waiting = undefined;
      clearTimeout(host.timer);
      host.other = seeker;
      seeker.other = host;
      host.host = true;
      seeker.host = false;
      // Choose the UTC chapter once at pairing, including across midnight.
      host.mission = seeker.mission;
      host.pair = seeker.pair = randomId();
      host.expires = seeker.expires = now + 10000;
      seeker.stage = "held";
      host.timer = setTimeout(
        () => this.cancel(host, "Could not seat both pilots. Try again."),
        10000,
      );
      this.notify(seeker);
      this.invite(host);
    } else {
      if (host) this.cancel(host, "Search timed out. Try again or play solo.");
      this.waiting = seeker;
      seeker.timer = setTimeout(
        () => this.cancel(seeker, "No wingmate found. Try again or play solo."),
        60000,
      );
      this.notify(seeker);
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": protocol },
    } as ResponseInit);
  }

  private notify(p: Seeker) {
    p.socket.send(
      JSON.stringify({
        mission: p.mission,
        expires: p.expires,
        status: p.ticket ? "matching" : "waiting",
        token: p.ticket,
        host: p.host,
      }),
    );
  }
  private invite(p: Seeker) {
    if (p.socket.readyState !== 1) return this.cancel(p, "A pilot disconnected. Try again.");
    p.stage = "invited";
    p.ticket = randomId();
    this.tickets.set(p.ticket, p);
    this.notify(p);
  }
  private redeem(token: string, host: boolean) {
    const p = this.tickets.get(token);
    if (
      !p ||
      p.stage !== "invited" ||
      p.host !== host ||
      p.expires <= Date.now() ||
      p.socket.readyState !== 1 ||
      p.other?.socket.readyState !== 1
    )
      return new Response(null, { status: 403 });
    this.tickets.delete(token);
    p.stage = "reserved";
    if (!host) this.finish(p);
    return Response.json({ pair: p.pair, mission: p.mission });
  }
  private finish(p: Seeker, message?: string) {
    for (const seat of [p, p.other]) {
      if (!seat) continue;
      seat.stage = "closed";
      if (seat === this.waiting) this.waiting = undefined;
      if (seat.ticket) this.tickets.delete(seat.ticket);
      clearTimeout(seat.timer);
      if (message) disconnect(seat.socket, message);
      else if (seat.socket.readyState === 1) seat.socket.close(1000, "Paired");
    }
  }
  private cancel(p: Seeker, message: string) {
    if (p.stage !== "closed") this.finish(p, message);
  }
}

// Lobby and rematch screens can hibernate. Only a running match has a tick
// timer and a live WASM instance. Each room accepts exactly two sockets.
export class Squadron {
  private ctx: Context;
  private sockets: [Socket?, Socket?] = [];
  private phase: Phase = "lobby";
  private lobby = newLobby();
  private legacy = false;
  private won = false;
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
      this.lobby.ready[saved.side] = saved.ready;
      this.lobby.next[saved.side] = saved.next ?? false;
      this.lobby.kits[saved.side] = saved.kit ?? 0;
      this.lobby.mission = saved.difficulty;
      this.legacy = saved.legacy ?? true;
      this.won = saved.won ?? false;
      this.phase = saved.phase;
      this.expires = saved.expires;
    }
    // A runtime restart mid-match must never resume with a different world.
    if (this.phase === "playing") this.end("Room restarted. Create a new room to fly again.");
  }

  async fetch(request: Request) {
    const { pathname: path, searchParams } = new URL(request.url);
    const side = path.endsWith("/create") ? 0 : 1;
    const legacy = request.headers.get("Sec-WebSocket-Protocol") === legacyProtocol;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.sim && Date.now() >= this.expires && this.sockets[0]) this.end(expired);
    if (side === 1 && !this.sockets[0]) {
      disconnect(server, "Room not found. Check your code or ask for a new invite.");
    } else if (side === 1 && this.legacy !== legacy) {
      disconnect(
        server,
        "Different game versions. Both pilots should refresh and create a new room.",
      );
    } else if (this.sockets[side]) {
      disconnect(
        server,
        side === 0 ? "Code in use. Try a new room." : "Room full. Both pilots are aboard.",
      );
    } else {
      this.sockets[side] = server;
      if (side === 0) {
        this.legacy = legacy;
        this.lobby = newLobby(
          path.startsWith("/stormline/room/pair/")
            ? Number(searchParams.get("mission"))
            : difficultyOf(path.split("/")[3], legacy),
        );
      }
      this.lobby.kits[side] = Number(searchParams.get("kit") ?? 0);
      await this.waitForPilots();
    }
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": legacy ? legacyProtocol : protocol },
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
        ready: this.lobby.ready[side],
        expires: this.expires,
        difficulty: this.lobby.mission,
        legacy: this.legacy,
        kit: this.lobby.kits[side],
        next: this.lobby.next[side],
        won: this.won,
      });
      const info: RoomInfo = {
        side,
        status: this.phase,
        ...this.lobby,
        connected: [!!this.sockets[0], !!this.sockets[1]],
        message: "",
      };
      ws.send(JSON.stringify(info));
    }
  }

  webSocketMessage(ws: Socket, data: string | ArrayBuffer) {
    const side = this.sockets.indexOf(ws);
    if (side !== 0 && side !== 1) return;
    const now = Date.now();
    if (now - this.rateStart >= 1000) {
      this.rateStart = now;
      this.received = [0, 0];
    }
    if (++this.received[side] > 80) return this.end("Too many requests. Create a new room.");
    if (typeof data !== "string" || data.length > 128) return;
    if (data === "leave") return this.end(left);
    if (!this.sim) {
      const result = applyVote(this.lobby, side, data, this.won, this.legacy);
      if (!result) return;
      if (result === "start") {
        this.phase = "playing";
        this.won = false;
        this.controls = [idle(), idle()];
        this.lastInput = [now, now];
        this.sim = createSim(wasm, undefined, this.lobby.mission, ...this.lobby.kits);
        this.next = now;
        this.sendFrame(this.sim.bytes(this.legacy));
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
    const frame = this.sim.bytes(this.legacy);
    this.sendFrame(frame);
    if (!this.sim) return;
    const { status } = readState(frame.buffer);
    if (status === "playing") {
      this.schedule();
    } else {
      this.sim = undefined;
      this.won = status === "won";
      this.phase = "ended";
      await this.waitForPilots();
    }
  }

  private end(message: string) {
    clearTimeout(this.timer);
    for (const ws of this.sockets) if (ws) disconnect(ws, message);
    this.sockets = [];
    this.lobby = newLobby();
    this.won = false;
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
