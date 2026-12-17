import type { Hole, Point, Rail } from "./courses.ts";

export const radius = 0.29,
  curb = 0.125,
  railHeight = 0.32,
  dt = 1 / 120;
export type Shot = { angle: number; power: number; chip: boolean };
export type Ball = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  time: number;
  token: boolean;
  portalLock: number;
  status: "ready" | "rolling" | "lost" | "sunk";
};
export type Hit =
  | "rail"
  | "bounce"
  | "star"
  | "warp"
  | "bumper"
  | "fast"
  | "cup";
export type Course = {
  hole: Hole;
  walls: { rail: Rail; top: number }[];
  goal: number;
  prize: number;
};

export function surface(hole: Hole, x: number, z: number) {
  for (const { shape, height } of hole.islands) {
    let inside = false;
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const [a, b] = shape[i],
        [c, d] = shape[j];
      if (b > z != d > z && x < ((c - a) * (z - b)) / (d - b) + a)
        inside = !inside;
    }
    if (inside) return height;
  }
  return -Infinity;
}

export function course(hole: Hole): Course {
  const walls = hole.islands.flatMap(({ shape, height }) =>
    shape.map((p, i) => ({
      rail: [...p, ...shape[(i + 1) % shape.length]] as Rail,
      top: height + railHeight,
    })),
  );
  for (const rail of hole.rails ?? []) {
    const [x, z, a, b] = rail;
    walls.push({ rail, top: surface(hole, (x + a) / 2, (z + b) / 2) + 0.68 });
  }
  return {
    hole,
    walls,
    goal: surface(hole, ...hole.cup),
    prize: surface(hole, ...hole.star),
  };
}

export function spawn(hole: Hole): Ball {
  return {
    x: hole.tee[0],
    y: surface(hole, ...hole.tee),
    z: hole.tee[1],
    vx: 0,
    vy: 0,
    vz: 0,
    time: 0,
    token: false,
    status: "ready",
    portalLock: -1,
  };
}

export function launch(b: Ball, shot: Shot) {
  const p = Math.max(0.045, Math.min(1, shot.power));
  const speed = shot.chip ? 10.4 * p : 14.5 * p;
  b.vx = speed * Math.sin(shot.angle);
  b.vz = -speed * Math.cos(shot.angle);
  b.vy = shot.chip ? 10.6 * p : 0;
  b.time = 0;
  b.status = "rolling";
}

function repel(b: Ball, x: number, z: number, r: number, kick = false) {
  const dx = b.x - x,
    dz = b.z - z;
  const len = Math.hypot(dx, dz);
  if (len >= r || len < 0.00001) return false;
  const nx = dx / len,
    nz = dz / len;
  b.x = x + nx * r;
  b.z = z + nz * r;
  const into = b.vx * nx + b.vz * nz;
  if (into >= 0) return false;
  const impulse = kick ? Math.min(11, 3.8 - into * 0.93) - into : -1.77 * into;
  b.vx += impulse * nx;
  b.vz += impulse * nz;
  return into < -0.5 || kick;
}

const clamp = (a: number, min: number, max: number) =>
  Math.max(min, Math.min(max, a));
function distance(b: Ball, p: Point) {
  return Math.hypot(b.x - p[0], b.z - p[1]);
}

export function step(c: Course, b: Ball, onHit?: (h: Hit) => void) {
  if (b.status !== "rolling") return b.status;
  const { hole } = c;
  b.time += dt;
  const oldY = b.y;
  b.vy -= 21 * dt;
  b.y += b.vy * dt;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  // A chip clears a rail when the bottom of the ball is above the lip.
  for (const {
    rail: [x, z, a, d],
    top,
  } of c.walls) {
    if (b.y >= top || b.y < top - 1.75) continue;
    const t = clamp(
      ((b.x - x) * (a - x) + (b.z - z) * (d - z)) /
        ((a - x) ** 2 + (d - z) ** 2),
      0,
      1,
    );
    if (repel(b, x + t * (a - x), z + t * (d - z), radius + curb))
      onHit?.("rail");
  }
  for (const { at, radius: r } of hole.bumpers ?? []) {
    if (b.y < surface(hole, ...at) + 0.94 && repel(b, ...at, r + radius, true))
      onHit?.("bumper");
  }
  let ground = surface(hole, b.x, b.z);
  if (b.y <= ground && oldY >= ground - 0.001) {
    b.y = ground;
    if (b.vy < -2.6) {
      b.vy = -b.vy * 0.265;
      b.vx *= 0.65;
      b.vz *= 0.65;
      onHit?.("bounce");
    } else b.vy = 0;
  }
  if (
    !b.token &&
    Math.abs(b.y - c.prize - 0.35) < 0.85 &&
    distance(b, hole.star) < 0.8
  ) {
    b.token = true;
    onHit?.("star");
  }
  if (hole.portals && b.y - ground < 0.38 && b.y >= ground) {
    const index = hole.portals.findIndex((p) => distance(b, p) < 0.65);
    if (index < 0) b.portalLock = -1;
    else if (index !== b.portalLock) {
      b.portalLock = 1 - index;
      const out = hole.portals[b.portalLock];
      b.x = out[0];
      b.z = out[1];
      ground = b.y = surface(hole, ...out);
      b.vy = 0;
      onHit?.("warp");
    }
  }
  const d = distance(b, hole.cup);
  const speed = Math.hypot(b.vx, b.vz);
  if (b.y >= c.goal && b.y < c.goal + 0.21 && d < 0.58) {
    if (speed <= 7.2) {
      b.status = "sunk";
      onHit?.("cup");
      return b.status;
    }
    if (
      Math.hypot(
        b.x - b.vx * dt - hole.cup[0],
        b.z - b.vz * dt - hole.cup[1],
      ) >= 0.58
    )
      onHit?.("fast");
  }
  if (b.y < -2.6 || b.time > 9) {
    b.status = "lost";
  } else if (b.y === ground && b.vy === 0) {
    const next = Math.max(0, speed - 5.4 * dt);
    if (next <= 0.04) {
      b.vx = b.vz = 0;
      b.status = "ready";
    } else {
      b.vx *= next / speed;
      b.vz *= next / speed;
    }
  }
  return b.status;
}

// Reuse the gameplay integrator so a predicted bounce is also a playable one.
export function preview(c: Course, start: Ball, shot: Shot) {
  const b = { ...start };
  launch(b, shot);
  const dots: Ball[] = [];
  let previous = start,
    landing: Ball | undefined;
  let length = 0,
    warped = false;
  const mark = (h: Hit) => {
    if (h === "warp") warped = true;
    if (h === "bounce" && !landing) landing = { ...b };
  };
  while (b.status === "rolling" && length < (shot.chip ? 15 : 11)) {
    step(c, b, mark);
    if (b.y < -0.15) break;
    const d = Math.hypot(b.x - previous.x, b.y - previous.y, b.z - previous.z);
    if (d > 0.37) {
      if (!warped) length += d;
      warped = false;
      previous = { ...b };
      dots.push(previous);
    }
  }
  return { dots, end: b, landing };
}
