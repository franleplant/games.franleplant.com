import { alphabet, roomPattern } from "./room.ts";
import type { Role, Action, Snapshot, Message } from "./room.ts";

const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
const base = local
  ? `ws://${location.hostname}:8794/room/`
  : `wss://${location.host}/bump-bay/room/`;
export function makeCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join("");
}
export function invite(code: string) {
  const url = new URL(location.pathname, location.href);
  url.searchParams.set("room", code);
  return url.href;
}

export class Connection {
  private socket?: WebSocket;
  private timer?: number;
  private key = "";
  private retries = 0;
  private active = false;
  code = "";
  update: (state: Snapshot) => void;
  error: (message: string) => void;
  offline: (value: boolean) => void;
  constructor(
    update: Connection["update"],
    error: Connection["error"],
    offline: Connection["offline"],
  ) {
    this.update = update;
    this.error = error;
    this.offline = offline;
  }
  start(code: string, role: Role) {
    if (!roomPattern.test(code))
      return this.error("Enter the six characters from your friend’s room.");
    this.code = code;
    this.key = crypto.randomUUID().replaceAll("-", "");
    if (role === "join") {
      try {
        const key = sessionStorage.getItem("bay." + code);
        if (key) {
          this.key = key;
          role = "resume";
        }
      } catch {
        /* Playing still works when browser storage is blocked. */
      }
    }
    this.open(role);
  }
  private open(role: Role) {
    const socket = new WebSocket(base + this.code + "/" + role, ["bay-v1", "key." + this.key]);
    this.socket = socket;
    this.timer = window.setTimeout(() => socket.close(), 8000);
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      clearTimeout(this.timer);
      const message: Message = JSON.parse(event.data);
      if (message.type === "error") {
        this.error(message.message);
        return;
      }
      if (!this.active) {
        try {
          sessionStorage.setItem("bay." + this.code, this.key);
        } catch {}
        history.replaceState(null, "", invite(this.code));
        this.active = true;
      }
      this.retries = 0;
      this.offline(false);
      this.update(message);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      clearTimeout(this.timer);
      if (!this.active || this.retries >= 4) {
        this.error(
          local
            ? "Can’t reach the room server. Start the local Worker on port 8794."
            : "Connection lost. Try joining again or play a practice match.",
        );
        return;
      }
      this.offline(true);
      this.timer = window.setTimeout(() => this.open("resume"), 500 * 2 ** this.retries++);
    };
  }
  send(message: Action) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }
  leave() {
    clearTimeout(this.timer);
    this.send({ type: "leave" });
    this.socket?.close();
    this.socket = undefined;
    try {
      sessionStorage.removeItem("bay." + this.code);
    } catch {}
    history.replaceState(null, "", location.pathname);
    this.active = false;
    this.retries = 0;
    this.code = "";
  }
}
