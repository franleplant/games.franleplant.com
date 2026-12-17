import { clamp } from "./courses.ts";
import { Race, playback, wave } from "./race.ts";

export const cameras = ["Chase", "Sweep", "Bow"] as const;
export type Camera = (typeof cameras)[number];

// Rebuild spray history on seek. No replay updates touch the real race,
// its results or any persistent time trial ghost.
export class Replay {
  source: Race;
  film: Race;
  time = 0;
  paused = false;
  rate = 0.5;
  angle = 1;
  constructor(source: Race) {
    this.source = source;
    this.film = new Race(source.track, source.mode, source.player.hull);
    this.seek(Math.max(0, source.highlight - 2.4));
  }
  seek(s: number) {
    const t = (this.time = clamp(s, 0, this.source.time)),
      film = this.film;
    film.time = t;
    for (const b of film.boats) {
      const tape = this.source.tapes[b.id];
      const [dist, x, y, yaw, roll, pitch, turbo] =
        playback(tape, t, this.source.time) ?? tape.at(-1)!;
      b.s = dist;
      b.x = x;
      b.y = y;
      b.yaw = yaw;
      b.roll = roll;
      b.pitch = pitch;
      b.turbo = turbo;
      const pos = film.track.at(dist, x);
      b.air = Number(y - wave(pos.x, pos.z, t, film.track.config.sea) > 0.82);
      const finish = this.source.boats[b.id].finish;
      b.finish = finish && t >= finish ? finish : 0;
      b.trail.length = 0;
      for (let j = 0; j < 30; j++) {
        const point = playback(tape, t - j * 0.05, this.source.time);
        if (!point || dist - point[0] > 54) break;
        b.trail.push({ s: point[0], x: point[1] });
      }
      const prev = playback(tape, t - 0.1);
      b.speed = prev ? (dist - prev[0]) * 10 : 0;
      b.side = prev ? (x - prev[1]) * 10 : 0;
    }
  }
  advance(dt: number) {
    if (this.paused) return;
    this.seek(this.time + dt * this.rate);
    if (this.time >= this.source.time) this.paused = true;
  }
  get camera() {
    return cameras[this.angle];
  }
}
