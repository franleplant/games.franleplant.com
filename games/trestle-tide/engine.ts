import { id, X, Y, length, kit, type Bar, type Site } from "./routes.ts";
export type Point = {
  i: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  m: number;
  fixed: boolean;
  float: boolean;
};
export type Link = {
  a: Point;
  b: Point;
  kind: Bar["mat"] | "rail";
  rest: number;
  k: number;
  cap: number;
  heat: number;
  force: number;
  damage: number;
  broken: boolean;
};
export type Car = {
  x: number;
  y: number;
  pitch: number;
  left: Wheel;
  right: Wheel;
  mass: number;
  fall: boolean;
};
type Wheel = { y: number; vy: number };
export type Impact = {
  x: number;
  y: number;
  heat: number;
  kind: "break" | "splash" | "creak";
};
export const wheelbase = 0.52;
export const step = 1 / 600;
const g = 7.5;
export const sea = -2.7;
export class Crossing {
  site: Site;
  points: Point[] = [];
  byId: Point[] = [];
  links: Link[] = [];
  cars: Car[] = [];
  impacts: Impact[] = [];
  time = 0;
  peak = 0;
  peakAt = 0;
  reason = "";
  failAt = 0;
  won = false;
  heavy: boolean;
  tide = 0;
  gust = 0;
  speed = 0;
  constructor(site: Site, bars: Bar[], heavy = false) {
    this.site = site;
    this.heavy = heavy;
    const point = (i: number) => {
      if (!this.byId[i]) {
        const p = {
          i,
          x: X(i),
          y: Y(i),
          vx: 0,
          vy: 0,
          fx: 0,
          fy: 0,
          m: 0.05,
          fixed: site.anchors.includes(i),
          float: site.floats.includes(i),
        };
        if (p.float) p.m = 1.5;
        this.byId[i] = p;
        this.points.push(p);
      }
      return this.byId[i];
    };
    const add = (i: number, j: number, kind: Link["kind"]) => {
      const a = point(i),
        b = point(j);
      const mat =
        kind === "rail" ? { weight: 0.2, rigid: 1750, limit: 43 } : kit[kind];
      const rest = length(i, j);
      a.m += rest * mat.weight * 0.5;
      b.m += rest * mat.weight * 0.5;
      this.links.push({
        a,
        b,
        kind,
        rest,
        k: mat.rigid / rest,
        cap: mat.limit,
        force: 0,
        damage: 0,
        heat: 0,
        broken: false,
      });
    };
    for (let i = 0; i < site.n; i++) add(id(i, 0), id(i + 1, 0), "rail");
    for (const b of bars) add(b.a, b.b, b.mat);
    for (const i of site.floats) point(i);
    for (let i = 0; i <= site.cargo + (heavy ? 1 : 0); i++)
      this.cars.push({
        x: -0.82 - i * 1.14,
        y: 0,
        pitch: 0,
        left: { y: 0, vy: 0 },
        right: { y: 0, vy: 0 },
        mass: (i === 0 ? 1.6 : 1.1) * (heavy ? 1.37 : 1),
        fall: false,
      });
  }
  get finished() {
    return this.won || (!!this.reason && this.time - this.failAt > 1.65);
  }
  get progress() {
    return Math.max(
      0,
      Math.min(
        1,
        (this.cars[0].x + 0.82) /
          (this.site.n + 1.6 + (this.cars.length - 1) * 1.14),
      ),
    );
  }
  private fail(reason: string) {
    if (!this.reason) {
      this.reason = reason;
      this.failAt = this.time;
    }
  }
  // Axle contacts use the current rail geometry. A sprung, damped wheel
  // puts equal and opposite loads on the two ends of the rail it touches.
  private contact(w: Wheel, x: number, m: number, fall: boolean) {
    let a: Point | undefined,
      b: Point | undefined,
      t = 0,
      h = 0,
      v = 0;
    if (x > 0 && x < this.site.n) {
      const j = Math.floor(x);
      h = -100;
      for (
        let i = Math.max(0, j - 1);
        i <= Math.min(j + 1, this.site.n - 1);
        i++
      ) {
        const l = this.links[i];
        if (l.broken || x < l.a.x || x > l.b.x) continue;
        a = l.a;
        b = l.b;
        t = (x - a.x) / Math.max(1e-5, b.x - a.x);
        h = a.y * (1 - t) + b.y * t;
        v =
          a.vy * (1 - t) +
          b.vy * t +
          (this.speed * (b.y - a.y)) / Math.max(0.25, b.x - a.x);
        if (Math.abs(a.y - b.y) > 0.36)
          this.fail(
            "A rail tilted too far. Brace both ends of the steep panel.",
          );
        break;
      }
    }
    const load =
      fall || w.y < h - 0.35
        ? 0
        : Math.max(
            0,
            Math.min(60, m * (g + 880 * (h - w.y) + 42 * (v - w.vy))),
          );
    if (a && b) {
      a.fy -= load * (1 - t);
      b.fy -= load * t;
      const thrust = 0.06 * (this.heavy ? 1.6 : 1) * load;
      a.fx -= thrust * (1 - t);
      b.fx -= thrust * t;
    }
    w.vy += step * (load / m - g);
    w.y += step * w.vy;
  }
  tick() {
    if (this.finished) return;
    const t = (this.time += step);
    const s = this.site;
    this.gust = s.wind * (Math.sin(t * 3.4) + 0.6 * Math.sin(t * 6) + 0.55);
    this.tide = 0.095 * Math.sin(t * 2.8) + 0.045 * Math.sin(t * 5);
    for (const p of this.points) {
      p.fx = p.m * this.gust;
      p.fy = -g * p.m;
      if (p.float) {
        const water = this.tide + 0.04 * Math.sin(p.x + t * 3);
        p.fy += Math.max(0, (water - 1 - p.y) * 392 - 38 * p.vy + g * p.m);
        p.fx += 95 * (X(p.i) - p.x) - 12 * p.vx;
      }
    }
    for (const l of this.links) {
      if (l.broken) continue;
      const a = l.a,
        b = l.b,
        dx = b.x - a.x,
        dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const rate = ((b.vx - a.vx) * dx + (b.vy - a.vy) * dy) / len;
      const elastic = (len - l.rest) * l.k;
      const force = elastic + rate * (l.kind === "cable" ? 3 : 7);
      l.force = l.kind === "cable" ? Math.max(0, force) : force;
      const ratio =
        (Math.abs(l.force) / l.cap) *
        (l.force < 0 && l.kind !== "rail" ? Math.max(1, l.rest * 0.94) : 1);
      const old = l.heat;
      l.heat = Math.max(ratio, l.heat - step * 1.35);
      if (l.heat > this.peak && !this.reason) {
        this.peak = l.heat;
        this.peakAt = t;
      }
      l.damage = Math.max(0, l.damage + step * (ratio - 1));
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      if (l.damage > 0.006 || ratio > 1.6) {
        l.broken = true;
        this.impacts.push({ x, y, kind: "break", heat: l.heat });
        if (l.kind === "rail")
          this.fail("A rail snapped. Add a triangle under the failed section.");
        continue;
      }
      if (old < 0.8 && l.heat >= 0.8)
        this.impacts.push({ x, y, kind: "creak", heat: l.heat });
      const fx = (l.force * dx) / len,
        fy = (l.force * dy) / len;
      a.fx += fx;
      a.fy += fy;
      b.fx -= fx;
      b.fy -= fy;
    }
    this.speed =
      (this.reason ? Math.max(0.1, 1 - (t - this.failAt) * 1.3) : 1) *
      Math.min(1, t * 1.6) *
      (1.52 + s.n * 0.061);
    for (const c of this.cars) {
      c.x += step * this.speed;
      this.contact(c.left, c.x - wheelbase / 2, c.mass / 2, c.fall);
      this.contact(c.right, c.x + wheelbase / 2, c.mass / 2, c.fall);
      const y = (c.left.y + c.right.y) / 2;
      if (c.y > sea && y <= sea)
        this.impacts.push({ x: c.x, y: sea, kind: "splash", heat: 0 });
      c.y = y;
      if (!c.fall) {
        c.pitch = Math.atan2(c.right.y - c.left.y, wheelbase);
        if (y < -0.36 || Math.abs(c.pitch) > 0.55) {
          c.fall = true;
          this.fail(
            "The deck sagged. Give each white joint a path to an anchor.",
          );
        }
      } else c.pitch -= step * 1.55;
    }
    for (const p of this.points) {
      if (p.fixed) continue;
      if (p.y < sea) {
        p.fy += (-0.2 + sea - p.y) * p.m * 24 - 4 * p.vy * p.m;
        p.fx -= p.m * p.vx * 3;
      }
      p.vx = (p.vx + (step * p.fx) / p.m) * 0.998;
      p.vy = (p.vy + (step * p.fy) / p.m) * 0.998;
      p.x += step * p.vx;
      p.y += step * p.vy;
      if (p.y <= sea && p.y - step * p.vy > sea)
        this.impacts.push({ x: p.x, y: sea, kind: "splash", heat: 0 });
    }
    if (!this.reason && this.progress >= 1) this.won = true;
  }
}
