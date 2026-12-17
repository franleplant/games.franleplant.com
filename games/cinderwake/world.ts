export type Vec = { x: number; z: number };
export const point = (angle: number, length = 1): Vec => ({
  x: Math.sin(angle) * length,
  z: Math.cos(angle) * length,
});
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const bearing = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z);
export const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const plus = (a: Vec, b: Vec) => ({ x: a.x + b.x, z: a.z + b.z });
export const offset = (a: Vec, t: number, r: number) => plus(a, point(t, r));
export const clamp = (a: number, min: number, max: number) =>
  Math.min(max, Math.max(min, a));
export const pi = Math.PI,
  tau = 2 * pi;
export function dice(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const regions = [
  {
    name: "Vermilion Pass",
    boss: "Goro, the Gatekeeper",
    story:
      "The sun fell here. The first to catch its fire were the guardians at the gate.",
    end: "Goro lays down his club. In its shadow you find a spear, still cold from the heights.",
  },
  {
    name: "The Silent Peaks",
    boss: "Yura, the Moon Weaver",
    story:
      "Yura stitched a winter sky to keep the fire out. Now her needles point at you.",
    end: "The sky comes apart at the seams. Behind it, the sun beats like a heart.",
  },
  {
    name: "Ashen Caldera",
    boss: "The Hollow Sun",
    story:
      "A god without a name sits in the sun’s empty shell. Carry the dawn home.",
    end: "You open your hands. A thousand sparks take wing. Far below, children run outside to watch the first sunrise in a hundred years.",
  },
];
export type Kind =
  | "landing"
  | "camp"
  | "seal"
  | "forge"
  | "throne"
  | "trial"
  | "spring"
  | "cache";
export type Island = Vec & {
  id: number;
  r: number;
  kind: Kind;
  name: string;
  clear: boolean;
  seen: boolean;
  links: number[];
  wave: number;
  total: number;
};
export type Bridge = { a: number; b: number; width: number };
export type Rock = Vec & { r: number; tree: boolean };
export type World = {
  isles: Island[];
  bridges: Bridge[];
  rocks: Rock[];
  foxes: (Vec & { home: number; found: boolean })[];
};
const plans = [
  [
    [0, 0],
    [-15, -16],
    [15, -16],
    [-21, -40],
    [21, -40],
    [0, -34],
    [0, -61],
    [-43, -30],
    [42, -25],
    [0, -14],
  ],
  [
    [0, 0],
    [-21, -10],
    [2, -24],
    [-30, -36],
    [24, -33],
    [-6, -45],
    [-10, -73],
    [26, -10],
    [-45, -20],
    [-23, -57],
  ],
  [
    [0, 0],
    [0, -22],
    [22, -8],
    [-21, -39],
    [24, -33],
    [1, -52],
    [4, -82],
    [-24, -12],
    [44, -20],
    [24, -55],
  ],
];
const paths = [
  [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [5, 6],
    [1, 7],
    [7, 3],
    [4, 8],
    [2, 8],
    [0, 9],
  ],
  [
    [0, 1],
    [0, 2],
    [1, 3],
    [1, 2],
    [2, 4],
    [2, 5],
    [3, 5],
    [4, 5],
    [5, 6],
    [0, 7],
    [4, 7],
    [1, 8],
    [3, 8],
    [3, 9],
    [9, 5],
  ],
  [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 4],
    [3, 5],
    [4, 5],
    [5, 6],
    [0, 7],
    [7, 3],
    [2, 8],
    [4, 8],
    [5, 9],
  ],
];
const kinds: Kind[] = [
  "landing",
  "camp",
  "camp",
  "seal",
  "seal",
  "forge",
  "throne",
  "trial",
  "spring",
  "cache",
];
const names = [
  "First light",
  "Warden camp",
  "Hunter camp",
  "West seal",
  "East seal",
  "Smithy",
  "Throne",
  "Blood trial",
  "Fox spring",
  "Lost cache",
];
export function terrain(act: number, seed: number): World {
  const random = dice(seed + act * 72131);
  const flip = random() < 0.5 ? -1 : 1;
  const isles: Island[] = plans[act].map(([x, z], id) => ({
    id,
    x: x * flip || 0,
    z,
    r: [8, 8.5, 8.5, 10, 10, 7, 12, 9.5, 5, 4][id],
    kind: kinds[id],
    name:
      id === 6
        ? regions[act].boss
        : id === 3 || id === 4
          ? (x * flip > 0 ? "East" : "West") + " seal"
          : names[id],
    clear: false,
    seen: id === 0,
    links: [],
    wave: 0,
    total: id === 3 || id === 4 ? 2 : id === 7 ? 3 : 1,
  }));
  const bridges = paths[act].map(([a, b]) => {
    isles[a].links.push(b);
    isles[b].links.push(a);
    return { a, b, width: b === 6 ? 2.45 : b === 9 ? 1.12 : 1.67 };
  });
  const rocks: Rock[] = [];
  for (const i of isles) {
    let placed = 0;
    for (let k = 0; k < 42 && placed < (i.r > 8 ? 4 : 2); k++) {
      const tree = placed % 2 === 0;
      const p = offset(i, random() * tau, i.r * (tree ? 0.92 : 0.71));
      if (
        i.links.some(
          (l) =>
            Math.abs(turn(bearing(i, isles[l]), bearing(i, p))) < 3.25 / i.r,
        ) ||
        rocks.some((r) => dist(p, r) < 3.6) ||
        (i.id === 0 && p.z > -1 && Math.abs(p.x) < 4)
      )
        continue;
      rocks.push({ ...p, r: tree ? 0.68 : 0.92, tree });
      placed++;
    }
  }
  const foxes = [1, 2, 3, 4, 7, 8, 9];
  for (let j = foxes.length - 1; j > 0; j--) {
    const k = Math.floor(random() * (j + 1));
    [foxes[j], foxes[k]] = [foxes[k], foxes[j]];
  }
  const spirits = foxes.slice(0, 3).map((home) => {
    const i = isles[home];
    let p = offset(i, 0, 0.69 * i.r);
    for (let j = 0; j < 55; j++) {
      const t = random() * tau;
      p = offset(i, t, 0.71 * i.r);
      if (
        rocks.every((r) => dist(p, r) > 2) &&
        i.links.every((l) => Math.abs(turn(bearing(i, isles[l]), t)) > 0.45)
      )
        break;
    }
    return { ...p, home, found: false };
  });
  return { isles, bridges, rocks, foxes: spirits };
}
export function seals(w: World) {
  return Number(w.isles[3].clear) + Number(w.isles[4].clear);
}
export function walkable(w: World, p: Vec, pad = 0) {
  for (const i of w.isles)
    if (Math.abs(p.x - i.x) < i.r - pad && dist(p, i) <= i.r - pad) return true;
  for (const b of w.bridges) {
    const a = w.isles[b.a],
      e = w.isles[b.b];
    const dx = e.x - a.x,
      dz = e.z - a.z;
    const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz);
    if (t < 0 || t > 1 || (b.b === 6 && seals(w) < 2 && t > 0.27)) continue;
    if (Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz) < b.width - pad)
      return true;
  }
  return false;
}
export const center = (w: World, p: Vec) =>
  w.isles.reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));
export function route(w: World, from: Vec, to: number) {
  const start = center(w, from),
    queue = [[start.id]],
    seen = new Set<number>();
  while (queue.length) {
    const path = queue.shift()!,
      n = path.at(-1)!;
    if (n === to) return path;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const next of w.isles[n].links)
      if (next !== 6 || seals(w) === 2) queue.push([...path, next]);
  }
  return [];
}
export const weapons = [
  {
    name: "Sunblade",
    info: "Swift cuts. Every third hit launches foes.",
    speed: 0.32,
    reach: 2.85,
    power: 15,
    arc: 1.44,
    push: 1,
  },
  {
    name: "Frost lance",
    info: "Long, piercing thrusts. Stronger at the tip.",
    speed: 0.39,
    reach: 4.05,
    power: 17,
    arc: 0.7,
    push: 0.86,
  },
  {
    name: "Star maul",
    info: "Wide blows. Crush armour and hurl enemies.",
    speed: 0.54,
    reach: 3.25,
    power: 27,
    arc: 2.02,
    push: 1.5,
  },
];
export type Rune = { name: string; school: number; info: string };
export const relics: Rune[] = [
  {
    name: "Firefly",
    school: 0,
    info: "Hits set foes alight for 5 damage per second.",
  },
  {
    name: "Blast seed",
    school: 0,
    info: "Kills explode for 24 damage in a wide circle.",
  },
  {
    name: "Hot iron",
    school: 0,
    info: "Deal 25% more damage to wounded foes below half life.",
  },
  {
    name: "Sun shard",
    school: 0,
    info: "Nova costs 20 less fire. Adds 18 Nova damage.",
  },
  {
    name: "Quicksilver",
    school: 1,
    info: "Strike 14% faster and charge Draw faster.",
  },
  {
    name: "Storm reed",
    school: 1,
    info: "Every third swing sends a piercing wind blade.",
  },
  {
    name: "Kite tail",
    school: 1,
    info: "Step recovers 20% faster. Run 10% faster.",
  },
  {
    name: "Echo fang",
    school: 1,
    info: "Step deals 14 extra damage and fills 5 fire.",
  },
  { name: "Pine heart", school: 2, info: "Gain 24 maximum life and heal 30." },
  { name: "River pearl", school: 2, info: "Restore 2 life per kill." },
  {
    name: "Jade mail",
    school: 2,
    info: "Take 14% less damage from all sources.",
  },
  { name: "Bitter tea", school: 2, info: "Perfect counters restore 5 life." },
  {
    name: "Falling star",
    school: 3,
    info: "Charged Draw hits 45% harder, with a wider reach.",
  },
  {
    name: "Mountain root",
    school: 3,
    info: "Gain 35% launch force and double wall damage.",
  },
  {
    name: "Mirror scale",
    school: 3,
    info: "Counter window lasts 0.07s longer. Returns 15 more damage.",
  },
  {
    name: "Toll bell",
    school: 3,
    info: "Deal 25% more posture damage. Breaks fill 10 fire.",
  },
];
export const schools = [
  ["Flame", "Nova also ignites every foe in the arena."],
  ["Wind", "Perfect counters instantly reset Step."],
  ["Grove", "Gain a shield at the start of each wave."],
  ["Stone", "Charged Draw sends out a shockwave."],
];

// The first leg may start on the rim of a court or behind a boulder.
// Subsequent legs are clear by construction along bridge centre lines.
export function approach(w: World, from: Vec, to: Vec): Vec[] {
  const free = (p: Vec) =>
    walkable(w, p, 0.34) && !w.rocks.some((r) => dist(r, p) < r.r + 0.58);
  const clear = (a: Vec, b: Vec) => {
    const d = dist(a, b),
      t = bearing(a, b);
    for (let n = 0.2; n < d; n += 0.17)
      if (!free(offset(a, t, n))) return false;
    return true;
  };
  if (clear(from, to)) return [to];
  type Node = Vec & { travel: number; score: number; prev?: Node };
  const open: Node[] = [{ x: from.x, z: from.z, travel: 0, score: 0 }];
  const seen = new Set<number>();
  const step = 0.51;
  while (open.length && seen.size < 1800) {
    let best = 0;
    for (let j = 1; j < open.length; j++)
      if (open[j].score < open[best].score) best = j;
    const p = open.splice(best, 1)[0],
      key = (v: Vec) => Math.round(v.x / step) * 1000 + Math.round(v.z / step);
    if (seen.has(key(p))) continue;
    seen.add(key(p));
    if (dist(p, to) < 0.69) {
      const path: Vec[] = [to];
      for (let q: Node | undefined = p; q?.prev; q = q.prev)
        if (!clear(q.prev, path[0])) path.unshift({ x: q.x, z: q.z });
      return path;
    }
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const n = { x: p.x + dx * step, z: p.z + dz * step };
        if (seen.has(key(n)) || !free(n)) continue;
        const travel = p.travel + dist(p, n);
        open.push({ ...n, prev: p, travel, score: travel + dist(n, to) * 1.1 });
      }
  }
  return [to];
}

export const vows = [
  [
    { name: "Red tide", info: "A perfect Step sends six blades outward." },
    {
      name: "Thunderclap",
      info: "Your third swing shatters enemy shots within four strides.",
    },
  ],
  [
    {
      name: "Cold star",
      info: "Nova freezes ordinary foes for two seconds. It breaks a god’s posture faster.",
    },
    {
      name: "Last ember",
      info: "Once per fight, a lethal blow consumes 40 fire and restores 30 life.",
    },
  ],
];
