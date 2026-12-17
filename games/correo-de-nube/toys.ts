import { type Word } from "./route.ts";
import { at, c, e, g, ink, line, p, repeat, svg, heart, glint } from "./ink.ts";
const light = "#fff7dc",
  coral = "#ea8471",
  berry = "#924544",
  teal = "#61b8ae",
  pine = "#356966",
  gold = "#f5c568",
  brown = "#8a5635",
  blue = "#8badd3",
  navy = "#465483";
const white = "#fffdf2";
const vein = (d: string) => line(d, pine, 2);
const ribbon =
  p("M0 1L-11 -7Q-16 0 -12 7L0 2L12 7Q15 0 11 -7Z", coral, berry, 2) +
  c(0, 1, 3, gold, brown, 1.5);
const appleShape =
  "M58 32C27 16 9 41 17 71C21 89 34 110 51 104Q59 100 68 104C85 110 100 93 105 69C113 31 88 20 64 32Z";
const cookieChips = [
  [39, 29],
  [66, 25],
  [84, 42],
  [48, 52],
  [31, 69],
  [49, 90],
  [74, 79],
  [94, 66],
  [58, 69],
];
export const toys: Record<Word, string> = {
  apple:
    p(appleShape, "#e77868", berry, 3.6) +
    p(
      "M17 58C29 94 49 98 68 93C89 89 98 63 102 44C110 75 89 111 70 102Q61 98 50 102C36 106 19 85 17 58",
      "#ce5751",
    ) +
    line("M60 38Q56 19 68 9", ink, 5) +
    p("M59 29Q56 3 27 10Q35 33 59 29", "#92b571", pine, 2.7) +
    vein("M41 17L57 28") +
    line("M49 37Q60 42 69 35", berry, 2.5) +
    line("M30 52Q32 42 42 41", "#ffcfab", 6) +
    e(29, 63, 2.7, 3.6, "#ffcfab") +
    c(86, 61, 1.5, "#ffb894") +
    c(90, 54, 2, "#ffb894"),
  banana: g(
    "rotate(-9 60 60)",
    p(
      "M75 11L88 9L92 34C122 86 58 122 14 86L10 79Q12 74 20 76C50 77 83 52 77 32Z",
      "#f6d372",
      brown,
      3.5,
    ) +
      p("M14 81Q71 104 94 44C102 78 64 116 22 89Z", "#eab44d") +
      line("M22 81Q82 84 84 35", "#fff4b2", 5) +
      line("M82 20L86 32", "#abc575", 6) +
      line("M76 11L87 9M11 78L14 84", ink, 5) +
      c(75, 81, 2, brown) +
      c(70, 86, 1, brown) +
      c(77, 76, 1, brown),
  ),
  cookie:
    p(
      "M19 40Q30 12 54 15Q81 7 98 34Q111 46 106 69Q101 96 81 101Q61 114 37 101Q16 92 13 69Q9 52 19 40",
      "#ce8956",
      brown,
      3.5,
    ) +
    p(
      "M17 54Q20 26 43 20Q73 9 88 28Q107 40 101 64Q92 91 69 94Q43 101 26 83Q12 72 17 54",
      "#f2c383",
    ) +
    cookieChips
      .map(([x, y], i) =>
        at(
          x,
          y,
          p("M-6 -3Q0 -10 6 -4L6 4Q1 8 -6 4Z", "#855043", "#714039", 2) +
            line("M-3 -2L1 -4", "#bd7c54", 2),
          0.7 + (i % 3) * 0.18,
          i * 34,
        ),
      )
      .join("") +
    line("M24 48Q27 40 33 37", light, 4) +
    repeat(14, (i) =>
      c(
        59 + Math.sin(i * 2.8) * 31,
        59 + Math.cos(i * 3.1) * 23,
        1.7,
        "#d4905c",
      ),
    ),
  ball: g(
    "rotate(-24 60 60)",
    c(60, 60, 46, light, navy, 3.6) +
      p("M19 41Q26 24 43 19Q64 17 73 39Q34 30 19 41", coral) +
      p("M70 40Q73 82 36 98Q17 86 16 64Q55 66 70 40", teal) +
      p("M69 39Q102 55 94 89Q86 98 70 103Q88 79 69 39", coral) +
      p("M70 39Q88 22 104 55Q102 33 82 22Z", gold) +
      p("M20 78Q72 117 103 53Q109 88 75 102Q35 111 20 78", "#50354721") +
      e(71, 40, 11, 9, gold, brown, 2) +
      line("M33 39Q38 31 47 28", white, 5),
  ),
  kite:
    line("M47 80C34 101 73 115 94 83", navy, 2.5) +
    at(54, 100, ribbon, 0.8, 13) +
    at(86, 92, ribbon, 0.72, -38) +
    p("M68 9L103 46L45 84L17 30Z", gold, navy, 3.4) +
    p("M68 11L60 37L20 30Z", coral) +
    p("M61 38L100 46L46 81Z", teal) +
    line("M18 30L103 46M68 9L45 84", navy, 2.4) +
    at(60, 38, glint, 0.95),
  drum: g(
    "rotate(-11 60 60)",
    p("M17 44L19 88Q58 112 100 87L103 44", coral, berry) +
      p("M23 60L31 91L48 62L58 98L76 62L89 91L98 55", gold, brown, 2.5) +
      p("M17 81Q54 102 102 81V90Q56 114 17 90Z", teal, pine) +
      p("M15 43H105V53C97 71 25 72 15 53Z", teal, pine) +
      e(60, 44, 45, 15, light, pine) +
      line("M48 42L14 9M73 45L107 13", brown, 7) +
      line("M48 42L14 9M73 45L107 13", "#efba7b", 3) +
      c(48, 42, 6, gold, brown, 2) +
      c(73, 45, 6, gold, brown, 2),
  ),
  flower:
    line("M60 102Q68 78 59 53", pine, 7) +
    line("M60 102Q68 78 59 53", "#89b272") +
    p(
      "M61 97Q32 104 24 74Q53 71 61 97M63 88Q69 66 96 66Q91 92 63 88",
      "#91c589",
      pine,
      2.8,
    ) +
    vein("M38 83L61 97M63 88L81 76") +
    at(
      58,
      42,
      repeat(7, (i) =>
        g(
          "rotate(" + (i * 360) / 7 + ")",
          e(0, -19, 13, 18, "#f79f92", berry, 2.5),
        ),
      ) +
        c(0, 0, 17, gold, brown) +
        c(-5, -6, 4, light) +
        c(6, 4, 2, "#d38d4c"),
    ),
  leaf:
    p(
      "M24 93Q7 45 62 31Q88 23 97 10C115 78 75 109 24 93",
      "#91bb78",
      pine,
      3.7,
    ) +
    p("M25 92Q76 65 97 18Q104 102 25 92", "#62a57e") +
    line("M14 106Q22 93 42 82Q76 62 91 29", pine, 4) +
    vein("M37 85L39 59M56 72L60 48M69 60L72 42M43 81L69 82M65 65L85 62") +
    line("M33 58Q39 48 48 44", "#cedf91", 4),
  carrot: g(
    "rotate(37 60 60)",
    p(
      "M54 41Q28 20 35 14Q42 7 54 22Q48 -3 61 -4Q73 -4 66 23Q84 1 88 15Q90 24 67 42",
      "#93ba70",
      pine,
      3,
    ) +
      p(
        "M59 114C50 113 32 60 36 45C40 26 81 26 84 46C86 66 68 114 59 114",
        "#f2995b",
        brown,
        3.5,
      ) +
      p("M73 37Q99 48 59 112Q77 55 73 37", "#d87944") +
      line("M37 56L50 58M78 67L64 68M47 87L55 86", brown, 2.8) +
      line("M46 48Q48 41 57 41", "#ffe6a0", 4),
  ),
  boat:
    line("M58 84L58 10", ink, 4) +
    p("M59 9L87 16L59 23Z", coral, berry) +
    p("M58 23L19 66Q42 59 58 67Z", white, navy) +
    p("M65 31Q85 38 98 65L65 65Z", gold, brown) +
    p("M9 74L111 72L89 100H31Z", coral, berry, 3.5) +
    line("M18 83L102 81", light, 5) +
    line(
      "M13 101Q25 110 37 101Q49 110 61 101Q73 110 85 101Q97 110 109 101",
      teal,
      6,
    ),
  duck:
    p(
      "M12 57Q22 67 50 61C32 31 60 9 83 20Q104 31 93 57C121 101 45 116 21 89Q10 77 12 57",
      "#ffd87d",
      brown,
      3.4,
    ) +
    p("M88 49Q99 51 107 45Q120 45 107 58Q93 64 87 56", "#ed9464", brown, 2.6) +
    c(79, 38, 6, ink) +
    c(80, 36, 2, white) +
    e(66, 49, 7, 4, "#f5a46c") +
    p(
      "M27 69Q35 96 60 88C82 81 71 61 54 67Q36 75 27 69",
      "#f5bb5b",
      brown,
      2.6,
    ) +
    line("M53 32Q60 23 68 24", light, 4),
  fish:
    p(
      "M43 59Q20 34 10 37Q5 56 19 62Q8 73 10 88Q24 87 43 65M48 39Q61 14 81 28L82 50M45 81Q63 108 82 86L76 71",
      coral,
      berry,
    ) +
    p("M33 62Q68 7 110 60Q77 117 33 62", "#f7b676", brown, 3.6) +
    p("M57 42Q49 63 61 82L75 86Q61 61 75 37Z", light, brown, 2.3) +
    c(90, 53, 6, ink) +
    c(91, 51, 2, white) +
    line("M96 66Q102 70 105 64", ink, 2.4) +
    e(84, 66, 6, 3, coral) +
    c(99, 27, 6, light, pine, 2) +
    c(108, 13, 3, light, pine, 2),
  hat: g(
    "rotate(-9 60 60)",
    p("M22 83Q18 22 60 22Q104 24 98 83Z", "#da8581", berry, 3.4) +
      line("M31 66Q54 43 90 60", light, 9) +
      repeat(4, (i) => at(40 + i * 14, 55 - Math.sin(i) * 4, glint, 0.5)) +
      c(61, 20, 14, light, brown) +
      p(
        "M18 78Q16 71 29 69Q71 60 101 75Q108 84 102 97L96 100Q53 88 23 102Q14 102 18 78",
        teal,
        pine,
      ) +
      repeat(9, (i) =>
        line(`M${27 + i * 8} ${79 - Math.sin(i * 0.4) * 4}l0 13`, pine, 2),
      ),
  ),
  scarf: g(
    "rotate(13 60 60)",
    p("M44 41L28 98L52 103L70 48L77 103L101 94L86 39", blue, navy, 3) +
      line("M37 75L58 80M75 80L96 74", light, 8) +
      repeat(5, (i) =>
        line(
          `M${30 + i * 5} ${99 + i}l-3 8M${78 + i * 5} ${103 - i * 2}l3 7`,
          navy,
          3,
        ),
      ) +
      e(57, 34, 43, 17, teal, pine) +
      e(57, 34, 32, 9, navy) +
      p("M14 34Q57 56 100 34L102 56Q64 79 15 59Z", teal, pine, 3.4) +
      line("M23 46Q48 57 91 47", light, 5),
  ),
  sock: g(
    "rotate(16 60 60)",
    p(
      "M47 22H92V87Q90 106 66 106H29C4 104 6 72 26 69L47 65Z",
      coral,
      berry,
      3.6,
    ) +
      p(
        "M36 105Q41 83 25 69C5 75 8 105 36 105M91 70Q69 72 70 105Q94 100 91 70",
        light,
        berry,
        2.5,
      ) +
      p("M41 10H97V31H41Z", light, berry) +
      line("M51 44L88 44M51 56H88", light, 5),
  ),
  moon:
    p(
      "M75 13C40 44 65 88 104 75C82 132 3 97 17 47Q30 6 75 13",
      "#f9d071",
      brown,
      3.4,
    ) +
    line("M28 50Q35 29 50 26", light, 5) +
    c(35, 73, 6, "#eaae54") +
    c(47, 84, 4, "#eaae54") +
    at(
      87,
      40,
      p("M0 -17Q2 -3 14 0Q4 1 0 16Q-3 1 -14 0Q-2 -3 0 -17", light, brown, 2),
    ),
  star:
    p(
      "M54 15Q60 3 66 15L78 39L105 42Q117 44 107 55L87 73L92 98Q94 110 82 104L60 91L36 104Q22 110 27 95L32 73L11 52Q4 43 18 41L43 38Z",
      "#f5ce73",
      brown,
      3.4,
    ) +
    p(
      "M31 97Q63 77 87 50L106 45Q111 44 105 53L85 72L90 99Q90 106 81 100L60 88L33 103Q27 104 31 97",
      "#eeaf58",
    ) +
    line("M49 44L59 23M41 47L33 48", light, 5),
  cloud:
    p(
      "M32 93C-1 93 2 52 29 52C34 13 83 16 87 47C119 45 121 94 91 94Z",
      "#c3dfeb",
      navy,
      3.5,
    ) +
    p(
      "M16 72C12 62 23 50 34 57Q33 27 58 28Q81 30 84 51Q104 45 108 68Q91 85 81 71Q58 94 39 74Q22 84 16 72",
      white,
    ) +
    at(60, 67, heart, 0.82),
};

export function toy(word: Word) {
  return svg("0 0 120 120", toys[word]);
}
