import { poly, rect, sheet, spark, type Pen } from "./pixels.ts";

// Individually cut letters. Coordinates are in a 25-pixel cap height.
export function wordmark(p: Pen) {
  const mask = sheet(208, 48);
  const fill = "#ffffff";
  function shape(...v: number[]) {
    poly(mask, fill, ...v);
  }
  function cut(...v: number[]) {
    mask.globalCompositeOperation = "destination-out";
    shape(...v);
    mask.globalCompositeOperation = "source-over";
  }
  mask.translate(11, 10);
  shape(
    -4,
    -4,
    7,
    -1,
    12,
    10,
    18,
    0,
    24,
    0,
    24,
    25,
    17,
    25,
    17,
    13,
    11,
    23,
    7,
    13,
    7,
    25,
    -2,
    29,
    0,
    24,
    0,
    2,
  );
  mask.translate(26, 0);
  for (let k = 0; k < 2; k++) {
    shape(0, 5, 5, 0, 17, 0, 21, 4, 21, 20, 16, 25, 4, 25, 0, 21);
    cut(7, 7, 9, 5, 14, 5, 14, 18, 12, 20, 7, 20);
    mask.translate(23, 0);
  }
  function n() {
    shape(
      0,
      0,
      6,
      0,
      14,
      13,
      14,
      0,
      20,
      0,
      20,
      25,
      15,
      25,
      6,
      13,
      6,
      25,
      0,
      25,
    );
  }
  n();
  mask.translate(25, 0);
  shape(
    -3,
    -2,
    21,
    -2,
    19,
    5,
    7,
    5,
    7,
    10,
    17,
    10,
    15,
    16,
    7,
    16,
    7,
    25,
    -2,
    32,
    0,
    24,
    0,
    2,
  );
  mask.translate(17, 0);
  shape(0, 25, 7, 0, 19, 0, 24, 25, 16, 25, 15, 20, 9, 20, 8, 25);
  cut(9, 15, 13, 5, 15, 15);
  mask.translate(25, 0);
  n();
  mask.translate(23, 0);
  shape(
    0,
    5,
    5,
    0,
    18,
    0,
    25,
    -3,
    21,
    7,
    15,
    7,
    14,
    5,
    9,
    5,
    7,
    8,
    7,
    18,
    9,
    20,
    15,
    20,
    15,
    15,
    11,
    15,
    12,
    10,
    22,
    10,
    22,
    26,
    17,
    24,
    14,
    25,
    4,
    25,
    0,
    21,
  );
  const tilted = sheet(208, 48);
  for (let j = 0; j < 48; j++)
    tilted.drawImage(
      mask.canvas,
      0,
      j,
      208,
      1,
      4 - Math.floor(j * 0.16),
      j,
      208,
      1,
    );
  tilted.globalCompositeOperation = "source-in";
  function color(c: string) {
    rect(tilted, c, 0, 0, 208, 48);
  }
  color("#180d27");
  for (let dy = -2; dy <= 6; dy++)
    for (let dx = -3; dx <= 3; dx++) p.drawImage(tilted.canvas, dx, dy);
  for (const [colorValue, offset] of [
    ["#78213d", 4],
    ["#bd4b36", 3],
    ["#ffab4d", 1],
  ] as const) {
    color(colorValue);
    p.drawImage(tilted.canvas, 0, offset);
  }
  tilted.globalCompositeOperation = "source-atop";
  for (let j = 0; j < 48; j++) {
    const x = 109 - Math.floor(j * 0.16);
    rect(
      tilted,
      j < 11 ? "#fff" : j < 24 ? "#fffce4" : j < 31 ? "#ffe4b7" : "#ffc289",
      0,
      j,
      x,
    );
    rect(
      tilted,
      j < 11 ? "#ffffb6" : j < 23 ? "#ffe467" : j < 29 ? "#ffbf39" : "#ff8a27",
      x,
      j,
      208 - x,
    );
  }
  p.drawImage(tilted.canvas, 0, 0);
  spark(p, 15, 8, 4);
  spark(p, 178, 32, 3);
}
