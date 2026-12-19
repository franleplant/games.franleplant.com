import * as T from "three";
import { sculpture } from "./sculpt.ts";
import { wyvern } from "./wyvern.ts";
import { surface, line } from "./forge.ts";
import { Parts } from "./models.ts";

const { sin, cos, PI } = Math;
const dark = 0x0a2631,
  jade = 0x1e746e,
  gold = 0xf4ae48;

function smooth(k: number) {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
}

// Brush the grooves into each scute at build time. The gold is an edge
// inlay, so the long knuckles read as separate overlapping shells in motion.
function glaze(p: Parts, paint: (c: T.Color, u: number, t: number) => void) {
  const { color, uv } = p.pieces.at(-1)!.attributes;
  const c = new T.Color();
  for (let i = 0; i < uv.count; i++) {
    paint(c, uv.getX(i), uv.getY(i));
    color.setXYZ(i, c.r, c.g, c.b);
  }
}
function scute(
  p: Parts,
  y: number,
  z: number,
  r: number,
  length: number,
  slope: number,
  gilded: boolean,
) {
  surface(p, jade, 8, 5, (u, t) => {
    const x = 2 * u - 1,
      a = x * x,
      lip = t === 1;
    const run = (lip ? 0.88 : t) * length;
    const w = 1 - 0.14 * cos(t * PI) - 0.38 * t * t;
    return [
      x * r * w,
      y +
        run * slope +
        r * (0.21 * sin(t * PI) - 0.72 * a - 0.38 * Number(lip) + 0.11 * (1 - Math.abs(x))),
      z + run - 0.41 * a * length,
    ];
  });
  glaze(p, (c, u, t) => {
    c.setHex(
      t > 0.96
        ? dark
        : t > 0.75 || (u === 0.5 && gilded)
          ? gilded
            ? gold
            : 0x77c3a6
          : gilded
            ? 0x26766b
            : 0x144356,
    );
    c.multiplyScalar(0.52 + 0.61 * t + 0.36 * Math.sin(u * PI));
  });
}

// Build the skinned assembly in the same local axes as the Blender rig.
// The claw is keratin and never gets the Clench shape key.
type Flex = Map<T.BufferGeometry, T.BufferGeometry>;
function sculpt(
  p: Parts,
  targets: Flex,
  key: "Claw" | "Digit" | "Carpus",
  w: number,
  length: number,
) {
  const g = sculpture(wyvern[key]);
  const { position: pos, normal, uv } = g.attributes;
  const tip = new T.Vector3();
  p.add(g, dark, 0, 0, 0);
  const color = g.attributes.color;
  const c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    uv.setXY(i, 0.5 + x * 2, z - y);
    if (key === "Claw") {
      const t = z - y * 0.83;
      c.setHex(
        t < 0.638
          ? dark
          : t < 0.735
            ? 0xc38a3e
            : t < 0.778
              ? 0x62362b
              : t < 0.85
                ? 0xbd9163
                : 0xffebc0,
      );
      const flute = cos(4 * Math.atan2(normal.getY(i), normal.getX(i)));
      c.multiplyScalar(0.92 + 0.1 * flute + 0.074 * cos(t * 58));
      if (y < tip.y) tip.set(x * w, y, z * length);
    } else {
      const a = normal.getY(i);
      if (key === "Digit") {
        c.setHex(a < -0.5 ? 0x27424a : 0x207d75);
        c.multiplyScalar(0.95 + 0.18 * a - 0.29 * cos((z + 0.13) * PI * 5) + 0.1 * cos(x * 36));
      } else
        c.setHex(a < -0.5 ? 0x1a3139 : 0x154c51).multiplyScalar(
          0.66 + 0.47 * sin((z + 0.32) * PI),
        );
    }
    color.setXYZ(i, c.r, c.g, c.b);
  }
  g.scale(w, 1, length);
  if (key !== "Claw") {
    const flex = sculpture(key === "Digit" ? wyvern.DigitFlex : wyvern.CarpusFlex);
    targets.set(g, flex.scale(w, 1, length));
  }
  return tip;
}

function finger(p: Parts, targets: Flex, w: number, length: number) {
  sculpt(p, targets, "Digit", w, length);
  for (const detail of ["Scutes", "Gilt"] as const) {
    const g = sculpture(wyvern[detail]);
    p.add(g, detail === "Gilt" ? gold : jade, 0, 0, 0);
    const { position: pos, color } = g.attributes;
    const c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      c.setHex(detail === "Gilt" ? gold : 0x165258);
      c.multiplyScalar((1.21 - 4.04 * Math.abs(x)) * (0.94 + 0.15 * Math.sin(z * 32)));
      color.setXYZ(i, c.r, c.g, c.b);
    }
    g.scale(w, 1, length);
  }
  return sculpt(p, targets, "Claw", w, length);
}

// A single two-weight mesh spans the four digits and palm. Each terminal
// sheath moves as solid horn while skin across both creases blends bones.
export function talons(wrist: T.Group, side: number) {
  const p = new Parts(),
    palm = new T.Bone();
  palm.name = "Carpus";
  const bones = [palm],
    weights: number[] = [],
    indices: number[] = [];
  const targets: Flex = new Map();
  sculpt(p, targets, "Carpus", 1, 1);
  for (let i = 0; i < 3; i++)
    scute(p, 0.222 - i * 0.008, -0.178 + i * 0.104, 0.248 + 0.04 * i, 0.21, 0.13, i === 0);
  for (const s of [-1, 1]) {
    line(p, 0xc0823d, [
      [s * 0.175, 0.19, -0.203, 0.043],
      [s * 0.26, 0.185, 0.034, 0.038],
      [s * 0.23, 0.207, 0.185, 0.023],
      [s * 0.204, 0.16, 0.296, 0.004],
    ]);
  }
  line(p, gold, [
    [0, 0.177, -0.23, 0.02],
    [0, 0.294, -0.065, 0.058],
    [0, 0.259, 0.157, 0.05],
    [0, 0.239, 0.357, 0.005],
  ]);
  for (const g of p.pieces) {
    for (let j = 0; j < g.attributes.position.count; j++) {
      indices.push(0, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
  }
  const digits = [-1, 0, 1, 2].map((i) => {
    const thumb = i === 2;
    const root = new T.Bone(),
      middle = new T.Bone(),
      end = new T.Bone();
    const base = bones.length,
      start = p.pieces.length;
    bones.push(root, middle, end);
    const label = thumb ? "Hallux" : "Digit " + (i + 2);
    root.name = label + " root";
    middle.name = label + " knuckle";
    end.name = label + " hook";
    const spread = side * (thumb ? -1.36 : i * 0.43);
    const length = thumb ? 0.67 : 1.087 - 0.092 * Math.abs(i) - 0.042 * i;
    const w = thumb ? 0.9 : 1 - 0.069 * Math.abs(i);
    const off = thumb ? 0.052 : 0.035;
    root.position.set(
      side * (thumb ? -0.24 : i * 0.208),
      off,
      thumb ? 0.04 : 0.166 - 0.053 * Math.abs(i),
    );
    root.rotation.order = "YXZ";
    root.rotation.y = spread;
    middle.position.set(0, 0.084, 0.287 * length);
    end.position.set(0, -0.107, 0.277 * length);
    palm.add(root);
    root.add(middle);
    middle.add(end);
    root.updateWorldMatrix(true, true);
    const tip = finger(p, targets, w, length).sub(middle.position).sub(end.position);
    for (let n = start; n < p.pieces.length; n++) {
      const g = p.pieces[n],
        pos = g.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const z = pos.getZ(j) / length;
        const joint = z < 0.097 ? 0 : z < 0.424 ? 1 : 2;
        const r =
          n === p.pieces.length - 1
            ? 1
            : joint === 0
              ? smooth((z + 0.137) / 0.225)
              : joint === 1
                ? smooth((z - 0.178) / 0.192)
                : smooth((z - 0.455) / 0.13);
        const parent = joint === 0 ? 0 : base + joint - 1;
        indices.push(parent, base + joint, 0, 0);
        weights.push(1 - r, r, 0, 0);
      }
      g.applyMatrix4(root.matrixWorld);
      targets.get(g)?.applyMatrix4(root.matrixWorld);
    }

    return { i, thumb, root, middle, end, spread, tip };
  });
  const pieces = p.pieces;
  const assembly = p.mesh(),
    geo = assembly.geometry;
  const n = geo.attributes.position.count;
  for (const kind of ["position", "normal"] as const) {
    const delta = new T.Float32BufferAttribute(new Float32Array(n * 3), 3);
    let idx = 0;
    for (const g of pieces) {
      const a = g.attributes[kind],
        b = targets.get(g)?.attributes[kind];
      if (b)
        for (let i = 0; i < a.count; i++) {
          delta.setXYZ(
            idx + i,
            b.getX(i) - a.getX(i),
            b.getY(i) - a.getY(i),
            b.getZ(i) - a.getZ(i),
          );
        }
      idx += a.count;
    }
    geo.morphAttributes[kind] = [delta];
  }
  geo.morphTargetsRelative = true;
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  geo.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  const mesh = new T.SkinnedMesh(geo, assembly.material);
  mesh.name = "Stormcoil talons";
  mesh.add(palm);
  mesh.bind(new T.Skeleton(bones));
  mesh.frustumCulled = false;
  wrist.add(mesh);
  const point = new T.Vector3();
  return (time: number, air: number, reach: number, load: number, hit: number, dead: number) => {
    let floor = -0.226;
    mesh.morphTargetInfluences![0] =
      Math.min(1, 0.19 + 0.77 * air + 0.42 * load + 0.26 * hit) * (1 - reach);
    for (const { i, thumb, root, middle, end, spread, tip } of digits) {
      const phase = time * 4.8 + i * 0.64;
      const pull = air * (0.83 + 0.17 * Math.sin(phase)) * (1 - reach);
      const press = (1 - air) * (1 - reach) * load;
      // Spread under weight. On lift, curl the outer fingers first, then
      // fold the hooks back at release to expose the underside of the paw.
      root.rotation.y =
        spread +
        (thumb ? 0.27 : -0.18) * i * side * pull +
        side * i * (0.146 * reach + 0.104 * press);
      root.rotation.x = -0.134 * pull - 0.27 * reach + 0.05 * press + 0.17 * dead;
      middle.rotation.x =
        (thumb ? 0.51 : 0.34) * pull - 0.238 * reach - 0.087 * press + 0.17 * hit;
      end.rotation.x = (thumb ? 0.29 : 0.443) * pull - 0.314 * reach + 0.043 * press + 0.16 * hit;
      point
        .copy(tip)
        .applyQuaternion(end.quaternion)
        .add(end.position)
        .applyQuaternion(middle.quaternion)
        .add(middle.position)
        .applyQuaternion(root.quaternion)
        .add(root.position);
      floor = Math.min(floor, point.applyQuaternion(wrist.quaternion).y);
    }
    return floor;
  };
}
