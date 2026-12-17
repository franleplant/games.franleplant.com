import type { Word } from "./route.ts";

// Start and duration in milliseconds in the bundled bilingual recording.
export const clips = {
  apple: { en: [45, 830], es: [15865, 1425] },
  banana: { en: [965, 835], es: [17380, 1270] },
  cookie: { en: [1890, 790], es: [18740, 1440] },
  ball: { en: [2770, 690], es: [20270, 1300] },
  kite: { en: [3550, 740], es: [21660, 1415] },
  drum: { en: [4380, 760], es: [23165, 1250] },
  flower: { en: [5230, 885], es: [24505, 1185] },
  leaf: { en: [6205, 800], es: [25780, 1125] },
  carrot: { en: [7095, 820], es: [26995, 1405] },
  boat: { en: [8005, 715], es: [28490, 1270] },
  duck: { en: [8810, 650], es: [29850, 1210] },
  fish: { en: [9550, 840], es: [31150, 1095] },
  hat: { en: [10480, 730], es: [32335, 1010] },
  scarf: { en: [11300, 885], es: [33435, 1415] },
  sock: { en: [12275, 880], es: [34940, 1240] },
  moon: { en: [13245, 730], es: [36270, 1105] },
  star: { en: [14065, 810], es: [37465, 1490] },
  cloud: { en: [14965, 810], es: [39045, 1245] },
} as const satisfies Record<
  Word,
  Record<"en" | "es", readonly [number, number]>
>;

export const guides = {
  first: [40380, 2140],
  flight: [42610, 2570],
  stamp: [45270, 2145],
  complete: [47505, 2975],
} as const;
