export type Mat = "pine" | "steel" | "cable";
export type Bar = { a: number; b: number; mat: Mat };
export type Site = {
  name: string;
  tip: string;
  n: number;
  biome: number;
  tier: number;
  budget: number;
  par: number;
  anchors: number[];
  floats: number[];
  plan: Bar[];
  wind: number;
  cargo: number;
  channel: number;
  seed: number;
};
export const id = (x: number, y: number) => x + 16 * (y + 3);
export const X = (i: number) => i % 16;
export const Y = (i: number) => Math.floor(i / 16) - 3;
export const length = (a: number, b: number) =>
  Math.hypot(X(a) - X(b), Y(a) - Y(b));
export const kit: Record<
  Mat,
  {
    price: number;
    span: number;
    weight: number;
    rigid: number;
    limit: number;
    label: string;
    color: string;
  }
> = {
  pine: {
    price: 6,
    span: 1.5,
    weight: 0.066,
    rigid: 1150,
    limit: 56,
    label: "Timber",
    color: "#ffac54",
  },
  steel: {
    price: 16,
    span: 2.24,
    weight: 0.125,
    rigid: 2700,
    limit: 112,
    label: "Steel",
    color: "#58cfff",
  },
  cable: {
    price: 8,
    span: 4.25,
    weight: 0.032,
    rigid: 1450,
    limit: 60,
    label: "Cable",
    color: "#ff7192",
  },
};
export const price = ({ a, b, mat }: Bar) =>
  Math.round(length(a, b) * kit[mat].price);
export const total = (bars: Bar[]) => bars.reduce((s, b) => s + price(b), 0);
export const same = (a: Bar, b: Bar) => a.a === b.a && a.b === b.b;
export const bar = (a: number, b: number, mat: Mat = "pine"): Bar => ({
  a: Math.min(a, b),
  b: Math.max(a, b),
  mat,
});
export const materials: Mat[] = ["pine", "steel", "cable"];
export const regions = [
  "Spruce Sound",
  "Copper Coast",
  "Icewater",
  "Lantern Strait",
];
export const isFixed = (s: Site, i: number) => s.anchors.includes(i);
export function validPoint(s: Site, i: number) {
  if (!Number.isInteger(i) || X(i) > s.n || Math.abs(Y(i)) > 3) return false;
  if (isFixed(s, i) || s.floats.includes(i)) return true;
  if (Y(i) < 0 && (X(i) === 0 || X(i) === s.n || Y(i) < -2)) return false;
  if (Y(i) < 0 && Math.abs(X(i) - s.n / 2) < s.channel) return false;
  return true;
}
export function problem(s: Site, b: Bar, bars: Bar[]) {
  if (
    !materials.slice(0, s.tier).includes(b.mat) ||
    b.a >= b.b ||
    !validPoint(s, b.a) ||
    !validPoint(s, b.b)
  )
    return "Choose two different joints";
  if (Y(b.a) === 0 && Y(b.b) === 0) return "The rails are already in place";
  if (isFixed(s, b.a) && isFixed(s, b.b)) return "Both anchors are fixed";
  const k = kit[b.mat];
  if (length(b.a, b.b) > k.span)
    return k.label + " reaches " + k.span + " squares";
  if (bars.some((x) => same(x, b))) return "Already connected";
  if (total(bars) + price(b) > s.budget)
    return "Over budget by " + (total(bars) + price(b) - s.budget);
  return "";
}

// Each plan is both an in-world blueprint and a playable reference solution.
type Spec = [
  string,
  string,
  number,
  string,
  number,
  number,
  number?,
  number?,
  number?,
];
const manifest: Spec[] = [
  [
    "Saltwick",
    "Join each gold anchor to the nearest white rail joint.",
    3,
    "feet",
    1,
    0,
  ],
  [
    "Pine Hollow",
    "Lock the middle joint into a triangle. The ends need braces too.",
    4,
    "feet",
    1,
    1,
  ],
  [
    "Foxglove",
    "Build a row of triangles above the line. The train runs between the trusses.",
    4,
    "top",
    1,
    1,
    0,
    1,
  ],
  [
    "Old Mill",
    "Use both sides of the stone pier. Every white joint carries weight.",
    6,
    "split",
    1,
    2,
  ],
  [
    "The Foundry",
    "Steel reaches two squares across and one up. Try long diagonal struts.",
    5,
    "long",
    2,
    1,
  ],
  [
    "Pilgrim Bay",
    "Keep the boat lane clear. Brace a high truss with steel.",
    6,
    "top",
    2,
    2,
    0,
    2,
  ],
  [
    "Twin Drums",
    "Blue pontoons rise with the tide. Tie them to the deck with short triangles.",
    6,
    "float",
    2,
    2,
  ],
  [
    "Cinder Bluff",
    "Gusts push on the load and every beam. Keep the frame compact.",
    7,
    "split",
    2,
    3,
    1,
  ],
  [
    "Skyhooks",
    "Pink cables pull, never push. Hang the deck from the high anchors.",
    6,
    "hang",
    3,
    2,
    0,
    2,
  ],
  [
    "North Light",
    "Use the middle tower for another set of stays. Short cables stretch less.",
    8,
    "tower",
    3,
    3,
    1,
    2,
  ],
  [
    "Floe Crossing",
    "Spread the load between floating pontoons. Allow for vertical movement.",
    8,
    "float",
    3,
    3,
    1,
  ],
  [
    "Whaleback",
    "A long middle span needs depth. Support the deck from both high cliffs.",
    8,
    "hang",
    3,
    3,
    1,
    3,
  ],
  [
    "Lantern Quay",
    "A fixed pier divides the span. Cross braces resist the evening gusts.",
    8,
    "split",
    3,
    3,
    2,
  ],
  [
    "Silk Reach",
    "Tie the two outside spans to towers. Use the pier for the middle.",
    9,
    "hybrid",
    3,
    4,
    2,
    1,
  ],
  [
    "Drift Market",
    "Tides surge under the long train. Triangles link the moving supports.",
    10,
    "float",
    3,
    4,
    2,
  ],
  [
    "Last Light",
    "Bring the lighthouse fuel across the strait. Use every part of your kit.",
    12,
    "final",
    3,
    5,
    2,
    0,
  ],
];
export function make(spec: Spec, seed: number): Site {
  const [name, tip, n, kind, tier, cargo, wind = 0, channel = 0] = spec;
  const s: Site = {
    name,
    tip,
    n,
    tier,
    cargo,
    wind,
    channel,
    biome: Math.floor(seed / 4) % 4,
    seed,
    anchors: [id(0, 0), id(n, 0)],
    floats: [],
    plan: [],
    par: 0,
    budget: 9999,
  };
  const put = (x: number, y: number, u: number, v: number, m: Mat = "pine") => {
    const b = bar(id(x, y), id(u, v), m);
    if (!s.plan.some((q) => same(q, b))) s.plan.push(b);
  };
  const truss = (a: number, b: number, y: number, m: Mat) => {
    for (let x = a + 1; x < b; x++) {
      put(x, y, x, 0);
      if (x > a + 1) put(x - 1, y, x, y, m);
      if (x <= Math.ceil((a + b) / 2)) put(x - 1, 0, x, y, m);
      if (x >= (a + b) / 2) put(x + 1, 0, x, y, m);
    }
  };
  const mid = Math.floor(n / 2);
  switch (kind) {
    case "feet":
    case "long":
      s.anchors.push(id(0, -1), id(n, -1));
      for (let j = 1; j <= Math.floor((n - 1) / 2); j++) {
        put(0, -1, j, 0, j === 1 ? "pine" : "steel");
        put(n, -1, n - j, 0, j === 1 ? "pine" : "steel");
      }
      if (n === 5) {
        put(1, 0, 2, 1);
        put(2, 1, 2, 0);
        put(2, 1, 3, 0);
        put(2, 1, 3, 1);
        put(3, 1, 3, 0);
        put(3, 1, 4, 0);
      }
      if (n === 4) {
        put(1, 0, 2, 1);
        put(2, 1, 3, 0);
        put(2, 1, 2, 0);
      }
      break;
    case "split":
      s.anchors.push(id(mid, 0));
      truss(0, mid, -1, tier === 1 ? "pine" : "steel");
      truss(mid, n, 1, tier === 1 ? "pine" : "steel");
      break;
    case "top":
      truss(0, n, 1, tier === 1 ? "pine" : "steel");
      break;
    case "float":
      for (let i = 2; i < n; i += 2) {
        s.floats.push(id(i, -1));
        if (i > 2) put(i - 2, -1, i, -1, "steel");
        if (i === 2) put(0, 0, 2, -1, "steel");
        if (i === n - 2) put(i, -1, n, 0, "steel");
        put(i, -1, i, 0);
        put(i, -1, i - 1, 0);
        put(i, -1, i + 1, 0);
      }
      break;
    case "final":
      s.anchors.push(id(0, 2), id(n, 2));
      s.floats.push(id(4, -1), id(6, -1), id(8, -1));
      for (let j = 1; j <= 3; j++) {
        put(0, 2, j, 0, "cable");
        put(n, 2, n - j, 0, "cable");
      }
      for (const u of [4, 6, 8]) {
        put(u, -1, u, 0);
        put(u, -1, u - 1, 0);
        put(u, -1, u + 1, 0);
      }
      put(4, -1, 6, -1, "steel");
      put(6, -1, 8, -1, "steel");
      break;
    case "hybrid":
    case "tower":
    case "hang":
      s.anchors.push(id(0, 2), id(n, 2));
      if (kind === "tower") s.anchors.push(id(mid, 2));
      if (kind === "hybrid") s.anchors.push(id(mid, 0), id(mid + 1, 0));
      for (let i = 1; i < n; i++) {
        if (isFixed(s, id(i, 0))) continue;
        const nearest = i <= n / 2 ? 0 : n;
        if (kind === "tower" && Math.abs(mid - i) <= 2)
          put(mid, 2, i, 0, "cable");
        else if (length(id(nearest, 2), id(i, 0)) <= 4.25)
          put(nearest, 2, i, 0, "cable");
        else {
          put(i - 1, 0, i, 1);
          put(i + 1, 0, i, 1);
          put(i, 1, i, 0);
        }
      }
      break;
  }
  s.par = total(s.plan);
  s.budget = Math.ceil((s.par * (seed < 4 ? 2 : 1.35)) / 5) * 5;
  return s;
}
const targets = [
  16, 38, 56, 70, 115, 175, 65, 120, 92, 105, 92, 140, 113, 95, 130, 205,
];
export const routes = manifest.map((spec, i) => ({
  ...make(spec, i),
  par: targets[i],
}));
export function daily(day: number) {
  const seed = (Math.imul(day, 16807) >>> 0) % 2147483647;
  const base = manifest[4 + (seed % 12)];
  const s = make([...base], (seed % 4000) + 100);
  s.name = "Daily dispatch";
  s.cargo = 2 + ((seed >> 6) % 4);
  s.wind = 1 + ((seed >> 11) % 2);
  s.budget = Math.ceil(s.par * 1.45);
  return s;
}
export function workshop(
  n: number,
  wind: number,
  cars: number,
  support: number,
) {
  const s = make(
    [
      "Workshop",
      "Free build • design your own railway",
      n,
      "plain",
      3,
      cars,
      wind,
    ],
    28 + n + wind * 4 + support * 3,
  );
  s.budget = Infinity;
  s.anchors.push(id(0, -1), id(n, -1));
  if (support === 1)
    s.anchors.push(id(0, 2), id(n, 2), id(Math.floor(n / 2), 2));
  if (support === 2) for (let j = 2; j < n; j += 2) s.floats.push(id(j, -1));
  if (support === 3) s.anchors.push(id(Math.floor(n / 2), 0));
  return s;
}
