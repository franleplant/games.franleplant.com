import {
  at,
  c,
  e,
  g,
  heart,
  ink,
  letter,
  line,
  p,
  repeat,
  svg,
} from "./ink.ts";
import { friend } from "./friends.ts";
import type { Route } from "./route.ts";

const icons = {
  back: "M20 12H4M12 4L4 12L12 20",
  next: "M4 12H20M12 4L20 12L12 20",
  sound: "M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19",
  muted: "M3 9H7L12 5V19L7 15H3ZM16 10L21 15M16 15L21 10",
  play: "M7 4L19 12L7 20Z",
  hint: "M9 16Q9 15 7 13A7 7 0 1 1 17 13Q15 15 15 16ZM10 20H14M9 8Q10 6 12 6",
  close: "M5 5L19 19M5 19L19 5",
  check: "M3 13L9 19L21 6",
};
export const icon = (key: keyof typeof icons) =>
  svg("0 0 24 24", line(icons[key], "currentColor", 2.6), 'class="icon"');
export const bookIcon = svg(
  "0 0 48 48",
  p("M5 9Q5 4 12 4H38Q42 4 42 8V40Q42 44 36 44H9Q5 44 5 37Z", "#df7a67", ink) +
    p("M41 36H10Q4 39 10 43H41Z", "#fff1cf", ink, 2.4) +
    line("M12 6V34", "#934538", 2.5) +
    at(26, 21, letter, 0.37, -7),
);
export function steps(done: number) {
  return repeat(6, (i) =>
    i < done
      ? svg("-15 -15 30 30", at(0, 0, heart, 1.09))
      : i === done
        ? svg("-15 -15 30 30", at(0, 0, letter, 0.44, -10))
        : svg("-15 -15 30 30", c(0, 0, 6, "#d2c3a8")),
  );
}

const stampColors = [
  "#f9bea2",
  "#9dd0c6",
  "#f5cb80",
  "#abc9de",
  "#e4afc0",
  "#beb6d6",
];
export function stamp(route: Route, index: number, earned: boolean) {
  const edge =
    repeat(
      12,
      (i) =>
        c(9 + i * 14, 6, 7.4, "#fff9e8") + c(9 + i * 14, 172, 7.4, "#fff9e8"),
    ) +
    repeat(
      12,
      (i) =>
        c(6, 11 + i * 14, 7.4, "#fff9e8") + c(166, 11 + i * 14, 7.4, "#fff9e8"),
    );
  return svg(
    "-3 -3 178 185",
    p("M6 5H165V173H6Z", "#fff9e8") +
      edge +
      p(
        "M13 13H159V165H13Z",
        earned ? stampColors[index] : "#e2decb",
        earned ? "#976656" : "#b4ac94",
        2,
      ) +
      c(86, 94, 61, "#fffbe250") +
      g(
        "translate(86 95) scale(.62)",
        friend(route.animal),
        earned ? "" : 'opacity=".58"',
      ) +
      p("M14 139H158V164H14Z", earned ? "#fff4d8" : "#f4efd9") +
      (earned ? at(86, 151, heart, 0.82) : at(86, 152, letter, 0.36)) +
      line("M36 151H61M111 151H136", "#ae8560", 1.8),
  );
}
export function breeze() {
  return svg(
    "0 0 1000 500",
    `<path d="M-20 107Q80 100 145 179C223 280 324 275 385 263C463 245 400 194 385 238Q379 298 512 244Q573 217 645 228" stroke="#fffbea" stroke-dasharray="8 11" stroke-width="4"/>` +
      at(646, 228, letter, 0.75, 8),
    'preserveAspectRatio="none"',
  );
}
export function cloudPad() {
  return svg(
    "0 0 242 105",
    p(
      "M49 99C-7 101 -10 44 32 43Q37 13 82 20C99 -6 156 -3 165 28Q199 14 213 47C251 56 241 96 203 97Z",
      "#ccdedb",
      "#62898d",
      3,
    ) +
      p(
        "M49 89Q6 90 11 60Q15 47 36 46Q47 18 85 25Q119 -15 164 32Q203 24 209 52Q240 60 227 78Q216 91 189 87Z",
        "#fffbee",
      ) +
      e(138, 84, 34, 4, "#eee3d6"),
  );
}
