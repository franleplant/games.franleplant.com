// n/t/i crew, * target, $ optional letter, > extraction, # topiary,
// ~ canal, - velvet (conceals), + turn the key, | lock, ! pulse plates.
export type Patrol = {
  path: [number, number][];
  face: number;
  reach: number;
  captain?: boolean;
};
function watch(x: number, y: number, face: number, reach = 4): Patrol {
  return { path: [[x, y]], face, reach };
}
function march(...path: [number, number][]): Patrol {
  return { path: path.concat(path.slice(1, -1).reverse()), face: 0, reach: 4 };
}
export type Job = {
  title: string;
  place: string;
  time: string;
  loot: string;
  par: number;
  sky: string;
  stone: string;
  silk: string;
  rule: string;
  rows: string[];
  guards: Patrol[];
};
// Coordinates start at the far corner. Facing goes clockwise, starting down-right.
export const jobs: Job[] = [
  {
    title: "Dead Letter",
    time: "18:20",
    place: "The Postmaster’s Quay",
    loot: "The black book",
    par: 3,
    sky: "#ae6381",
    stone: "#796683",
    silk: "#a52047",
    rule: "Give Teo the first move. Use Snare on the watchman to shut off the red tiles. Send Nico to the gold star, then get either thief to the boat.",
    rows: ["....*.", ".$#...", "..-..#", "....-.", ".t.#.>", "..n..."],
    guards: [watch(3, 2, 1)],
  },
  {
    title: "The Encore",
    time: "19:05",
    place: "Teatro delle Ombre",
    loot: "Two wax cylinders",
    par: 4,
    sky: "#725796",
    stone: "#735a75",
    silk: "#94333b",
    rule: "Take both cylinders. Watchmen move or turn between beats. Use Next to preview their patrol. Dark velvet tiles hide you from their gaze.",
    rows: [
      "..*.#..",
      ".#..-.$",
      "...#...",
      "-..#..*",
      ".#..-.#",
      "t..#...",
      ".n....>",
    ],
    guards: [march([2, 2], [2, 3], [2, 4]), watch(5, 2, 1)],
  },
  {
    title: "Gilt & Salt",
    time: "19:50",
    place: "The Customs House",
    loot: "Two bills of sale",
    par: 4,
    sky: "#277187",
    stone: "#4a7280",
    silk: "#1e766c",
    rule: "Iva joins the crew. Sing an Aria to draw eyes toward a tile. Turn the brass key to open gates, or use Teo’s Snare on a gate.",
    rows: [
      "..*...~>",
      ".#..#.~.",
      ".$.~~.|.",
      "~~~.#.~.",
      "...-..~*",
      ".#..#.~.",
      ".ti.#.~.",
      ".n..+...",
    ],
    guards: [
      watch(3, 1, 1),
      march([4, 4], [5, 4], [5, 5], [5, 6]),
      watch(7, 5, 3, 3),
    ],
  },
  {
    title: "The Glass Reef",
    time: "20:40",
    place: "Murano Foundry",
    loot: "Three glass negatives",
    par: 5,
    sky: "#953f57",
    stone: "#8e605b",
    silk: "#ca601d",
    rule: "The foundry’s copper plates flare on alternate beats. Orange cracks cost one alarm to cross. Nico’s Veil can leap over hazards.",
    rows: [
      "*..#..*.",
      ".#.!..#.",
      "..!.-!..",
      ".~#..#~.",
      ".~~!!~~.",
      ".-....#$",
      ".#t.i..!",
      "*..n.#.>",
    ],
    guards: [
      watch(2, 1, 1),
      watch(6, 2, 2),
      march([4, 3], [3, 3], [3, 2]),
      watch(1, 5, 1, 3),
    ],
  },
  {
    title: "A Borrowed Face",
    time: "21:35",
    place: "The Regent’s Ball",
    loot: "Three signet rings",
    par: 5,
    sky: "#453178",
    stone: "#635481",
    silk: "#713074",
    rule: "The masked captain sees five tiles away. His gold mask resists Aria, but Teo can still jam it. Win Teo’s trust to reach the rings faster.",
    rows: [
      ".$...#..*",
      "...#...#.",
      ".#...~...",
      ".~~.~.~|~",
      "*..-...-.",
      ".#..#..#*",
      "..!.#.!..",
      ".#t.i..#.",
      "+..n....>",
    ],
    guards: [
      watch(1, 1, 0),
      march([2, 2], [3, 2], [4, 2], [4, 1]),
      { ...watch(4, 4, 1, 5), captain: true },
      watch(6, 7, 3),
      march([1, 6], [2, 6], [3, 6]),
    ],
  },
  {
    title: "The Drowned Street",
    time: "22:15",
    place: "Riva Bassa",
    loot: "Three pump wheels",
    par: 5,
    sky: "#235173",
    stone: "#41607d",
    silk: "#195885",
    rule: "The flood has split the street. Veil can jump across water. Bring back the pump wheels to keep the tide out.",
    rows: [
      "*..~.!.~*",
      ".#.~.#.~.",
      "..!.-..|.",
      ".~.~.#.~.",
      "$~.~...~.",
      "~~|~~!~~~",
      "+...#...*",
      ".#-...-#.",
      ".ti.n...>",
    ],
    guards: [
      watch(1, 2, 0),
      march([6, 1], [6, 2], [6, 3], [6, 4]),
      watch(8, 3, 3),
      watch(3, 6, 2),
      { ...watch(5, 7, 3, 5), captain: true },
    ],
  },
  {
    title: "The Velvet Hour",
    time: "23:00",
    place: "The Clock of Saints",
    loot: "Three pins & the heart",
    par: 6,
    sky: "#192648",
    stone: "#495b83",
    silk: "#8a1c46",
    rule: "Steal the heart and its three pins in any order. Two captains guard the clock. A final boat waits beneath the eastern arch.",
    rows: [
      "...#*#..>",
      ".#..|..#.",
      "*..#!#..*",
      ".#.....#.",
      "..!.-.!..",
      ".#..#..#.",
      "..!...!..",
      "$#t.i..#*",
      "+..n..-..",
    ],
    guards: [
      watch(1, 4, 1),
      watch(7, 4, 2),
      { ...watch(4, 3, 1, 5), captain: true },
      march([2, 3], [2, 2], [2, 1]),
      march([6, 1], [6, 2], [6, 3]),
      { ...watch(4, 6, 3, 5), captain: true },
    ],
  },
];
