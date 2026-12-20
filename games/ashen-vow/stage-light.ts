import { Vector3, type ShaderMaterial } from "three";
import {
  anchorImpact,
  aqua,
  battlefield,
  bladeStrike,
  blinkPrint,
  bloodShock,
  castPrints,
  clamp,
  contactType,
  debrisDelay,
  ease,
  impactFrame,
  impactWeight,
  jade as jadeInk,
  mix,
  orange,
  project,
  rearImpact,
  releaseSmear,
  skillPlates,
  steamDuration,
  tideCrest,
  warningGain,
  warningPhase,
  warningRim,
  type ImpactBlade,
  type InkFrame,
  type Mark,
} from "./combat-fx.ts";
import { moonRadius, spellFlight, type OverlayFrame } from "./overlays.ts";
import { posedRig } from "./glb-rig.ts";
import {
  castShadow,
  combatAtmosphere,
  impactVignette,
  pitch,
  rise,
  signatureShade,
  snowStage,
  tideReflection,
} from "./stage.ts";
import type { Rig } from "./model-kit.ts";
import type { BladeSample } from "./model-stage.ts";
import { groundLane } from "./foes.ts";
import { soleHeight, type HeroFrame } from "./rig-motion.ts";
import {
  dashPose,
  duelDashOffset,
  waveFront,
  type Cast,
} from "./hero-motion.ts";
import { fps, fx, move } from "./sim.ts";

const { max, min, sin, cos, abs, PI } = Math;

// Sky, directional key and diffuse paving reflection, in panorama order.
export const lanterns = [
  [0xc6d3f2, 0xffb674, 0xffa93e],
  [0xb5caff, 0xff985e, 0xbf8b81],
  [0xc2dbff, 0x9becff, 0x54baff],
  [0xdeefea, 0xffc373, 0xeeb568],
  [0xe7c2ee, 0xff779b, 0xd47a86],
  [0xa9c6ff, 0x49ffdd, 0x54dcee],
  [0x95ceef, 0x56fff4, 0x66cfff],
  [0xd2c6ff, 0xff958f, 0xb68bc2],
  [0xf1ada6, 0xff6c19, 0xff7428],
] as const;
// Low light at the ford and at sunset rakes across the armor. The snowy
// stages have a steeper key and more diffuse light off the paving.
const sunlight = lanterns.map(([sky, sun, stone], area) => {
  const snow = snowStage(area);
  const low = area === 1 || area === 4 || area >= 7;
  const direction = new Vector3(
    sunSide(area) * (low ? 0.88 : 0.76),
    snow ? 0.79 : low ? 0.44 : 0.66,
    0.34,
  ).normalize();
  const fill = new Vector3();
  const key = new Vector3();
  setRgb(fill, sky).lerp(new Vector3(0.39, 0.5, 1), snow ? 0.36 : 0.53);
  setRgb(key, sun).lerp(new Vector3(1, 0.72, 0.41), snow ? 0.61 : 0.68);
  // Match diffuse exposure across panoramas while keeping the hue of
  // each sky and key for reflected highlights.
  const luma = new Vector3(0.213, 0.715, 0.072);
  key.multiplyScalar(0.9 / key.dot(luma));
  fill.multiplyScalar(0.76 / fill.dot(luma));
  // Filter the key through the local stone and sky. Low sun lengthens
  // the hard cast within the existing soft penumbra.
  const stones = setRgb(new Vector3(), stone)
    .lerp(fill, snow ? 0.39 : 0.23)
    .lerp(key, 0.08);
  // Bound the reflected exposure independently of the key. A snowfield
  // returns more diffuse light than the stone beneath the shrine.
  stones.multiplyScalar((snow ? 0.75 : low ? 0.52 : 0.61) / stones.dot(luma));
  const cast = -sunSide(area) * (low ? 0.94 : snow ? 0.73 : 0.83);
  return {
    direction,
    fill,
    key,
    stones,
    cast,
    skyColor: "#" + sky.toString(16).padStart(6, "0"),
    lanternColor: "#" + sun.toString(16).padStart(6, "0"),
  };
});
function setRgb(target: Vector3, value: number) {
  return target
    .set(value >> 16, (value >> 8) & 255, value & 255)
    .multiplyScalar(1 / 255);
}
// Camera-space portrait keys face into the duel. Keep these returns in
// linear light, independent of the panorama and spell exposure.
const portraitLight = {
  hero: {
    key: new Vector3(0.55, 0.69, 0.56).normalize(),
    fill: new Vector3(0.036, 0.059, 0.127),
  },
  lord: {
    key: new Vector3(-0.62, 0.64, 0.51).normalize(),
    fill: new Vector3(0.047, 0.068, 0.132),
  },
  oni: {
    key: new Vector3(-0.46, 0.58, 0.67).normalize(),
    fill: new Vector3(0.083, 0.068, 0.104),
  },
};
const fire = 0xff5515,
  katana = 0xffcf85,
  blood = 0xf21a39,
  ice = 0x25d5ff,
  lightning = 0xab55ff,
  jade = 0x30ff9c,
  star = 0xffbd39,
  gold = 0xffbe40;
const swatch: Record<number, number> = {
  [fx.cut]: katana,
  [fx.finish]: katana,
  [fx.riposte]: gold,
  [fx.dash]: 0xff1234,
  [fx.tide]: 0x22f6ff,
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
  0x71bdff,
  0xff3675,
  fire,
];

function impactElement(m: Mark) {
  if (m.cause === fx.fury && m.damage) return fx.fury;
  if (m.kind === fx.reflect || (m.kind === fx.hit && !m.damage))
    return fx.bloom;
  if (
    (m.kind >= fx.dash && m.kind <= fx.bloom) ||
    m.kind === fx.shatter ||
    m.kind === fx.star
  )
    return m.kind;
}

export function impactHue(m: Mark, element = impactElement(m)) {
  if (element === fx.bolt && m.held?.soaked) return 0x31eeff;
  if (element) return swatch[element];
  if (m.target === -6) return guardian[m.keeper ?? 0];
  switch (contactType(m)) {
    case "steel":
    case "armor":
      return gold;
    case "magic":
      return ice;
    case "ink":
      return blood;
    case "guard":
      return jade;
    default:
      return swatch[m.cause ?? m.kind] ?? gold;
  }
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
  element?: number;
};

// The same reflected hue reaches the paving and the underside of armor.
// Separate Bolt's hot core from its opposing fringe on wet and dry hits.
function reflectedHue(lamp: Lamp) {
  if (lamp.element !== fx.bolt) return lamp.rgb;
  return lamp.rgb === lightning ? 0x32dcff : lightning;
}

// Favor nearby spell colors over steel and ambient light in the two
// shader slots. Keep the screen-blended reflection at its own exposure.
function spellGain(element: number | undefined) {
  switch (element) {
    case fx.bolt:
    case fx.dash:
    case fx.fury:
      return 1.68;
    case fx.tide:
    case fx.bloom:
    case fx.ember:
      return 1.48;
    default:
      return 1;
  }
}

function roadPower(lamp: Lamp) {
  const height = abs(lamp.y) / lamp.radius;
  return (
    lamp.power *
    (lamp.element ? 1 / (1 + 1.65 * height * height) : clamp(1 - height / 1.26))
  );
}
type Point = { x: number; y: number };

type LitFrame = OverlayFrame & { ink?: InkFrame };

function focalPoint({ mark }: InkFrame, ratio: number) {
  return mark.contact ?? { x: mark.x * ratio, y: mark.y };
}

// Dry brush bundles share a vanishing point. Vary pressure, the split
// between bristles and the length of the unpainted tip, never the clock.
export function inkBackdrop(
  c: CanvasRenderingContext2D,
  frame: InkFrame,
  ratio: number,
) {
  const { mark, tier, style, paper, accent } = frame;
  const { x, y } = focalPoint(frame, ratio);
  const winter = style === "winter";
  const moon = style === "moon";
  const black = winter ? "#101342" : "#060509";
  const white = winter ? "#efffff" : "#fffef3";
  const line = paper ? black : white;
  const { width, height } = c.canvas;
  const span = Math.hypot(width, height) / c.getTransform().a;
  c.save();
  c.resetTransform();
  if (tier === 1) {
    c.globalCompositeOperation = "color";
    c.fillStyle = "#777";
    c.fillRect(0, 0, width, height);
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#101227ac";
  } else {
    c.fillStyle = paper ? (winter ? white : "#fff0bd") : black;
  }
  c.fillRect(0, 0, width, height);
  c.restore();
  c.save();
  c.translate(x, y);
  if (moon || style === "sun") {
    c.save();
    c.rotate(-0.58);
    c.fillStyle = accent;
    c.beginPath();
    c.arc(0, 0, 1.2, 0, PI * 2);
    c.fill();
    c.fillStyle = black;
    c.beginPath();
    c.arc(moon ? 0.23 : 0, 0, moon ? 1.17 : 1.08, 0, PI * 2);
    c.fill();
    c.restore();
  }
  const seed = mark.id + Math.round(mark.tick * fps);
  const count = tier === 1 ? 46 : 53;
  for (let i = 0; i < count; i++) {
    const n = seed + i * 13.71;
    const heavy = i % 4 === 0;
    const tip = (heavy ? 0.38 : 0.81) + 0.71 * (1 + cos(n * 3.2));
    const end = i % 3 ? span : tip + 1.4 + sin(n);
    const pressure = (heavy ? 0.057 : 0.016) * (1.12 + 0.63 * sin(n * 5));
    c.save();
    c.rotate((2 * PI * (i + 0.46 * sin(n))) / count);
    const colored = i % 5 === 1 || (style === "sun" && heavy);
    c.fillStyle = tier === 1 && i % 3 ? black : colored ? accent : line;
    c.beginPath();
    for (let j = 0; j < (heavy ? 7 : 3); j++) {
      const start = tip + j * (0.28 + 0.22 * sin(n + j));
      if (end <= start) continue;
      const edge = pressure * (j ? 0.86 + j * 0.21 : 0);
      const w = pressure * (j ? 0.11 + 0.07 * cos(j * n) : 1);
      const shoulder = mix(start, end, 0.59 + 0.21 * cos(n + j));
      c.moveTo(start, start * edge);
      c.lineTo(shoulder, shoulder * (edge - w * 0.15));
      c.lineTo(end, end * (edge + w * 0.38));
      c.lineTo(shoulder, shoulder * (edge + w));
      c.closePath();
    }
    c.fill();
    if ((moon && i % 3) || (tier === 1 && heavy)) {
      if (moon && i % 2) c.fillStyle = accent;
      const center = 1.64 + 1.17 * sin(n);
      for (let j = 0; j < 9; j++) {
        const r = 0.006 + 0.04 * cos(n + j) ** 8;
        c.beginPath();
        c.ellipse(
          center + 0.4 * sin(7 * n + j),
          0.12 * cos(j * n),
          r * (j ? 1.4 : 4),
          r,
          0,
          0,
          2 * PI,
        );
        c.fill();
      }
    }
    if ((tier === 2 || winter) && heavy) {
      // Chipped edges and forked cracks, with a second ice facet.
      c.scale(1 + 0.39 * cos(n), sin(n) * 1.19);
      c.beginPath();
      c.moveTo(0.1, 0);
      c.lineTo(0.96, -0.21);
      c.lineTo(0.88, -0.08);
      c.lineTo(1.47, -0.34);
      c.lineTo(2.76, -0.19);
      c.lineTo(1.54, -0.26);
      c.lineTo(1.84, 0.06);
      c.lineTo(1.44, -0.25);
      c.lineTo(0.7, winter ? 0.18 : 0.03);
      c.lineTo(0.83, -0.14);
      c.fill();
      if (winter) {
        c.fillStyle = accent;
        c.beginPath();
        c.moveTo(0.7, 0.18);
        c.lineTo(1.44, -0.25);
        c.lineTo(2.38, 0.02);
        c.lineTo(1.1, -0.02);
        c.fill();
      }
    }
    c.restore();
  }
  c.restore();
  // The caller restores this after the transparent actor layer. Crush
  // midtones on the models alone, keeping the canvas HUD in full color.
  c.filter = paper
    ? "grayscale(1) brightness(0.65) contrast(3)"
    : "grayscale(1) brightness(1.18) contrast(2.2) invert(1)";
}

export function inkContact(
  c: CanvasRenderingContext2D,
  frame: InkFrame,
  ratio: number,
) {
  const { mark, tier, accent, style, paper } = frame;
  const { x, y } = focalPoint(frame, ratio);
  const axis = mark.contact?.angle ?? (mark.kind === fx.finish ? 0.48 : -0.52);
  const cross = mark.contact?.crossing ?? axis + 1.39;
  c.save();
  c.translate(x, y);
  for (const angle of [axis, cross]) {
    c.save();
    c.rotate(angle);
    const sweep = style === "moon" || style === "boss";
    const length =
      (sweep ? 3.6 : tier === 1 ? 1.05 : 1.86) * (angle === axis ? 1 : 0.68);
    const bend = sweep ? (angle === axis ? 0.96 : -0.68) : 0;
    for (const side of [-1, 1]) {
      c.save();
      c.scale(length * side, 1);
      for (const core of [false, true]) {
        const w = core ? 0.022 : sweep ? 0.068 : 0.052;
        c.fillStyle = core ? "#fff" : accent;
        c.beginPath();
        c.moveTo(0, -w);
        c.quadraticCurveTo(0.6, -w * 0.66, 1, bend);
        c.quadraticCurveTo(0.58, w * 0.33, 0, w);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  c.rotate(axis + 0.7);
  c.fillStyle = paper ? "#111131" : "#fff";
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? 0.058 : 0.22;
    c.lineTo(radius * cos((i * PI) / 4), radius * sin((i * PI) / 4));
  }
  c.fill();
  c.restore();
}

// The landing burst and the ink track share the Lord's extended pass.
function dashPass(f: OverlayFrame, a: Cast) {
  const duel =
    f.s.bossId === 2 &&
    (f.actors.some(({ e }) => e.kind === 6) ||
      f.marks.some((m) => m.target === -6 && m.start >= a.start));
  return duel ? duelDashOffset(0.246, a.end, f.ratio) : 0;
}

// The painted light enters from the left in the pass, snow and dusk valleys.
export function sunSide(area: number) {
  return area === 0 || area === 2 || area === 4 ? -1 : 1;
}

export function stageLight(c: CanvasRenderingContext2D, reduced: boolean) {
  const glints = new Map<number, HTMLCanvasElement>();
  const lamps: Lamp[] = [];
  const impact = rearImpact(c);
  const pushPoints = new WeakMap<Cast, Point>();
  const terrace = battlefield(
    c,
    reduced,
    dashPass,
    (kind, x, power, radius) => {
      add(x, 0, swatch[kind], power, radius, kind);
    },
  );
  const breaker = tideCrest(c, reduced);
  const castInk = castPrints(c, reduced);
  const blink = blinkPrint(c);
  const plates = skillPlates(c, reduced);
  const reflectTide = tideReflection(c);
  let tide: Lamp | undefined;
  const katanaStroke = releaseSmear(c);
  const keeperStroke = releaseSmear(c);
  const atmosphere = combatAtmosphere(c);
  // A short value dip behind the clash leaves the models and HUD untouched.
  const shadeBrush = document.createElement("canvas");
  shadeBrush.width = shadeBrush.height = 96;
  const ground = shadeBrush.getContext("2d")!;
  const vignette = ground.createRadialGradient(48, 48, 0, 48, 48, 48);
  vignette.addColorStop(0, "#160f2b");
  vignette.addColorStop(0.45, "#160f2ba8");
  vignette.addColorStop(1, "#160f2b00");
  ground.fillStyle = vignette;
  ground.fillRect(0, 0, 96, 96);
  const contacts: ShaderMaterial[] = [];
  let heroRig: Rig | undefined;
  // The moon is already baked into the back layer at this point. Refract
  // nearby scenery through its dark center, feathering to zero before the
  // painted rim. Keep this small and entirely on canvas (no pixel reads).
  const lens = document.createElement("canvas");
  lens.width = lens.height = 24;
  const glass = lens.getContext("2d")!;
  const mask = glass.createRadialGradient(12, 12, 0, 12, 12, 12);
  mask.addColorStop(0, "#fff9");
  mask.addColorStop(0.67, "#fff7");
  mask.addColorStop(1, "#fff0");
  function bloodMoon(f: OverlayFrame) {
    const age = (150 - f.s.fury + f.fraction) / fps;
    const pulse = reduced || age >= 0.37 ? 0 : sin((PI * age) / 0.37);
    const radius = moonRadius(age, reduced ? 0 : f.t) * (0.86 + 0.12 * pulse);
    if (radius <= 0.01) return;
    const x = f.hero.x - 0.36,
      y = f.hero.y - 1.24;
    const view = c.getTransform();
    const r = radius * view.a;
    glass.clearRect(0, 0, lens.width, lens.height);
    glass.drawImage(
      c.canvas,
      view.e + x * view.a + 1.48 * r,
      view.f + y * view.d - r,
      2 * r,
      2 * r,
      0,
      0,
      lens.width,
      lens.height,
    );
    glass.globalCompositeOperation = "destination-in";
    glass.fillStyle = mask;
    glass.fillRect(0, 0, lens.width, lens.height);
    glass.globalCompositeOperation = "source-over";
    c.save();
    c.globalAlpha *= clamp((f.s.fury - f.fraction) / 6);
    c.drawImage(lens, x - radius, y - radius, 2 * radius, 2 * radius);
    const halo = c.createRadialGradient(x, y, 0, x, y, radius * 2.35);
    halo.addColorStop(0, "#3a002694");
    halo.addColorStop(0.37, "#90002250");
    halo.addColorStop(0.48, "#fa002f88");
    halo.addColorStop(1, "#c0002200");
    c.fillStyle = halo;
    c.fillRect(
      x - radius * 2.35,
      y - radius * 2.35,
      radius * 4.7,
      radius * 4.7,
    );
    if (pulse > 0)
      bloodShock(
        c,
        x,
        y,
        radius * (1.04 + 0.86 * ease(age / 0.37)),
        pulse * 0.83,
      );
    c.restore();
  }
  let frame: LitFrame | undefined;
  let counter: Mark | undefined;
  let seal: Mark | undefined;
  let sealHit: Mark | undefined;
  const contactLamps = new Map<Mark, Lamp | undefined>();
  let sweepGain = 1;
  let counterStrength = 0;
  let detail = 1;
  let warning: OverlayFrame["actors"][number]["e"] | undefined;
  function trailOpacity(m: Mark) {
    return counter &&
      m.id === counter.id &&
      m.tick <= counter.tick &&
      impactWeight(m).sweep
      ? sweepGain
      : 1;
  }
  function add(
    x: number,
    y: number,
    rgb: number,
    power: number,
    radius: number,
    element?: number,
  ) {
    if (power <= 0.025) return;
    const lamp = { x, y, rgb, power, radius, element };
    lamps.push(lamp);
    return lamp;
  }
  let heroX: number | undefined,
    area = 0,
    time = 0,
    eclipse = 0,
    accent = 0;
  const previous = new WeakMap<ShaderMaterial, number>();
  const color = new Vector3();
  let screenPixel = 0;
  function gather(f: LitFrame | undefined, tip: Point | undefined) {
    frame = f;
    const view = c.getTransform();
    screenPixel = 1 / Math.max(1, Math.hypot(view.a, view.b));
    contactLamps.clear();
    seal = f?.marks.findLast(
      (m) => m.kind === fx.break && f.t >= m.start && f.t - m.start <= 0.21,
    );
    const broken = seal;
    sealHit =
      broken &&
      f?.marks.findLast(
        (m) =>
          m.id === broken.id &&
          m.tick === broken.tick &&
          m.start === broken.start &&
          m.damage !== 0 &&
          m.kind !== fx.hit,
      );
    if (sealHit) sealHit.breaksSeal = true;
    // A dodge and its automatic return share a tick. Fade the spent
    // odachi at launch, before the travelling cut reaches the chest.
    counter = f?.marks.findLast(
      (m) =>
        m.kind === fx.riposte &&
        Math.abs(m.target) === 6 &&
        f.t >= (m.flight ?? m.start) &&
        f.t - m.start < 0.42,
    );
    sweepGain =
      counter && f
        ? 0.32 * (1 - ease((f.t - (counter.flight ?? counter.start)) / 0.055))
        : 1;
    counterStrength =
      counter && f ? 1 - ease((f.t - counter.start - 0.055) / 0.17) : 0;
    lamps.length = 0;
    tide = undefined;
    contacts.length = 0;
    heroRig = undefined;
    area = f ? (f.s.stage - 1) % lanterns.length : 0;
    time = f?.t ?? 0;
    eclipse = 0;
    heroX = f?.s.fury ? f.hero.x : undefined;
    if (!f) {
      terrace(undefined, 0);
      if (tip) add(tip.x, tip.y, fire, 0.63, 1.13);
      return;
    }
    atmosphere(f, area);
    const { s, t, hero, ratio } = f;
    // Give the approaching tell priority over secondary particles and
    // reflected light. Keep full contrast on the actual point of contact.
    detail = 1;
    warning = undefined;
    for (const { e } of f.actors) {
      if (!e.tell || (e.leader && e.slot)) continue;
      // Match the scene's primary warning, keeper first then earliest hit.
      if (
        !warning ||
        (e.kind === 6 && warning.kind !== 6) ||
        ((e.kind === 6) === (warning.kind === 6) &&
          (e.tell < warning.tell ||
            (e.tell === warning.tell && e.x < warning.x)))
      )
        warning = e;
      const { progress, closing } = warningPhase(e, f.fraction);
      detail = min(detail, 1 - 0.19 * progress - 0.45 * ease(closing));
    }
    // Formation members share the captain's clock. Accent only the
    // link adjoining the captain, behind the models and their weapons.
    for (const { e, p } of f.actors) {
      if (!e.leader || e.slot || !e.tell || e.stun) continue;
      const next = f.actors.find(
        (a) => a.e.leader === e.leader && a.e.slot === 1,
      );
      if (!next || next.e.stun) continue;
      const a = next.p;
      const y = p.y - p.size * 0.69;
      const end = a.y - a.size * 0.69;
      c.save();
      c.globalAlpha *= warningGain(e, f.fraction, warning === e);
      c.beginPath();
      c.moveTo(p.x, y);
      c.quadraticCurveTo((p.x + a.x) / 2, min(y, end) - 0.41, a.x, end);
      c.lineWidth = 0.036;
      c.strokeStyle =
        e.move === move.howl ? orange : e.move === move.wall ? aqua : jadeInk;
      c.stroke();
      c.lineWidth = 0.011;
      c.strokeStyle = "#ffffdb";
      c.stroke();
      c.restore();
    }
    const left = s.fury || s.frost || s.storm;
    const duration = s.fury ? 150 : s.frost ? 90 : 120;
    eclipse =
      ease((duration - left + f.fraction) / 6) * clamp((left - f.fraction) / 8);
    accent = s.fury ? blood : s.frost ? ice : star;
    signatureShade(
      c,
      s.fury ? "#460019" : s.frost ? "#061937" : "#31102a",
      eclipse * (s.fury ? 0.29 : 0.12) * (reduced ? 0.45 : 1),
    );
    terrace(
      f,
      f.scroll,
      detail,
      sunlight[area].skyColor,
      sunlight[area].lanternColor,
    );
    if (s.fury) {
      bloodMoon(f);
      add(
        hero.x - 0.36,
        hero.y - 1.24,
        blood,
        0.49 * eclipse * detail,
        1.26,
        fx.fury,
      );
    } else if (s.frost || s.storm) {
      add(
        hero.x,
        hero.y - 0.02,
        accent,
        0.92 * eclipse,
        1.27,
        s.frost ? fx.frost : fx.storm,
      );
    }
    if (s.shield)
      add(
        hero.x + 0.35,
        hero.y - 0.28,
        jade,
        0.62 * clamp(s.shield / 6),
        1.25,
        fx.bloom,
      );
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
      if (a.kind === fx.dash && !reduced && age > 0.056 && age < 0.32) {
        // Sample by cast time so the echoes survive skipped display frames.
        for (let i = 3; i >= 1; i--) {
          const at = age - i * 0.043;
          if (at < 0.056 || at > 0.246) continue;
          const p = dashPose(a, at, false);
          const tail = dashPose(a, max(0.056, at - 0.038), false);
          blink(
            p,
            tail,
            detail * (0.86 - i * 0.19) * clamp((0.246 - at) * 29),
            i === 1,
          );
        }
      }
      if (a.kind === fx.tide) {
        // Match the cast tick, including seal blocks with zero damage.
        // Open the foam over the current target. Prioritize the keeper's
        // weapon and shoulders when the crest passes through a group.
        let hit: Mark | undefined;
        for (const m of f.marks) {
          if (m.tick !== a.start || m.kind !== fx.tide || !m.target) continue;
          if (abs(m.target) === 6) {
            hit = m;
            break;
          }
          if (!hit || abs(t - m.start) < abs(t - hit.start)) hit = m;
        }
        const target =
          hit && (f.actors.find(({ e }) => e.id === hit.id)?.p ?? hit.pose);
        const front = breaker(
          age,
          waveFront(age, f.edge),
          a.lift,
          waveFront(1, f.edge) - waveFront(0, f.edge),
          target,
        );
        if (front && front.power > (tide?.power ?? 0.025))
          tide = {
            ...front,
            rgb: swatch[fx.tide],
            radius: 1.25,
            element: fx.tide,
          };
        continue;
      }
      const source = a.kind === fx.bloom ? f.sockets?.palm : f.sockets?.tip;
      castInk(a.kind, age, hero, source);
      if (age < 0 || age > 0.42) continue;
      const color = swatch[a.kind];
      if (!color) continue;
      const cutoff =
        a.kind === fx.bolt
          ? 0.146
          : a.kind === fx.dash
            ? 0.275
            : a.kind === fx.fury
              ? 0.16
              : 0.375;
      const power = ease(age * 16) * clamp(1.5 * (1 - age / cutoff)) * detail;
      add(
        source?.x ?? hero.x + 0.17,
        source?.y ?? hero.y - (a.kind === fx.bolt ? 1.12 : 0.57),
        color,
        power,
        1.25,
        a.kind,
      );
    }
    // Keep a regular lamp for procedural rigs while the GLBs load.
    if (tide) lamps.push(tide);
    for (const { e, p } of f.actors) {
      if (e.kind === 2) add(p.x + 0.2, p.y - 0.47, fire, 0.35, 0.84);
      if (e.kind === 6) {
        const hue = guardian[s.bossId];
        const gain = counter?.id === e.id ? 1 - 0.6 * counterStrength : 1;
        add(
          p.x + 0.13,
          p.y - p.size * 0.86,
          hue,
          gain * (e.open ? 0.19 : s.bossId === 2 ? 0.26 : 0.41),
          1.27,
        );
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
      const oniFire = e.kind === 6 && s.bossId === 0 && hue === fire;
      add(
        x,
        y,
        hue,
        amount *
          (e.kind === 6 ? 0.92 : 0.54) *
          (e.shot >= 0 ? 1 : warningGain(e, f.fraction, e === warning)),
        1.34,
        oniFire ? fx.ember : undefined,
      );
    }
    if (tip) add(tip.x, tip.y, s.fury ? blood : katana, 0.74, 0.89);
    for (const m of f.marks) {
      const age = t - m.start;
      const ending = m.target === -6;
      if (age < 0 && m === counter && m.target === 6)
        contactLamps.set(m, undefined);
      if (
        age < 0 ||
        age > (ending ? 0.83 : 0.285) ||
        m.kind === fx.fox ||
        m.kind === fx.banish
      )
        continue;
      if (!m.target && m.kind !== fx.hit && m.kind !== fx.evade) continue;
      // Replace stacked gold, red bounce and damage lights with one
      // tight, fast pulse. Keep the longer boss defeat lighting.
      if (m.breaksSeal) continue;
      // Tide emits a separate parry at the same socket. The parry owns
      // the contact, while the wave continues through the target.
      if (m.kind === fx.tide) {
        m.parried ??= f.marks.some(
          (p) =>
            p.kind === fx.parry &&
            p.id === m.id &&
            p.tick === m.tick &&
            p.start === m.start,
        );
        if (m.parried && !ending) {
          contactLamps.set(m, undefined);
          continue;
        }
      }
      // Defeated actors have already left the live roster. Sample the
      // blade against their final standing pose before the fall carries on.
      if (m.pose && !m.contact && bladeStrike(m.kind)) {
        const hit = anchorImpact(
          m,
          m.x * ratio,
          m.y,
          m.pose.size * 0.13,
          f.sockets,
        );
        m.x = hit.x / ratio;
        m.y = hit.y;
      }
      const { weight, slam, sweep } = impactWeight(m);
      // A seal break owns the single contact lamp. Keep the element of
      // the hit that broke it, including a soaked target's cyan core.
      const strike = m === seal && sealHit ? sealHit : m;
      const element = impactElement(strike);
      if (
        (m.kind === fx.riposte || m.kind === fx.parry || m.kind === fx.break) &&
        !ending
      ) {
        const lamp = add(
          m.x * ratio,
          m.y,
          element ? impactHue(strike, element) : gold,
          1.12 * (1 - ease(age / 0.145)),
          element ? 0.77 : 0.49,
          element,
        );
        contactLamps.set(m, lamp);
        continue;
      }
      const incoming = m.kind === fx.hit || m.kind === fx.evade;
      const guard = m.kind === fx.hit && !m.damage;
      const gain = trailOpacity(m);
      const bolt = element === fx.bolt;
      const focused =
        bolt ||
        element === fx.fury ||
        element === fx.dash ||
        element === fx.tide;
      const decay = bolt ? 0.125 : focused ? 0.19 : 0.285;
      const power = ending
        ? 1.63 * clamp(1.52 - age * 1.87)
        : (1 - ease(age / decay)) *
          (m.damage < 0 || m.target < 0 ? 1.19 : 0.87);
      // Fold the heavy accent into the material's own light. Stacking
      // white, gold and red here washed the plate out beneath the spark.
      const pulse =
        !incoming || (m.kind === fx.hit && m.damage)
          ? weight * (1 - ease(age / 0.15)) * (reduced ? 0.36 : 0.86)
          : 0;
      const oni = m.target === 6 && m.keeper === 0;
      if (m.slam)
        add(
          m.slam.x,
          m.slam.y,
          fire,
          power * 0.66,
          0.74,
          oni ? fx.ember : undefined,
        );
      // The shield uses a fixed arc. Keep spent light at the last
      // resolved wound once debris has separated from the fighter.
      const x = incoming ? hero.x + (sweep || slam ? 0.13 : 0) : m.x * ratio;
      const y = incoming ? hero.y - 0.54 : m.y;
      const flame =
        oni && incoming && !guard && (slam || m.attack === move.wave);
      const lamp = add(
        guard ? 0.62 : (m.contact?.x ?? x),
        guard ? -0.5 : (m.contact?.y ?? y),
        flame ? fire : impactHue(strike, element),
        gain *
          (power +
            pulse +
            (bolt && !reduced && !ending ? 0.54 * (1 - ease(age / 0.065)) : 0)),
        ending ? 2.18 : bolt ? 0.56 : focused ? 0.72 : element ? 0.94 : 0.65,
        flame ? fx.ember : element,
      );
      if (m.kind !== fx.evade && m.target > 0) contactLamps.set(m, lamp);
    }
  }

  function projectedWeapon(rig: Rig): ImpactBlade {
    return {
      hand: project(rig.weapon.getWorldPosition(hilt)),
      tip: project(rig.tip.getWorldPosition(point)),
    };
  }

  // The scene queues opponents before the hero. Read their posed weapons
  // when the hero receives a melee hit, never for a travelling spell.
  function focusContacts(f: OverlayFrame, rig: Rig) {
    const { root } = rig;
    const hero = !root.userData.enemy && root.userData.keeper === undefined;
    const actor =
      !hero &&
      f.actors.find(
        ({ p, e }) =>
          p.x === root.position.x && e.kind === (root.userData.enemy ?? 6),
      );
    if (!hero && !actor) return;
    for (const [m, lamp] of contactLamps) {
      const incoming = m.kind === fx.hit;
      const guard = incoming && !m.damage;
      if (incoming !== hero || (!incoming && (!actor || actor.e.id !== m.id)))
        continue;
      const age = f.t - m.start;
      if (age > (m.target === 6 && !incoming ? 0.21 : 0.071)) continue;
      rig.torso.getWorldPosition(point);
      if (rig.neck) point.lerp(rig.neck.getWorldPosition(hilt), 0.5);
      // A missed steel intersection on a block belongs on the shield arc.
      const chest = guard ? { x: 0.62, y: -0.5 } : project(point);
      let blade: ImpactBlade | undefined = incoming ? undefined : f.sockets;
      let opposing: ImpactBlade | undefined;
      if (
        incoming &&
        (guard ? age < debrisDelay : !m.contact) &&
        (m.attack === move.slash ||
          impactWeight(m).sweep ||
          (guard && m.attack === move.slam))
      ) {
        const source = f.actors.find(({ e }) => e.id === m.id);
        const attacker =
          source &&
          contacts.find((shader) => {
            const root = posedRig(shader)?.root;
            return (
              root?.position.x === source.p.x &&
              (root.userData.enemy ?? 6) === source.e.kind
            );
          });
        const foe = attacker && posedRig(attacker);
        if (foe) {
          if (guard) {
            opposing = projectedWeapon(foe);
            blade = projectedWeapon(rig);
          } else blade = projectedWeapon(foe);
        }
      }
      // A travelling riposte can be aimed before it arrives. Only sample
      // the opposing steel during hit-stop, never during the approach.
      const strike = m === seal && sealHit ? sealHit : m;
      if (
        !incoming &&
        blade &&
        age >= 0 &&
        age < debrisDelay &&
        (root.userData.keeper === 2 || root.userData.enemy === 1) &&
        (bladeStrike(strike.kind) || strike.kind === fx.parry)
      ) {
        opposing = projectedWeapon(rig);
      }
      const hit =
        age < 0
          ? chest
          : anchorImpact(
              strike,
              chest.x,
              chest.y,
              root.scale.y * 0.13,
              blade,
              opposing,
            );
      if (lamp) {
        lamp.x = hit.x;
        lamp.y = hit.y;
      }
      if (!incoming) {
        m.x = hit.x / f.ratio;
        m.y = hit.y;
        if (m === seal && sealHit) {
          m.contact = sealHit.contact;
          sealHit.x = m.x;
          sealHit.y = m.y;
        }
      }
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
    const blend = frame && dt >= 0 && dt < 0.2 ? 1 - Math.exp(-dt * 36) : 1;
    if (reduced && u.uTime) u.uTime.value = 0;
    const rig = posedRig(shader);
    const actor = rig?.root.userData;
    const portrait =
      actor?.keeper === 2
        ? portraitLight.lord
        : actor?.keeper === 0
          ? portraitLight.oni
          : actor && !actor.enemy && actor.keeper === undefined
            ? portraitLight.hero
            : undefined;
    if (rig) {
      if (frame && contactLamps.size) focusContacts(frame, rig);
      u.screenPixel.value = screenPixel;
      // Canvas Y points down. The orthographic shader uses view-space Y.
      if (tide)
        u.tide.value.set(tide.x, -tide.y, tide.power * (reduced ? 0.81 : 1.12));
      else u.tide.value.set(0, 0, 0);
      // Use projected standing height so a crouch cannot pop the ink.
      // Respect both the final camera push and the WebGL resolution cap.
      const height = rig.root.scale.y * rig.height * rise;
      const pixels = height / max(screenPixel, u.pixel.value);
      const t = clamp((pixels - 190) / 190);
      u.detailGain.value = t * t * (3 - 2 * t);
      // The final canvas lens can enlarge a capped WebGL layer. Budget
      // ink by displayed height even when no more mesh detail resolves.
      const close = clamp((height / screenPixel - 165) / 280);
      u.inkScale.value = 1 - 0.33 * close * close * (3 - 2 * close);
      if (portrait) u.bounceTint.value.copy(portrait.fill);
      else u.bounceTint.value.set(0, 0, 0);
    }
    if (rig && rig.root.userData.enemy !== 3) {
      contacts.push(shader);
      if (!rig.root.userData.enemy && rig.root.userData.keeper === undefined)
        heroRig = rig;
      if (rig.root.userData.keeper === 2) {
        u.counter.value = counterStrength;
        // Preserve the dark armor under the contact star when another
        // attack (e.g. a bolt) also triggers the seal's damage flash.
        if (seal)
          u.flash.value *= 0.24 + 0.76 * ease((time - seal.start) / 0.15);
        odachiLight(
          rig,
          shader,
          (1 - u.dissolve.value) * (1 - 0.76 * counterStrength),
        );
      }
    }
    const { direction, fill, key, stones } = sunlight[area];
    u.keyDir.value.copy(portrait?.key ?? direction);
    u.sky.value.copy(fill);
    u.paving.value.copy(stones);
    u.sun.value.copy(key);
    if (eclipse > 0) {
      const hue = setRgb(color, accent);
      const strength = eclipse * (reduced ? 0.56 : 1);
      u.sky.value.lerp(hue, strength * 0.22);
      u.paving.value.lerp(hue, strength * 0.29);
      if (heroX === undefined) u.sun.value.lerp(hue, strength * 0.46);
      else
        u.sun.value
          .lerp(hue, strength * 0.23)
          .multiplyScalar(1 - 0.13 * strength);
    }
    const hero = actor && !actor.enemy && actor.keeper === undefined;
    u.bloodRim.value =
      heroX !== undefined && (rig ? hero : x === heroX)
        ? eclipse * (reduced ? 0.56 : 1)
        : 0;
    // One bounce per actor, independent of how many chain targets overlap.
    let bounce = 0;
    let pool: Lamp | undefined;
    for (const lamp of lamps) {
      if (!lamp.element) continue;
      const dx = (lamp.x - x) / lamp.radius;
      const height = max(0, -y - 0.67) / lamp.radius;
      const spill = roadPower(lamp) * clamp(1 - dx * dx - height * height) ** 2;
      if (spill > bounce) {
        bounce = spill;
        pool = lamp;
      }
    }
    if (pool) {
      const boost = !reduced && spellGain(pool.element) > 1;
      const strength = clamp(bounce) * (reduced ? 0.29 : boost ? 0.79 : 0.71);
      setRgb(color, reflectedHue(pool));
      if (rig && boost)
        u.bounceTint.value.addScaledVector(color, strength * 0.127);
      u.paving.value.lerp(color.multiplyScalar(boost ? 1.72 : 1.42), strength);
    }
    for (const { side, center, tint } of lobes) {
      center.set(0, 0, 0);
      tint.set(0, 0, 0);
      let total = 0;
      for (const l of lamps) {
        if (rig && l === tide) continue;
        const dx = l.x - x,
          dy = l.y - y;
        const inv = 1 / (l.radius * l.radius);
        const near = clamp(1 - (dx * dx + dy * dy) * inv * 0.62);
        const gain = reduced ? 1 : spellGain(l.element);
        const weight =
          gain * l.power * near * near * clamp(0.5 + side * dx * 1.4);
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
        // Snap the lit region to a fresh strike on its peak frame.
        // Only trail the center as illumination recedes.
        tint.multiplyScalar((reduced ? 0.68 : 1.15) / (1 + 0.36 * total));
        pos.lerp(
          center,
          tint.lengthSq() > power.lengthSq() || power.lengthSq() < 0.001
            ? 1
            : blend,
        );
      }
      // A flash should register on the contact frame even at high FPS.
      power.lerp(tint, tint.lengthSq() > power.lengthSq() ? 1 : blend);
    }
    // Let the local color define a heavy hit instead of whitening all
    // exposed planes while the wound and hot weapon overlap.
    if (portrait || (rig && tide)) {
      const exposure = max(u.lightA.value.length(), u.lightB.value.length());
      u.flash.value *= 1 - 0.58 * clamp((exposure - 0.65) / 0.92);
      if (tide)
        u.flash.value *= 1 - 0.52 * tide.power * clamp(1 - abs(tide.x - x));
    }
  }
  // WebGL resolves to LDR before compositing. Carry the heat outside the
  // emissive mesh with a tapered screen blend behind the skinned blade.
  const bloom = document.createElement("canvas");
  bloom.width = bloom.height = 96;
  const fireBrush = bloom.getContext("2d")!;
  const heat = fireBrush.createRadialGradient(48, 48, 0, 48, 48, 48);
  heat.addColorStop(0, "#ffbe4bfa");
  heat.addColorStop(0.34, "#ff601cb5");
  heat.addColorStop(0.69, "#ff201440");
  heat.addColorStop(1, "#ff1b0900");
  fireBrush.fillStyle = heat;
  fireBrush.fillRect(0, 0, 96, 96);
  const hilt = new Vector3();
  const fireRoot = new Vector3();
  // The odachi bows away from the guard-to-tip chord. Trace the foot
  // of its free tongues in the weapon's own frame, including blade roll.
  function flamePoint(rig: Rig, along: number) {
    const tip = rig.tip.position;
    fireRoot.set(tip.x * along, tip.y * along * along + 0.029 * tip.x, 0);
    fireRoot.applyMatrix4(rig.weapon.matrixWorld);
    fireRoot.y = fireRoot.z * pitch - fireRoot.y * rise;
    return fireRoot;
  }
  function odachiLight(rig: Rig, shader: ShaderMaterial, fade: number) {
    rig.weapon.getWorldPosition(hilt);
    rig.tip.getWorldPosition(point);
    const u = shader.uniforms;
    const clock = u.clock.value;
    const flicker = reduced
      ? 1
      : 1 + 0.14 * sin(clock * 17) + 0.075 * sin(clock * 29);
    // Use the delayed Tide contact, including a seal block. The soaked
    // status starts at cast time and lasts much longer than the splash.
    const splash = frame?.marks.findLast(
      (m) =>
        m.kind === fx.tide &&
        m.keeper === 2 &&
        abs(m.target) === 6 &&
        time >= m.start &&
        time - m.start < steamDuration,
    );
    const dx = point.x - hilt.x;
    const dy = (point.z - hilt.z) * pitch - (point.y - hilt.y) * rise;
    const y = hilt.z * pitch - hilt.y * rise;
    let quench = 0;
    if (splash) {
      // Pin the first intersection to the burning span. Follow the
      // recoil with that point as the crest runs past the guard.
      if (!splash.steam) {
        const water = tide ?? { x: rig.root.position.x, y: splash.y };
        let nearest = Infinity,
          along = 0.5;
        for (let i = 6; i <= 37; i++) {
          const p = flamePoint(rig, i / 40);
          const d = (water.x - p.x) ** 2 + (water.y - p.y) ** 2;
          if (d < nearest) {
            nearest = d;
            along = i / 40;
          }
        }
        const { x, y } = flamePoint(rig, along);
        splash.steam = { along, x, y, origin: { x, y } };
      } else {
        const root = flamePoint(rig, splash.steam.along);
        splash.steam.x = root.x;
        splash.steam.y = root.y;
      }
      const steam = splash.steam;
      const recovery = clamp(
        ((time - splash.start) / steamDuration - 0.3) / 0.7,
      );
      quench = 1 - recovery * recovery * (3 - 2 * recovery);
      u.steam.value.set(steam.x, -steam.y, quench * (reduced ? 0.38 : 1));
    } else u.steam.value.set(0, 0, 0);
    // Keep the armor spill and canvas bloom on the same heat curve.
    u.odachiStart.value.copy(hilt);
    u.odachiSpan.value.subVectors(point, hilt);
    u.odachiHeat.value = fade * flicker * (1 - 0.78 * quench);
    const length = Math.hypot(dx, dy);
    const r = rig.root.scale.y * 0.16;
    if (length < 0.001) return;
    c.save();
    c.translate(hilt.x, y);
    c.rotate(Math.atan2(dy, dx));
    c.globalCompositeOperation = "screen";
    c.globalAlpha *= 0.68 * u.odachiHeat.value;
    c.drawImage(bloom, length * 0.02, -r, length * 1.06, r * 2);
    c.restore();
  }

  // Soft pool beneath the body. A separate, denser brush puts the weight
  // back on the sole after the road has received its light reflections.
  const contact = document.createElement("canvas");
  contact.width = 128;
  contact.height = 32;
  const brush = contact.getContext("2d")!;
  brush.scale(64, 16);
  const shade = brush.createRadialGradient(1, 1, 0, 1, 1, 1);
  shade.addColorStop(0, "#100a20eb");
  shade.addColorStop(0.48, "#1a1034a4");
  shade.addColorStop(1, "#1a103400");
  brush.fillStyle = shade;
  brush.fillRect(0, 0, 2, 2);
  // Narrow instep, squared heel and rounded toe. The same print rolls
  // onto either end as the ankle lifts.
  const soleCore = new Path2D(
    "M-.95 -.73Q-.6 -.98 -.24 -.64Q.13 -.48 .39 -.85" +
      "Q1.04 -1.04 1 .06Q.94 1.16 .27 .93L-.86 .74Q-1.08 .09 -.95 -.73Z",
  );
  const point = new Vector3();
  const heel = new Vector3();
  // Use the motion clock carried by the runner. Damage can be delayed
  // several ticks, especially for a travelling counter or a multi-kill.
  function release(f: OverlayFrame, scroll: number) {
    const hero: Partial<HeroFrame> = f.hero;
    if (!f.sockets || hero.block || hero.spell || (hero.stagger ?? 1) < 0.135)
      return katanaStroke.reset();
    const rig = heroRig;
    const sockets: typeof f.sockets & {
      bladeSamples?: readonly BladeSample[];
    } = f.sockets;
    if (!rig && !sockets.bladeSamples) return katanaStroke.reset();
    const dash = hero.dash ?? -1;
    if (dash >= 0)
      return katanaStroke.draw(
        rig,
        "dash",
        f.t,
        dash - 0.056,
        scroll,
        sockets.bladeSamples,
      );
    const cut = hero.cut ?? Infinity;
    const returning = f.marks.some(
      (m) =>
        m.kind === fx.riposte &&
        m.flight !== undefined &&
        abs(f.t - cut - m.flight) < 0.001,
    );
    const stroke = returning
      ? "counter"
      : hero.combo === 3
        ? "spin"
        : hero.combo === 2
          ? "rising"
          : "kesa";
    katanaStroke.draw(
      rig,
      stroke,
      f.t,
      cut - 0.036,
      scroll,
      sockets.bladeSamples,
    );
  }
  function cleave(f: OverlayFrame, scroll: number) {
    const lord = f.s.bossId === 2;
    if (f.s.frost || (!lord && f.s.bossId !== 0)) return keeperStroke.reset();
    const boss = f.actors.find((a) => a.e.kind === 6);
    if (!boss) return keeperStroke.reset();
    const { e } = boss;
    const landed = f.marks.findLast(
      (m) =>
        m.id === e.id &&
        m.target === 6 &&
        (m.kind === fx.hit || m.kind === fx.evade) &&
        f.t >= m.start &&
        f.t - m.start < 0.04,
    );
    const attack = landed?.attack ?? e.move;
    const wave = lord && attack === move.wave && !landed;
    if (
      lord
        ? !(wave || attack === move.rush || attack === move.feint)
        : attack !== move.slam
    )
      return keeperStroke.reset();
    if (!landed && !e.tell) return keeperStroke.reset();
    // The travelling wave leaves the odachi 21 ticks before damage.
    const age = landed
      ? f.t - landed.start
      : (f.fraction - e.tell + (wave ? 21 : 0)) / fps;

    const rig = contacts
      .map(posedRig)
      .find(
        (r) =>
          r?.root.userData.keeper === f.s.bossId &&
          r.root.position.x === boss.p.x,
      );
    if (!rig) return keeperStroke.reset();
    c.save();
    c.globalAlpha *= sweepGain;
    keeperStroke.draw(rig, lord ? "odachi" : "slam", f.t, age, scroll);
    c.restore();
  }
  // The long cast shadow already follows the sun. Project only the low
  // portion of a sword straight onto the road, fading back toward the hilt.
  function bladeContact(
    rig: Rig,
    floor: number,
    lift: number,
    opacity: number,
  ) {
    rig.weapon.getWorldPosition(hilt);
    rig.tip.getWorldPosition(point);
    const size = rig.root.scale.y;
    const ground = rig.root.position.y - lift / rise;
    const reach = size * 0.16;
    if (min(hilt.y, point.y) >= ground + reach) return;
    const dx = point.x - hilt.x;
    const dy = (point.z - hilt.z) * pitch;
    const length = Math.hypot(dx, dy);
    const w = 0.17 * length + size * 0.021;
    c.save();
    c.translate(hilt.x, floor + (hilt.z - rig.root.position.z) * pitch);
    c.rotate(Math.atan2(dy, dx));
    for (let i = 1; i <= 6; i++) {
      const u = i / 6;
      const near = clamp(1 - (mix(hilt.y, point.y, u) - ground) / reach);
      if (!near) continue;
      const h = size * (0.038 - 0.023 * near);
      c.globalAlpha = opacity * 0.26 * near * near;
      c.drawImage(contact, u * length - w, -h, w * 2, h * 2);
    }
    c.restore();
  }
  // A planted heavy can strike without leaving the floor. Share that
  // compression beat with the body shadow, but only load grounded soles.
  function compression(e: OverlayFrame["actors"][number]["e"]) {
    if (!frame || (e.kind !== 6 && e.kind !== 4)) return 0;
    const hit = frame.marks.findLast(
      (m) =>
        m.id === e.id &&
        time >= m.start &&
        time - m.start < 0.18 &&
        impactWeight(m).slam,
    );
    return hit ? (1 - (time - hit.start) / 0.18) ** 2 : 0;
  }

  const steps = new WeakMap<
    Rig["foot"],
    {
      t: number;
      clearance: number;
      speed: number;
      landed: number;
      force: number;
    }
  >();
  function touchdown(ankle: Rig["foot"], clearance: number) {
    const last = steps.get(ankle);
    if (!last || time < last.t || time - last.t > 0.12) {
      steps.set(ankle, { t: time, clearance, speed: 0, landed: -1, force: 0 });
      return 0;
    }
    if (time > last.t) {
      const dt = time - last.t;
      const down = (last.clearance - clearance) / dt;
      // Retain the approach speed through the last few millimetres of IK
      // easing. A stationary crouch cannot retrigger the landing pulse.
      last.speed = max(down, last.speed * Math.exp(-dt * 24));
      if (last.clearance > 0.006 && clearance <= 0.006) {
        last.force = clamp((last.speed - 0.45) / 1.65);
        last.landed = time;
        last.speed = 0;
      }
      last.t = time;
      last.clearance = clearance;
    }
    return last.force * clamp(1 - (time - last.landed) / 0.135) ** 2;
  }

  function plant(shader: ShaderMaterial) {
    const rig = posedRig(shader)!;
    const { root, foot, offFoot } = rig;
    const enemy = root.userData.enemy || root.userData.keeper !== undefined;
    const actor =
      enemy && frame?.actors.find(({ p }) => p.x === root.position.x);
    if (frame && enemy && !actor) return;
    const floor = actor ? (actor.p.depth ?? groundLane(actor.e)) : 0;
    const size = root.scale.y;
    const lift = Math.max(
      0,
      floor + root.position.y * rise - root.position.z * pitch,
    );
    const opacity = 1 - shader.uniforms.dissolve.value;
    castShadow(
      c,
      rig,
      floor,
      lift,
      sunlight[area].cast,
      opacity,
      snowStage(area),
    );
    if (!enemy || root.userData.keeper === 2 || root.userData.enemy === 1)
      bladeContact(rig, floor, lift, opacity);
    const strike = actor ? compression(actor.e) : 0;
    const wolf = root.userData.enemy === 2;
    const soles = wolf
      ? [foot, offFoot, rig.hand, rig.offHand]
      : [foot, offFoot];
    const sole = soleHeight(rig);
    function clearance(y: number) {
      return max(0, (lift + (y - root.position.y) * rise) / size);
    }
    function pressure(height: number) {
      return clamp(1 - height / 0.034) ** 1.6;
    }
    for (const ankle of soles) {
      ankle.updateWorldMatrix(true, false);
      heel.set(-0.037, -sole, 0).applyMatrix4(ankle.matrixWorld);
      point.set(wolf ? 0.123 : 0.091, -sole, 0).applyMatrix4(ankle.matrixWorld);
      const heelLift = clearance(heel.y),
        toeLift = clearance(point.y);
      const compression = max(strike, touchdown(ankle, min(heelLift, toeLift)));
      const rear = pressure(heelLift),
        front = pressure(toeLift);
      const load = max(rear, front);
      if (!load) continue;
      const dx = point.x - heel.x,
        dy = (point.z - heel.z) * pitch;
      const center = front / (rear + front);
      const footprint = (0.48 + 0.52 * load) * (1 + 0.095 * compression);
      const w =
        footprint *
        (size * 0.022 + (0.48 * Math.hypot(dx, dy) * min(front, rear)) / load);
      const h =
        max(screenPixel, size * 0.011) * footprint * (1 + 0.31 * compression);
      c.save();
      c.translate(
        heel.x + dx * center,
        floor + (heel.z - root.position.z) * pitch + dy * center,
      );
      c.rotate(Math.atan2(dy, dx));
      // Soft occlusion extends a few pixels beyond the loaded half of
      // the foot. Keep the near-black core directly against the sole.
      const alpha = c.globalAlpha * load * opacity;
      c.globalAlpha = alpha * (0.57 + 0.43 * compression);
      c.drawImage(contact, -w * 1.32, -h * 2, w * 2.64, h * 4);
      c.globalAlpha = alpha * (0.85 + 0.15 * compression);
      c.scale(w, h);
      c.fillStyle = "#060411";
      c.fill(soleCore);
      c.restore();
    }
  }
  function anchor(
    x: number,
    y: number,
    floor: number,
    size: number,
    mass: number,
  ) {
    const lift = max(0, floor - y) / size;
    const pressure = (0.64 * mass) / (1 + lift * 6 + lift * lift * 8);
    if (pressure < 0.015) return;
    const width = size / (1 + 1.6 * lift);
    const w = width * (0.18 + 0.13 * mass),
      h = width * (0.027 + 0.024 * mass);
    x += w * sunlight[area].cast * 0.34;
    c.globalAlpha = pressure;
    c.drawImage(contact, x - w, floor - h, w * 2, h * 2);
  }

  // Resolve after the rig pass has sampled the weapon and wound sockets.
  // A Surge can hit a whole pack at once. Give the lens one focal point.
  function exposeImpact(f: OverlayFrame) {
    let focus: Mark | undefined;
    let tint: string | undefined;
    const duration = 0.083;
    for (const m of f.marks) {
      const age = f.t - m.start;
      if (!m.target || age < 0 || age >= duration) continue;
      let color: string;
      if (
        (m.kind === fx.hit || m.kind === fx.evade) &&
        m.target === 6 &&
        m.keeper === 0 &&
        m.attack === move.slam
      )
        color = "#ff6925";
      else if (impactWeight(m).moon) color = "#ff2047";
      else if (m.kind === fx.finish) color = "#ffbd48";
      // Winter Seal also emits shatter. Surge belongs to a core cast.
      else if (
        m.kind === fx.shatter &&
        f.casts.some(
          (a) => a.start === m.tick && a.kind >= fx.dash && a.kind <= fx.bloom,
        )
      )
        color = "#55eeff";
      else continue;
      if (
        focus &&
        (focus.start > m.start ||
          (focus.start === m.start && abs(m.target) !== 6))
      )
        continue;
      focus = m;
      tint = color;
    }
    if (focus) {
      const hit = focus.slam ?? focus.contact;
      const age = f.t - focus.start;
      const power = 1 - clamp((age - 0.016) / (duration - 0.016)) ** 1.25;
      impactVignette(
        c,
        hit?.x ?? focus.x * f.ratio,
        hit?.y ?? focus.y,
        tint,
        power,
      );
    } else {
      const contact = f.marks.findLast((m) => impactFrame(m, f.t - m.start));
      if (contact) impactVignette(c, contact.x * f.ratio, contact.y);
    }
  }

  // A reflected pool is confined to the paving and breaks up along its
  // horizontal seams. Paint each swatch once, then reuse it for each light.
  function reflect() {
    c.save();
    if (frame) {
      const { hero, actors, marks, ratio, t } = frame;
      plates(frame, detail);
      if (!reduced) exposeImpact(frame);
      if (counter && !reduced) {
        const age = t - counter.start;
        if (age >= 0 && age < 0.115) {
          c.globalAlpha = 0.26 * (1 - age / 0.115) ** 2;
          c.drawImage(
            shadeBrush,
            counter.x * ratio - 0.96,
            counter.y - 0.74,
            1.92,
            1.48,
          );
        }
      }
      anchor(hero.x, hero.y, 0, 1, 0.46);
      for (const { p, e } of actors) {
        const heavy = e.kind === 6 || e.kind === 4;
        anchor(
          p.x,
          p.y,
          p.depth ?? groundLane(e),
          p.size,
          heavy ? 0.57 + 0.24 * compression(e) : 0.32,
        );
      }
      c.globalAlpha = 1;
      if (!reduced) {
        for (const a of frame.casts) {
          if (a.kind !== fx.dash) continue;
          const age = t - a.start;
          // Capture the trailing toe while loaded, before the body leaves
          // the ground. A skipped windup uses the stance's rear foot.
          if (heroRig && age >= 0 && age < 0.056) {
            const sole = soleHeight(heroRig);
            heel.set(0.091, -sole, 0).applyMatrix4(heroRig.foot.matrixWorld);
            point
              .set(0.091, -sole, 0)
              .applyMatrix4(heroRig.offFoot.matrixWorld);
            const toe = heel.x < point.x ? heel : point;
            pushPoints.set(a, {
              x: toe.x,
              y: (toe.z - heroRig.root.position.z) * pitch,
            });
          }
          const toe = pushPoints.get(a);
          c.globalAlpha = detail;
          impact.pushOff(
            age - 0.056,
            toe?.x ?? -0.14,
            toe?.y ?? 0,
            min(1.46, 0.69 + a.end * 0.18),
          );
          const pass = dashPass(frame, a);
          impact.landing(age - 0.246, a.end + pass + 0.074, 1);
          impact.landing(age - 0.465, 0, -1);
        }
        for (const m of marks) {
          const age = t - m.start;
          if (age < 0 || age > 0.42 || !m.target) continue;
          const incoming = m.kind === fx.hit || m.kind === fx.evade;
          c.globalAlpha = trailOpacity(m) * mix(1, detail, ease(age / 0.19));
          if (!c.globalAlpha) continue;
          impact.hit(
            m,
            age,
            m.contact?.x ?? (incoming ? hero.x : m.x * ratio),
            m.contact?.y ?? (incoming ? hero.y - 0.53 : m.y),
          );
        }
      }
    }
    c.globalCompositeOperation = "screen";
    if (tide) reflectTide(tide.x, tide.power * detail);
    for (const lamp of lamps) {
      if (lamp === tide) continue;
      const { x, radius, element } = lamp;
      const rgb = reflectedHue(lamp);
      const k = roadPower(lamp);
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
      const w = radius * (element === fx.dash ? 0.91 : element ? 0.68 : 0.56),
        h = min(0.28, radius * (element === fx.dash ? 0.087 : 0.19));
      c.globalAlpha =
        (element ? detail : 1) *
        min(
          element === fx.ember ? 0.34 : element ? 0.68 : 0.49,
          k * (reduced ? 0.28 : element ? 0.76 : 0.51),
        );
      c.drawImage(image, x - w, -h * 0.92, w * 2, h * 2);
      if (element) {
        // Stretch the hot seam toward the viewer, clear of sole shadows.
        c.drawImage(image, x - w * 1.14, h * 0.09, w * 2.28, h * 0.47);
      }
    }
    c.restore();
    if (frame && warning && tide) {
      c.save();
      c.globalAlpha *= tide.power * clamp(3.4 - tide.x);
      warningRim(c, warning, frame.fraction);
      c.restore();
    }
    for (const shader of contacts) plant(shader);
    if (frame && !reduced) {
      cleave(frame, frame.scroll);
      release(frame, frame.scroll);
      // Posing has now resolved both blades and the chest socket.
      if (frame.ink) {
        const m = frame.ink.mark;
        if (!m.target && frame.sockets)
          m.contact = { ...frame.sockets.palm, dx: 0, dy: 0 };
        inkBackdrop(c, frame.ink, frame.ratio);
      }
    }
  }
  return {
    gather,
    apply,
    reflect,
    reset(shader: ShaderMaterial) {
      previous.delete(shader);
      const rig = posedRig(shader);
      if (rig) {
        for (const ankle of [rig.foot, rig.offFoot, rig.hand, rig.offHand])
          steps.delete(ankle);
      }
      const actor = rig?.root.userData;
      if (actor?.keeper !== undefined) keeperStroke.reset();
      else if (actor && !actor.enemy) katanaStroke.reset();
    },
  };
}
