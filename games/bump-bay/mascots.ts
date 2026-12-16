import { blue, gradient, ink, oval, path, red, white } from "./paint.ts";
import type { Ctx } from "./paint.ts";
import type { Side } from "./game.ts";

function mirror(c: Ctx, draw: (sign: number) => void) {
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    draw(s);
    c.restore();
  }
}

function eye(c: Ctx, x: number, y: number, blink: boolean) {
  if (blink) path(c, `M${x - 7} ${y + 4}q6 -9 14 -2`, "transparent", 5);
  else {
    oval(c, x, y, 8, 11, ink);
    oval(c, x + 2, y - 4, 2.9, 3.4, "white");
  }
}
function tiger(c: Ctx, blink: boolean) {
  const fur = gradient(c, -103, 26, "#ffe271", "#ffad24", "#ff7721");
  path(c, "M-51 23 Q-19 55 49 16 L46 -20 H-51Z", fur, 5);
  // Round ears sit behind a broad, stripey face.
  mirror(c, () => {
    oval(c, 57, -78, 26, 27, ink);
    oval(c, 57, -78, 20, 21, "#ffad32");
    oval(c, 57, -77, 13, 14, "#b84932");
    oval(c, 57, -72, 10, 10, "#ff897a");
  });
  const face = path(
    c,
    "M-79 -28 Q-78 -100 0 -103 Q72 -103 77 -39 Q91 18 4 20 Q-79 18 -79 -28Z",
    fur,
    6,
  );
  c.save();
  c.clip(face);
  path(c, "M-55 -83 Q-5 -114 54 -79 Q8 -114 -55 -83", "#ffe992");
  mirror(c, () => {
    path(
      c,
      "M12 -105 L21 -79 Q24 -75 27 -80 L32 -102 M84 -66 Q71 -63 57 -54 Q52 -48 79 -49 M86 -40 L62 -33 Q54 -29 82 -25",
      ink,
    );
    oval(c, 65, -6, 37, 22, "#fff1c8", 0, ink, 0.02);
  });
  path(c, "M-8 -107 L-1 -73 Q1 -68 4 -73 L11 -108", ink);
  c.restore();
  c.save();
  c.translate(9, 0);
  mirror(c, () => {
    oval(c, 42, -25, 10, 5, "#f96b52");
    eye(c, 31, -40, blink);
    path(c, "M19 -53 Q33 -65 43 -61 Q49 -58 43 -55 L22 -48Z", ink);
  });
  path(
    c,
    "M-28 -14 Q-32 -35 -9 -34 Q-3 -35 1 -31 Q31 -42 29 -15 Q29 9 0 10 Q-26 10 -28 -14",
    white,
  );
  path(c, "M-10 -30 Q-11 -37 2 -36 Q16 -36 11 -30 Q4 -23 1 -23 Q-3 -23 -10 -30", ink);
  path(c, "M-14 -18 Q-7 -10 1 -21 Q11 -11 16 -20 M1 -21 V-26", "transparent", 3.5);
  mirror(c, () => {
    for (const [x, y] of [
      [17, -24],
      [20, -19],
      [23, -25],
    ])
      oval(c, x, y, 1.3, 1.3, ink);
  });
  c.restore();
}
function shark(c: Ctx, blink: boolean) {
  const skin = gradient(c, -101, 12, "#7bfbff", "#21c0f4", "#207dda");
  path(c, "M-39 -79 Q-34 -98 -54 -120 Q-60 -129 -39 -125 Q0 -118 15 -88", skin, 6);
  path(c, "M-43 -120 Q-22 -115 -8 -97 Q-25 -107 -37 -107", "#abfbff");
  const head = path(
    c,
    "M-72 -9 Q-78 -91 -3 -94 Q32 -97 58 -65 C92 -41 94 5 47 19 Q20 27 -30 18 Q-69 17 -72 -9Z",
    skin,
    6,
  );
  c.save();
  c.clip(head);
  path(c, "M-47 -71 Q-13 -103 32 -81 Q-3 -91 -47 -65Z", "#affbff");
  path(c, "M-68 4 Q-28 -35 15 -37 Q68 -44 88 -18 V34 H-64Z", white);
  path(c, "M-29 -26 Q6 -12 66 -30 Q60 9 18 10 Q-18 9 -29 -26Z", ink, 3);
  path(c, "M-10 -1 Q11 -15 42 1 Q11 18 -10 -1", "#ff8179");
  path(
    c,
    "M-23 -23 L-10 -10 L-7 -20 L6 -8 L13 -19 L24 -7 L30 -20 L41 -10 L45 -23 L52 -15 L60 -27 Q17 -15 -23 -23",
    white,
  );
  c.restore();
  eye(c, -15, -46, blink);
  eye(c, 54, -49, blink);
  oval(c, -33, -32, 10, 5, "#ff8793");
  oval(c, 67, -36, 7, 4, "#ff8793");
  oval(c, 16, -45, 2, 3, ink);
  oval(c, 29, -46, 2, 3, ink);
  path(c, "M-32 -64 Q-17 -65 -6 -56 M42 -58 Q52 -69 61 -68", "transparent", 6);
  path(c, "M-60 -42 q-7 10 -2 19 M-51 -44 Q-56 -33 -51 -25", "transparent", 3, "#135089");
}

export function mascot(c: Ctx, id: Side, x: number, y: number, r: number, tilt = 0, blink = false) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(((id ? -1 : 1) * r) / 100, r / 100);
  const tone = id ? blue : red;
  const shade = id ? "#2838b9" : "#c12244";
  if (id)
    path(
      c,
      "M-58 1 Q-98 -55 -119 -42 L-114 -20 L-128 -2 Q-119 14 -70 20",
      gradient(c, -35, 10, "#73fafc", "#1673c2"),
      5,
    );
  else {
    path(
      c,
      "M-76 19 Q-119 16 -109 -29 Q-100 -51 -92 -35 Q-89 -31 -93 -19 Q-101 -8 -72 -2Z",
      "#ff9e25",
      5,
    );
    path(c, "M-109 -28 Q-105 -50 -94 -38 L-93 -24 M-113 -15 L-95 -12 L-94 -7 L-110 -10", ink);
  }
  oval(c, 0, 19, 100, 56, shade, 6);
  oval(c, 0, 10, 98, 47, tone);
  oval(c, 0, 4, 65, 32, ink);
  if (id) shark(c, blink);
  else tiger(c, blink);
  const tube = path(
    c,
    "M-98 5 C-80 -7 -62 -9 -53 5 C-39 28 42 27 56 5 C64 -9 93 -8 99 9 C111 83 -106 85 -98 5",
    gradient(c, 3, 63, id ? "#59c7ff" : "#ff9271", tone, shade),
  );
  c.save();
  c.clip(tube);
  mirror(c, () => {
    path(
      c,
      "M32 8 Q52 33 45 64 L75 60 Q85 28 55 0",
      gradient(c, 16, 55, "#fffef4", "#fff6dc", "#ffccba"),
    );
  });
  path(c, "M-100 34 Q0 81 102 30 V87 H-100Z", "#64137e33");
  path(c, "M-31 26 Q0 34 24 27", "transparent", 6, "#ffffffad");
  oval(c, 33, 26, 3, 2.6, "#ffffffbb");
  c.restore();
  path(c, "M-98 5 C-80 -7 -62 -9 -53 5 C-39 28 42 27 56 5 C64 -9 93 -8 99 9", "transparent", 4);
  mirror(c, (s) => {
    c.translate(60, 0);
    c.rotate(s === 1 ? -0.3 : 0.15);
    if (id) {
      path(
        c,
        "M-6 -10 Q20 -16 28 13 Q34 38 -4 14 Q-24 1 -6 -10Z",
        gradient(c, -10, 20, "#5de6ff", "#2294ea"),
        5,
      );
    } else {
      path(
        c,
        "M-20 3 C-21 -17 16 -20 19 0 C23 14 14 23 0 21 Q-21 22 -20 3Z",
        gradient(c, -8, 15, "#ffb83b", "#ffe49b"),
        5,
      );
      path(c, "M-8 19 L-8 11 M4 21 L5 11", "transparent", 3);
    }
  });
  c.restore();
}
