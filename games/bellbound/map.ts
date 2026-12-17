import { Run, connected } from "./game.ts";
import { gardens } from "./gardens.ts";

export function drawMap(canvas: HTMLCanvasElement, run: Run) {
  const c = canvas.getContext("2d")!;
  const w = canvas.width;
  c.clearRect(0, 0, w, w);
  const level = gardens[run.level];
  const extent = Math.max(...level.islands.map((s) => Math.abs(s.x) + Math.abs(s.dx)));
  const end = level.islands.at(-1)!.z;
  const scale = (w - 60) / Math.max(2 * extent, -end + 5);
  const x = (a: number) => w * 0.5 + a * scale;
  const y = (a: number) => w * 0.5 + (a - (end + 4) * 0.5) * scale;
  function circle(px: number, py: number, r: number, fill: string, stroke?: string) {
    c.beginPath();
    c.arc(px, py, r, 0, 2 * Math.PI);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.lineWidth = 3;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  c.lineCap = "round";
  for (const s of run.steps) {
    if (!run.available(s)) continue;
    const px = x(s.x),
      py = y(s.z);
    for (const to of run.steps) {
      if (s.id >= to.id || !run.available(to) || !connected(s, to)) continue;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(x(to.x), y(to.z));
      c.lineWidth = 5;
      c.strokeStyle = s === run.ground || to === run.ground ? "#ffffea" : "#a8ddd668";
      c.stroke();
    }
    if (s.kind === "lily") {
      const original = level.islands[s.id];
      c.beginPath();
      c.moveTo(x(original.x - s.dx), y(original.z - s.dz));
      c.lineTo(x(original.x + s.dx), y(original.z + s.dz));
      c.lineWidth = 3;
      c.strokeStyle = "#78f792";
      c.stroke();
    }
  }
  for (const s of run.steps) {
    if (s.hidden || !s.lift) continue;
    const px = x(s.x),
      py = y(s.z);
    const r = Math.min(15, Math.max(8, s.r * scale * 0.86));
    if (s.kind === "gate") {
      c.fillStyle = run.bells === 3 ? "#ffe451" : "#bbc6cd";
      c.fillRect(px - 16, py - 10, 32, 7);
      c.fillRect(px - 12, py - 4, 6, 15);
      c.fillRect(px + 6, py - 4, 6, 15);
    } else if (s.kind === "bell") {
      circle(px, py, r + 4, s.lit ? "#39695b" : "#ffbf26", s.lit ? "#adf790" : "#fff69f");
      if (s.lit) {
        c.beginPath();
        c.moveTo(px - 6, py);
        c.lineTo(px, py + 6);
        c.lineTo(px + 7, py - 6);
        c.strokeStyle = "#fff";
        c.lineWidth = 4;
        c.stroke();
      }
    } else if (s.kind === "wing" && !s.lit) {
      for (const side of [-1, 1]) {
        circle(px + side * 7, py - 5, 9, "#52eaff");
        circle(px + side * 6, py + 6, 6, "#52eaff");
      }
    } else {
      circle(px, py, r, s.kind === "crack" ? "#ff8145" : s.kind === "lily" ? "#66d779" : "#a2c7b7");
    }
  }
  circle(x(run.player.x), y(run.player.z), 11, "#fff", "#fc493c");
}
