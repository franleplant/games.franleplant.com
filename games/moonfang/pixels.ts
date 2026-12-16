export type Pen = CanvasRenderingContext2D;
export function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const p = canvas.getContext("2d")!;
  p.imageSmoothingEnabled = false;
  return p;
}

export function dice(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function rect(
  p: Pen,
  color: string,
  x: number,
  y: number,
  w = 1,
  h = 1,
) {
  p.fillStyle = color;
  p.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
}

export function line(
  p: Pen,
  color: string,
  x: number,
  y: number,
  u: number,
  v: number,
  size = 1,
) {
  const steps = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y), 1));
  p.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    p.fillRect(
      Math.round(x + (u - x) * t),
      Math.round(y + (v - y) * t),
      size,
      size,
    );
  }
}

// Scan convert the silhouettes so the outlines stay crisp at sprite resolution.
export function poly(p: Pen, color: string, ...points: number[]) {
  let min = Infinity,
    max = -Infinity;
  for (let i = 1; i < points.length; i += 2) {
    min = Math.min(min, points[i]);
    max = Math.max(max, points[i]);
  }
  p.fillStyle = color;
  for (let y = Math.ceil(min); y < max; y++) {
    const xs: number[] = [];
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      const a = points[i + 1],
        b = points[j + 1];
      if ((a <= y && y < b) || (b <= y && y < a))
        xs.push(
          Math.round(points[i] + ((points[j] - points[i]) * (y - a)) / (b - a)),
        );
    }
    xs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 2)
      p.fillRect(xs[i - 1], y, xs[i] - xs[i - 1], 1);
  }
}

export function oval(
  p: Pen,
  color: string,
  x: number,
  y: number,
  a: number,
  b = a,
) {
  p.fillStyle = color;
  for (let j = -Math.floor(b); j <= b; j++) {
    const dx = Math.round(Math.sqrt(1 - (j / b) ** 2) * a);
    p.fillRect(Math.round(x) - dx, Math.round(y) + j, dx * 2 + 1, 1);
  }
}

export function glow(p: Pen, color: string, x: number, y: number, r: number) {
  const g = p.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  p.fillStyle = g;
  p.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function spark(
  p: Pen,
  x: number,
  y: number,
  r: number,
  color = "#fffadd",
) {
  r = Math.floor(r);
  rect(p, color, x - r, y, 2 * r + 1);
  rect(p, color, x, y - r, 1, 2 * r + 1);
  if (r > 2) rect(p, color, x - 1, y - 1, 3, 3);
}
