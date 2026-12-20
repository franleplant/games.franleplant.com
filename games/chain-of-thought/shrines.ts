import type { Carving } from "./temple.ts";

const { sin, cos, PI } = Math;
const tau = 2 * PI;
type Point = [number, number, number];
const gold = 0xdfa252,
  bronze = 0x86543a,
  ink = 0x160e18;
export const shrines = [
  // sky tile, painted cedar, silk lanterns, cast light
  { sky: 5, paint: 0x9f332a, silk: 0xff6a16, light: 0xff8537 },
  { sky: 1, paint: 0x165060, silk: 0x43dfc5, light: 0x51eac5 },
  { sky: 2, paint: 0x332268, silk: 0xc89bff, light: 0xb095ff },
  { sky: 0, paint: 0x6c1739, silk: 0xff3867, light: 0xff5271 },
  { sky: 3, paint: 0x612227, silk: 0xff4108, light: 0xff681c },
];

// Background relief shares all four batched temple materials. Nothing on
// this side of the rear rail can stand between the camera and a target.
export function procession(
  trial: number,
  x: number,
  z: number,
  frame: Carving,
  paper: Carving,
  silk: Carving,
  lantern: (x: number, y: number, z: number, r: number, hanging: boolean) => void,
  random: () => number,
) {
  const { paint, light } = shrines[trial];
  for (const sign of [-1, 1]) {
    const back = -z - 3.4;
    if (trial === 0) {
      // Two depths of lanterns bridge the ravine. The centre stays low
      // enough to show the moon when the introductory camera drops.
      for (let row = 0; row < 2; row++) {
        const line = (t: number): Point => [
          sign * t * 1.62 * x,
          1.55 + row * 2.9 + 4.8 * t * t,
          back - 4 * row - t * 4,
        ];
        frame.tube(ink, 16, line, 0.041);
        for (let j = 1; j <= 7; j++) {
          const [a, b, c] = line((j - 0.5) / 7);
          const h = 0.46 + random() * 0.47;
          frame.rod(gold, [a, b, c], [a, b - h, c], 0.016);
          lantern(a, b - h, c, 0.71 + random() * 0.53, true);
        }
      }
    } else if (trial === 1) {
      // A fan of bent filaments rooted in mother-of-pearl eyespots.
      for (let feather = 0; feather < 6; feather++) {
        // Frame the far corners. The Moth crosses the gap in the middle
        // during her dive and needs a clean patch of sky behind each wing.
        const base = (1.57 + 0.132 * feather) * Math.max(7, x);
        const height = 2.29 + sin(feather * 1.5) * 0.71 + 0.42 * feather;
        const eye = (t: number, v: number): Point => {
          const width = Math.min(1, x * 0.127) * sin(t * PI) * (0.26 + 0.74 * t);
          const stem = (1 - t) ** 4;
          return [
            sign *
              (base * (1 - 0.64 * stem) +
                (1.67 + feather * 0.25) * t * t +
                0.26 * sin(t * PI) +
                v * width),
            -2.28 + t * height - 5 * stem,
            back - 1.65 + v * 0.34 - t * t,
          ];
        };
        silk.grid(12, 6, (u, v, i, j) => {
          const edge = Math.abs(v - 0.5) * 2;
          const c =
            edge > 0.96 ? 0x7094ab : edge > 0.6 ? 0x26395c : j === 3 ? 0x426c8a : 0x1b3248;
          silk.vertex(eye(u, 2 * v - 1), c, i % 2 ? 0.42 : 0.55);
        });
        for (let i = 0; i < 3; i++) {
          const radius = 0.63 - 0.214 * i;
          silk.tube(
            i === 1 ? ink : 0x4d859e,
            20,
            (t) => {
              const [a, h, c] = eye(0.68 + 0.26 * radius * sin(t * tau), radius * cos(t * tau));
              return [a, h, c + 0.03 + 0.025 * i];
            },
            i === 1 ? 0.055 : 0.031,
          );
        }
        frame.tube(0x689aac, 12, (u) => eye(u, 1), 0.037, 0.009);
      }
      // Tiny paired wings drift on the same wind as the canopy.
      for (let k = 0; k < 38; k++) {
        const a = sign * (0.04 + random() * 1.55) * x,
          h = random() * 6.5,
          c = back - random() * 5;
        const size = 0.046 + random() ** 2 * 0.18;
        for (const dir of [-1, 1])
          silk.grid(3, 1, (u, v) =>
            silk.vertex(
              [a + dir * size * u, h + size * (u * 0.4 + v * sin(u * PI * 0.65)), c + v * size],
              v ? 0xbfffee : light,
            ),
          );
      }
    } else if (trial === 2) {
      // Porcelain wind chimes hang from a high braided wire, alternating
      // lengths from a pentatonic scale. Wind lifts the votive slips.
      const line = (t: number): Point => [
        sign * t * 1.8 * x,
        3.92 + 0.81 * cos(t * 8),
        back - 3 * t,
      ];
      frame.tube(bronze, 32, line, 0.06);
      for (let i = 0; i < 18; i++) {
        const [a, h, c] = line((i + 0.5) / 18);
        const bottom = h - 1.34 - [0, 1, 0.45, 1.32, 0.66][i % 5] - 0.86 * random();
        frame.rod(ink, [a, h, c], [a, h - 0.76, c], 0.028);
        frame.turn(
          a,
          bottom,
          c,
          [
            [0, 0.16, gold],
            [0.11, 0.2, ink],
            [0.22, 0.18, 0xdeebfb],
            [h - 0.9 - bottom, 0.15, 0x819ed8],
            [h - 0.78 - bottom, 0.18, gold],
            [h - 0.71 - bottom, 0, ink],
          ],
          8,
        );
        paper.turn(
          a,
          bottom,
          c,
          [
            [0.12, 0.21, light],
            [0.18, 0.21, light],
          ],
          8,
        );
        silk.grid(7, 1, (u, v) =>
          silk.vertex(
            [a + 0.11 * (v - 0.5) + u * u * 0.36, bottom - u * 1.26, c + 0.14 * sin(u * 8)],
            v ? light : 0xfafbff,
            0.75,
          ),
        );
      }
    } else if (trial === 3) {
      // Blades driven into the cliff form a palisade at the broken oath.
      for (let i = 0; i < 7; i++) {
        const a = (0.266 + i * 0.169) * x,
          angle = (i % 2 ? 1 : -1) * (0.16 + random() * 0.31);
        const c = back - random(),
          h = -0.26 + random() * 1.45;
        const point = (u: number, v = 0, d = 0): Point => [
          sign * (a + u * sin(angle) + v * cos(angle)),
          h + u * cos(angle) - v * sin(angle),
          c + d,
        ];
        frame.grid(8, 2, (u, v, _i, j) =>
          frame.vertex(
            point((u - 1) * 9, (v - 0.5) * 0.38 + 0.42 * (1 - u) ** 2, j === 1 ? 0.1 : 0),
            j === 1 ? 0x72819e : ink,
          ),
        );
        paper.tube(light, 8, (t) => point(-9 * t, 0.19 + 0.42 * t * t), 0.022, 0.006);
        frame.rod(bronze, point(-0.32), point(0.09), 0.212, 0.247);
        frame.tube(gold, 8, (t) => point(-0.037 + 0.16 * sin(PI * t), (t - 0.5) * 1.43), 0.068);
        frame.rod(ink, point(0), point(1.42), 0.134, 0.109);
        for (let side of [-1, 1]) {
          frame.tube(
            paint,
            42,
            (t) =>
              point(0.09 + t * 1.3, 0.138 * cos(t * tau * 5), 0.138 * sin(t * tau * 5) * side),
            0.048,
          );
          frame.rod(ink, point(-0.14, 0.59 * side), point(0.11, 0.59 * side), 0.147, 0.106);
        }
        frame.rod(gold, point(1.38), point(1.56), 0.198, 0.13);
        silk.grid(15, 1, (u, v) =>
          silk.vertex(
            point(1.35 - u * 2.5, 0.55 * sin(u * 7) + 0.21 * v + u * 0.62, 0.23 + 0.16 * v),
            v ? 0xb71330 : 0x811016,
          ),
        );
      }
    } else {
      // The twin bronze bells have a flared lip, raised bosses, glowing
      // seams and suspended clappers. Hang each outside its gate. Even
      // with the camera on a shoulder the mask clears the bell's rim.
      const a = Math.max(x * 2.06, 13.5) * sign,
        c = back - 0.28,
        s = Math.min(1.42, 1 + x * 0.049);
      const at = (u: number, v: number, r: number): Point => [
        a + s * r * sin(v),
        s * u,
        c + s * r * cos(v),
      ];
      frame.turn(
        a,
        0,
        c,
        [
          [-0.76, 1.36, ink],
          [-0.63, 1.53, bronze],
          [-0.53, 1.57, gold],
          [-0.44, 1.51, ink],
          [-0.32, 1.33, bronze],
          [-0.2, 1.3, gold],
          [0, 1.21, ink],
          [1.97, 1.08, bronze],
          [2.02, 1.14, gold],
          [2.1, 1.08, ink],
          [2.65, 0.94, bronze],
          [2.76, 0.8, gold],
          [3, 0.32, ink],
          [3, 0.01, gold],
        ].map(([h, r, col]) => [h * s, r * s, col]),
        24,
      );
      for (const h of [-0.42, 0.08, 1.67, 1.82]) {
        const radius = h < 0 ? 1.48 : h < 1 ? 1.21 : 1.12;
        paper.tube(light, 28, (t) => at(h, t * tau, radius), s * 0.024);
      }
      for (const h of [-0.23, 2.31]) {
        const r = h < 0 ? 1.4 : 1.088;
        for (const side of [-1, 1])
          frame.tube(
            gold,
            120,
            (t) => at(h + side * 0.109 * sin(t * tau * 14), t * tau, r),
            0.037 * s,
          );
      }
      frame.rod(bronze, at(-1.68, 0, 0), at(9, 0, 0), 0.195);
      frame.rod(gold, at(-1.89, 0, 0), at(-1.4, 0, 0), 0.19, 0.37);
      for (let i = 0; i < 16; i++) {
        const angle = (i * tau) / 16;
        frame.rod(gold, at(0.08, angle, 1.22), at(1.84, angle, 1.1), 0.028);
        if (i % 4 === 0) {
          const lozenge = (t: number, width: number) =>
            at(
              0.92 + width * sin(t * tau),
              angle + 0.19 + width * 0.62 * cos(t * tau),
              1.27 - 0.03 * sin(t * tau),
            );
          frame.tube(gold, 20, (t) => lozenge(t, 0.565), 0.046 * s);
          paper.tube(light, 20, (t) => lozenge(t, 0.468), 0.026 * s);
        }
        for (let j = 0; j < 3; j++) {
          const h = 0.5 + j * 0.4;
          const r = 1.24 - h * 0.074;
          frame.rod(
            j === 1 ? gold : bronze,
            at(h, angle + 0.19, r - 0.05),
            at(h, angle + 0.19, r + 0.068),
            0.14 * s,
            0.059 * s,
          );
        }
      }
      for (let i = 0; i < 6; i++)
        frame.tube(
          i % 2 ? bronze : gold,
          16,
          (t) => [
            a + s * 0.38 * cos(t * tau) * (i % 2 ? 0.25 : 1),
            s * (3.32 + 0.93 * i + 0.66 * sin(t * tau)),
            c + s * 0.38 * cos(t * tau) * (i % 2 ? 1 : 0.25),
          ],
          0.13,
        );
    }
  }
}

// Five gilded seals cut into the dark lacquer. Each is sampled once in the
// existing floor shader instead of overlaying new transparent quads.
export function seal(c: CanvasRenderingContext2D, trial: number) {
  c.globalAlpha = 0.62;
  c.lineWidth = 3;
  c.lineJoin = "round";
  for (const r of [164, 174, 223, 230]) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  for (let k = 0; k < 48; k++) {
    c.rotate(tau / 48);
    c.fillRect(184, -1.5, k % 4 ? 15 : 31, 3);
    if (k % 4 === 0) {
      c.beginPath();
      c.moveTo(182, 0);
      c.lineTo(204, 10);
      c.lineTo(220, 0);
      c.lineTo(204, -10);
      c.closePath();
      c.stroke();
    }
  }
  c.lineWidth = 6;
  if (trial === 1) {
    for (let i = 0; i < 2; i++) {
      c.scale(-1, 1);
      c.stroke(
        new Path2D(
          "M0 27Q10 -78 109 -92Q172 -85 100 -16L61 4Q132 8 64 107Q7 101 0 27ZM0 -13Q-2 -96 52 -113",
        ),
      );
      c.fill(new Path2D("M22 -10Q61 -78 98 -62Q95 -34 22 -10 M19 17Q82 13 56 76Q26 68 19 17"));
    }
  } else if (trial === 4) {
    c.stroke(
      new Path2D(
        "M-105 62Q-72 41 -72 -26Q-72 -89 0 -89Q72 -89 72 -26Q72 41 105 62ZM-83 36H83M-73 -23H73M-16 -89V-118H16V-89",
      ),
    );
    c.fill(new Path2D("M-25 73H25Q0 140 -25 73M0 -12L15 6L0 24L-15 6Z"));
  } else {
    const count = [8, 0, 12, 5][trial];
    const petal = new Path2D(
      trial === 0
        ? "M0 36Q68 86 0 139Q-68 86 0 36Z"
        : trial === 2
          ? "M0 38L19 69L0 144L-19 69Z"
          : "M5 3L26 120L0 146L-6 113L18 80Z",
    );
    for (let k = 0; k < count; k++) {
      c.rotate(tau / count);
      c.stroke(petal);
      c.fillRect(-4, 62, 8, 39);
    }
  }
}
