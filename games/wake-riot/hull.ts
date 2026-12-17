import * as T from "three";
import { MeshKit, lighter, lettering, type V } from "./mesh.ts";
import { colors } from "./race.ts";
const ivory = "#fff7dc",
  coal = "#101935",
  rubber = "#16263c",
  trim = "#577590";
export function vessel(
  skin: number,
  hull: number,
  detail: boolean,
  ghost = false,
) {
  const model = new T.Group();
  const m = new MeshKit();
  const paint = colors[skin],
    accent = hull === 2 ? coal : ivory;
  const flare = hull === 1 ? 0.15 : 0;
  // Loft the stepped chines, sponsons and canopy from cross sections.
  type Section = [number, number, number, number, number];
  function loft(rows: Section[], cols: string[], offset = 0) {
    let prev: V[] = [];
    for (const [z, x, b, t, w] of rows) {
      const l = x + offset;
      const verts: V[] = [
        [l - w * 0.65, b, z],
        [l - w, b + (t - b) * 0.58, z],
        [l - w * 0.79, t - 0.038, z],
        [l - w * 0.58, t, z],
        [l + w * 0.58, t, z],
        [l + w * 0.79, t - 0.038, z],
        [l + w, b + (t - b) * 0.58, z],
        [l + w * 0.65, b, z],
      ];
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8,
          col = cols[i % cols.length];
        if (prev.length)
          m.quad(
            prev[i],
            verts[i],
            verts[j],
            prev[j],
            col,
            [0.62, 0.94, 1.25, 1.12, 0.87, 0.73, 0.41, 0.23][i],
          );
        if (!prev.length || rows.at(-1)![0] === z)
          m.triangle(
            verts[i],
            verts[j],
            [l, (b + t) / 2, z],
            prev.length ? rubber : paint,
          );
      }
      prev = verts;
    }
  }
  loft(
    [
      [-2.65, 0, 0.28, 0.43, 0.45],
      [-1.2, 0, 0.05, 0.65, 1.16],
      [1.9, 0, 0.02, 0.68, 1.19],
      [2.48, 0, 0.1, 0.61, 1.05],
    ],
    [coal, accent, paint, paint, paint, accent, coal, coal],
  );
  loft(
    [
      [-2.36, 0, 0.39, 0.48, 0.24],
      [-1.11, 0, 0.37, 0.86, 0.69],
      [0.05, 0, 0.49, 1.01, 0.78],
      [1.88, 0, 0.56, 0.88, 0.61],
      [2.32, 0, 0.53, 0.7, 0.42],
    ],
    [coal, paint, accent, accent, accent, paint, coal, coal],
  );
  loft(
    [
      [-1.6, 0, 0.67, 0.8, 0.45],
      [-0.44, 0, 0.8, 1.38, 0.58],
      [0.37, 0, 0.93, 1.45, 0.58],
      [1.18, 0, 0.87, 0.9, 0.53],
    ],
    [
      "#081327",
      "#123855",
      "#49d1e2",
      "#1d6680",
      "#319bb5",
      "#081932",
      "#07101c",
      "#113355",
    ],
  );
  loft(
    [
      [-0.44, 0, 1.35, 1.4, 0.51],
      [0.36, 0, 1.31, 1.48, 0.54],
      [1.4, 0, 0.83, 1.06, 0.49],
      [1.97, 0, 0.73, 0.92, 0.35],
    ],
    [coal, paint, paint, paint, paint, paint, coal, coal],
  );
  for (const s of [-1, 1]) {
    loft(
      [
        [-3.3 - flare, s * 0.87, 0.26, 0.52, 0.045],
        [-2.23, s * 1.02, -0.12, 0.56, 0.29 + flare],
        [-0.15, s * 1.09, -0.39, 0.79, 0.405 + flare],
        [1.47, s * 1.09, -0.34, 0.84, 0.4 + flare],
        [2.58, s * 1.06, -0.25, 0.69, 0.32 + flare],
      ],
      [coal, paint, ivory, paint, ivory, paint, coal, coal],
    );
    for (let n = 0; n < 3; n++) {
      const z = 1.15 + n * 0.27;
      m.quad(
        [s * 0.861, 0.861, z],
        [s * 1.28, 0.861, z - 0.15],
        [s * 1.28, 0.852, z - 0.035],
        [s * 0.861, 0.852, z + 0.12],
        n === 0 ? ivory : coal,
      );
    }
    m.box(s * 0.81, 0.64, 2.4, 0.105, 0.92, 0.45, coal);
    m.box(s * 1.26, 1.11, 2.37, 0.08, 0.39, 0.78, paint);
    m.box(s * 1.266, 1.18, 2.37, 0.105, 0.08, 0.78, ivory);
    m.box(s * 1.03, 0.44, 2.59, 0.5, 0.19, 0.055, rubber);
    m.box(s * 1.03, 0.46, 2.625, 0.41, 0.072, 0.025, "#ff3111");
    m.box(s * 1.03, 0.46, 2.643, 0.34, 0.034, 0.025, "#ffed82");
    const x = s * 0.488;
    m.box(x, 0.37, 2.48, 0.65, 0.57, 0.32, coal);
    m.rod([x, 0.36, 2.52], [x, 0.36, 2.98], 0.32, 0.29, trim);
    m.rod([x, 0.36, 2.98], [x, 0.36, 3], 0.246, 0.246, "#09142a");
    m.rod([x, 0.36, 3], [x, 0.36, 3.02], 0.13, 0.15, "#32ddec");
    if (detail) {
      for (let i = 0; i < 4; i++)
        m.box(x, 0.71, 2.02 + i * 0.085, 0.32, 0.033, 0.05, rubber);
      m.rod([s * 0.55, 0.93, 0.58], [s * 0.83, 1.15, 0.53], 0.036, 0.034, coal);
      m.box(s * 0.84, 1.16, 0.53, 0.23, 0.119, 0.13, paint);
      m.box(s * 0.84, 1.16, 0.605, 0.17, 0.081, 0.023, trim);
      m.box(s * 1.12, 0.68, -1.42, 0.4, 0.035, 0.105, ivory);
    }
  }
  m.box(0, 1.09, 2.4, 2.52, 0.095, 0.47, coal);
  m.box(0, 1.148, 2.53, 2.55, 0.043, 0.18, paint);
  m.box(0, 1.113, 2.649, 1.43, 0.05, 0.016, ivory);
  m.box(0, 0.62, 2.58, 0.27, 0.11, 0.08, "#ff4217");
  if (hull === 2)
    for (const s of [-1, 1])
      m.quad(
        [s * 0.89, 0.71, 2.15],
        [s * 0.89, 1.52, 2.41],
        [s * 0.89, 1.52, 2.77],
        [s * 0.89, 0.69, 2.61],
        lighter(paint, 0.96),
      );
  if (hull === 1) m.box(0, 1.21, 2.15, 1.92, 0.12, 0.24, ivory);
  const mesh = m.build();
  if (ghost) {
    mesh.material.color.set("#66e8ff");
    mesh.material.transparent = true;
    mesh.material.opacity = 0.29;
    mesh.material.depthWrite = false;
    mesh.material.side = T.FrontSide;
  }
  model.add(mesh);
  if (detail && !ghost) {
    const label = lettering("72", ivory, "transparent", 1.65, 0.54);
    label.rotation.x = -1.145;
    label.position.set(0, 1.295, 0.89);
    model.add(label);
    const brand = lettering(
      "RIOT   //   MARINE",
      ivory,
      "transparent",
      1.31,
      0.29,
    );
    brand.rotation.x = -Math.PI / 2;
    brand.position.set(0, 1.144, 2.32);
    model.add(brand);
  }
  return model;
}
