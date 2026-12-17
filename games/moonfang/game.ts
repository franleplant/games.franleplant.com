export type Point = { x: number; y: number };
export type Kind = "wisp" | "mage" | "guard" | "lord";
export type Enemy = Point & {
  kind: Kind;
  radius: number;
  hp: number;
  age: number;
  timer: number;
  vx: number;
  vy: number;
  aim: Point;
  flash: number;
  seed: number;
  flight: number;
  origin: Point;
};
type Shot = Point & { vx: number; vy: number };
type Slash = { from: Point; to: Point; age: number; length: number };
export type Effect = Point & {
  vx: number;
  vy: number;
  time: number;
  life: number;
  color: string;
  text?: string;
};
export type Cue =
  | "slash"
  | "hit"
  | "hurt"
  | "guard"
  | "heal"
  | "wave"
  | "lose"
  | "win"
  | "fire"
  | "break"
  | "spawn";
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(n, b));
const pos = (a: Point) => ({ x: a.x, y: a.y });
const TAU = 2 * Math.PI;
const cyan = "#8effff",
  gold = "#ffe477",
  pink = "#ff5272";

export function along(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = clamp(
    ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
    0,
    1,
  );
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

// Each group enters together. Clearing one early brings the next forward.
const waves = [
  ["ww", "www", "www", "wwww"],
  ["mww", "wwmw", "mwwm", "wwmww"],
  ["gww", "mgww", "gwwg", "mmwwg", "wgwww"],
  ["gmwm", "wwgmw", "gmmwg", "mwwgm", "wmwgmg"],
  ["ww", "gmw", "mwwg", "mgwgm"],
];
const kinds: Record<string, Kind> = { w: "wisp", m: "mage", g: "guard" };
export const finalWave = waves.length;

export class Run {
  w: number;
  h: number;
  player: Point;
  speed = 0;
  face = 1;
  wave = 1;
  group = 0;
  time = 0;
  sinceWave = 0;
  intro = true;
  between = 0;
  spawnTime = 0;
  enemies: Enemy[] = [];
  thorns: Point[] = [];
  shots: Shot[] = [];
  effects: Effect[] = [];
  hearts = 3;
  score = 0;
  combo = 0;
  peak = 0;
  chainTime = 0;
  defeated = 0;
  immune = 0;
  shake = 0;
  freeze = 0;
  cooldown = 0;
  lastDelay = 1;
  slash?: Slash;
  queued?: Point;
  outcome: "win" | "lose" | null = null;
  sound: (c: Cue, chain?: number) => void;

  constructor(w: number, h: number, sound: Run["sound"]) {
    this.w = w;
    this.h = h;
    this.sound = sound;
    this.player = { x: w * 0.28, y: this.floor };
    this.nextGroup();
  }
  get floor() {
    return this.h - 46;
  }
  get progress() {
    return this.group / waves[this.wave - 1].length;
  }
  get lord() {
    return this.enemies.find((e) => e.kind === "lord");
  }
  // After a hit the shield returns immediately, before the next group materializes.
  get shield() {
    return (
      this.enemies.some((e) => e.kind !== "lord") ||
      (this.lord?.hp ?? 4) < 5 - this.group
    );
  }
  get ghost() {
    return this.slash && this.slash.age < 0.115;
  }
  get ready() {
    return this.cooldown <= 0 && !this.between && !this.outcome;
  }
  resize(w: number, h: number) {
    const rescale = (p: Point) => {
      p.x = clamp((p.x * w) / this.w, 15, w - 15);
      p.y = clamp(45 + ((p.y - 45) * (h - 91)) / (this.h - 91), 45, h - 46);
    };
    for (const item of [
      this.player,
      ...this.enemies,
      ...this.thorns,
      ...this.shots,
    ])
      rescale(item);
    for (const e of this.enemies) {
      rescale(e.origin);
      rescale(e.aim);
    }
    this.slash = undefined;
    this.queued = undefined;
    this.effects = [];
    this.w = w;
    this.h = h;
  }
  bound(p: Point) {
    return { x: clamp(p.x, 15, this.w - 15), y: clamp(p.y, 45, this.floor) };
  }
  direction(dx: number, dy: number) {
    if (this.intro && dx >= 0 && dy <= 0) return this.enemies[1];
    let best = Infinity,
      chosen: Enemy | undefined;
    const d = Math.hypot(dx, dy);
    for (const e of this.enemies) {
      if (e.kind === "lord" && this.shield) continue;
      const dist = distance(this.player, e) || 1;
      const cos = d
        ? ((e.x - this.player.x) * dx + (e.y - this.player.y) * dy) / (d * dist)
        : 1;
      if (cos < 0.65) continue;
      const unsafe = this.blocked(this.destination(e));
      const rank = dist + (1 - cos) * 450 + (unsafe ? 2000 : 0);
      if (rank < best) {
        chosen = e;
        best = rank;
      }
    }
    return (
      chosen ?? {
        x: this.player.x + (dx || (!d ? this.face : 0)) * 175,
        y: this.player.y + dy * 175,
      }
    );
  }
  pointerTarget(point: Point, tolerance: number) {
    let target: Point = point;
    let nearest = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.kind === "lord" && this.shield) continue;
      const d = distance(point, enemy);
      if (d > enemy.radius + tolerance || d >= nearest) continue;
      if (
        this.blocked(this.destination(enemy)) &&
        !this.blocked(this.destination(point))
      )
        continue;
      nearest = d;
      target = enemy;
    }
    return target;
  }
  // Continue on the far side of a target so a successful cut also gives the player room.
  destination(target: Point) {
    const a = this.player;
    const d = distance(a, target) || 1;
    return this.bound({
      x: target.x + (36 * (target.x - a.x)) / d,
      y: target.y + (36 * (target.y - a.y)) / d,
    });
  }
  blocked(end: Point) {
    return this.thorns
      .filter((t) => along(t, this.player, end) < 17)
      .sort((a, b) => distance(this.player, a) - distance(this.player, b))[0];
  }
  dash(target: Point) {
    if (this.between || this.outcome) return;
    if (!this.ready) {
      this.queued = target;
      return;
    }
    this.intro = false;
    this.queued = undefined;
    const end = this.destination(target);
    const a = this.player;
    const mine = this.blocked(end);
    const stop = mine || end;
    const shielded = this.shield;
    const hits = this.enemies.filter((e) => along(e, a, stop) < e.radius + 9);
    const length = distance(a, stop);
    this.face = stop.x >= a.x ? 1 : -1;
    this.slash = { from: a, to: stop, age: 0, length };
    this.player = pos(stop);
    this.speed = -20;
    this.sound("slash");
    this.shots = this.shots.filter((s) => {
      if (along(s, a, stop) > 17) return true;
      this.burst(s, cyan, 7);
      this.score += 25;
      return false;
    });
    let kills = 0,
      impacts = 0;
    for (const e of hits) {
      if (e.kind === "lord" && shielded) {
        this.burst(e, "#cca6ff", 10);
        this.sound("guard");
        this.label(e, "SHIELDED", "#eabaff");
        continue;
      }
      e.hp--;
      e.flash = 0.2;
      impacts++;
      if (e.hp > 0 && e.kind === "guard") {
        e.age = 0;
        e.timer = 1.7;
        e.flight = 0;
        e.x = clamp(e.x + this.face * 25, 20, this.w - 20);
        this.burst(e, gold, 19);
        this.label(e, "BREAK", gold);
        this.sound("break");
        continue;
      }
      this.combo = Math.min(8, this.combo + 1);
      this.peak = Math.max(this.combo, this.peak);
      this.chainTime = 2.1;
      const points =
        (e.kind === "lord"
          ? 500
          : e.kind === "guard"
            ? 200
            : e.kind === "mage"
              ? 150
              : 100) * this.combo;
      this.score += points;
      this.label(e, "+" + points, this.combo > 2 ? gold : "#fffde0");
      this.burst(
        e,
        e.kind === "lord" ? gold : cyan,
        e.kind === "lord" ? 55 : 23,
      );
      if (e.hp <= 0) {
        kills++;
        this.defeated++;
      }
      if (e.kind === "lord") {
        this.shots = [];
        this.thorns = [];
        this.spawnTime = 0.9;
        // Let the fox fall clear of the returning shield before the next group.
        this.immune = Math.max(this.immune, this.spawnTime);
        e.timer = 1.9;
      }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    if (impacts) {
      this.freeze = 0.041 + Math.min(kills, 3) * 0.009;
      this.shake = kills > 1 ? 3 : 1.8;
      this.sound("hit", this.combo);
    }
    if (kills >= 2) {
      const bonus = kills * 250;
      this.score += bonus;
      this.label({ x: this.w / 2, y: 69 }, kills + " IN ONE   +" + bonus, gold);
      if (kills >= 3) this.heal();
    }
    this.cooldown = this.lastDelay = impacts ? 0.26 : 0.48;
    if (mine) {
      this.thorns = this.thorns.filter((t) => t !== mine);
      this.burst(mine, pink, 24);
      this.hurt();
    } else {
      this.immune = Math.max(this.immune, 0.23);
    }
    if (!this.outcome) this.checkGroup();
  }
  heal() {
    if (this.hearts >= 3) return;
    this.hearts++;
    this.label({ x: this.player.x, y: this.player.y - 13 }, "+1 HP", "#7fffc7");
    this.sound("heal");
  }
  hurt() {
    if (this.immune > 0 || this.outcome) return;
    this.immune = 1.4;
    this.hearts--;
    this.combo = 0;
    this.chainTime = 0;
    this.shake = 5;
    this.freeze = 0.1;
    this.burst(this.player, pink, 26);
    this.sound("hurt");
    this.queued = undefined;
    if (this.hearts <= 0) {
      this.outcome = "lose";
      this.sound("lose");
    }
  }
  label(p: Point, text: string, color: string) {
    const x = clamp(p.x, 36, this.w - 36);
    let y = p.y - 16;
    for (const other of this.effects) {
      if (
        other.text &&
        Math.abs(other.x - x) < 40 &&
        Math.abs(other.y - y) < 13
      )
        y = other.y + 14;
    }
    this.effects.push({
      x,
      y,
      vx: 0,
      vy: -29,
      life: 0.83,
      time: 0.83,
      color,
      text,
    });
  }
  burst(p: Point, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        s = 30 + Math.random() * 145,
        life = 0.15 + Math.random() * 0.34;
      this.effects.push({
        ...pos(p),
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        time: life,
        life,
        color: i % 3 ? color : "#fffce9",
      });
    }
  }
  make(kind: Kind, p: Point): Enemy {
    return {
      ...p,
      kind,
      radius: kind === "lord" ? 26 : kind === "guard" ? 16 : 13,
      hp: kind === "lord" ? 4 : kind === "guard" ? 2 : 1,
      age: 0,
      timer: 1.6 + Math.random() * 0.85,
      vx: 0,
      vy: 0,
      aim: pos(p),
      flash: 0,
      seed: Math.random() * TAU,
      flight: 0,
      origin: pos(p),
    };
  }
  spot(fraction: number, hazard = false) {
    // Keep spawn points separated from hazards, other enemies and the player.
    let candidate = { x: this.w / 2, y: this.h / 2 },
      best = -Infinity;
    for (let j = 0; j < 32; j++) {
      const f =
        j < 12
          ? clamp(fraction + Math.random() * 0.2 - 0.1, 0, 1)
          : Math.random();
      const p = {
        x: 32 + f * (this.w - 64),
        y: 68 + Math.random() * (this.floor - 92),
      };
      const clearance = Math.min(
        hazard && p.y > this.player.y
          ? Math.abs(p.x - this.player.x) + 5
          : Infinity,
        distance(p, this.player) - 52,
        ...this.enemies.map((e) => distance(p, e) - e.radius),
        ...this.thorns.map((t) => distance(p, t) - 25),
      );
      if (clearance > best) {
        candidate = p;
        best = clearance;
      }
      if (clearance > 43) break;
    }
    return candidate;
  }
  nextGroup() {
    const boss = this.wave === finalWave;
    if (boss && !this.group)
      this.enemies.push(this.make("lord", { x: this.w * 0.5, y: 94 }));
    const formation = waves[this.wave - 1][this.group++];
    this.thorns = [];
    const count =
      this.wave === 1
        ? 0
        : this.wave === 2
          ? 1
          : boss
            ? Math.min(this.group - 1, 2)
            : 2;
    for (let i = 0; i < count; i++) {
      this.thorns.push(this.spot((i + 1) / (count + 1), true));
    }
    for (let i = 0; i < formation.length; i++) {
      let point = this.spot((i + 0.5) / formation.length);
      if (this.intro) {
        const vertical = this.h > this.w;
        point = {
          x: this.w * (i ? (vertical ? 0.79 : 0.69) : vertical ? 0.554 : 0.5),
          y: this.floor - (this.floor - 62) * (i ? 0.84 : 0.45),
        };
      }
      const enemy = this.make(kinds[formation[i]], point);
      if (this.intro) enemy.age = 0.65;
      this.enemies.push(enemy);
      this.burst(point, "#ff98cd", 10);
    }
    this.spawnTime = boss ? Infinity : Math.max(3.85, 6.1 - this.wave * 0.48);
    if (!this.intro) this.sound("spawn");
  }
  checkGroup() {
    if (this.between || this.outcome) return;
    if (!this.enemies.length) {
      if (this.progress === 1) {
        this.score += this.hearts * 250;
        this.shots = [];
        this.thorns = [];
        if (this.wave === finalWave) {
          this.outcome = "win";
          this.sound("win");
        } else {
          this.between = 2.35;
          this.sound("wave");
        }
        this.queued = undefined;
      } else this.spawnTime = Math.min(this.spawnTime, 0.6);
    }
  }
  projectile(e: Enemy, a: number, speed: number) {
    this.shots.push({
      x: e.x,
      y: e.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
    });
  }
  move(e: Enemy, dt: number) {
    e.age += dt;
    e.timer -= dt;
    e.flash -= dt;
    const dx = this.player.x - e.x,
      dy = this.player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const theta = Math.atan2(dy, dx);
    if (e.kind === "lord") {
      e.x = this.w * (0.5 + 0.24 * Math.sin(this.sinceWave * 0.86));
      e.y = 94 + 15 * Math.sin(this.sinceWave * 1.5);
      if (e.timer <= 0) {
        const count = 7 + (4 - e.hp) * 2;
        for (let j = 0; j < count; j++)
          this.projectile(e, theta + (j * TAU) / count, 77);
        e.timer = 2.55;
        this.sound("fire");
      }
    } else if (e.kind === "mage") {
      e.y = e.origin.y + Math.sin(e.age * 2) * 14;
      e.x = e.origin.x + Math.sin(e.age * 1.3) * 16;
      if (e.timer <= 0) {
        const spread = this.wave >= 4 ? 1 : 0;
        for (let j = -spread; j <= spread; j++)
          this.projectile(e, theta + j * 0.29, 97);
        e.timer = 2.2;
        this.sound("fire");
      }
    } else if (e.flight > 0) {
      e.flight -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    } else if (e.timer > 0.65) {
      const speed = (e.kind === "guard" ? 25 : 28) + this.wave * 5;
      e.x += dt * ((dx / d) * speed + Math.sin(e.age * 3 + e.seed) * 14);
      e.y += dt * ((dy / d) * speed + Math.cos(e.age * 4 + e.seed) * 15);
      e.aim = pos(this.player);
    } else if (e.timer <= 0) {
      const angle = Math.atan2(e.aim.y - e.y, e.aim.x - e.x);
      e.vx = Math.cos(angle) * 265;
      e.vy = Math.sin(angle) * 265;
      e.flight = Math.min(0.87, (distance(e.aim, e) + 25) / 265);
      e.timer = 2.1 + e.flight;
    }
    if (e.kind !== "lord") {
      for (const m of this.thorns) {
        const d = distance(m, e) || 1;
        if (d < 37) {
          e.x += ((e.x - m.x) * (37 - d)) / d;
          e.y += ((e.y - m.y) * (37 - d)) / d;
        }
      }
      e.x = clamp(e.x, 21, this.w - 21);
      e.y = clamp(e.y, 55, this.floor);
    }
    if (
      e.age > 0.48 &&
      distance(this.player, e) < e.radius + 5 &&
      (e.kind !== "lord" || this.shield)
    )
      this.hurt();
  }
  step(dt: number) {
    if (this.outcome || this.intro) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.time += dt;
    this.sinceWave += dt;
    for (const e of this.effects) {
      e.time -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (!e.text) e.vy += 220 * dt;
    }
    this.effects = this.effects.filter((e) => e.time > 0);
    if (this.slash && (this.slash.age += dt) > 0.32) this.slash = undefined;
    this.shake = Math.max(0, this.shake - 24 * dt);
    this.immune = Math.max(0, this.immune - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.ghost) {
      this.speed += dt * 345;
      this.player.y = clamp(this.player.y + this.speed * dt, 45, this.floor);
      if (this.player.y === this.floor) this.speed = 0;
    }
    if (this.between > 0) {
      this.between = Math.max(0, this.between - dt);
      if (!this.between) {
        this.heal();
        this.wave++;
        this.group = 0;
        this.sinceWave = 0;
        this.nextGroup();
        this.combo = 0;
      }
      return;
    }
    if (this.ready && this.queued) {
      this.dash(this.queued);
      return;
    }
    this.chainTime = Math.max(0, this.chainTime - dt);
    if (!this.chainTime) this.combo = 0;
    this.spawnTime -= dt;
    if (this.spawnTime <= 0 && this.progress < 1 && this.enemies.length <= 2)
      this.nextGroup();
    for (const e of this.enemies) this.move(e, dt);
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (distance(this.player, s) < 12) {
        this.hurt();
        return false;
      }
      return s.x > 0 && s.y > 0 && s.x < this.w && s.y < this.h;
    });
    this.thorns = this.thorns.filter((m) => {
      if (distance(this.player, m) >= 17) return true;
      this.burst(m, pink, 23);
      this.hurt();
      return false;
    });
  }
}
