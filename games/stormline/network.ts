import { interpolate, readState, type Input, type State } from "./sim.ts";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const missionCount = 27;
export const roomPattern = new RegExp("^[" + alphabet + "]{6}$");
export const protocol = "stormline-v2";
export const legacyProtocol = "stormline-v1";
export type QueueInfo = { mission: number; status: "waiting" | "matching"; expires: number };

export function dailyMission(now = Date.now()) {
  return 3 + (((Math.floor(now / 86400000) % 12) + 12) % 12);
}

function backend() {
  const local = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  return local ? `ws://${location.hostname}:8796` : `wss://${location.host}`;
}

export type Lobby = {
  mission: number;
  kits: [number, number];
  ready: [boolean, boolean];
  next: [boolean, boolean];
};

export type RoomInfo = Lobby & {
  status: "lobby" | "playing" | "ended" | "error";
  side: 0 | 1;
  connected: [boolean, boolean];
  message: string;
};

export type Session = {
  ready(next?: boolean): void;
  kit(kit: number): void;
  input(input: Input): void;
  close(): void;
  sample(): State | null;
};

// The invite prefix sets only the initial mission. A running campaign can
// advance without changing the room code. V1 clients use three wider bands.
export function difficultyOf(code: string, legacy = false): number {
  const index = alphabet.indexOf(code[0]);
  if (legacy) return index < 10 ? 0 : index < 21 ? 1 : 2;
  // Keep the spare prefixes on their original pre-Storm missions.
  if (index < 0) return 0;
  return index < missionCount ? index : index % 15;
}

export function createCode(mission = 0): string {
  if (!Number.isInteger(mission) || mission < 0 || mission >= missionCount)
    throw new RangeError("Invalid mission");
  const prefix = Array.from(alphabet).filter((c) => difficultyOf(c) === mission);
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return (
    prefix[bytes[0] % prefix.length] +
    Array.from(bytes.subarray(1), (byte) => alphabet[byte % 32]).join("")
  );
}

export function newLobby(mission = 0): Lobby {
  return { mission, kits: [0, 0], ready: [false, false], next: [false, false] };
}

function validKit(kit: number) {
  return Number.isInteger(kit) && kit >= 0 && kit < 6;
}

// Commands affect only the sender's seat. The Worker supplies the outcome
// from its completed match, and only matching votes may start a new one.
export function applyVote(
  lobby: Lobby,
  side: 0 | 1,
  data: string,
  won: boolean,
  legacy: boolean,
): "start" | "update" | null {
  if (!legacy && /^kit:[0-5]$/.test(data)) {
    const kit = Number(data[4]);
    if (lobby.ready[side] || lobby.kits[side] === kit) return null;
    lobby.kits[side] = kit;
    return "update";
  }
  const advance = data === "next";
  if (advance) {
    const chapter = lobby.mission;
    if (legacy || !won || chapter < 3 || chapter === 14 || chapter >= missionCount - 1) return null;
  } else if (data !== "ready") return null;
  if (lobby.ready[side] && lobby.next[side] === advance) return null;
  lobby.ready[side] = true;
  lobby.next[side] = advance;
  if (!lobby.ready[0] || !lobby.ready[1] || lobby.next[0] !== lobby.next[1]) return "update";
  if (advance) lobby.mission++;
  lobby.ready = [false, false];
  lobby.next = [false, false];
  return "start";
}

export function invite(code: string): string {
  const url = new URL(location.pathname, location.href);
  url.searchParams.set("room", code);
  return url.href;
}

// Only directions and two action bits can enter the simulation from a client.
export function parseInput(raw: string): Input | null {
  if (raw.length > 128) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data) || data.length !== 4) return null;
    const [x, y, dash, overload] = data;
    if (
      !Number.isFinite(x) ||
      Math.abs(x) > 1 ||
      !Number.isFinite(y) ||
      Math.abs(y) > 1 ||
      typeof dash !== "boolean" ||
      typeof overload !== "boolean"
    )
      return null;
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length, dash, overload };
  } catch {
    return null;
  }
}

// Render about one packet behind the server. Preserve a monotonic presentation
// clock even when several snapshots arrive together after a slow frame.
class Buffering {
  frames: State[] = [];
  time = 0;
  sampledAt = 0;

  push(frame: State) {
    if (frame.time === 0 || frame.status !== "playing") this.frames.length = 0;
    this.frames.push(frame);
    if (this.frames.length > 4) this.frames.shift();
    if (this.frames.length === 1) {
      this.time = frame.time;
      this.sampledAt = performance.now();
    }
  }

  sample() {
    const last = this.frames.at(-1);
    if (!last) return null;
    const now = performance.now();
    const elapsed = (now - this.sampledAt) / 1000;
    this.sampledAt = now;
    const speed = last.time - this.time > 0.1 ? 1.1 : 1;
    this.time = Math.min(last.time, Math.max(this.frames[0].time, this.time + elapsed * speed));
    while (this.frames.length > 1 && this.frames[1].time <= this.time) this.frames.shift();
    const [a, b] = this.frames;
    return b ? interpolate(a, b, (this.time - a.time) / (b.time - a.time)) : a;
  }
}

export function connect(
  code: string,
  host: boolean,
  onUpdate: (info: RoomInfo) => void,
  kit = 0,
): Session {
  return joinRoom(code, host, onUpdate, kit);
}

function joinRoom(
  code: string,
  host: boolean,
  onUpdate: (info: RoomInfo) => void,
  kit: number,
  ticket?: string,
): Session {
  const server = backend();
  const local = server.startsWith("ws:");
  const frames = new Buffering();
  let room: RoomInfo = {
    ...newLobby(difficultyOf(code)),
    status: "lobby",
    side: host ? 0 : 1,
    connected: [false, false],
    message: "",
  };
  let ws: WebSocket | undefined;
  let closed = false;
  let pendingDash = false,
    pendingOverload = false;
  let sentAt = -Infinity;
  let lastInput = "";
  let receivedAt = performance.now();

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(check);
    if (ws?.readyState === WebSocket.OPEN) ws.send("leave");
    ws?.close();
  }

  function fail(message: string) {
    if (closed) return;
    close();
    onUpdate({ ...room, status: "error", connected: [false, false], message });
  }

  const unreachable = local
    ? "Can't reach the local room server on port 8796."
    : "Connection lost. Create a new room or play solo.";
  const check = window.setInterval(() => {
    if (
      (room.status === "playing" || !room.connected[room.side]) &&
      performance.now() - receivedAt > 10000
    )
      fail(unreachable);
  }, 1000);

  function open(retry: boolean) {
    if (closed) return;
    try {
      ws = new WebSocket(
        server + "/stormline/room/" + code + (host ? "/create" : "/join") + "?kit=" + kit,
        ticket ? [protocol, "key." + ticket] : protocol,
      );
      ws.binaryType = "arraybuffer";
      ws.onmessage = (event) => {
        if (closed) return;
        receivedAt = performance.now();
        if (event.data instanceof ArrayBuffer) {
          frames.push(readState(event.data));
          return;
        }
        const update = JSON.parse(event.data);
        if (update.status === "error") return fail(update.message);
        room = update;
        if (room.status !== "playing") {
          pendingDash = pendingOverload = false;
          sentAt = -Infinity;
        }
        onUpdate(room);
      };
      ws.onclose = (event) => {
        // Retry one failed transport handshake. A room rejection or a
        // disconnect after joining always ends this session.
        if (!closed && retry && !room.connected[room.side] && event.code === 1006) {
          window.setTimeout(() => open(false), 650);
          return;
        }
        fail(event.code === 4000 && event.reason ? event.reason : unreachable);
      };
    } catch {
      queueMicrotask(() => fail(unreachable));
    }
  }
  if (!validKit(kit)) queueMicrotask(() => fail("Choose an available kit."));
  else if (ticket || roomPattern.test(code)) open(!ticket);
  else queueMicrotask(() => fail("Enter a six-character room code."));

  return {
    ready(next = false) {
      if (
        ws?.readyState === WebSocket.OPEN &&
        (!room.ready[room.side] || room.next[room.side] !== next) &&
        room.status !== "playing"
      ) {
        ws.send(next ? "next" : "ready");
      }
    },
    kit(value) {
      if (
        ws?.readyState === WebSocket.OPEN &&
        room.status !== "playing" &&
        !room.ready[room.side] &&
        validKit(value)
      )
        ws.send("kit:" + value);
    },
    input({ x, y, dash, overload }) {
      if (room.status !== "playing" || ws?.readyState !== WebSocket.OPEN) return;
      // Save single-frame taps between packets. Avoid queuing movement behind
      // old input when a connection is saturated.
      pendingDash ||= dash;
      pendingOverload ||= overload;
      const now = performance.now();
      if (now - sentAt < 39 || ws.bufferedAmount > 512) return;
      const next = JSON.stringify([x, y, pendingDash, pendingOverload]);
      if (!pendingDash && !pendingOverload && next === lastInput && now - sentAt < 250) return;
      ws.send(next);
      sentAt = now;
      lastInput = next;
      pendingDash = pendingOverload = false;
    },
    close,
    sample: () => frames.sample(),
  };
}

// Queue traffic stays independent of the two-player room. Forward controls
// and lobby events only when both pilots have redeemed their seat tickets.
export function findMatch(
  kit: number,
  onQueue: (update: QueueInfo) => void,
  onUpdate: (info: RoomInfo) => void,
): Session {
  let queue: WebSocket | undefined;
  let game: Session | undefined;
  let handoff: number | undefined;
  let mission = dailyMission();
  let closed = false,
    seated = false,
    acknowledged = false;
  const timeout = window.setTimeout(() => fail("Search timed out. Try again or play solo."), 70000);

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearTimeout(handoff);
    queue?.close();
    game?.close();
  }

  function fail(message: string) {
    if (closed) return;
    close();
    onUpdate({
      ...newLobby(mission),
      status: "error",
      side: 0,
      connected: [false, false],
      message,
    });
  }
  function receive(room: RoomInfo) {
    if (closed) return;
    if (!seated && room.status !== "error") {
      if (!room.connected.every(Boolean)) {
        if (
          !acknowledged &&
          room.side === 0 &&
          room.connected[0] &&
          queue?.readyState === WebSocket.OPEN
        ) {
          acknowledged = true;
          queue.send("seated");
        }
        return;
      }
      seated = true;
      clearTimeout(timeout);
      clearTimeout(handoff);
      queue?.close();
    }
    if (room.status === "error") close();
    onUpdate(room);
  }

  const unavailable = "Matchmaking disconnected. Try again or play solo.";
  if (!validKit(kit)) queueMicrotask(() => fail("Choose an available kit."));
  else
    try {
      queue = new WebSocket(backend() + "/stormline/room/daily", protocol);
      queue.onmessage = ({ data }) => {
        if (closed || seated) return;
        let update;
        try {
          update = JSON.parse(data);
        } catch {
          return fail(unavailable);
        }
        if (update?.status === "error") return fail(update.message || unavailable);
        if (
          !Number.isInteger(update?.mission) ||
          update.mission < 3 ||
          update.mission > 14 ||
          !Number.isFinite(update.expires) ||
          !["waiting", "matching"].includes(update.status) ||
          game ||
          (update.status === "matching" &&
            (typeof update.host !== "boolean" ||
              typeof update.token !== "string" ||
              !/^[a-f0-9]{32}$/.test(update.token)))
        )
          return fail(unavailable);
        mission = update.mission;
        onQueue({ mission, status: update.status, expires: update.expires });
        if (closed || update.status !== "matching") return;
        // The queue can close normally once both tickets are redeemed,
        // even if the last WebSocket upgrade fails in transit.
        handoff = window.setTimeout(() => fail("Could not seat both pilots. Try again."), 12000);
        game = joinRoom("pair", update.host, receive, kit, update.token);
      };
      queue.onclose = ({ code, reason }) => {
        if (closed || seated || (code === 1000 && game)) return;
        fail(code === 4000 && reason ? reason : unavailable);
      };
    } catch {
      queueMicrotask(() => fail(unavailable));
    }
  return {
    ready(next) {
      if (seated) game?.ready(next);
    },
    kit(value) {
      if (seated) game?.kit(value);
    },
    input(input) {
      if (seated) game?.input(input);
    },
    sample: () => (seated ? (game?.sample() ?? null) : null),
    close,
  };
}
