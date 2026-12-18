import { interpolate, readState, type Input, type State } from "./sim.ts";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const prefixes = [alphabet.slice(0, 10), alphabet.slice(10, 21), alphabet.slice(21)];
export const roomPattern = new RegExp("^[" + alphabet + "]{6}$");
export const protocol = "stormline-v1";

export type RoomInfo = {
  status: "lobby" | "playing" | "ended" | "error";
  side: 0 | 1;
  connected: [boolean, boolean];
  ready: [boolean, boolean];
  message: string;
};

export type Session = {
  ready(): void;
  input(input: Input): void;
  close(): void;
  sample(): State | null;
};

export function difficultyOf(code: string): 0 | 1 | 2 {
  if (prefixes[2].includes(code[0])) return 2;
  if (prefixes[1].includes(code[0])) return 1;
  return 0;
}

export function createCode(difficulty = 0): string {
  const prefix = prefixes[difficulty] ?? prefixes[0];
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return (
    prefix[bytes[0] % prefix.length] +
    Array.from(bytes.subarray(1), (byte) => alphabet[byte % 32]).join("")
  );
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

export function connect(code: string, host: boolean, onUpdate: (info: RoomInfo) => void): Session {
  const local = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  const server = local ? `ws://${location.hostname}:8796` : `wss://${location.host}`;
  const frames = new Buffering();
  let room: RoomInfo = {
    status: "lobby",
    side: host ? 0 : 1,
    connected: [false, false],
    ready: [false, false],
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
        server + "/stormline/room/" + code + (host ? "/create" : "/join"),
        protocol,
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
  if (roomPattern.test(code)) open(true);
  else queueMicrotask(() => fail("Enter a six-character room code."));

  return {
    ready() {
      if (
        ws?.readyState === WebSocket.OPEN &&
        !room.ready[room.side] &&
        room.status !== "playing"
      ) {
        ws.send("ready");
      }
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
