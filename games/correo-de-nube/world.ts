import {
  at,
  c,
  e,
  g,
  glint,
  heart,
  letter,
  line,
  p,
  petals,
  repeat,
  seeded,
  svg,
} from "./ink.ts";
import { friend, paws } from "./friends.ts";
import type { Route } from "./route.ts";

const creamy = "#fff6db",
  wood = "#b9794e",
  bark = "#764735",
  pale = "#ffce88";
const flower = petals(6, 6, 10, "#fff7db", "#edaa55");
function ivy(n: number) {
  return repeat(n, (i) =>
    at(
      Math.sin(i * 0.8) * 8,
      i * 18,
      p("M0 0Q27 -7 40 24Q10 26 0 0", "#709c62", "#466945", 2.3) +
        line("M5 4L24 15", "#c4ce75", 2),
      0.8 + (i % 3) * 0.13,
      i % 2 === 0 ? 18 : 103,
    ),
  );
}
function shrub(seed: number, n: number, color: string) {
  const rand = seeded(seed);
  return repeat(n, (i) => {
    const x = i * 20,
      y = rand() * 20;
    return at(
      x,
      y,
      p("M-28 89Q-45 17 -8 5C28 -11 36 60 24 92Q2 119 -28 89Z", color) +
        line("M0 68L-3 22M-2 52l-13 -12M0 42l10 -13", "#fffadb56", 3),
      rand() * 0.36 + 0.84,
      rand() * 30 - 15,
    );
  });
}
const roofs = [
  ["#e28269", "#a04f44", "#f5a484"],
  ["#599891", "#396462", "#85bfaf"],
  ["#e2a455", "#a36438", "#f3c176"],
  ["#7e9db1", "#4f6174", "#a8c2ce"],
  ["#b98b9f", "#7f556e", "#e5b5bf"],
  ["#8191b8", "#55587e", "#afbad9"],
];
export function cottage(route: Route, index: number) {
  const [roof, shade, light] = roofs[index];
  const wall =
    p(
      "M62 169Q83 20 254 33Q416 33 436 173L451 463Q457 485 430 488Q250 499 69 488Q52 488 53 463Z",
      "#ffdc9e",
      bark,
      5,
    ) +
    repeat(7, (i) => line(`M70 ${176 + i * 49}q173 7 362 0`, "#e9b975", 3)) +
    repeat(11, (i) =>
      line(
        `M${74 + (i % 2) * 326} ${200 + i * 24}l${(i % 3) * 8 + 5} 0`,
        "#eabc80",
        3,
      ),
    ) +
    p(
      "M62 148Q250 -67 436 145L436 214Q376 202 324 176Q247 125 62 228Z",
      "#cb764936",
    ) +
    p("M122 382V257C122 74 378 74 378 257V382Z", "#e69b5b", bark, 5) +
    p("M135 380V254C135 97 365 97 365 254V380Z", "#825548", bark, 4) +
    p(
      "M140 348V246C140 155 265 88 350 212Q314 173 250 198L241 378Z",
      "#654446",
    ) +
    [0, 1]
      .map((i) =>
        g(
          i ? "translate(500 0) scale(-1 1)" : "",
          p(
            "M138 378V241Q144 180 191 163Q213 255 162 308Q179 340 176 378Z",
            "#8cb8a0",
            "#475e50",
            3,
          ) +
            line("M159 295Q183 246 168 193M158 315L162 360", "#60917f", 5) +
            line("M141 303L161 306", pale, 12) +
            line("M150 250V210M185 201V180", "#f6e5be", 4),
        ),
      )
      .join("") +
    [0, 1]
      .map((i) =>
        at(
          115 + i * 269,
          210,
          p("M-22 0Q-1 6 18 0L12 21H-18Z", wood, bark, 3) + c(0, 14, 3, creamy),
          1,
          i * 24 - 12,
        ),
      )
      .join("");
  const top =
    p("M345 95L355 11L400 17L396 137Z", "#c67857", bark, 4) +
    p("M347 8L410 14L408 34L345 27Z", "#e69b75", bark, 4) +
    line("M365 44L376 45M386 62L396 63", "#f5af82", 6) +
    p(
      "M20 181C67 123 50 29 229 18Q345 7 412 88Q446 148 476 180Q464 215 409 199C376 172 337 112 250 116C159 113 112 183 79 200Q36 212 20 181",
      shade,
      bark,
      5,
    ) +
    p(
      "M20 170C65 96 87 12 245 16Q385 9 440 127L478 172Q466 201 416 186C366 151 335 99 246 102C151 103 112 171 77 186Q26 199 20 170",
      roof,
      bark,
      4.5,
    ) +
    p(
      "M69 120Q117 19 245 20Q365 12 428 114Q339 31 251 45Q127 45 69 120",
      light,
    ) +
    line(
      "M57 120Q75 136 97 100Q127 101 156 67Q180 78 208 55Q247 74 267 55Q294 77 317 66Q347 104 370 92Q397 130 420 116",
      shade,
      3.6,
    ) +
    line(
      "M59 128Q75 144 97 108M207 62Q245 81 264 62M318 74Q345 111 367 100M397 126Q406 133 421 124",
      light,
      4,
    ) +
    line("M120 62Q158 33 224 31", creamy, 5) +
    line(
      "M40 155Q48 177 80 163M131 120L144 107M438 166Q448 175 461 171",
      light,
      5,
    ) +
    at(
      251,
      76,
      e(0, 0, 50, 36, wood, bark, 4) +
        e(0, 0, 42, 28, "#eca965", bark, 2.4) +
        at(0, 0, letter, 0.95),
    );
  const sill =
    p("M103 390H400L380 424H129Z", "#b4653c", bark, 4) +
    p(
      "M94 380Q94 372 104 372H397Q406 371 406 379V398H94Z",
      "#e9a663",
      bark,
      4,
    ) +
    line("M105 380H390", pale, 5) +
    line("M143 390H215M325 390H352", "#b46740", 2.5);
  const foot =
    e(253, 488, 235, 17, "#325a4633") + e(237, 490, 201, 10, "#43533831");
  const garden = repeat(18, (i) =>
    at(
      37 + i * 25,
      488 + Math.sin(i) * 5,
      p(
        "M-12 5Q-30 -13 -20 -23Q-4 -19 1 -6Q1 -42 13 -40Q24 -30 10 -10Q22 -24 28 -14Q30 0 12 5Z",
        ["#638552", "#87a961", "#6a9654"][i % 3],
      ) + line("M4 1L10 -21", "#b3c579", 2),
      i > 4 && i < 13 ? 0.43 : 0.97,
    ),
  );
  return svg(
    "0 0 500 502",
    foot +
      wall +
      top +
      at(250, 276, friend(route.animal), 1.13) +
      sill +
      at(250, 276, paws(route.animal), 1.13) +
      at(413, 181, ivy(9), 0.95, -4) +
      at(71, 183, ivy(8), 0.9, 5) +
      at(438, 233, flower, 0.85) +
      at(77, 256, flower, 0.76) +
      at(60, 220, flower, 0.5) +
      at(22, 375, shrub(3, 6, "#739b67")) +
      at(365, 379, shrub(4, 6, "#709363")) +
      at(59, 387, flower, 1.13) +
      at(99, 422, flower, 0.84) +
      at(408, 394, flower, 1.1) +
      at(452, 402, flower, 0.7) +
      at(254, 442, heart, 0.8) +
      garden +
      at(414, 471, flower, 0.58) +
      at(41, 460, flower, 0.7) +
      at(136, 474, flower, 0.67),
  );
}

export function puff(color: string) {
  return (
    p(
      "M-121 17Q-118 -5 -88 -3Q-83 -41 -47 -26C-41 -93 59 -88 62 -28Q95 -35 101 0Q135 9 114 22Q78 32 -93 26Q-119 28 -121 17",
      color,
    ) +
    e(-104, 39, 31, 4, color) +
    e(41, 39, 40, 4, color)
  );
}
const palettes = [
  ["#99cfd5", "#fff1cc", "#9ac6b6", "#79b09a", "#bdd381", "#7dad76"],
  ["#f3bea4", "#fff3d0", "#c6b99f", "#88ad89", "#c8cc80", "#80a675"],
  ["#a4cfdb", "#fee5cd", "#a4c0be", "#80ae96", "#b9ca7b", "#94af69"],
  ["#a2d6d8", "#fbf1d9", "#8abeb9", "#63a699", "#7cbdbd", "#81ad84"],
  ["#a9bcdc", "#fff1e7", "#95b1c0", "#80a6aa", "#e9eeec", "#bad7cf"],
  ["#8c90b7", "#f4bfaf", "#9b94ac", "#6e8295", "#8eb0a2", "#659293"],
];
const pineTree = (color: string) =>
  p(
    "M0 -138Q24 -107 30 -71L19 -73L40 -30L27 -33L48 0H-44L-26 -32L-40 -28L-21 -72L-27 -69Z",
    color,
  ) + line("M0 -97V12M0 -54L15 -74M0 -31L-12 -47", "#30554d36", 5);
function tree(color: string) {
  return (
    p("M-7 -198C66 -203 94 -2 5 -16C-78 1 -73 -189 -7 -198", color) +
    line("M0 -144V22M1 -55L-23 -88M1 -97L14 -113", "#805943", 9) +
    line(
      "M18 -158l7 12M-32 -124l3 -12M27 -87l-5 14M-19 -155l-2 9",
      "#fffad34f",
      6,
    )
  );
}
function village() {
  return (
    p("M-32 0V-57H32V0Z", "#ffeabc") +
    p("M-40 -46L-8 -82Q0 -92 9 -82L40 -46Z", "#d98a69") +
    p("M-9 0V-22Q0 -37 9 -22V0", "#af7456") +
    c(0, -46, 7, "#93aba4")
  );
}
function border() {
  const rand = seeded(1506);
  let leaves = "";
  for (let i = 0; i < 26; i++) {
    const x = rand() * 270;
    const y = 230 + rand() * 124 - x * 0.82;
    leaves += at(
      x,
      y,
      p(
        "M0 0Q37 -6 57 53Q7 54 0 0",
        ["#638f73", "#578777", "#83ac77", "#a6bf75"][i % 4],
      ) + line("M0 0L34 36", "#eaffb243", 3),
      0.53 + rand() * 0.73,
      rand() * 110 - 76,
    );
  }
  return (
    p(
      "M-10 381Q85 362 72 277Q155 285 175 185Q277 202 288 100Q382 123 411 -20H-10Z",
      "#669a77",
    ) +
    p("M-22 290Q91 266 127 174Q246 181 240 71Q341 90 355 -5H-22Z", "#81ac7e") +
    line("M0 88Q30 243 104 259M57 237Q139 124 221 97", "#94643e", 23) +
    leaves +
    at(91, 226, flower, 0.82) +
    at(35, 268, flower, 0.55) +
    at(136, 200, flower, 0.66) +
    at(227, 120, flower, 0.8)
  );
}
function meadow(seed: number) {
  const rand = seeded(seed);
  return repeat(98, (i) => {
    const x = rand() * 1600;
    const edge = Math.abs(800 - x) / 800;
    const y = 705 + rand() * 377 - 58 * edge;
    const h = rand() * 50 + 30;
    const tall = i % 3 === 0;
    return at(
      x,
      y,
      line(`M0 0q-5 -20 4 -${h}M1 0L-16 -26M0 0L14 -16`, "#568859", 4) +
        (tall
          ? at(
              4,
              -h,
              petals(
                6,
                6,
                11,
                ["#f6b383", "#fff3cd", "#ffe58b", "#ef9c85"][i % 4],
                "#dd924e",
              ),
              1 + rand() * 0.24,
            )
          : ""),
      0.25 + (y - 570) / 470 + rand() * 0.43,
      rand() * 42 - 21,
    );
  });
}
export function landscape(index: number) {
  const rand = seeded(6453 + index),
    [sky, haze, far, mid, grass, leaves] = palettes[index];
  const clouds =
    at(272, 220, puff("#fff8e1"), 1.76) +
    at(880, 129, puff("#fff7dfbb"), 1.09) +
    at(1410, 299, puff("#fff9e2"), 2) +
    at(95, 420, puff("#fffdf1c4")) +
    at(647, 380, puff("#fff6e0ac"), 1.35) +
    at(1170, 368, puff("#fffde3a6"), 0.97);
  const town = repeat(4, (i) =>
    at(497 + i * 102, 533 - (i % 2) * 13, village(), 0.75 + (i % 2) * 0.36),
  );
  const backdrop = svg(
    "0 0 1600 1000",
    `<defs><linearGradient id="air" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".68" stop-color="${haze}"/></linearGradient></defs>
 <path d="M0 0H1600V1000H0Z" fill="url(#air)"/>` +
      c(516, 184, 93, "#fff3c537") +
      c(516, 184, 70, "#fff3c570") +
      c(516, 184, 55, "#fff4c9") +
      clouds +
      repeat(4, (i) =>
        at(
          590 + i * 45,
          222 + Math.sin(i * 1.8) * 17,
          line("M-13 -3Q-4 -6 0 4Q4 -5 13 -6", "#5c857c", 3),
          0.56 + rand() * 0.64,
        ),
      ) +
      (index === 5
        ? repeat(36, () =>
            at(rand() * 1600, rand() * 485, glint, 0.46 + rand() * 0.69),
          )
        : ""),
    'preserveAspectRatio="none"',
  );
  const land = svg(
    "0 0 1600 1000",
    p(
      "M0 520Q239 279 574 489Q895 306 1201 477Q1425 328 1600 372V1010H0Z",
      far,
    ) +
      repeat(23, (i) =>
        at(
          71 * i,
          546 + Math.sin(i * 1.36) * 39,
          pineTree(mid),
          rand() * 0.93 + 0.45,
        ),
      ) +
      town +
      p("M0 475C230 395 393 581 662 515Q1199 441 1600 560V1000H0Z", grass) +
      p("M0 450Q184 384 534 594Q958 655 1600 468V1000H0Z", leaves) +
      p("M0 578Q510 691 935 561Q1273 488 1600 554V1000H0Z", grass) +
      p(
        "M520 503Q826 505 911 515C1104 541 605 547 575 588Q562 654 1458 656L1414 783C-242 622 957 549 904 532Q886 511 520 503",
        "#fff1be91",
      ) +
      repeat(103, (i) =>
        at(
          rand() * 1600,
          520 + rand() * 210,
          i % 3
            ? e(0, 0, 4, 2.3, "#fff5ba")
            : line("M0 0l-4 -6M0 0l4 -8", "#6495538a", 3),
        ),
      ) +
      at(88, 629, tree(mid), 1.64, -4) +
      at(190, 639, tree(leaves), 1.2, 7) +
      at(1533, 590, tree(mid), 1.68) +
      at(11, 666, shrub(23, 52, leaves), 1.55) +
      p("M0 625Q277 779 751 720Q1331 688 1600 620V1001H0Z", leaves) +
      meadow(35) +
      at(0, 0, border()) +
      g("translate(1600 0) scale(-1 1)", border()) +
      g("translate(0 1000) scale(.68 -.68)", border()) +
      g("translate(1600 1000) scale(-.68 -.68)", border()),
    'preserveAspectRatio="none"',
  );
  const high = svg(
    "0 0 1600 1000",
    repeat(27, () =>
      at(rand() * 1600, rand() * 884, glint, 0.57 + rand() * 0.73),
    ) +
      at(154, 620, puff("#fff9dfb0"), 1.5) +
      at(1160, 635, puff("#fff9df9e"), 1.5) +
      repeat(8, (i) => at(i * 240, 1013 - (i % 2) * 42, puff("#fffcf0"), 2.12)),
    'preserveAspectRatio="none"',
  );
  return `<div id="sky">${backdrop}</div><div id="ground">${land}</div><div id="up">${high}</div>`;
}
export function paperTexture() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 168;
  const ctx = tile.getContext("2d");
  if (!ctx) return "";
  const noise = ctx.createImageData(168, 168);
  const rand = seeded(4631);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data[i] =
      noise.data[i + 1] =
      noise.data[i + 2] =
        rand() < 0.5 ? 0 : 255;
    noise.data[i + 3] = rand() * 25;
  }
  ctx.putImageData(noise, 0, 0);
  return "url(" + tile.toDataURL() + ")";
}
