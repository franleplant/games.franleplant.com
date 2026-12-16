export type Ctx = CanvasRenderingContext2D;
export const ink = "#10294e";
export const white = "#fffdf3";
export const gold = "#ffdc32";
export const red = "#ff4e40";
export const blue = "#236efe";
export type Paint = string | CanvasGradient;

export function gradient(c: Ctx, y: number, to: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, to);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function fill(c: Ctx, p: Path2D, color: Paint, line: number, stroke: string) {
  c.fillStyle = color;
  c.fill(p);
  if (line) {
    c.lineJoin = "round";
    c.lineCap = "round";
    c.lineWidth = line;
    c.strokeStyle = stroke;
    c.stroke(p);
  }
}
export function path(c: Ctx, d: string, color: Paint, line = 0, stroke = ink) {
  const p = new Path2D(d);
  fill(c, p, color, line, stroke);
  return p;
}
export function oval(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: Paint,
  line = 0,
  stroke = ink,
  r = 0,
) {
  const p = new Path2D();
  p.ellipse(x, y, w, h, r, 0, 2 * Math.PI);
  fill(c, p, color, line, stroke);
  return p;
}
export function burst(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  points: number,
  color: Paint,
  inner = 0.5,
  stroke = 0,
  outline = ink,
) {
  const p = new Path2D();
  for (let i = 0; i <= points * 2; i++) {
    const a = Math.PI * (i / points - 0.5);
    const s = i % 2 ? r * inner : r;
    p.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  p.closePath();
  fill(c, p, color, stroke, outline);
}
export function lettering(
  c: Ctx,
  s: string,
  x: number,
  y: number,
  size: number,
  color: Paint,
  line = 0,
  stroke = ink,
) {
  c.font = size + "px Changa, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  if (line) {
    c.strokeStyle = stroke;
    c.lineWidth = line;
    c.strokeText(s, x, y);
  }
  c.fillStyle = color;
  c.fillText(s, x, y);
}
