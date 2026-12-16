import { newRound, resolve, validMove } from "./game.ts";
import type { Match, Pair, Point, Side } from "./game.ts";

export const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const roomPattern = new RegExp("^[" + alphabet + "]{6}$");
export const roles = ["create", "join", "resume"] as const;
export type Role = (typeof roles)[number];

export type Room = {
  keys: Pair<string | null>;
  match: Match;
  serial: number;
  choices: Pair<Point | null>;
  replay: Pair<boolean>;
};
export type Shot = { from: Match; moves: Pair<Point> };
export type Snapshot = {
  type: "state";
  side: Side;
  match: Match;
  serial: number;
  ready: Pair<boolean>;
  connected: Pair<boolean>;
  started: boolean;
  shot?: Shot;
};
export type Message = Snapshot | { type: "error"; message: string };
export type Action =
  | { type: "move"; move: Point; serial: number }
  | { type: "again"; serial: number }
  | { type: "leave" };
export function enter(
  room: Room | undefined,
  role: Role,
  key: string,
): { room: Room; side: Side } | string {
  if (!room) {
    if (role !== "create") return "Room not found. Check the code or ask for a new invite.";
    return {
      side: 0,
      room: {
        keys: [key, null],
        match: newRound(),
        serial: 1,
        choices: [null, null],
        replay: [false, false],
      },
    };
  }
  if (role === "create") return "That room code is in use. Try creating another.";
  if (role === "resume") {
    if (key === room.keys[0]) return { room, side: 0 };
    if (key === room.keys[1]) return { room, side: 1 };
    return "Your seat expired. Ask for a new invite.";
  }
  if (room.keys[1]) return "Room full. Both floats are taken.";
  if (key === room.keys[0]) return "This seat is already in use.";
  room.keys[1] = key;
  return { room, side: 1 };
}

export function view(room: Room, side: Side, connected: Pair<boolean>, shot?: Shot): Snapshot {
  return {
    type: "state",
    side,
    connected,
    started: !!room.keys[1],
    shot,
    serial: room.serial,
    match: room.match,
    ready: room.match.winner === null ? [!!room.choices[0], !!room.choices[1]] : [...room.replay],
  };
}

// A turn ID makes retries idempotent. Only reveal the vectors once both are committed.
export function applyAction(
  room: Room,
  side: Side,
  input: unknown,
): Shot | "leave" | "update" | null {
  if (!input || typeof input !== "object" || !("type" in input)) return null;
  if (input.type === "leave") return "leave";
  if (!room.keys[1] || !("serial" in input) || input.serial !== room.serial) return null;
  if (input.type === "again" && room.match.winner !== null && !room.replay[side]) {
    room.replay[side] = true;
    if (room.replay[0] && room.replay[1]) {
      room.match = newRound();
      room.replay = [false, false];
      room.serial++;
    }
    return "update";
  }
  if (
    input.type !== "move" ||
    room.match.winner !== null ||
    room.choices[side] ||
    !("move" in input) ||
    !validMove(input.move)
  )
    return null;
  room.choices[side] = { x: input.move.x, y: input.move.y };
  const [a, b] = room.choices;
  if (!a || !b) return "update";
  const shot: Shot = { from: room.match, moves: [a, b] };
  room.match = resolve(room.match, shot.moves).game;
  room.serial++;
  room.choices = [null, null];
  return shot;
}
