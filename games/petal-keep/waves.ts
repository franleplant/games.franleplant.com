// A blank makes a gap between packs. 0 beetle, 1 runner, 2 guard, 3 queen,
// 4 mender, 5 charger, 6 empress, 7 Sun thief.
const opening = [
  "0000 0000",
  "0000 111 111 000",
  "2000 00000 1121",
  "11111111 200002 1111111",
  "22000 110011 22002",
  "200002 1111111111 220022",
  "111111 22222 111111 220022",
  "2020202 11111111 222222 111111",
];

const paths = [
  [
    "0000 1111 00",
    "20004 0000 1100",
    "1140011 20002 11111",
    "0004000 2211 00400 1111",
    "20402 1111111 22400",
    "1100411 2420 1111111 0022",
    "220420 1140011 202042 1111",
    "20402 3 1111111 22422 004011",
  ],
  [
    "0050 0000 11",
    "00050 11051 00500",
    "211105 05005 2200",
    "111115 005500 002200 1111",
    "25002 111115 220005",
    "004500 242 1105011 05000",
    "2255 1111111 005400 20205",
    "20502 3 45005 11111111 22022",
  ],
  [
    "0000 00110",
    "11111 40000 1111",
    "50115 2002 111111",
    "000500 2204 111111 5000",
    "22112 1115111 20402",
    "5500 21112 005405 1111",
    "12421 111111 20205 50405",
    "220042 555 11400111 2222",
    "2420 111115 3 0550 22242 11111",
  ],
  [
    "04000 10101",
    "11115 000004 1111",
    "20204 111111 05000",
    "555 002004 222 111111",
    "111115 0004000 2252",
    "2250 004400 11111111 525",
    "0054500 1111111 22402 5500",
    "202420 115511 004400 22025",
    "5500 22242 3 1115111 004022 55",
  ],
  [
    "05000 11011",
    "004000 00511 1111",
    "00550 242 111111",
    "21112 54005 20002 1111",
    "004420 555 1111111 2211",
    "111115 200042 111115 222",
    "22550 111111 205402 222",
    "2552 24242 1115111 22042",
    "0004400 55255 22242 1115111",
    "22552 3 0024200 111115 2225 55",
  ],
  [
    "001110 04000",
    "111115 00050 1111",
    "20402 555 1111111",
    "005500 1114111 20202",
    "22112 54005 1111111 0022",
    "1115111 5500400 24242 11111",
    "22552 005400 11111111 222",
    "22422 1115111 50405 22552",
    "111111 3 24242 005500 222",
    "22402 6 111151111 20402 55005 22242",
  ],
  [
    "000400 10101",
    "00500 111111 00400",
    "22042 1111111 5500",
    "11115111 24042 21112",
    "220042 7 1111111 55005",
    "545 1140111 22422 111115",
    "22022 55455 1114111 24242",
    "005400 3 1115111 22422 54005",
    "1155511 22042 1140111 24542 555",
    "24242 6 0054005 1115111 22022 545",
  ],
  [
    "110011 00500",
    "004000 555 111111",
    "21112 115511 22004",
    "55005 20202 1140111 555",
    "1115111 24542 11115111 2202",
    "202042 7 555 22422 1111111",
    "005500 1140111 24242 55555",
    "1115111 24542 3 55005 22222",
    "22552 555 1114111 22422 1115111",
    "555 6 22112 005405 111151111 24542",
  ],
  [
    "00000 111511",
    "11211 000400 111111",
    "55005 22002 1140111",
    "22242 1115111 005500 11111",
    "0054005 22552 1111111 24242",
    "1114111 22042 7 555 22112",
    "22552 3 1115111 24242 005500",
    "24242 005405 111151111 22422",
    "55005 22112 1140111 24542 1115111",
    "22242 3 0054005 111111 3 55005",
    "20402 6 1115111 22422 545 3 111111",
  ],
];
export const nightWaves = 5;
export const trials = [
  ["Firefly rush", "Sprinters move 25% faster. Gust pushes twice as far."],
  ["Wild pollen", "Linked flowers gain 60% damage. Enemies gain 20% health."],
  ["Frost moon", "Every third Frostbell shot freezes. Stags move 30% faster."],
  ["Hatching season", "Each fallen guard releases a sprinter."],
  ["Royal jelly", "Menders heal twice as often and restore more health."],
  ["Thin ice", "Slows are half as strong. Each shatter deals 35 extra damage."],
  ["High tide", "All bugs move 20% faster. Gust also freezes for 2 seconds."],
  ["Ash clouds", "Range falls by 0.45. Poppies deal 35% more damage."],
  ["Royal procession", "A Queen leads wave three. The Empress follows in wave five."],
  ["Lantern light", "Linked flowers gain 1 range. Lone flowers lose 0.7 range."],
  ["Riptide", "Gust deals 30% of each bug’s maximum health instead of pushing it back."],
  ["Midnight sun", "A Sun thief races through every wave. It doubles its speed at half health."],
] as const;
const nightPacks = [
  "11111511",
  "0024200",
  "55005",
  "1140111",
  "22022",
  "20502",
  "0054005",
  "22112",
  "22242",
];
function moon(stage: number, wave: number) {
  const pack = (offset: number) => nightPacks[(stage + wave * 2 + offset) % nightPacks.length];
  const extra = wave >= 3 ? " " + pack(5) : "";
  return (
    pack(0) +
    (wave === nightWaves ? " 6 " : stage === 8 && wave === 3 ? " 3 " : " ") +
    (stage === 11 ? "7 " : "") +
    pack(2) +
    " " +
    pack(4) +
    extra
  );
}

export const seasons = [
  { name: "Tailwind", tip: "Beetles move 15% faster.", packs: "111111 55005 11151111 22022" },
  { name: "Honey march", tip: "Menders heal nearby bugs.", packs: "004400 20402 11114111 24242" },
  { name: "Stampede", tip: "Gust stops a charging stag.", packs: "55005 21112 555 1115111 2552" },
  { name: "Iron parade", tip: "Guards have 20% more health.", packs: "2222 202042 22222 11115111" },
  {
    name: "Eclipse",
    tip: "The Empress calls reinforcements.",
    packs: "22042 6 11115111 555 22042",
  },
];
export function lineup(stage: number, wave: number, goal: number, night: boolean) {
  if (night) return moon(stage, wave);
  if (wave > goal) {
    const level = wave - goal - 1;
    const escorts = ["111111", "20202", "00500", "04000", "5500"];
    return (
      seasons[level % seasons.length].packs +
      " " +
      escorts[(stage + level) % 5] +
      (level >= 5 ? " " + escorts[(stage + level + 1) % 5] : "")
    );
  }
  if (stage >= 3) return paths[stage - 3][wave - 1];
  let text = opening[wave - 1];
  if (stage > 0 && wave >= 2) text += " " + "1".repeat(2 * stage);
  return wave === goal ? text.replace(" ", " 3 ") : text;
}

export const blessings = [
  { name: "Sunburst", icon: "sun", tip: "All flowers deal 25% more damage." },
  { name: "North wind", icon: "wind", tip: "Gust freezes the whole swarm for 2 extra seconds." },
  { name: "Long roots", icon: "leaf", tip: "Every flower gains 0.6 range." },
  { name: "Quick bloom", icon: "poppy", tip: "All flowers fire 20% faster." },
  { name: "Glass petals", icon: "frost", tip: "Shattering ice deals 60 extra damage." },
  { name: "Second spring", icon: "heart", tip: "Recover 3 hearts now and 1 after each wave." },
];
export function offers(stage: number, round: number) {
  const lo = (stage + round) % 2;
  return [
    lo,
    2 + ((stage + Math.floor(round / 2)) % 2),
    4 + ((stage + round + Math.floor(round / 2)) % 2),
  ];
}
