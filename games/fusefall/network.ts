import { Engine } from "./engine.ts";
import { advance, combine, protocol, type RoomStatus } from "./match.ts";
import { DASH, type Frame, type Player } from "./types.ts";

export function connect(
  code: string,
  create: boolean,
  status: (event: RoomStatus) => void,
  input: (packet: Uint8Array) => void,
) {
  const host = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "ws://127.0.0.1:8797"
    : "wss://games.franleplant.com";
  const ws = new WebSocket(
    host + "/fusefall/room/" + code + "/" + (create ? "create" : "join"),
    protocol,
  );
  ws.binaryType = "arraybuffer";
  let active = true;
  const finish = (reason?: string) => {
    if (!active) return;
    active = false;
    clearTimeout(timeout);
    ws.close();
    if (reason) status({ phase: "error", reason });
  };
  let timeout = setTimeout(() => finish("offline"), 9000);
  ws.onmessage = ({ data }) => {
    if (!active) return;
    clearTimeout(timeout);
    timeout = setTimeout(() => finish("timeout"), 12000);
    if (typeof data === "string") {
      const message: RoomStatus = JSON.parse(data);
      if (message.phase === "lobby" || message.phase === "results") clearTimeout(timeout);
      if (message.phase === "error") finish(message.reason);
      else status(message);
    } else if (data.byteLength === 9) input(new Uint8Array(data));
  };
  ws.onclose = () => finish("offline");
  ws.onerror = () => finish("offline");
  return {
    code,
    ready: (ready: boolean) => {
      if (ws.readyState === 1) ws.send(ready ? "ready" : "wait");
    },
    send: (data: Uint8Array<ArrayBuffer>) => {
      if (ws.readyState === 1) ws.send(data);
    },
    close: () => finish(),
  };
}

// Keep gameplay on the exact server timeline, and predict only the local
// character's motion. Each accepted input acknowledges pending key changes.
// Replaying those changes through the same collision code also handles turns
// and dashes, without predicting a knockout, item or round result.
export class Prediction {
  private copy: Engine;
  private replay: Uint8Array;
  private pending: { seq: number; keys: number; at: number }[] = [];
  private held = [0, 0, 0, 0];
  private previous = 0;
  private sequence = 0;
  private sent = -Infinity;
  private received = -Infinity;
  private delay = 100;
  constructor(module: WebAssembly.Module) {
    this.copy = new Engine(module);
    const { wasm } = this.copy;
    this.replay = new Uint8Array(wasm.memory.buffer, wasm.replay_inputs(), 12);
  }
  // Render samples can arrive before the server has acknowledged the dash.
  // Retain the turn until acknowledgment or the prediction timeout.
  turnLocked(player: Player, now: number) {
    return (
      player.dashing ||
      (!player.dash && this.pending.some((p) => p.keys & DASH && now - p.at < 500))
    );
  }
  change(keys: number, now: number) {
    if (keys === this.previous && now - this.sent < 650) return;
    this.previous = keys & 15;
    this.sent = now;
    this.sequence = (this.sequence + 1) & 255;
    this.pending.push({ seq: this.sequence, keys, at: now });
    if (this.pending.length > 64) this.pending.shift();
    return new Uint8Array([keys, this.sequence]);
  }
  commit(engine: Engine, seat: number, packet: Uint8Array, now: number) {
    const ack = this.pending.findIndex((p) => p.seq === packet[5 + seat]);
    this.held = this.held.map((_, i) => packet[1 + i] & 15);
    if (ack >= 0) {
      this.held[seat] = this.pending[ack].keys & 15;
      const transit = now - this.pending[ack].at;
      if (transit >= 0 && transit < 500) this.delay = 0.65 * this.delay + 0.35 * transit;
      this.pending.splice(0, ack + 1);
    }
    this.received = now;
    advance(engine, packet);
    return engine.read();
  }
  render(engine: Engine, frame: Frame, seat: number, now: number) {
    if (!frame.players[seat].alive || frame.winner !== -2 || now - this.received > 500)
      return frame;
    const horizon = Math.min(260, Math.max(0, now - this.received + this.delay - 30));
    const steps = Math.ceil(horizon * 0.03);
    if (!steps) return frame;
    this.copy.restore(engine.snapshot());
    // Four acknowledged headings followed by up to eight local inputs. Keep
    // transport timing here and run the whole replay on the Wasm copy.
    this.replay.set(this.held);
    let j = 0;
    for (let t = 0; t < steps; t++) {
      const at = now - horizon + ((t + 1) * 1000) / 30;
      let tap = 0;
      while (this.pending[j]?.at <= at) tap = combine(tap, this.pending[j++].keys);
      this.replay[4 + t] = j ? tap || this.pending[j - 1].keys & 15 : this.held[seat];
    }
    this.copy.wasm.replay(seat, steps);
    const predicted = this.copy.player(seat);
    const players = frame.players.slice();
    if (predicted.alive) {
      const { x, z, dir, moving, dashing } = predicted;
      players[seat] = { ...players[seat], x, z, dir, moving, dashing };
    }
    return { ...frame, players };
  }
}
