import { F, clamp, reset, type Engine } from "./sim.ts";

export function pilot(engine: Engine, count: number) {
  const f = engine.data;
  const dx = clamp(f[F.coreX] - f[F.x], 100);
  const dy = clamp(f[F.coreY] - f[F.y], 100);
  engine.step(count, dx, dy, Number(f[F.tick] === 203));
}

export function stats(cpu: number[], frames: number[]) {
  const total = (times: number[]) => times.reduce((a, b) => a + b, 0);
  const sorted = [...frames].sort((a, b) => a - b);
  return {
    ms: total(cpu) / cpu.length,
    fps: (frames.length * 1000) / total(frames),
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}

export function summary(wasm: number, js: number) {
  if (Math.min(wasm, js) <= 0) return "Timer resolution is too low. Try a larger swarm.";
  const percent = Math.round((100 * Math.abs(wasm - js)) / Math.max(wasm, js));
  if (percent < 1) return "Simulation times differed by less than 1%.";
  return `${wasm < js ? "Wasm" : "JavaScript"} used ${percent}% less time per tick in this run.`;
}

// The same 250 ticks in each pass. Time simulation in batches to reduce clock
// quantization, then measure the browser's frame intervals at one tick/frame.
export function comparison(wasm: Engine, js: Engine, count: number) {
  const order = [wasm, js, js, wasm];
  const timings = order.slice(0, 2).map(() => ({ cpu: [] as number[], frames: [] as number[] }));
  const batch = count <= 16384 ? 16 : count <= 65536 ? 8 : count <= 262144 ? 4 : 2;
  const warmup = 16,
    firstFrame = warmup + 96 / batch,
    end = firstFrame + 90;
  let pass = 0,
    frame = 0,
    last = 0;
  return {
    next(draw: (engine: Engine) => void) {
      const engine = order[pass];
      const times = timings[engine === wasm ? 0 : 1];
      if (frame === 0) reset(engine.data, count);
      if (frame < warmup) {
        for (let i = 0; i < 4; i++) pilot(engine, count);
      } else if (frame < firstFrame) {
        const start = performance.now();
        for (let i = 0; i < batch; i++) pilot(engine, count);
        times.cpu.push((performance.now() - start) / batch);
      } else {
        const now = performance.now();
        if (frame > firstFrame) times.frames.push(now - last);
        last = now;
        if (frame < end) pilot(engine, count);
      }
      if (frame < end) {
        draw(engine);
        frame++;
        return;
      }
      pass++;
      frame = 0;
      if (pass === order.length) {
        for (let i = 0; i < F.swarm + count * 6; i++)
          if (wasm.data[i] !== js.data[i])
            throw new Error("The engines produced different flight states.");
        return timings.map((t) => stats(t.cpu, t.frames));
      }
    },
    get progress() {
      return (pass + frame / end) / order.length;
    },
    get label() {
      return order[pass].name + " · " + (pass + 1) + " / 4";
    },
  };
}
