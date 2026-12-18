import { clamp, F, type Engine } from "./sim.ts";

export const sectors = [
  {
    zone: "Ember Strait",
    approach: "Slipstream",
    boss: "Kestrel",
    task: "Fly through 4 relay gates",
    brief: "Dodge the fan of shots. Track the core as soon as its shield drops.",
    hp: 540,
  },
  {
    zone: "Glass Reach",
    approach: "Convoy rescue",
    boss: "Viper",
    task: "Intercept 4 bombers",
    brief:
      "The left gun leads your movement. The right sprays flak. Destroy both to expose Viper’s core.",
    hp: 510,
  },
  {
    zone: "Ash Divide",
    approach: "Mine run",
    boss: "Leviathan",
    task: "Thread 4 gold gaps",
    brief:
      "Leave the striped lane before the beam fires. Below half health, Leviathan targets its own core with crossing beams. Roll through or break lock.",
    hp: 680,
  },
] as const;

export const modules = {
  optics: ["Wide sight", "Lock on from 35% farther away."],
  capacitor: ["Fast charge", "Pulse recharges in four seconds instead of six."],
  leech: ["Salvage coil", "A timed Pulse counter repairs one hull segment."],
  arc: ["Arc cannon", "Fire at a second target for half damage. Single targets take 25% extra."],
  focus: ["Railgun", "Hold a lock for one second to double cannon damage."],
  armour: ["Ceramic hull", "Add two permanent hull segments for this flight and repair three."],
  blast: ["Shock front", "Double Pulse damage on a locked core."],
  slip: [
    "Slip drive",
    "Roll every 1.2 seconds. Each roll cuts one second from the Pulse cooldown.",
  ],
  reserve: ["Last stand", "Survive a fatal hit once with three hull and two seconds of shielding."],
} as const;
export type Module = keyof typeof modules;
export const choices: Module[][] = [
  ["optics", "capacitor", "leech"],
  ["arc", "focus", "armour"],
  ["blast", "slip", "reserve"],
];

export type Target = { x: number; y: number; hp: number; max: number };
export type Phase = "approach" | "refit" | "boss" | "clear";
export type Sortie = ReturnType<typeof sortie>;
export const driveLength = 240;
export const centerRadius = 165;
const flight = { route: 0, elite: false, charge: 0, overdrive: 0, grazes: 0 };
export function sortie(wraith = false, route = 0, elite = false) {
  return {
    ...flight,
    route,
    elite,
    phase: "approach" as Phase,
    wraith,
    kit: [] as Module[],
    marks: [0, 0, 0],
    hits: 0,
    successes: 0,
    wave: 0,
    wing: [0, 0],
    body: { x: 0, y: 0 },
    core: sectors[0].hp as number,
    roll: 0,
    rollWait: 0,
    direction: 1,
    chain: 0,
    streak: 0,
    focus: 0,
    selected: 0,
    reserve: false,
    spot: { x: 0, y: 0 },
    cross: { x: 0, y: 0 },
    counter: false,
    dual: false,
    cache: false,
    rescued: 0,
    events: "",
    display: 0,
    blast: 0,
    burst: { x: 0, y: 0 },
    ready: false,
    shots: 0,
    perfect: 0,
  };
}
export const maxHull = (s: Sortie) => (s.wraith ? 4 : 6) + (s.kit.includes("armour") ? 2 : 0);
export const pulseTime = (s: Sortie) => (s.kit.includes("capacitor") ? 240 : 360);
export const rollTime = (s: Sortie) => (s.kit.includes("slip") ? 72 : 150);
export const badgeCount = (marks: number[]) =>
  marks.reduce((n, m) => n + (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1), 0);
export const unlocked = (marks: number[]) => Boolean(marks[2] & 1) || badgeCount(marks) >= 5;
export const validMarks = (data: unknown): data is number[] =>
  Array.isArray(data) &&
  data.length === 3 &&
  data.every((x) => Number.isInteger(x) && x >= 0 && x < 8);
export function validSortie(s: Sortie | undefined, level: number): s is Sortie {
  if (!s || !["approach", "refit", "boss", "clear"].includes(s.phase) || !validMarks(s.marks))
    return false;
  if (
    !Array.isArray(s.kit) ||
    s.kit.length !== level - Number(s.phase === "approach" || s.phase === "refit") ||
    !s.kit.every((m, i) => choices[i]?.includes(m))
  )
    return false;
  if (!Array.isArray(s.wing) || s.wing.length !== 2 || !s.wing.every(Number.isInteger))
    return false;
  for (const key of ["body", "spot", "cross", "burst"] as const)
    if (!Number.isInteger(s[key]?.x) || !Number.isInteger(s[key]?.y)) return false;
  // Pre-Overdrive flights used the original route and stock difficulty.
  if (!("route" in s)) Object.assign(s, flight);
  const defaults = sortie();
  for (const k of Object.keys(defaults) as (keyof Sortie)[]) {
    if (typeof s[k] !== typeof defaults[k]) return false;
    if (typeof s[k] === "number" && !Number.isInteger(s[k])) return false;
  }
  return (
    s.wave >= 0 &&
    s.wave <= 6 &&
    s.route >= 0 &&
    s.route < 6 &&
    s.charge >= 0 &&
    s.charge <= 3 &&
    s.overdrive >= 0 &&
    s.overdrive <= driveLength &&
    s.grazes >= 0
  );
}

export const approachLength = [140, 340, 166];
const eliteLength = [104, 264, 116];
// Each route has a mirrored partner. A flight's route also determines
// the carriers' attack direction and the bomber formations.
const courses = [
  {
    gates: [
      [275, 100],
      [-580, 355],
      [-860, -305],
      [700, 170],
      [90, 430],
      [760, -340],
    ],
    gaps: [1, 2, 5, 0, 4, 3],
  },
  {
    gates: [
      [-90, 265],
      [600, -380],
      [845, 330],
      [-255, 395],
      [-870, -240],
      [150, -440],
    ],
    gaps: [2, 5, 1, 4, 3, 0],
  },
  {
    gates: [
      [140, -225],
      [790, 320],
      [-625, -410],
      [-750, 330],
      [245, -280],
      [890, 265],
    ],
    gaps: [5, 3, 0, 2, 1, 4],
  },
];
const mirror = (s: Sortie) => (s.route % 2 === 0 ? 1 : -1);
const waveTime = (s: Sortie, level: number) => (s.elite ? eliteLength : approachLength)[level - 1];
export function passage(f: Int32Array, s: Sortie) {
  const level = f[F.stage],
    duration = waveTime(s, level),
    left = Math.max(0, (s.wave + 1) * duration - f[F.age]),
    wave = Math.min(5, s.wave),
    course = courses[Math.floor(s.route / 2)];
  let { x, y } = s.spot;
  if (level === 1) {
    const [cx, cy] = course.gates[wave];
    // Ease to a stop on the flight plane so the pilot can finish aiming.
    const sway = wave || s.elite ? Math.sin((Math.PI * left) / duration) ** 2 : 0;
    x = mirror(s) * Math.round(cx * (1 - sway * (s.elite ? 1.35 : 0.68)));
    y = Math.round(cy * (1 - sway * 0.62));
  } else if (level === 3) {
    const gap = course.gaps[wave];
    x = (Math.floor(gap / 2) - 1) * 750 * mirror(s);
    y = gap % 2 ? 315 : -315;
  }
  const r = level === 2 ? 365 : s.elite ? 255 : level === 3 ? 318 : 365;
  return { x, y, left, duration, z: -left * 0.39, r };
}

function distance(f: Int32Array, p: { x: number; y: number }) {
  return (f[F.x] - p.x) ** 2 + (f[F.y] - p.y) ** 2;
}

function message(s: Sortie, text: string, t = 54) {
  s.events = text;
  s.display = t;
}

function reward(s: Sortie, f: Int32Array, points: number, label: string) {
  s.chain = Math.min(5, s.chain + 1);
  s.streak = 300;
  const bonus = points * s.chain;
  f[F.score] += bonus;
  message(s, label + "  +" + bonus);
}

function resetPhase(s: Sortie, f: Int32Array, phase: Phase) {
  s.phase = phase;
  s.wave = 0;
  s.wing = [0, 0];
  s.cache = s.counter = s.ready = false;
  s.selected = -1;
  s.roll = s.rollWait = s.display = s.focus = s.blast = 0;
  s.body = { x: 0, y: 0 };
  f[F.age] = f[F.locked] = f[F.pulse] = f[F.shield] = f[F.cooldown] = 0;
  f.fill(0, F.shots, F.swarm);
}
export function refit(s: Sortie, f: Int32Array, choice: number) {
  const module = choices[f[F.stage] - 1][choice];
  if (!module || s.phase !== "refit") return;
  s.kit.push(module);
  if (module === "armour") f[F.hull] = Math.min(maxHull(s), f[F.hull] + 3);
  if (module === "reserve") s.reserve = true;
  resetPhase(s, f, "boss");
  s.core = sectors[f[F.stage] - 1].hp;
  if (f[F.stage] === 2) s.wing = [125, 125];
}

export function dive(f: Int32Array) {
  for (let p = F.leaders; p < F.swarm; p += 6) {
    const z = f[p + 2];
    if (z > 0 && z < 2200 && z % 45 === 0 && f[F.age] >= 140) {
      return { x: f[p + 3], y: f[p + 4], ticks: z / 45 };
    }
  }
}

export function beamLane(s: Sortie, f: Int32Array) {
  if (s.phase !== "boss" || f[F.stage] !== 3) return;
  const phase = f[F.age] % 230;
  const age = s.dual && phase >= 126 ? phase - 102 : phase;
  if (age < 24 || age > 114) return;
  const vertical = Math.floor(f[F.age] / 230) % 2 === 0;
  return {
    x: s.cross.x,
    y: s.cross.y,
    vertical,
    horizontal: !vertical || s.dual,
    both: s.dual,
    ticks: 98 - age,
  };
}

export function vulnerable(s: Sortie, f: Int32Array) {
  if (s.phase === "approach") return f[F.stage] === 2 && s.wing.some(Boolean);
  if (s.phase !== "boss" || f[F.age] < 36) return false;
  switch (f[F.stage]) {
    case 1:
      return f[F.age] % 246 >= 80;
    case 2:
      return !s.wing.some(Boolean);
    default:
      return f[F.age] % 230 >= 98;
  }
}

// The flight plane and the gun sight share x/y coordinates in centimetres.
// Wings and bombers are independently hittable. The nearest live one gets lock.
export function targets(s: Sortie, f: Int32Array): Target[] {
  if (f[F.stage] !== 2 || s.phase === "clear" || s.phase === "refit") return [];
  const age = f[F.age] * (s.elite ? 1.15 : 1),
    escort = s.phase === "approach";
  return s.wing.map((hp, i) => {
    const sign = i ? 1 : -1;
    // Each flight encounters a wide pair, a scissor and a high/low split.
    const formation = (s.wave + Math.floor(s.route / 2)) % 3;
    const t = age * 0.021 + s.route;
    let x = s.body.x + sign * 510,
      y = s.body.y + sign * 115;
    if (escort) {
      if (formation === 0) {
        x = sign * (595 + 316 * Math.sin(age * 0.029 + i));
        y = 425 * Math.cos(t + i * 2);
      } else if (formation === 1) {
        x = sign * 835 * Math.sin(t);
        y = sign * 415 * Math.cos(t);
      } else {
        x = 710 * Math.sin(t) + sign * 270;
        y = sign * (305 + 140 * Math.sin(t * 2 + i));
      }
      x = Math.round(x * mirror(s));
      y = Math.round(y);
    }
    return {
      x,
      y,
      hp,
      max: escort ? 64 : 125,
    };
  });
}

function fire(
  s: Sortie,
  f: Int32Array,
  origin: { x: number; y: number },
  spread: number,
  tilt: number,
  lead = 0,
) {
  const x = clamp(f[F.x] + f[F.vx] * lead, 1160);
  const y = clamp(f[F.y] + f[F.vy] * lead, 600);
  for (let i = -spread; i <= spread; i++) {
    const p = F.shots + (s.shots++ % 32) * 6;
    f[p] = origin.x;
    f[p + 1] = origin.y;
    f[p + 2] = 3600;
    f[p + 3] = Math.trunc((x - origin.x) / 60) + i * 5;
    f[p + 4] = Math.trunc((y - origin.y) / 60) + i * tilt;
  }
}

function incoming(s: Sortie, f: Int32Array) {
  const attack = dive(f),
    lane = beamLane(s, f);
  if (attack && attack.ticks <= 19 && distance(f, attack) < 390 ** 2) return true;
  if (lane && lane.ticks > 0 && lane.ticks <= 19 && inBeam(f, lane)) return true;
  for (let p = F.shots; p < F.leaders; p += 6) {
    const t = f[p + 2] / 60;
    if (
      t > 0 &&
      t <= 19 &&
      (f[p] + t * f[p + 3] - f[F.x]) ** 2 + (f[p + 1] + t * f[p + 4] - f[F.y]) ** 2 < 230 ** 2
    )
      return true;
  }
  return false;
}
function inBeam(f: Int32Array, b: NonNullable<ReturnType<typeof beamLane>>) {
  return (
    ((b.vertical || b.both) && Math.abs(f[F.x] - b.x) < 290) ||
    (b.horizontal && Math.abs(f[F.y] - b.y) < 210)
  );
}
function hit(f: Int32Array) {
  if (!f[F.shield]) {
    f[F.hull]--;
    f[F.shield] = 90;
  }
}

function charge(s: Sortie) {
  if (s.charge < 3) s.charge++;
}

// Flak disappears on impact. Check for a whole passing volley on its
// last visible tick, then only award it if the pilot survived unscathed.
function passingFlak(f: Int32Array) {
  for (let p = F.shots; p < F.leaders; p += 6) {
    if (f[p + 2] === 60 && (f[p] - f[F.x]) ** 2 + (f[p + 1] - f[F.y]) ** 2 < 315 ** 2) return true;
  }
  return false;
}

function graze(s: Sortie, f: Int32Array, flak: boolean) {
  // Allow only a fresh roll. Holding a shield after a hit, Pulse or a
  // premature roll cannot farm charge by standing in a beam.
  const timed = s.roll >= 16 && s.roll === f[F.shield];
  if (f[F.shield] && !timed) return;
  const lane = beamLane(s, f);
  const closeBeam =
    lane?.ticks === 0 &&
    (((lane.vertical || lane.both) && Math.abs(f[F.x] - lane.x) < 450) ||
      (lane.horizontal && Math.abs(f[F.y] - lane.y) < 370));
  let close = flak || closeBeam;
  for (let p = F.leaders; !close && p < F.swarm; p += 6) {
    if (f[p + 2] === 0 && (f[p + 3] - f[F.x]) ** 2 + (f[p + 4] - f[F.y]) ** 2 < 495 ** 2)
      close = true;
  }
  if (!close) return;
  s.grazes++;
  const label = timed ? "Perfect roll" : "Near miss";
  // A pilot cannot circle an armoured carrier forever farming points.
  if (s.charge === 3 && s.phase === "boss") {
    message(s, label);
    return;
  }
  charge(s);
  reward(s, f, timed ? 200 : 100, label);
}

function flightPath(s: Sortie, level: number, tick: number) {
  const speed = level === 1 ? 0.015 : level === 2 ? 0.021 : 0.024;
  const t = tick * (s.elite ? 1.17 : 1);
  const offset = Math.floor(s.route / 2);
  // Ease Viper into a wider orbit after the last gun explodes.
  const span = s.wing.some(Boolean) ? 510 : 860 - (350 * s.blast) / 36;
  return {
    x: Math.round(Math.sin(t * speed + offset) * span * mirror(s)),
    y: Math.round(Math.sin(t * 0.018 * level + offset * 2) * 335),
  };
}

function prepare(s: Sortie, f: Int32Array) {
  const level = f[F.stage],
    t = f[F.age],
    wave = t % waveTime(s, level),
    boss = s.phase === "boss";
  if (!boss && level === 2 && wave === 0) s.wing = [64, 64];
  if (!boss && level !== 2 && s.elite && wave === 19) {
    // A volley from the hoop forces an evasive move, then a return to center.
    fire(s, f, passage(f, s), 1, s.wave % 2 ? -3 : 3);
  }
  if (boss) {
    s.body = flightPath(s, level, t);
    if (level === 1) {
      const tilt = (Math.floor(t / 246) % 2 ? 3 : -3) * mirror(s);
      if (t % 246 === 65) fire(s, f, s.body, 2, tilt);
      if (s.elite && t % 246 === 145) fire(s, f, s.body, 3, -tilt);
    }
    if (level === 2 && !s.wing.some(Boolean) && t % (s.elite ? 84 : 112) === 50)
      fire(s, f, s.body, 2, Math.floor(t / 112) % 2 ? 3 : -3);
    // Latch the footprint when the warning first appears. Crossing half
    // health during a blast must never add another lane without warning.
    if (level === 3 && (t % 230 === 23 || (s.dual && t % 230 === 125))) {
      if (t % 230 === 23) s.dual = s.elite || s.core <= 340;
      s.cross = s.dual ? flightPath(s, level, t + 74) : { x: f[F.x], y: f[F.y] };
    }
    if (level === 3 && t % 230 === 140) fire(s, f, s.body, 2, 3);
    if (level === 3 && s.elite && t % 230 === 35) fire(s, f, s.body, 2, -3);
  }
  const units = targets(s, f);
  let nearest = Infinity;
  let idx = -1;
  for (const [i, unit] of units.entries()) {
    if (!unit.hp) continue;
    const d = distance(f, unit);
    if (d < nearest) {
      idx = i;
      nearest = d;
    }
    if (boss && t % 130 === 42 + 55 * i) {
      if (i === 0) fire(s, f, unit, s.elite ? 1 : 0, -4, 24);
      else fire(s, f, unit, s.elite ? 3 : 2, 4);
    } else if (!boss && wave === (s.elite ? 54 : 105) + 110 * i) {
      fire(s, f, unit, s.elite ? 1 : 0, i ? 4 : -4);
    }
  }
  if (s.selected !== idx) s.focus = 0;
  s.selected = idx;
  const target = units[idx];
  f[F.coreX] = target?.x ?? s.body.x;
  f[F.coreY] = target?.y ?? s.body.y;
  f[F.hp] = target?.hp ?? (boss ? s.core : 0);
  if (target || vulnerable(s, f))
    return Math.round((target ? 310 : 378) * (s.kit.includes("optics") ? 1.35 : 1));
  return -1;
}

function destroy(s: Sortie, f: Int32Array, point: { x: number; y: number }) {
  s.burst = { x: point.x, y: point.y };
  s.blast = 36;
  if (s.phase === "approach") s.successes++;
  reward(s, f, 250, s.phase === "approach" ? "Bomber down" : "Gun disabled");
}

function resolveShot(s: Sortie, f: Int32Array, reflected: boolean) {
  const idx = s.selected;
  const before = idx >= 0 ? s.wing[idx] : s.core;
  s.focus = f[F.locked] ? s.focus + 1 : 0;
  const damage = (amount: number) => {
    const loss = Math.min(f[F.hp], amount);
    f[F.hp] -= loss;
    f[F.score] += loss * 10;
  };
  if (f[F.locked]) {
    if (s.charge === 3 && !s.overdrive && f[F.hp]) {
      s.charge = 0;
      s.overdrive = driveLength;
      message(s, "Overdrive");
    }
    if (s.overdrive) damage(1);
    if (s.wraith && s.focus % 2 === 0) damage(1);
    if (s.kit.includes("focus") && s.focus >= 60) damage(1);
    if (s.kit.includes("blast") && f[F.pulse] === 72) damage(75);
    if (s.kit.includes("arc")) {
      if (idx >= 0 && s.wing[1 - idx]) {
        if (s.focus % 2 === 0) {
          s.wing[1 - idx]--;
          f[F.score] += 10;
          if (!s.wing[1 - idx]) destroy(s, f, targets(s, f)[1 - idx]);
        }
      } else if (s.focus % 4 === 0) damage(1);
    }
  }
  if (reflected) damage(100);
  if (idx >= 0) {
    s.wing[idx] = f[F.hp];
    if (before > 0 && !f[F.hp]) {
      destroy(s, f, { x: f[F.coreX], y: f[F.coreY] });
      if (s.phase === "approach" && !s.wing.some(Boolean) && passage(f, s).left >= 76) {
        s.spot = { x: f[F.x] > 0 ? -665 : 665, y: s.wave === 1 ? -340 : 310 };
        s.cache = true;
      }
    }
  } else if (s.phase === "boss") s.core = f[F.hp];
}

function approach(s: Sortie, f: Int32Array) {
  const level = f[F.stage],
    duration = waveTime(s, level);
  if (f[F.age] % duration !== 0) return;
  if (level === 2) {
    if (s.wing.some(Boolean)) {
      message(s, "Bomber escaped");
      s.chain = 0;
      s.wing = [0, 0];
    }
    if (s.cache && f[F.hull] > 0 && distance(f, s.spot) <= 365 ** 2) {
      reward(s, f, 200, "Supply recovered");
      f[F.cooldown] = 0;
      f[F.hull] = Math.min(maxHull(s), f[F.hull] + 1);
    }
    s.cache = false;
    s.rescued = s.successes;
  } else {
    const gate = passage(f, s);
    const d = distance(f, gate);
    if (d <= gate.r ** 2) {
      s.successes++;
      if (d <= centerRadius ** 2) {
        charge(s);
        reward(s, f, 250, "Dead center");
      } else reward(s, f, 150, level === 1 ? "Relay linked" : "Clean pass");
      f[F.cooldown] = Math.max(0, f[F.cooldown] - 60);
    } else {
      s.chain = 0;
      if (level === 3) hit(f);
      message(s, level === 1 ? "Missed relay" : "Missed gap");
    }
  }
  s.wave++;
}

export function fly(
  s: Sortie,
  engine: Engine,
  count: number,
  dx: number,
  dy: number,
  pulse: boolean,
  roll: boolean,
) {
  const f = engine.data,
    level = f[F.stage];
  if (f[F.won] || !f[F.hull] || s.phase === "refit") return;
  if (s.overdrive) s.overdrive--;
  if (s.rollWait) s.rollWait--;
  if (s.roll) s.roll--;
  if (s.phase === "clear") {
    s.counter = false;
    // Fly through the explosion. Resolve the final transition tick here
    // because the stock benchmark doesn't know about refits or the Wraith.
    if (f[F.transition] > 1) {
      engine.step(count, dx, dy, 0, -1);
      return;
    }
    f[F.tick]++;
    f[F.transition] = 0;
    if (level === 3) {
      f[F.won] = 1;
      f[F.score] += f[F.hull] * 500;
      return;
    }
    f[F.stage]++;
    f[F.hull] = Math.min(maxHull(s), f[F.hull] + 2);
    s.hits = s.successes = 0;
    resetPhase(s, f, "approach");
    return;
  }
  if (s.display) s.display--;
  if (s.blast) s.blast--;
  if (s.streak && !--s.streak) s.chain = 0;
  if (roll && !s.rollWait) {
    s.roll = 28;
    s.rollWait = rollTime(s);
    s.direction = Math.sign(dx) || (f[F.x] > 0 ? -1 : 1);
    f[F.shield] = Math.max(f[F.shield], 29);
    if (s.kit.includes("slip")) f[F.cooldown] = Math.max(0, f[F.cooldown] - 60);
  }
  const radius = prepare(s, f);
  const flak = passingFlak(f);
  const reflected = pulse && !f[F.cooldown] && incoming(s, f);
  s.ready = f[F.cooldown] === 1;
  const beforeShield = f[F.shield];
  engine.step(count, dx, dy, Number(pulse), radius);
  if (f[F.pulse] === 72) f[F.cooldown] = pulseTime(s);
  if (reflected) {
    s.perfect++;
    charge(s);
    reward(s, f, 350, "Counter");
    if (s.kit.includes("leech")) f[F.hull] = Math.min(maxHull(s), f[F.hull] + 1);
  }
  s.counter = incoming(s, f);
  resolveShot(s, f, reflected);
  const lane = beamLane(s, f);
  if (lane && lane.ticks <= 0 && inBeam(f, lane)) hit(f);
  graze(s, f, flak);
  if (s.phase === "approach") approach(s, f);
  if (beforeShield <= 1 && f[F.shield] === 90) {
    s.hits++;
    s.chain = 0;
    message(s, "Hull hit", 36);
    if (!f[F.hull] && s.reserve) {
      s.reserve = false;
      f[F.hull] = 3;
      f[F.shield] = 120;
      message(s, "Last stand");
    }
  }
  if (!f[F.hull]) return;
  if (s.phase === "approach" && s.wave === (level === 2 ? 3 : 6)) {
    if (s.successes >= 4) {
      s.marks[level - 1] |= 2;
      f[F.hull] = Math.min(maxHull(s), f[F.hull] + 1);
      f[F.score] += 1500;
    }
    s.phase = "refit";
  }
  if (s.phase === "boss" && !s.core) {
    s.marks[level - 1] |= 1;
    if (!s.hits) s.marks[level - 1] |= 4;
    f[F.score] += 2000 + (s.hits ? 0 : 2000) + Math.max(0, 2400 - f[F.age]);
    s.phase = "clear";
    s.counter = false;
    f[F.transition] = 112;
    f[F.locked] = 0;
    f.fill(0, F.shots, F.leaders);
  }
}
