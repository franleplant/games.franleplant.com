// Grid coordinates in tiles, x east, z south. Durations are in 30 Hz ticks.
export const W = 13,
  H = 11,
  HZ = 30;
export const UP = 1,
  RIGHT = 2,
  DOWN = 4,
  LEFT = 8,
  BOMB = 16,
  DASH = 32;
export const FLOOR = 0,
  ROCK = 1,
  CRATE = 2,
  VOID = 3;
export const RANGE = 1,
  STOCK = 2,
  SPEED = 3,
  SHIELD = 4,
  STAR = 5;
export type Player = {
  x: number;
  z: number;
  dir: number; // direction bit, one of UP RIGHT DOWN LEFT
  moving: boolean;
  alive: boolean;
  shield: boolean;
  dash: number; // cooldown remaining
  dashing: boolean;
  invulnerable: number;
  range: number;
  stock: number;
  speed: number;
  kills: number;
};
export type Bomb = { cell: number; fuse: number; owner: number; range: number };
export type Frame = {
  rush: number;
  stars: number;
  forecast: { eta: Uint8Array; direction: Int8Array };
  tick: number;
  winner: number; // -2 playing, -1 tie, 0..3 winner
  tiles: Uint8Array;
  items: Uint8Array;
  fire: Uint8Array;
  warning: Uint8Array;
  players: Player[];
  bombs: Bomb[];
};
