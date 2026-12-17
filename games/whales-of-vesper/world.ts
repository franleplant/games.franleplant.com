export type Point = { x: number; y: number; z: number };
export const p = (x: number, y: number, z: number): Point => ({ x, y, z });
export type Deck = Point & {
  w: number;
  d: number;
  kind: "garden" | "hall" | "walk" | "metal" | "bridge" | "pier";
  shelter: boolean;
};
export type Kind =
  | "radio"
  | "cell"
  | "socket"
  | "tuner"
  | "exit"
  | "record"
  | "hook"
  | "bell"
  | "prism"
  | "fuse"
  | "cut"
  | "whale"
  | "choice"
  | "lever";
export type Prop = Point & { kind: Kind; id: string; name: string; value: number; yaw: number };
export type Solid = Point & { r: number; h: number };
export type Island = {
  decks: Deck[];
  props: Prop[];
  solids: Solid[];
  trees: Point[];
  pillars: Point[];
  origin: Point;
  storm: boolean;
};
export const chapters = [
  "The Listening House",
  "The Hanging Orchard",
  "Eye of the Storm",
  "The Nursery",
  "The Crown of Vesper",
];
export const roman = ["I", "II", "III", "IV", "V"];
export const notes = ["Low", "Middle", "High"];
export const routes = ["Keep the city aloft", "Land on the salt flats", "Follow the migration"];
export const tracks = [[1, 0, 2], [0, 2, 1, 2], [], [2, 1, 0, 1, 0], [1, 0, 2, 2, 0, 1]];
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function contains(d: Deck, x: number, z: number, pad = 0) {
  return Math.abs(x - d.x) <= d.w / 2 + pad && Math.abs(z - d.z) <= d.d / 2 + pad;
}
export function buildIsland(ch: number): Island {
  const decks: Deck[] = [],
    props: Prop[] = [],
    solids: Solid[] = [],
    trees: Point[] = [],
    pillars: Point[] = [];
  function deck(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    kind: Deck["kind"] = "garden",
    shelter = false,
  ) {
    decks.push({ ...p(x, y, z), w, d, kind, shelter });
  }
  function prop(
    kind: Kind,
    id: string,
    name: string,
    x: number,
    y: number,
    z: number,
    value = 0,
    yaw = 0,
  ) {
    props.push({ ...p(x, y, z), kind, id, name, value, yaw });
    if (!["bell", "cut", "whale", "hook"].includes(kind))
      solids.push({
        ...p(x, y - 1.12, z),
        r: kind === "exit" || kind === "tuner" || kind === "prism" ? 0.85 : 0.48,
        h: kind === "prism" ? 2.8 : 1.5,
      });
  }
  function grove(x: number, y: number, z: number) {
    trees.push(p(x, y, z));
    solids.push({ ...p(x, y, z), r: 0.41, h: 3 });
  }
  function column(x: number, y: number, z: number) {
    pillars.push(p(x, y, z));
    solids.push({ ...p(x, y, z), r: 0.52, h: 5.9 });
  }
  function arch(x: number, y: number, z: number) {
    column(x - 3, y, z);
    column(x + 3, y, z);
  }
  function hook(x: number, y: number, z: number) {
    prop("hook", "h" + props.length, "Reel across", x, y + 3.7, z);
  }
  function record(x: number, y: number, z: number, yaw = 0) {
    prop("record", "r" + ch, "Play sounding 0" + (ch + 1), x, y + 1.12, z, 0, yaw);
  }
  function bells(x: number, y: number, z: number, gap = 3.8) {
    for (let i = 0; i < 3; i++)
      prop("bell", "b" + i, notes[i] + " bell", x + (i - 1) * gap, y + 3.4 + (i === 1 ? 1.4 : 0), z, i);
  }
  function exit(x: number, y: number, z: number, name: string) {
    prop("exit", "exit", name, x, y + 1.12, z);
  }
  if (ch === 0) {
    deck(0, 0, -2, 16, 18, "hall");
    deck(-13, 0, -6, 10, 9);
    deck(12, 0, 1, 8, 10);
    deck(0, 0, -17, 4, 12, "bridge");
    deck(0, 0, -29, 13, 12, "pier");
    arch(0, 0, -9.6);
    arch(0, 0, 5);
    for (let j of [-1, 1]) {
      column(7 * j, 0, 4);
      column(7 * j, 0, -9.6);
      grove(5 * j, 0, -32);
    }
    grove(-15, 0, -8);
    grove(-10, 0, -3);
    grove(13, 0, -2);
    prop("radio", "radio", "Take the signal key", 0.2, 1.12, -4);
    prop("cell", "cell", "Lift the sun cell", -14, 1.12, -5, 0, 1.3);
    prop("socket", "socket", "Fit sun cell", -2.15, 1.12, -9);
    prop("tuner", "tune", "Wind the drawbridge", 1.96, 1.12, -9, 68);
    record(14, 0, 3, -1.55);
    bells(0, 0, -34);
    exit(0, 0, -31, "Board the cable car");
  } else if (ch === 1) {
    deck(0, 0, 0, 11, 13, "pier");
    arch(0, 0, -5);
    deck(-11, 2, -16, 12, 13);
    hook(-9, 2, -12);
    grove(-15, 2, -13);
    grove(-15, 2, -20);
    deck(10, 4, -23, 13, 12);
    hook(7, 4, -20);
    grove(14, 4, -19);
    grove(15, 4, -26);
    deck(-7, 6, -36, 14, 13);
    hook(-5, 6, -33);
    grove(-12, 6, -39);
    grove(-12, 6, -32);
    deck(14, 4, -9, 7, 6);
    hook(14, 4, -9);
    record(16, 4, -8, -1.8);
    deck(3, 7, -54, 16, 14, "hall");
    hook(2, 7, -50);
    arch(3, 7, -59);
    prop("prism", "a", "Turn west mirror", -10, 3.12, -18, 0);
    prop("prism", "b", "Turn east mirror", 10, 5.12, -25, 1);
    prop("prism", "c", "Turn crown mirror", -6, 7.12, -38, 2);
    bells(3, 7, -62);
    exit(3, 7, -57, "Descend into the weather");
  } else if (ch === 2) {
    deck(0, 0, 0, 12, 12, "metal", true);
    arch(0, 0, -4);
    deck(0, 0, -13, 4, 14, "walk");
    deck(0, 0, -25, 10, 10, "metal", true);
    arch(0, 0, -28);
    for (let k of [-1, 1]) {
      deck(13 * k, 0, -25, 16, 4, "walk");
      deck(26 * k, 0, -25, 10, 11, "metal", true);
      deck(26 * k, 0, -37, 3.5, 13, "walk");
      deck(26 * k, 0, -48, 10, 10, "metal", true);
      prop(
        "fuse",
        k < 0 ? "west" : "east",
        "Pull " + (k < 0 ? "west" : "east") + " breaker",
        26 * k,
        1.12,
        -49,
      );
      hook(26 * k, 0, -23);
    }
    deck(0, 0, -36, 4.3, 12, "walk");
    deck(0, 0, -47, 9, 10, "metal", true);
    record(0, 0, -49);
    hook(0, 0, -24);
    prop("tuner", "ground", "Ground the lightning rod", -1.96, 1.12, -26, 32);
    exit(2.8, 0, -3, "Drop the service lift");
  } else if (ch === 3) {
    deck(0, 0, 0, 14, 14, "hall");
    arch(0, 0, -5);
    deck(0, 0, -14, 4, 14, "walk");
    deck(0, 0, -27, 14, 12, "pier");
    for (let k of [-1, 1]) {
      deck(18 * k, 3, -22, 10, 11, "metal");
      hook(16 * k, 3, -20);
      prop("lever", k < 0 ? "l" : "r", "Expose mooring pins", 18 * k, 4.12, -23);
      for (let i = 0; i < 3; i++)
        prop(
          "cut",
          (k < 0 ? "l" : "r") + i,
          "Break pin",
          k * (18 - i * 2),
          4.7 + i * 1.55,
          -30 - i * 1.6,
          i,
        );
    }
    hook(0, 0, -25);
    deck(-29, 5, -37, 7, 8);
    hook(-28, 5, -35);
    record(-30, 5, -39);
    prop("whale", "eye", "Touch the calf", 0, 2, -34);
    bells(0, 0, -35, 4.9);
    exit(2.5, 0, -1, "Ride the updraft");
  } else {
    deck(0, 0, 0, 10, 11, "metal", true);
    deck(0, 0, -13, 4, 15, "walk");
    deck(0, 0, -25, 11, 9, "metal", true);
    prop("tuner", "last", "Start the heart", 0, 1.12, -27, 81);
    deck(16, 4, -32, 11, 11, "metal", true);
    hook(14, 4, -30);
    deck(16, 4, -46, 4, 17, "walk");
    deck(16, 4, -60, 12, 11, "metal", true);
    prop("fuse", "brake", "Release the storm brake", 16, 5.12, -62);
    deck(-3, 8, -65, 19, 22, "hall");
    hook(2, 8, -60);
    arch(-3, 8, -72);
    arch(-3, 8, -56);
    for (let k of [-1, 1]) {
      grove(-3 + 8 * k, 8, -74);
      grove(-3 + 8 * k, 8, -56);
    }
    bells(-3, 8, -77, 5);
    for (let i = 0; i < 3; i++) prop("choice", "end" + i, routes[i], -3 + (i - 1) * 4.5, 9.12, -70, i);
  }
  return { decks, props, solids, trees, pillars, origin: p(0, 0, 3.6), storm: ch === 2 || ch === 4 };
}
export function mirrorTarget(island: Island, prism: Prop) {
  const t = island.props.find((q) => q.id === ["b", "c", "exit"][prism.value])!;
  return { angle: Math.atan2(t.x - prism.x, t.z - prism.z), t };
}
