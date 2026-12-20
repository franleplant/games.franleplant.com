import { sovereign } from "./sovereigns.ts";
import type { Sovereign } from "./throne.ts";
import { bindPlumage, featherCape, hairRig } from "./plumage.ts";
import { firebird } from "./ronin.ts";
import { Tailor, bindWeave } from "./weave.ts";
import {
  countenance,
  stole,
  vestment,
  drape,
  sleeve,
  vambrace,
  mandorla,
  sunblade,
  gauntlet,
  gripMorph,
  greave,
  sabaton,
} from "./architect.ts";
import { sash, mantle, bracer, boot, glove, katana, leg, shin, shoulder } from "./lacquer.ts";
import { line, loop, surface, tau, stud, sides, lacquered, type P3 } from "./forge.ts";
import { face, kasa, pelt, torch } from "./masks.ts";
import { kitsune, crest, bindCrest, glaze } from "./kitsune.ts";
import { armor } from "./armor.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kind } from "./combat.ts";

const iron = 0x293240,
  slate = 0x536472,
  black = 0x10131b,
  gold = 0xe9ab4c,
  bronze = 0x9b633d;
const metal = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 35,
  specular: 0x373b40,
  side: T.DoubleSide,
});
const light = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
// Bake the layers of an armor assembly into one mesh per articulated joint.
export class Parts {
  pieces: T.BufferGeometry[] = [];
  plate(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add(
      new RoundedBoxGeometry(w, h, d, 1, Math.min(0.051, Math.min(w, h, d) * 0.28)),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  shell(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    d: number,
    crown = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const rings = [
      [0.75, -0.5],
      [0.93, -0.43],
      [1, -0.29],
      [crown, 0.28],
      [crown * 0.91, 0.46],
      [crown * 0.76, 0.5],
    ];
    const g = new T.LatheGeometry(
      rings.map(([a, b]) => new T.Vector2(a * r, b * h)),
      14,
    );
    this.add(g.scale(1, 1, d / r), c, x, y, z, rx, ry, rz);
  }
  add(
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    // Keep shared vertices through painting, skinning and morph construction.
    // Faceted primitives (studs, rounded boxes) already split their hard edges.
    // An identity index lets them batch with grids without welding any seams.
    if (!geo.index) {
      const n = geo.attributes.position.count;
      const indices = n < 65536 ? new Uint16Array(n) : new Uint32Array(n);
      for (let i = 0; i < n; i++) indices[i] = i;
      geo.setIndex(new T.BufferAttribute(indices, 1));
    }
    geo.rotateX(rx);
    geo.rotateZ(rz);
    geo.rotateY(ry);
    geo.translate(x, y, z);
    const c = new T.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.pieces.push(geo);
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  drum(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    b: number,
    h: number,
    n = 12,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add(new T.CylinderGeometry(r, b, h, n), c, x, y, z, rx, ry, rz);
  }
  ring(c: number, x: number, y: number, z: number, r: number, t: number, rx = 0, ry = 0, rz = 0) {
    this.add(new T.TorusGeometry(r, t, 5, 48), c, x, y, z, rx, ry, rz);
  }
  orb(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z);
  }
  mesh(glowing = false) {
    const g = mergeGeometries(this.pieces);
    // mergeGeometries copies shape values but resets their relative flag.
    g.morphTargetsRelative = this.pieces[0].morphTargetsRelative;
    for (const p of this.pieces) p.dispose();
    this.pieces = [];
    return new T.Mesh(g, glowing ? light : metal);
  }
}

let soft: T.CanvasTexture;
export function glow(c: number, size: number, strength = 1) {
  if (!soft) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 96;
    const ctx = cv.getContext("2d")!;
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [r, a] of [
      [0, 1],
      [0.07, 0.75],
      [0.22, 0.31],
      [0.45, 0.11],
      [0.7, 0.03],
      [1, 0],
    ]) {
      g.addColorStop(r, "rgba(255,255,255," + a + ")");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    soft = new T.CanvasTexture(cv);
  }
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color: c,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: strength,
    }),
  );
  s.scale.set(size, size, 1);
  return s;
}
function flare(parent: T.Group, x: number, y: number, z: number, c: number, size: number) {
  const light = glow(c, size);
  light.position.set(x, y, z);
  parent.add(light);
  return light;
}

type Role = Kind | "hero";
function joint(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
  const pivot = new T.Group();
  pivot.name = name;
  pivot.position.set(x, y, z);
  parent.add(pivot);
  return pivot;
}
function warrior(kind: Role, style: number) {
  const fox = kind === "duelist",
    hero = kind === "hero",
    foxfire = hero && style === 6,
    god = kind === "god",
    guard = kind === "guard",
    mirror = kind === "mirror";
  const shell = hero
    ? armor[style].shell
    : fox
      ? 0x683552
      : god
        ? 0x45263d
        : guard
          ? 0x9992a1
          : mirror
            ? 0xb44184
            : 0x586e7a;
  const trim = hero
    ? armor[style].trim
    : fox
      ? 0xf159fc
      : god
        ? 0xffd755
        : guard
          ? 0xff8817
          : mirror
            ? 0xff2273
            : 0x51f7ff;
  const silk = hero
    ? armor[style].silk
    : fox
      ? 0xb42241
      : god
        ? 0xac1d32
        : guard
          ? 0x673824
          : mirror
            ? 0x5e1c53
            : 0x203749;
  const suit = { hero, fox, god, guard, mirror, shell, trim, silk };
  const root = new T.Group(),
    hips = joint(root, "pelvis", 0, 1.215),
    body = joint(hips, "spine", 0, 0.07);
  const p = new Parts(),
    l = new Parts();
  const flush = (parent: T.Group) => {
    if (p.pieces.length) {
      const mesh = lacquered(p, (hero || fox || god) && parent.name === "head");
      if ((fox || (hero && !foxfire)) && parent.name === "head") glaze(mesh);
      parent.add(mesh);
    }
    if (l.pieces.length) parent.add(l.mesh(true));
  };
  if (kind === "eye") {
    const eye = joint(root, "lens", 0, 1.28);
    const disc = joint(eye, "halo");
    p.ring(iron, 0, 0, 0, 0.656, 0.058);
    p.ring(bronze, 0, 0, 0.032, 0.548, 0.027);
    l.ring(trim, 0, 0, 0.07, 0.634, 0.014);
    for (let i = 0; i < 10; i++) {
      const a = (tau * i) / 10,
        x = Math.sin(a),
        y = Math.cos(a);
      line(p, i % 2 ? shell : slate, [
        [0.539 * x, 0.539 * y, 0, 0.043],
        [0.707 * x - 0.083 * y, 0.707 * y + 0.083 * x, 0.063, 0.118],
        [0.907 * x - 0.232 * y, 0.907 * y + 0.232 * x, -0.088, 0],
      ]);
      stud(l, trim, 0.71 * x - 0.08 * y, 0.71 * y + 0.08 * x, 0.156, 0.037);
    }
    flush(disc);
    p.orb(black, 0, 0, 0, 0.46, 0.46, 0.389);
    for (let i = 0; i < 4; i++)
      p.ring(i % 2 ? slate : bronze, 0, 0, 0.209 + i * 0.054, 0.419 - i * 0.064, 0.026);
    l.orb(0x95fffd, 0, 0, 0.352, 0.201, 0.202, 0.145);
    p.orb(black, 0, 0, 0.478, 0.048, 0.147, 0.059);
    flare(eye, 0, 0, 0.551, trim, 1.52);
    flush(eye);
    return root;
  }
  const tailor = hero || fox || god ? new Tailor() : undefined;
  sash(p, suit);
  flush(hips);
  if (god)
    for (const s of sides) {
      const cloth = joint(hips, "robe" + s, 0, 0.091);
      vestment(p, s);
      const silk = lacquered(p);
      drape(silk, s);
      cloth.add(silk);
    }
  mantle(p, l, suit);
  if (hero || fox) tailor?.chest(p, body);
  if (god) stole(p, l);
  if (foxfire) pelt(p, l);
  flush(body);
  if (hero && tailor) featherCape(p, suit, tailor, body);
  joint(body, "knot", -0.123, 0.669, -0.179);
  const head = joint(body, "head", 0, 0.92);
  const hair = hero && !foxfire ? new Parts() : p;
  if (god) {
    for (const s of sides) {
      const mask = joint(head, "witness" + s);
      countenance(p, l, true);
      flare(mask, 0, 0.15, 0.27, 0xff4821, 0.26);
      flush(mask);
    }
    countenance(p, l);
    flare(head, 0, 0.15, 0.28, 0xff4821, 0.29).name = "third-eye";
  } else if (fox) kitsune(p, l);
  else if (hero && !foxfire) firebird(p, l, hair, suit);
  else face(p, l, foxfire ? { ...suit, fox: true } : suit, hair);
  if (hero && !foxfire) {
    flush(head);
    hairRig(hair, head, tailor!);
    kasa(p, l, style, suit);
    const hat = joint(head, "kasa");
    flush(hat);
  }
  for (const s of sides)
    flare(
      head,
      (god ? 0.106 : fox || (hero && !foxfire) ? 0.081 : 0.085) * s,
      god ? 0.022 : fox ? 0.039 : hero && !foxfire ? 0.024 : 0.032,
      god ? 0.264 : fox || (hero && !foxfire) ? 0.199 : 0.232,
      god ? 0xff5722 : fox ? 0xf65225 : trim,
      foxfire ? 0.193 : hero || fox ? 0.133 : 0.396,
    );
  flush(head);
  if (fox || foxfire) {
    for (const i of [-1, 0, 1]) {
      const lock = joint(head, "lock" + i, i * 0.067, 0.118, -0.087);
      if (foxfire) torch(p, l, i);
      else crest(p, i);
      flush(lock);
      if (fox) bindCrest(lock.children[0] as T.Mesh);
    }
  }
  if (god || mirror) {
    for (let k = 0; k < 2; k++) {
      const halo = joint(body, k ? "orbit" : "halo", 0, 0.741, -0.528 - k * 0.068);
      if (god) {
        mandorla(p, l, k === 1);
        flush(halo);
        continue;
      }
      const r = 0.674 + 0.18 * k;
      p.ring(iron, 0, 0, 0, r, 0.036);
      l.ring(trim, 0, 0, 0, r + 0.047, 0.011);
      for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16,
          x = Math.sin(a),
          y = Math.cos(a);
        if (k) {
          const length = i % 2 ? 0.225 : 0.408;
          line(
            p,
            shell,
            [
              [r * x, r * y, 0, 0.059],
              [(r + 0.091) * x - 0.044 * y, (r + 0.091) * y + 0.044 * x, 0.032, 0.068],
              [(r + length) * x, (r + length) * y, 0.073, 0],
            ],
            1,
            5,
          );
        } else loop(p, bronze, r * x, r * y, 0, 0.074, 0.012);
        stud(l, trim, r * x, r * y, 0.063, 0.036);
      }
      flush(halo);
    }
  }
  root.userData.bindings = [];
  for (const s of sides) {
    const coat = tailor && !god ? tailor.coat(p, hips, s, suit) : undefined;
    const thigh = joint(hips, "leg" + s, s * 0.144);
    leg(p, s, suit);
    const legSkin = tailor?.sleeve(p, thigh, true);
    flush(thigh);
    const knee = joint(thigh, "knee" + s, 0, -0.585);
    shin(p, suit, s);
    if (legSkin && tailor)
      root.userData.bindings.unshift({
        s,
        leg: true,
        upper: thigh.name,
        lower: knee.name,
        ...legSkin,
        ...coat,
        ...tailor.cuff(p, knee, true, legSkin.joint, legSkin.base),
      });
    if (god) greave(p, s);
    flush(knee);
    const foot = joint(knee, "foot" + s, 0, -0.555);
    boot(p, s, hero, god, fox);
    if (god) sabaton(p, s);
    flush(foot);
    for (let k = 0; k < (god ? 3 : 1); k++) {
      const id = s + "_" + k;
      const arm = joint(body, "arm" + id, s * (0.341 + 0.052 * k), 0.539 - 0.102 * k, -k * 0.129);
      shoulder(p, s, suit);
      const armSkin = tailor?.sleeve(p, arm, false);
      if (god) sleeve(p, s, k);
      flush(arm);
      const elbow = joint(arm, "elbow" + id, 0, -0.419);
      bracer(p, suit, s);
      const calf = armSkin
        ? tailor?.cuff(p, elbow, false, armSkin.joint, armSkin.base)
        : undefined;
      if (god) vambrace(p, s);
      flush(elbow);
      const hand = joint(elbow, "hand" + id, 0, -0.391);
      const sword = s < 0 || mirror || god || fox;
      const fingers = god ? gauntlet(p, s) : 0;
      if (armSkin && tailor) {
        const digits = god ? undefined : tailor.hand(p, hand, s, suit);
        root.userData.bindings.push({
          s,
          leg: false,
          upper: arm.name,
          lower: elbow.name,
          ...armSkin,
          ...calf,
          fingers: digits,
          open: !sword,
        });
      } else if (!god) glove(p, s, sword || guard);
      if (god) {
        sunblade(p, l);
        if (s < 0 && k === 0) {
          joint(hand, "tip", 0, 0.17, 1.62);
          joint(hand, "hilt", 0, 0, 0.32);
        }
        flare(hand, 0, 0.068, 1.312, 0xff7127, 0.491);
      } else if (sword) {
        const length = fox ? 1.73 : hero ? 1.96 : guard ? 1.46 : 1.21;
        katana(p, l, suit, length);
        flare(hand, 0, 0.053, length * 0.76 + 0.29, trim, 0.56);
        if (hero || (fox && s < 0)) {
          joint(hand, "tip", 0, 0.12, 0.36 + length);
          joint(hand, "hilt", 0, 0, 0.35);
        }
      }
      flush(hand);
      if (god) {
        const mesh = hand.children.find((o) => o instanceof T.Mesh) as T.Mesh;
        mesh.name = "gauntlet";
        gripMorph(mesh, fingers);
      }
      if (guard && s === 1) {
        const shield = joint(elbow, "shield");
        const point = (u: number, v: number): P3 => {
          const a = u * tau;
          return [0.456 * v * Math.sin(a), 0.693 * v * Math.cos(a), 0.233 - 0.209 * v * v];
        };
        surface(p, iron, 32, 7, point, true);
        surface(p, gold, 32, 1, (u, v) => point(u, 0.944 + 0.056 * v));
        surface(l, trim, 32, 1, (u, v) => point(u, 0.893 + 0.028 * v));
        loop(p, gold, 0, 0, 0.229, 0.166, 0.027);
        stud(l, trim, 0, 0, 0.257, 0.094, 0.15, 0.055);
        for (let i = 0; i < 12; i++) {
          const [x, y, z] = point(i / 12, 0.78);
          stud(p, gold, x, y, z, 0.026);
        }
        flush(shield);
      }
    }
  }
  tailor?.finish(p, root);
  return root;
}

const prefabs = new Map<string, T.Group>();
export function model(kind: Role, style = 0, sovereignId?: Sovereign) {
  const key = kind + style;
  const boss = kind === "duelist" && sovereignId ? sovereign(sovereignId) : undefined;
  if (!boss && !prefabs.has(key)) prefabs.set(key, warrior(kind, style));
  const root = boss?.root ?? prefabs.get(key)!.clone();
  const bone = (name: string) => root.getObjectByName(name) as T.Group;
  const legs = sides.map((s) => ({
    s,
    thigh: bone("leg" + s),
    knee: bone("knee" + s),
    foot: bone("foot" + s),
  }));
  const arms = sides.flatMap((s) =>
    Array.from({ length: kind === "god" ? 3 : 1 }, (_, k) => {
      const id = s + "_" + k;
      return {
        s,
        k,
        arm: bone("arm" + id),
        elbow: bone("elbow" + id),
        hand: bone("hand" + id),
        grip:
          kind === "god"
            ? (bone("hand" + id).getObjectByName("gauntlet") as T.Mesh).morphTargetInfluences
            : undefined,
      };
    }),
  );
  return {
    root,
    boss,
    weave: bindWeave(root),
    plumage: kind === "hero" ? bindPlumage(root) : undefined,
    kind,
    tails:
      (kind === "duelist" && !boss) || style === 6
        ? [-1, 0, 1].map((i) => bone("lock" + i)).filter(Boolean)
        : [],
    legs,
    arms,
    thirdEye: kind === "god" ? root.getObjectByName("third-eye") : undefined,
    regalia:
      kind === "god"
        ? sides.map((s) => {
            const cloth = bone("robe" + s);
            const folds = (cloth.children[0] as T.Mesh).morphTargetInfluences!;
            return { s, cloth, mask: bone("witness" + s), folds };
          })
        : [],
    hips: bone("pelvis"),
    body: bone("spine"),
    head: bone("head"),
    knot: bone("knot"),
    tip: bone("tip"),
    hilt: bone("hilt"),
    lens: bone("lens"),
    halo: bone("halo"),
    orbit: bone("orbit"),
    shield: bone("shield"),
  };
}
export type Model = ReturnType<typeof model>;
