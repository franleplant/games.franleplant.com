import { Vector3, type ShaderMaterial } from "three";
import { clamp, ease, mix, type Mark } from "./combat-fx.ts";
import { spellFlight, type OverlayFrame } from "./overlays.ts";
import { waveFront } from "./hero-motion.ts";
import { fps, fx, move } from "./sim.ts";

const { max, min, sin, cos, abs, PI } = Math;

// Colors are in the lacquer shader's painted sRGB space. The first swatch
// grades the fill from the sky and the second colors the sun and rim.
export const lanterns = [
  [0xc6d3f2, 0xffb674],
  [0xb5caff, 0xff985e],
  [0xc2dbff, 0x9becff],
  [0xdeefea, 0xffc373],
  [0xe7c2ee, 0xff779b],
  [0xa9c6ff, 0x49ffdd],
  [0x95ceef, 0x56fff4],
  [0xd2c6ff, 0xff958f],
  [0xf1ada6, 0xff6c19],
] as const;
// Low light at the ford and at sunset rakes across the armor. The snowy
// stages have a steeper key and more diffuse light off the paving.
const sunlight = lanterns.map(([sky, sun], area) => {
  const snow = area === 2 || area === 5 || area === 6;
  const low = area === 1 || area === 4 || area >= 7;
  const direction = new Vector3(
    sunSide(area) * (low ? 0.72 : 0.55),
    snow ? 0.84 : low ? 0.47 : 0.69,
    0.51,
  ).normalize();
  const fill = new Vector3();
  const key = new Vector3();
  setRgb(fill, sky);
  setRgb(key, sun);
  const stones = new Vector3(1, 0.7, 0.46)
    .lerp(key, low ? 0.32 : 0.19)
    .lerp(fill, snow ? 0.45 : 0.13);
  return { direction, fill, key, stones };
});
function setRgb(target: Vector3, value: number) {
  return target
    .set(value >> 16, (value >> 8) & 255, value & 255)
    .multiplyScalar(1 / 255);
}
const fire = 0xff5515,
  katana = 0xffcf85,
  blood = 0xf21a39,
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

// The painted light enters from the left in the pass, snow and dusk valleys.
export function sunSide(area: number) {
  return area === 0 || area === 2 || area === 4 ? -1 : 1;
}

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
  let heroX: number | undefined,
    area = 0,
    time = 0,
    eclipse = 0,
    accent = 0;
  const previous = new WeakMap<ShaderMaterial, number>();
  const color = new Vector3();
  function gather(f: OverlayFrame | undefined, tip: Point | undefined) {
    lamps.length = 0;
    area = f ? (f.s.stage - 1) % lanterns.length : 0;
    time = f?.t ?? 0;
    eclipse = 0;
    heroX = f?.s.fury ? f.hero.x : undefined;
    if (!f) {
      if (tip) add(tip.x, tip.y, fire, 0.63, 1.13);
      return;
    }
    const { s, t, hero, ratio } = f;
    const left = s.fury || s.frost || s.storm;
    const duration = s.fury ? 150 : s.frost ? 90 : 120;
    eclipse =
      ease((duration - left + f.fraction) / 6) * clamp((left - f.fraction) / 8);
    accent = s.fury ? blood : s.frost ? ice : star;
    if (s.fury) {
      add(hero.x - 0.36, hero.y - 1.24, blood, 0.56 * eclipse, 1.39);
    } else if (s.frost || s.storm) {
      add(hero.x, hero.y - 0.02, accent, 0.92 * eclipse, 1.27);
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
      if (!color) continue;
      const power = ease(age * 16) * clamp(1.5 - age * 4);
      if (a.kind === fx.tide) {
        add(max(0, waveFront(age, f.edge)) - 0.24, -0.48, ice, power, 1.64);
      } else {
        const source = a.kind === fx.bloom ? f.sockets?.palm : f.sockets?.tip;
        add(
          source?.x ?? hero.x + 0.17,
          source?.y ?? hero.y - (a.kind === fx.bolt ? 1.12 : 0.57),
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
    if (tip) add(tip.x, tip.y, s.fury ? blood : katana, 0.74, 0.89);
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
      if (m.slam) add(m.slam.x, m.slam.y, fire, power * 0.87, 1.04);
      const hue = m.kind === fx.hit && !m.damage ? jade : impactHue(m);
      add(
        incoming ? 0 : m.x * ratio,
        incoming ? -0.54 : m.y,
        m.cause === fx.fury && age < 0.067 ? katana : hue,
        power * (incoming || ending ? 1 : 1.24),
        ending ? 2.18 : 1.14,
      );
    }
  }

  // Compress all contributors into two overlapping hemispheres. A light
  // crossing an actor transfers continuously between the two shader slots.
  const lobes = [-1, 1].map((side) => ({
    side,
    center: new Vector3(),
    tint: new Vector3(),
  }));
  function apply(shader: ShaderMaterial, x: number, y: number) {
    const u = shader.uniforms;
    const dt = time - (previous.get(shader) ?? -1);
    previous.set(shader, time);
    const blend = dt >= 0 && dt < 0.2 ? 1 - Math.exp(-dt * 36) : 1;
    const { direction, fill, key, stones } = sunlight[area];
    u.keyDir.value.copy(direction);
    u.sky.value.copy(fill);
    u.paving.value.copy(stones);
    u.sun.value.copy(key);
    if (eclipse > 0) {
      const hue = setRgb(color, accent);
      const strength = eclipse * (reduced ? 0.56 : 1);
      u.sky.value.lerp(hue, strength * 0.22);
      u.paving.value.lerp(hue, strength * 0.29);
      if (heroX === undefined) u.sun.value.lerp(hue, strength * 0.46);
    }
    u.bloodRim.value = x === heroX ? eclipse * (reduced ? 0.56 : 1) : 0;
    for (const { side, center, tint } of lobes) {
      center.set(0, 0, 0);
      tint.set(0, 0, 0);
      let total = 0;
      for (const l of lamps) {
        const dx = l.x - x,
          dy = l.y - y;
        const inv = 1 / (l.radius * l.radius);
        const near = clamp(1 - (dx * dx + dy * dy) * inv * 0.62);
        const weight = l.power * near * near * clamp(0.5 + side * dx * 1.4);
        if (!weight) continue;
        center.x += weight * l.x;
        center.y -= weight * l.y;
        center.z += weight * inv;
        tint.addScaledVector(setRgb(color, l.rgb), weight);
        total += weight;
      }
      const pos = u[side < 0 ? "lampA" : "lampB"].value;
      const power = u[side < 0 ? "lightA" : "lightB"].value;
      if (total > 0) {
        center.multiplyScalar(1 / total);
        pos.lerp(center, power.lengthSq() < 0.001 ? 1 : blend);
        tint.multiplyScalar((reduced ? 0.68 : 1.15) / (1 + 0.36 * total));
      }
      power.lerp(tint, blend);
    }
  }
  // A reflected pool is confined to the paving and breaks up along its
  // horizontal seams. Paint each swatch once, then reuse it for each light.
  function reflect() {
    if (!lamps.length) return;
    c.save();
    c.globalCompositeOperation = "screen";
    for (const { x, y, power, rgb, radius } of lamps) {
      const k = power * clamp(1 - abs(y) / (radius * 1.26));
      if (k < 0.02) continue;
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
      const w = radius * 0.56,
        h = min(0.28, radius * 0.19);
      c.globalAlpha = min(0.49, k * (reduced ? 0.28 : 0.51));
      c.drawImage(image, x - w, -h * 0.92, w * 2, h * 2);
    }
    c.restore();
  }
  return {
    gather,
    apply,
    reflect,
    reset: (shader: ShaderMaterial) => previous.delete(shader),
  };
}
