import {
  ink,
  p,
  c,
  e,
  at,
  g,
  line,
  svg,
  repeat,
  letter,
  petals,
} from "./ink.ts";
import type { Route } from "./route.ts";

const milk = "#fff1d4",
  pink = "#f09684",
  rose = "#b95950",
  berry = "#96463d",
  gold = "#efba65",
  white = "#fffcef",
  brown = "#995d40",
  pine = "#395e5a",
  teal = "#639d92";
const seam = (d: string, color: string, width = 2) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-dasharray="5 6"/>`;

function eye(x: number, y: number, rx = 8, ry = 11) {
  return at(
    x,
    y,
    `<g class="openEye">${e(0, 0, rx, ry, "#482f31")}${c(-rx * 0.25, -ry * 0.4, rx * 0.31, white)}${e(rx * 0.32, ry * 0.52, rx * 0.21, ry * 0.14, "#a26953")}</g>
 <g class="happyEye">${line(`M-${rx} 1Q0 -11 ${rx} 1`, ink, 4)}</g>`,
  );
}
function cheek(x: number, y: number, w = 17) {
  return at(
    x,
    y,
    e(0, 0, w, w * 0.57, "#f0897fbc") +
      line("M-6 -1l-1 3M0 -3l-1 4M6 -2l-1 3", "#fbd0ac", 1.8),
  );
}
const nose =
  p("M-7 -1C-8 -7 8 -7 7 -1Q0 10 -7 -1", "#58383a") +
  e(-2, -2, 2, 1, "#edab98");
const rivet = (x: number, y: number) =>
  at(x, y, c(0, 0, 3.5, "#c6634e", "#984d40", 1) + c(-0.8, -1, 1.5, "#ffd496"));
const lens =
  e(0, 0, 27, 24, "#eab359", ink, 3.8) +
  e(0, 0, 21, 18, "#638793", brown, 2.7) +
  p("M-20 0Q-15 -22 9 -15L-12 13Q-20 8 -20 0", "#bde1db") +
  line("M-12 -7Q-8 -11 -3 -11", white, 3.4) +
  line("M0 10L13 -6", "#a6d1d0", 3);

function mouse() {
  return (
    p(
      "M122 127Q88 141 45 116L59 137L34 144Q75 166 130 148Z",
      "#d76d55",
      berry,
      3.3,
    ) +
    p(
      "M117 127C83 140 69 86 18 108L38 116L24 132C63 116 77 170 128 144Z",
      pink,
      berry,
      3.2,
    ) +
    line("M53 105Q72 113 61 132M45 107Q61 112 53 130", milk, 4) +
    e(220, 66, 36, 40, "#d49970", ink, 4) +
    e(221, 65, 27, 29, pink, brown, 2.5) +
    p("M96 192Q92 127 170 116Q219 134 222 199Z", milk, ink, 4) +
    p(
      "M108 123C157 131 194 115 220 124Q234 133 216 155Q158 175 104 148Q95 131 108 123",
      "#df7162",
      berry,
      3.3,
    ) +
    line("M117 138Q158 153 206 142", "#ffb498", 4) +
    p(
      "M119 107C104 70 141 27 190 32Q234 28 246 79Q249 92 268 101C268 140 209 151 163 143Q123 140 119 107",
      "#ecc498",
      ink,
      4,
    ) +
    p(
      "M150 126Q151 90 188 98C216 101 212 73 246 90Q252 100 265 103C265 131 220 147 167 140Q151 138 150 126",
      milk,
    ) +
    cheek(175, 112, 17) +
    eye(201, 89, 8, 11) +
    eye(243, 86, 5.5, 9) +
    line("M191 70Q197 64 204 68M237 68Q242 64 244 68", brown, 3) +
    p("M214 110Q224 117 236 107Q237 128 225 128Q216 127 214 110", ink, ink, 2) +
    p("M219 121Q224 116 233 119Q226 133 219 121", pink) +
    at(265, 101, nose, 1.31, -5) +
    line(
      "M163 110L139 106M166 116L145 122M257 111L277 108M255 116L272 121",
      brown,
      1.8,
    ) +
    p(
      "M111 91C82 38 144 -5 203 12Q223 18 232 47Q171 38 163 85Q164 129 139 123Q107 119 111 91",
      teal,
      ink,
      4,
    ) +
    p("M116 57Q140 10 190 14Q124 24 140 83Z", "#8dc2af") +
    seam("M140 37Q153 15 175 12M152 91Q154 58 184 48", milk) +
    p("M123 71Q170 19 229 29L237 47Q169 44 142 91Z", "#a66a42", ink, 3) +
    at(226, 36, lens, 0.86, 22) +
    at(177, 32, lens, 1, -10) +
    c(110, 74, 41, "#eab789", ink, 4) +
    c(110, 74, 30, "#f1a48b", brown, 2.5) +
    p("M89 74Q94 39 126 56Q94 56 104 94Q89 91 89 74", "#e58978") +
    line("M91 68Q93 60 99 58", "#ffd6b7", 4) +
    g("translate(133 116)", p("M-14 -6L4 1L-6 6L8 12L-9 13", milk, ink, 2.8))
  );
}
export function plane() {
  const wheel =
    e(0, 0, 20, 21, "#544446", ink, 3.2) +
    c(0, 0, 11, "#b3c4b9", ink, 3) +
    c(0, 0, 5, ink);
  const body =
    p(
      "M36 157L23 107Q21 93 46 97Q64 95 85 153L257 163Q324 136 363 172Q375 222 303 243C177 265 67 206 36 157",
      "#e77c65",
      ink,
      4.3,
    ) +
    p(
      "M45 163C151 208 259 229 357 192Q350 234 290 242Q116 249 45 163",
      "#cb5c52",
    ) +
    p("M52 167Q194 200 350 173L351 191Q177 211 52 167", milk) +
    line(
      "M34 109Q47 99 62 120M91 163L113 164M270 170Q296 161 314 165",
      "#ffb49a",
      5,
    ) +
    line("M94 164Q97 178 110 190M273 174Q283 204 265 229", "#ac4e44", 2.4) +
    p(
      "M316 159Q346 151 359 172Q376 209 344 225L319 234Q336 198 316 159",
      gold,
      ink,
      3.4,
    ) +
    line("M326 166L340 166", "#ffdf9b", 4) +
    [166, 183, 201, 218]
      .map((y, i) => rivet(333 + Math.sin(i) * 6, y))
      .join("") +
    at(291, 203, letter, 0.8, -7) +
    p("M70 164Q51 151 8 163Q-3 170 18 176Q69 182 81 173Z", gold, ink, 3.4) +
    p(
      "M241 201C209 196 101 220 82 242Q75 257 114 260Q204 247 257 216Q268 206 241 201",
      gold,
      ink,
      4,
    ) +
    p("M86 249Q155 248 256 210Q239 234 117 257Q91 259 86 249", "#dc8c4c") +
    line("M108 239Q166 216 220 210", "#ffe3a0", 4) +
    line("M131 228L158 244M142 224L170 240", berry, 6);
  return svg(
    "0 -5 421 304",
    p("M190 205L209 266L247 276L281 209", teal, ink, 5) +
      at(202, 262, wheel, 0.83) +
      at(245, 273, wheel) +
      e(185, 162, 88, 21, "#884c3a", ink, 4) +
      mouse() +
      p("M231 164Q233 108 252 118Q277 131 275 169Z", "#bbdedbcd", pine, 3) +
      line("M242 138Q244 125 249 126", white, 4) +
      body +
      p(
        "M121 165Q139 133 160 156Q172 179 150 179Q117 179 121 165",
        milk,
        ink,
        3.6,
      ) +
      line("M132 174L134 168M143 177L144 171", brown, 2) +
      line("M359 187L382 187", ink, 10) +
      g(
        "translate(378 187)",
        `<g class="prop">${repeat(2, (i) => g("rotate(" + i * 180 + ")", p("M-4 0Q-30 -63 -7 -70Q8 -76 6 -47L5 0Z", "#ae7654", ink, 3) + line("M-15 -54L4 -55", milk, 7)))}</g>` +
          c(0, 0, 16, gold, ink, 4) +
          e(3, 0, 8, 10, "#db9149", brown, 2) +
          c(6, -4, 3, "#ffe6a6"),
      ) +
      line("M398 146Q404 159 402 172M401 200Q404 220 393 232", "#fffceb", 3),
  );
}

const fur = {
  rabbit: ["#fff0d3", "#fff9e7", "#db9072", "#87ad95"],
  fox: ["#e58d56", "#fff3d5", "#bb633f", "#6e9e9a"],
  bear: ["#be8258", "#f9d79d", "#965635", "#e1aa57"],
  cat: ["#a8abb7", "#fff4d9", "#7c7d94", "#df7e72"],
  frog: ["#97be7d", "#e9edab", "#61916a", "#ebae65"],
  panda: ["#ffefd7", "#fffae3", "#58494f", "#8da1be"],
};
export function friend(animal: Route["animal"]) {
  const [base, cream, shade, shirt] = fur[animal];
  const rabbit = animal === "rabbit",
    frog = animal === "frog",
    panda = animal === "panda",
    fox = animal === "fox",
    cat = animal === "cat";
  const ears = [-1, 1]
    .map((side) =>
      g(
        "scale(" + side + " 1)",
        rabbit
          ? g(
              `rotate(${side === 1 ? 14 : -4} 41 -20)`,
              e(41, -72, 24, 64, base, ink, 3.6) +
                e(41, -77, 12, 44, "#f4b4a1") +
                line("M31 -105Q35 -115 40 -116", milk, 3),
            )
          : frog
            ? c(46, -41, 32, base, ink, 3.6)
            : fox || cat
              ? p("M35 -43Q53 -82 74 -87Q86 -88 73 -15Z", base, ink, 3.7) +
                p("M46 -39Q55 -65 68 -70L67 -25", "#efab99", brown, 2)
              : c(57, -48, 31, panda ? shade : base, ink, 3.6) +
                c(57, -48, 19, panda ? "#77585a" : "#e39b79"),
      ),
    )
    .join("");
  const head =
    ears +
    p(
      frog
        ? "M-77 -25Q-60 -73 -23 -48Q0 -55 23 -48Q61 -74 77 -25C110 24 65 66 0 61C-72 66 -106 21 -77 -25"
        : "M-80 -1C-78 -85 71 -94 80 -4Q103 54 26 62Q-93 77 -83 5Z",
      base,
      ink,
      3.8,
    ) +
    (frog
      ? p(
          "M-79 -23Q-73 -76 -29 -48L0 -43L29 -48Q70 -76 79 -22L57 -10H-55Z",
          base,
        )
      : "") +
    (fox
      ? p("M-82 9Q-58 -6 0 26Q61 -5 82 7Q84 55 12 61Q-81 64 -82 9", cream)
      : frog
        ? e(0, 32, 56, 24, cream)
        : e(0, 24, cat ? 44 : 33, 23, cream)) +
    (cat
      ? line("M0 -59V-32M-20 -56L-15 -37M20 -56L15 -37", shade, 7) +
        line("M-72 16L-99 10M-72 24L-95 28M72 16L99 10M72 24L95 28", ink, 2.4)
      : "") +
    [-1, 1]
      .map((s) =>
        g(
          `scale(${s} 1)`,
          (panda
            ? g("rotate(25 39 -1)", e(39, -1, 21, 26, shade))
            : frog
              ? c(45, -37, 22, white)
              : "") +
            eye(frog ? 44 : 37, frog ? -36 : 1, frog ? 11 : 8, 11) +
            cheek(57, frog ? 0 : 21, 15) +
            (!frog ? line("M32 -19Q37 -23 43 -20", ink, 2.6) : ""),
        ),
      )
      .join("") +
    (frog
      ? line("M-28 11Q1 37 28 11M-7 -7v3M7 -7v3", ink, 3)
      : at(0, 17, nose, 1.06) +
        line("M0 18V25M-13 24Q-6 33 0 25Q7 33 14 23", ink, 2.5)) +
    (rabbit || cat
      ? at(
          58,
          -46,
          petals(6, 7, 12, white, gold) + c(0, 0, 8, gold, brown, 1.6),
          1,
          -13,
        )
      : "") +
    (animal === "bear" || frog
      ? at(
          -12,
          frog ? -50 : -61,
          p(
            "M-22 -1Q-47 -13 -15 -25Q19 -34 29 -10Q33 -3 15 0Z",
            "#d97967",
            ink,
            3,
          ) +
            line("M-23 -4H23", berry, 6) +
            c(-5, -27, 5, rose, ink, 2),
          1,
          -10,
        )
      : "");
  return (
    p("M-64 114Q-74 39 0 38Q75 39 64 114", shirt, ink, 4) +
    p("M-37 50Q-24 88 -1 65Q18 89 38 49", milk, ink, 2.7) +
    c(0, 86, 6, gold, brown, 2) +
    `<g class="face">${head}</g>`
  );
}
export function paws(animal: Route["animal"]) {
  return [-1, 1]
    .map((s) =>
      g(
        "scale(" + s + " 1)",
        e(56, 93, 21, 16, fur[animal][0], ink, 3.5) +
          line("M52 101L53 95M62 101L63 95", fur[animal][2], 2.6),
      ),
    )
    .join("");
}
