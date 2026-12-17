export type Point = [number, number];
export type Island = { shape: Point[]; height: number };
export type Rail = [number, number, number, number];
export type Bumper = { at: Point; radius: number };
export type Hole = {
  name: string;
  par: number;
  hint: string;
  tee: Point;
  cup: Point;
  star: Point;
  islands: Island[];
  rails?: Rail[];
  bumpers?: Bumper[];
  portals?: [Point, Point];
  chip?: boolean;
};

function green(shape: Point[], height = 0): Island {
  return { shape, height };
}
function box(x: number, z: number, w: number, d: number, height = 0) {
  return green(
    [
      [x - w / 2, z - d / 2],
      [x + w / 2, z - d / 2],
      [x + w / 2, z + d / 2],
      [x - w / 2, z + d / 2],
    ],
    height,
  );
}
function drum(x: number, z: number, radius = 0.64): Bumper {
  return { at: [x, z], radius };
}
export const sectors = ["Peach Orbit", "Ice Belt", "Solar Drift"];
export const holes: Hole[] = [
  {
    name: "First Light",
    par: 2,
    hint: "Roll into the cup. Grab the gold star for a bonus.",
    tee: [-1.25, 5],
    cup: [1.25, -5],
    star: [0.55, -0.65],
    islands: [
      green([
        [-2.65, -7],
        [3.7, -7],
        [3.7, -1],
        [2.45, -1],
        [2.45, 2],
        [3.6, 2],
        [3.6, 7],
        [-3.7, 7],
        [-3.7, 1],
        [-2.65, 1],
      ]),
    ],
  },
  {
    name: "Bank Shot",
    par: 2,
    hint: "Bank off the rails or switch to Chip to jump them.",
    tee: [-2.7, 4.9],
    cup: [2.6, -4.9],
    star: [2.75, 2.6],
    islands: [
      green([
        [0.2, -7],
        [5, -7],
        [5, 7],
        [-5, 7],
        [-5, 1],
        [0.2, 1],
      ]),
    ],
  },
  {
    name: "Pinball",
    par: 3,
    hint: "Striped bumpers give your ball an extra kick.",
    tee: [0, 6],
    cup: [0, -5.75],
    star: [-2.4, -1],
    islands: [box(0, 0, 8.6, 15.5)],
    bumpers: [
      drum(0, 2, 0.85),
      drum(1.95, -2),
      drum(-1, -3.8),
      drum(3, 4, 0.5),
    ],
  },
  {
    name: "Switchback",
    par: 3,
    hint: "Chips fly over low walls. Watch where the ball lands.",
    tee: [-2.6, 5.3],
    cup: [2.5, -5.3],
    star: [-2, -1],
    islands: [box(0, 0, 9, 14.5)],
    rails: [
      [-4.5, 2.2, 1.2, 2.2],
      [4.5, -2.5, -1, -2.5],
    ],
    bumpers: [drum(3, 0.3)],
  },
  {
    name: "Lift Off",
    par: 2,
    hint: "Chip over the gap. The ring marks your first bounce.",
    tee: [-0.8, 5.5],
    cup: [0.8, -5.5],
    star: [1.5, -2.85],
    chip: true,
    islands: [box(-0.7, 4.7, 6.8, 5.6), box(0.7, -4.55, 7.4, 5.9)],
  },
  {
    name: "High Ground",
    par: 3,
    hint: "Chip onto the higher green. Aim past its edge.",
    tee: [-2, 5.4],
    cup: [2.4, -5.9],
    star: [-2.8, -4.5],
    chip: true,
    islands: [box(-1.7, 4.5, 5.8, 6), box(0, -4.1, 9, 7.2, 1.1)],
    bumpers: [drum(0.1, -3.9, 0.8)],
  },
  {
    name: "Slingshot",
    par: 3,
    hint: "Bank through the bridge or chip over the gap.",
    tee: [2, 6],
    cup: [1.8, -6],
    star: [-2.4, 0],
    islands: [
      green([
        [-4.5, -8],
        [4.5, -8],
        [4.5, -3],
        [-0.5, -3],
        [-0.5, 3],
        [4.5, 3],
        [4.5, 8],
        [-4.5, 8],
      ]),
    ],
    bumpers: [
      drum(1.8, 3.6, 0.58),
      drum(1.8, -3.6, 0.58),
      drum(-3.65, 4.6),
      drum(-3.65, -4.6),
    ],
  },
  {
    name: "Ice Steps",
    par: 4,
    hint: "Land on the middle island to line up a second chip.",
    tee: [-2, 7.5],
    cup: [-2.2, -7.6],
    star: [3, 0],
    chip: true,
    islands: [
      box(-1.8, 7.1, 6.3, 4.8),
      box(2, 0, 6, 5.5, 0.7),
      box(-1.8, -7.1, 6.3, 4.8, 1.4),
    ],
  },
  {
    name: "Wormhole",
    par: 2,
    hint: "Roll into a swirling portal to keep moving on the other side.",
    tee: [-2.6, 6.5],
    cup: [2.5, -6.4],
    star: [-2.5, 3.6],
    islands: [box(-2, 4.35, 5.8, 8.1), box(2, -4.35, 5.8, 8.1, 0.65)],
    portals: [
      [-2.5, 1.5],
      [2.5, -1.5],
    ],
  },
  {
    name: "Escape Velocity",
    par: 3,
    hint: "Approach the portal at an angle to bank off the far rail.",
    tee: [-3.35, 5.9],
    cup: [-2.9, -6.25],
    star: [3.4, -4.4],
    islands: [box(0, 4.5, 10.6, 6.6), box(0, -4.5, 10.6, 6.6, 1.25)],
    rails: [
      [-1.35, 7.8, -1.35, 4.2],
      [0.7, -7.8, 0.7, -4.65],
    ],
    portals: [
      [3.35, 3],
      [-2.9, -3],
    ],
    bumpers: [drum(-2.9, -4.7, 0.52)],
  },
  {
    name: "Star Crossing",
    par: 4,
    hint: "Chip to a high green and use the portal to cross the divide.",
    tee: [0, 7.2],
    cup: [3, -6.3],
    star: [-3.5, -5.5],
    chip: true,
    islands: [
      box(0, 6.7, 7, 4.8),
      box(-3.1, -3, 4.6, 11, 1.2),
      box(3.1, -3, 4.6, 11, 1.2),
    ],
    portals: [
      [-2.8, -1.8],
      [3.1, 0.5],
    ],
    bumpers: [drum(3.2, -2.8, 0.68)],
  },
  {
    name: "Supernova",
    par: 4,
    hint: "Find a line through the bumpers to the last flag.",
    tee: [2.8, 7],
    cup: [2.35, -7.4],
    star: [-3.4, -6.65],
    islands: [
      box(0, 6.4, 9.8, 5.4),
      box(-2.65, -0.15, 5.4, 5.2, 0.85),
      box(0, -6.95, 10, 5.1, 1.7),
    ],
    rails: [
      [-0.45, 3.7, -0.45, 6.45],
      [0.2, -9.5, 0.2, -6.7],
    ],
    portals: [
      [-3.35, 5.35],
      [-2.7, 0.95],
    ],
    bumpers: [
      drum(-1, -1.7, 0.56),
      drum(2.9, -5.1, 0.62),
      drum(-1.5, 7.8, 0.55),
    ],
  },
];
