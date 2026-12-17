export const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mod = (x: number, n: number) => ((x % n) + n) % n;
export const angle = (a: number) => mod(a + Math.PI, 2 * Math.PI) - Math.PI;
export function random(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export type Mode = "tour" | "ghost" | "daily";
export type Task =
  | "ramps"
  | "wakes"
  | "clean"
  | "boosts"
  | "links"
  | "perfects";
export const regions = ["Costa Verde", "Iron Harbor", "Sunspire"];
export type Course = {
  name: string;
  region: number;
  light: number;
  width: number;
  sea: number;
  laps: number;
  pace: number;
  task: Task;
  target: number;
  points: number[][];
  jumps: number[][];
  hazards: number[][];
};
export const courses: Course[] = [
  {
    name: "Palm Sound",
    region: 0,
    light: 0,
    width: 22,
    sea: 0.62,
    laps: 2,
    pace: 0.853,
    task: "ramps",
    target: 2,
    points: [
      [-153, 4],
      [-118, -115],
      [-7, -146],
      [101, -112],
      [137, -27],
      [88, 52],
      [36, 138],
      [-89, 129],
    ],
    jumps: [
      [0.09, 0],
      [0.31, -0.4],
      [0.51, 0.45],
      [0.755, 0.2],
      [0.91, -0.24],
    ],
    hazards: [],
  },
  {
    name: "Cliff Club",
    region: 0,
    light: 1,
    width: 20,
    sea: 0.9,
    laps: 2,
    pace: 0.858,
    task: "wakes",
    target: 2,
    points: [
      [-138, 0],
      [-166, -113],
      [-88, -163],
      [32, -97],
      [145, -142],
      [194, -67],
      [90, 25],
      [108, 136],
      [5, 156],
      [-79, 82],
    ],
    jumps: [
      [0.067, 0.36],
      [0.23, 0.12],
      [0.49, -0.55],
      [0.61, 0.22],
      [0.84, -0.42],
    ],
    hazards: [
      [0.175, -0.24],
      [0.43, 0.3],
      [0.77, 0],
    ],
  },
  {
    name: "The Narrows",
    region: 0,
    light: 2,
    width: 18,
    sea: 1.12,
    laps: 2,
    pace: 0.87,
    task: "boosts",
    target: 6,
    points: [
      [-202, 9],
      [-127, -121],
      [5, -156],
      [125, -112],
      [224, -128],
      [242, -24],
      [127, 16],
      [59, -38],
      [-16, -7],
      [-20, 113],
      [-124, 154],
    ],
    jumps: [
      [0.09, -0.44],
      [0.272, 0],
      [0.45, 0.15],
      [0.623, 0.38],
      [0.79, -0.32],
      [0.906, 0.5],
    ],
    hazards: [
      [0.19, 0],
      [0.368, 0.3],
      [0.51, -0.34],
      [0.746, 0.27],
      [0.98, -0.15],
    ],
  },
  {
    name: "Freight Line",
    region: 1,
    light: 0,
    width: 19,
    sea: 0.82,
    laps: 2,
    pace: 0.89,
    task: "clean",
    target: 4,
    points: [
      [-173, 0],
      [-170, -118],
      [-87, -185],
      [30, -142],
      [152, -170],
      [206, -41],
      [82, 37],
      [155, 160],
      [63, 210],
      [-108, 153],
    ],
    jumps: [
      [0.075, -0.4],
      [0.19, 0.15],
      [0.36, -0.46],
      [0.518, 0],
      [0.68, 0.36],
      [0.85, 0.5],
    ],
    hazards: [
      [0.13, 0.24],
      [0.255, 0],
      [0.44, 0.46],
      [0.57, -0.45],
      [0.753, 0],
      [0.947, -0.4],
    ],
  },
  {
    name: "Crane Alley",
    region: 1,
    light: 2,
    width: 17,
    sea: 1.2,
    laps: 2,
    pace: 0.92,
    task: "links",
    target: 2,
    points: [
      [-200, -15],
      [-180, -173],
      [-59, -186],
      [-27, -66],
      [59, -47],
      [87, -165],
      [191, -163],
      [227, -24],
      [142, 109],
      [25, 81],
      [-86, 152],
      [-194, 102],
    ],
    jumps: [
      [0.08, 0.4],
      [0.203, -0.45],
      [0.38, 0.52],
      [0.55, -0.22],
      [0.74, 0],
      [0.886, 0.32],
    ],
    hazards: [
      [0.17, 0.3],
      [0.29, -0.42],
      [0.45, 0],
      [0.615, -0.4],
      [0.68, 0.33],
      [0.806, 0.4],
      [0.964, 0],
    ],
  },
  {
    name: "Breakbulk",
    region: 1,
    light: 3,
    width: 19,
    sea: 1.35,
    laps: 2,
    pace: 0.94,
    task: "ramps",
    target: 7,
    points: [
      [-220, 12],
      [-122, -67],
      [-173, -185],
      [-50, -225],
      [27, -135],
      [220, -142],
      [264, -35],
      [135, 8],
      [134, 143],
      [23, 199],
      [-45, 78],
      [-152, 119],
    ],
    jumps: [
      [0.05, 0],
      [0.18, 0.33],
      [0.308, -0.4],
      [0.45, 0.14],
      [0.582, 0.52],
      [0.694, -0.55],
      [0.825, -0.15],
      [0.944, 0.49],
    ],
    hazards: [
      [0.104, 0.5],
      [0.24, 0],
      [0.39, -0.24],
      [0.52, -0.33],
      [0.66, 0.37],
      [0.758, 0],
      [0.89, -0.27],
    ],
  },
  {
    name: "Sky Gardens",
    region: 2,
    light: 1,
    width: 18,
    sea: 1.28,
    laps: 2,
    pace: 0.95,
    task: "wakes",
    target: 4,
    points: [
      [-235, 0],
      [-155, -138],
      [12, -139],
      [144, -190],
      [245, -93],
      [90, 33],
      [208, 144],
      [152, 238],
      [16, 168],
      [-153, 192],
      [-123, 69],
    ],
    jumps: [
      [0.057, 0.42],
      [0.214, -0.5],
      [0.365, 0.25],
      [0.51, -0.36],
      [0.643, 0.15],
      [0.785, -0.56],
      [0.93, 0],
    ],
    hazards: [
      [0.129, 0.12],
      [0.265, -0.16],
      [0.305, 0.58],
      [0.43, -0.17],
      [0.581, 0.25],
      [0.714, -0.4],
      [0.85, 0.2],
      [0.88, -0.41],
    ],
  },
  {
    name: "Neon Strait",
    region: 2,
    light: 3,
    width: 17,
    sea: 1.05,
    laps: 2,
    pace: 0.968,
    task: "clean",
    target: 3,
    points: [
      [-248, 56],
      [-226, -88],
      [-129, -166],
      [14, -96],
      [184, -210],
      [245, -113],
      [184, -26],
      [29, 39],
      [108, 132],
      [58, 222],
      [-74, 180],
      [-92, 53],
      [-174, 124],
    ],
    jumps: [
      [0.071, 0],
      [0.19, -0.48],
      [0.318, 0],
      [0.461, 0.42],
      [0.603, 0.17],
      [0.765, -0.45],
      [0.83, 0.48],
      [0.94, 0.33],
    ],
    hazards: [
      [0.137, 0.29],
      [0.247, 0.06],
      [0.38, 0.28],
      [0.42, -0.34],
      [0.54, -0.2],
      [0.677, 0.39],
      [0.737, 0],
      [0.899, -0.4],
    ],
  },
  {
    name: "Crown Circuit",
    region: 2,
    light: 2,
    width: 18,
    sea: 1.55,
    laps: 3,
    pace: 0.985,
    task: "perfects",
    target: 2,
    points: [
      [-239, 0],
      [-240, -139],
      [-85, -176],
      [37, -91],
      [115, -206],
      [251, -147],
      [230, 7],
      [137, 83],
      [248, 180],
      [125, 255],
      [-2, 154],
      [-147, 212],
      [-161, 99],
    ],
    jumps: [
      [0.054, -0.26],
      [0.184, -0.4],
      [0.269, 0.52],
      [0.38, 0.33],
      [0.49, -0.46],
      [0.595, 0.47],
      [0.671, -0.32],
      [0.752, 0.29],
      [0.846, 0.12],
      [0.95, -0.54],
    ],
    hazards: [
      [0.116, -0.05],
      [0.22, 0.44],
      [0.335, -0.38],
      [0.436, 0],
      [0.546, -0.41],
      [0.633, 0.28],
      [0.716, 0.12],
      [0.806, 0],
      [0.9, -0.26],
      [0.977, 0.41],
    ],
  },
];
export const taskText = (c: Course) =>
  ({
    ramps: "Land " + c.target + " ramp jumps",
    wakes: "Jump " + c.target + " rival wakes",
    clean: "Finish with ≤ " + c.target + " impacts",
    boosts: "Fire " + c.target + " turbos",
    perfects: "Time " + c.target + " perfect landings",
    links: "Land " + c.target + " jumps under turbo",
  })[c.task];
export const today = () => new Date().toISOString().slice(0, 10);
export function daily(day: string) {
  const id = Date.parse(day) / 86400000;
  const rng = random(Math.imul(id, 19311));
  return {
    index: mod(id * 5 + Math.floor(id / 9) * 3, 9),
    light: Math.floor(rng() * 4),
    boat: Math.floor(rng() * 3),
    sea: 1 + rng() * 0.8,
    seed: id,
  };
}

type Line = { x: number; z: number; a: number; k: number };
export class Track {
  config: Course;
  line: Line[] = [];
  length = 0;
  width: number;
  jumps: { s: number; x: number }[];
  hazards: { s: number; x: number }[];
  constructor(index: number, day?: string) {
    const spec = day ? daily(day) : null;
    const c = (this.config = spec
      ? { ...courses[index], sea: spec.sea, light: spec.light }
      : courses[index]);
    this.width = c.width;
    const mirrored = (index % 2 === 1) !== !!day;
    const points = c.points.map(([x, z]) => [mirrored ? -x : x, z]);
    // Periodic cubic spline resampled at one metre intervals.
    const raw: number[][] = [];
    let dist = 0;
    for (let i = 0; i < points.length; i++)
      for (let j = 0; j < 160; j++) {
        const t = j / 160;
        const [x, z] = [0, 1].map((d) => {
          const [a, b, c, e] = [-1, 0, 1, 2].map(
            (n) => points[mod(i + n, points.length)][d],
          );
          return (
            b +
            0.5 *
              t *
              (c -
                a +
                t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) - a + e)))
          );
        });
        if (raw.length)
          dist += Math.hypot(raw.at(-1)![0] - x, raw.at(-1)![1] - z);
        raw.push([x, z, dist]);
      }
    const radius = index >= 6 ? 40 : 24;
    for (let pass = 0; pass < 5; pass++) {
      this.length = Math.round(
        dist +
          Math.hypot(raw.at(-1)![0] - raw[0][0], raw.at(-1)![1] - raw[0][1]),
      );
      raw.push([
        raw[0][0],
        raw[0][1],
        dist +
          Math.hypot(raw.at(-1)![0] - raw[0][0], raw.at(-1)![1] - raw[0][1]),
      ]);
      this.line = [];
      let j = 1;
      for (let s = 0; s < this.length; s++) {
        while (raw[j][2] < s) j++;
        const [x, z, d] = raw[j - 1],
          [u, v, e] = raw[j],
          t = (s - d) / (e - d);
        this.line.push({ x: mix(x, u, t), z: mix(z, v, t), a: 0, k: 0 });
      }
      if (pass === 4) break;
      raw.length = dist = 0;
      for (let i = 0; i < this.length; i++) {
        let x = 0,
          z = 0;
        for (let d = -radius; d <= radius; d++) {
          const p = this.line[mod(i + d, this.length)];
          x += p.x;
          z += p.z;
        }
        x /= radius * 2 + 1;
        z /= radius * 2 + 1;
        if (i > 0) dist += Math.hypot(raw[i - 1][0] - x, raw[i - 1][1] - z);
        raw.push([x, z, dist]);
      }
    }
    const pt = (i: number) => this.line[mod(i, this.length)];
    this.line.forEach(
      (p, i) =>
        (p.a = Math.atan2(
          pt(i + 5).x - pt(i - 5).x,
          pt(i - 5).z - pt(i + 5).z,
        )),
    );
    this.line.forEach((p, i) => (p.k = angle(pt(i + 6).a - pt(i - 6).a) / 12));
    const rng = random(spec?.seed ?? 0);
    const marks = (l: number[][]) =>
      l.map(([s, x]) => ({
        s: s * this.length,
        x: (spec ? rng() * 1.2 - 0.6 : mirrored ? -x : x) * this.width,
      }));
    this.jumps = marks(c.jumps);
    this.hazards = marks(c.hazards);
  }
  at(s: number, x = 0) {
    const n = mod(s, this.length),
      i = Math.floor(n),
      l = this.line[i],
      r = this.line[(i + 1) % this.length],
      t = n - i;
    const a = l.a + angle(r.a - l.a) * t;
    return {
      x: mix(l.x, r.x, t) + x * Math.cos(a),
      z: mix(l.z, r.z, t) + x * Math.sin(a),
      a,
      k: l.k,
    };
  }
  delta(s: number, other: number) {
    return mod(other - s + this.length / 2, this.length) - this.length / 2;
  }
}
