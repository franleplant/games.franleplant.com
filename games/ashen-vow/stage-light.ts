import type { ShaderMaterial } from "three";
import { clamp, ease, mix, type Mark } from "./combat-fx.ts";
import { spellFlight, type OverlayFrame } from "./overlays.ts";
import { waveFront } from "./hero-motion.ts";
import { fps, fx, move } from "./sim.ts";

const { max, min, sin, cos, abs, PI } = Math;

// Colors are in the lacquer shader's painted sRGB space. The first swatch
// grades the fill from the sky and the second is the directional rim light.
export const lanterns = [
  [0xffe6e4, 0xffaa53],
  [0xb5caff, 0xff985e],
  [0xc2dbff, 0x9becff],
  [0xdeefea, 0xffc373],
  [0xe7c2ee, 0xff779b],
  [0xa9c6ff, 0x49ffdd],
  [0x95ceef, 0x56fff4],
  [0xd2c6ff, 0xff958f],
  [0xf1ada6, 0xff6c19],
] as const;
const fire = 0xff5515,
  katana = 0xff9726,
  blood = 0xff0b37,
  ice = 0x25d5ff,
  lightning = 0xab55ff,
  jade = 0x30ff9c,
  star = 0x71bdff,
  gold = 0xffbe40;
const swatch: Record<number, number> = {
  [fx.cut]: katana,
  [fx.finish]: katana,
  [fx.riposte]: gold,
  [fx.dash]: fire,
  [fx.tide]: ice,
  [fx.bolt]: lightning,
  [fx.bloom]: jade,
  [fx.fury]: blood,
  [fx.hit]: fire,
  [fx.evade]: ice,
  [fx.frost]: ice,
  [fx.shatter]: ice,
  [fx.storm]: star,
  [fx.star]: star,
  [fx.reflect]: jade,
  [fx.ember]: fire,
  [fx.parry]: ice,
};
const guardian = [
  fire,
  ice,
  katana,
  0xff527d,
  lightning,
  gold,
  star,
  0xff3675,
  fire,
];

export function impactHue(m: Mark) {
  return m.target === -6
    ? guardian[m.keeper ?? 0]
    : (swatch[m.cause ?? m.kind] ?? gold);
}

function conjure(moveId: number) {
  switch (moveId) {
    case move.orb:
    case move.rain:
    case move.blizzard:
    case move.wall:
      return ice;
    case move.hex:
    case move.ritual:
    case move.volley:
    case move.blink:
      return lightning;
    case move.toll:
    case move.brace:
      return gold;
    case move.roots:
    case move.mirror:
      return blood;
    case move.barrage:
      return jade;
    default:
      return fire;
  }
}

type Lamp = {
  x: number;
  y: number;
  rgb: number;
  power: number;
  radius: number;
};
type Point = { x: number; y: number };

export function stageLight(c: CanvasRenderingContext2D, reduced: boolean) {
  const glints = new Map<number, HTMLCanvasElement>();
  const lamps: Lamp[] = [];
  function add(
    x: number,
    y: number,
    rgb: number,
    power: number,
    radius: number,
  ) {
    if (power > 0.025) lamps.push({ x, y, rgb, power, radius });
  }
  let sky: number, sun: number;
  function gather(f: OverlayFrame | undefined, tip: Point | undefined) {
    lamps.length = 0;
    [sky, sun] = lanterns[f ? (f.s.stage - 1) % lanterns.length : 0];
    if (!f) return;
    const { s, t, hero, ratio } = f;
    if (s.fury) {
      sun = blood;
      add(hero.x - 0.18, hero.y - 1.05, blood, 1.28 * clamp(s.fury / 8), 1.49);
    } else if (s.frost || s.storm) {
      sun = s.frost ? ice : star;
      add(hero.x, hero.y - 0.02, sun, 0.92, 1.27);
    }
    if (s.shield)
      add(hero.x + 0.35, hero.y - 0.28, jade, 0.62 * clamp(s.shield / 6), 1.25);
    if (s.foxTails) {
      const age = s.foxAge + t * fps - s.tick;
      const through = (age - 4) / 13;
      const x = max(-0.35, through * 700 * ratio) - 0.24;
      const y = -0.53 - 0.42 * sin(PI * clamp(through));
      add(
        x,
        y,
        swatch[fx.dash + s.foxForm],
        (s.foxTails === 9 ? 1.22 : 0.83) * clamp(age / 3),
        1.72,
      );
    }
    for (const a of f.casts) {
      const age = t - a.start;
      if (age < 0 || age > 0.42) continue;
      const color = swatch[a.kind];
      const power = ease(age * 16) * clamp(1.5 - age * 4);
      if (a.kind === fx.tide) {
        add(max(0, waveFront(age, f.edge)) - 0.24, -0.48, ice, power, 1.64);
      } else {
        add(
          hero.x + 0.17,
          hero.y - (a.kind === fx.bolt ? 1.12 : 0.57),
          color,
          power,
          1.25,
        );
      }
    }
    for (const { e, p } of f.actors) {
      if (e.kind === 2) add(p.x + 0.2, p.y - 0.47, fire, 0.35, 0.84);
      if (e.kind === 6) {
        const hue = guardian[s.bossId];
        add(p.x + 0.13, p.y - p.size * 0.86, hue, e.open ? 0.26 : 0.74, 1.27);
      }
      if (!e.tell || e.slot) continue;
      const left = e.tell - f.fraction;
      const amount = ease(2.5 * (1 - left / max(1, e.windup)));
      const hue = conjure(e.move);
      let x = p.x - p.size * 0.28,
        y = p.y - p.size * 0.58;
      if (e.shot >= 0) {
        const u = spellFlight(e.move, left);
        if (
          e.move === move.eclipse ||
          e.move === move.rain ||
          e.move === move.blizzard
        ) {
          x = 0;
          y = mix(-2.11, -0.5, u * u);
        } else {
          x = mix(x, 0.08, u);
          y = mix(y, -0.5, u) - 0.17 * sin(u * PI);
        }
      }
      add(x, y, hue, amount * (e.kind === 6 ? 0.92 : 0.54), 1.34);
    }
    if (tip) add(tip.x, tip.y, s.fury ? blood : katana, 0.83, 1.37);
    for (const m of f.marks) {
      const age = t - m.start;
      const ending = m.target === -6;
      if (
        age < 0 ||
        age > (ending ? 0.83 : 0.285) ||
        m.kind === fx.fox ||
        m.kind === fx.banish
      )
        continue;
      if (!m.target && m.kind !== fx.hit && m.kind !== fx.evade) continue;
      const incoming = m.kind === fx.hit || m.kind === fx.evade;
      const power = ending
        ? 1.63 * clamp(1.52 - age * 1.87)
        : (1 - ease(age / 0.285)) *
          (m.damage < 0 || m.target < 0 ? 1.19 : 0.87);
      const hue = m.kind === fx.hit && !m.damage ? jade : impactHue(m);
      add(
        incoming ? 0 : m.x * ratio,
        incoming ? -0.54 : m.y,
        hue,
        power,
        ending ? 2.18 : 1.31,
      );
    }
  }

  // Two nearest bright lights per character maintain a stable shader cost
  // when Starfall and a pack counter land in the same frame.
  function apply(shader: ShaderMaterial, x: number, y: number) {
    const u = shader.uniforms;
    u.sky.value.set(
      (sky >> 16) / 255,
      ((sky >> 8) & 255) / 255,
      (sky & 255) / 255,
    );
    u.sun.value.set(
      (sun >> 16) / 255,
      ((sun >> 8) & 255) / 255,
      (sun & 255) / 255,
    );
    let best = 0,
      second = 0;
    let a: Lamp | undefined, b: Lamp | undefined;
    for (const l of lamps) {
      const dist = (l.x - x) ** 2 + (l.y - y) ** 2;
      const score = l.power * (1 - dist / (l.radius * l.radius));
      if (score > best) {
        b = a;
        second = best;
        a = l;
        best = score;
      } else if (score > second) {
        b = l;
        second = score;
      }
    }
    function bind(light: Lamp | undefined, key: string, tint: string) {
      if (!light) {
        u[tint].value.set(0, 0, 0);
        return;
      }
      const { x, y, power, rgb, radius } = light;
      u[key].value.set(x, -y, 1 / (radius * radius));
      const k = (power * (reduced ? 0.64 : 1)) / 255;
      u[tint].value.set(
        (rgb >> 16) * k,
        ((rgb >> 8) & 255) * k,
        (rgb & 255) * k,
      );
    }
    bind(a, "lampA", "lightA");
    bind(b, "lampB", "lightB");
  }
  // A reflected pool is confined to the paving and breaks up along its
  // horizontal seams. Paint each swatch once, then reuse it for each light.
  function reflect() {
    if (!lamps.length) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const { x, y, power, rgb, radius } of lamps) {
      const k = power * clamp(1 - abs(y) / (radius * 1.26));
      if (k < 0.14) continue;
      let image = glints.get(rgb);
      if (!image) {
        image = document.createElement("canvas");
        image.width = 256;
        image.height = 96;
        const brush = image.getContext("2d")!;
        brush.translate(128, 48);
        brush.scale(128, 48);
        const color = "#" + rgb.toString(16).padStart(6, "0");
        const ramp = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
        ramp.addColorStop(0, color + "cc");
        ramp.addColorStop(0.29, color + "69");
        ramp.addColorStop(0.73, color + "19");
        ramp.addColorStop(1, color + "00");
        brush.fillStyle = ramp;
        brush.fillRect(-1, -1, 2, 2);
        brush.fillStyle = color + "80";
        for (let j = 0; j < 18; j++) {
          const r = (j * 0.594) % 1;
          brush.fillRect(
            0.19 * sin(j * 47) - 0.11 * r,
            0.4 * cos(j * 3.7),
            0.22 * r,
            0.03,
          );
        }
        glints.set(rgb, image);
      }
      const w = radius * 0.64,
        h = min(0.28, radius * 0.19);
      c.globalAlpha = min(0.8, k * 0.71);
      c.drawImage(image, x - w, -h * 0.92, w * 2, h * 2);
    }
    c.restore();
  }
  return { gather, apply, reflect };
}
