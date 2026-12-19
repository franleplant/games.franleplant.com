import * as T from "three";

const rows = 28,
  facets = 28,
  vertices = (rows + 1) * facets;
const { sin, cos, PI } = Math;
const vec = () => new T.Vector3();

// Ring skin swept over two bones. The flexor and extensor ridges follow
// the moving hinge and the muscle bellies shorten and swell under load.
export function sinew(parent: T.Group, throat = false) {
  const skin = new T.BufferGeometry(),
    indices: number[] = [];
  const pos = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const normal = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const tint = new T.BufferAttribute(new Float32Array(vertices * 3), 3);
  const uv = new T.BufferAttribute(new Float32Array(vertices * 2), 2);
  const cx = new Float32Array(facets),
    cy = new Float32Array(facets);
  // Stagger the borders of the small arm scales around the extensors.
  // The relief stretches with the muscle, while the wrist collars stay
  // round. Precompute the grooves so the pose loop only samples them.
  const relief = new Float32Array(vertices),
    tendon = new Float32Array(facets);
  const color = new T.Color();
  for (let j = 0; j < facets; j++) {
    const a = (2 * PI * j) / facets;
    const cord = 1 + 0.045 * cos(5 * a) + 0.03 * cos(7 * a);
    tendon[j] = Math.max(0, cos(3 * a + 0.21)) ** 4 + 0.23 * cos(5 * a);
    cx[j] = cos(a) * cord;
    cy[j] = sin(a) * cord;
    for (let i = 0; i <= rows; i++) {
      const k = i * facets + j,
        next = i * facets + ((j + 1) % facets);
      if (i < rows) indices.push(k, next, k + facets, next, next + facets, k + facets);
      uv.setXY(k, j / facets, i / rows);
      const ring = throat ? i % 5 === 1 : i === 24 || i === 26;
      const shade = throat ? 0x155456 : i < 13 ? 0x135252 : 0x176966;
      const fillet = (j + 2 * Math.floor(i / 4)) % 4;
      const band = (i + (fillet === 0 ? 1 : 0)) % 4;
      const tiled = !throat && i > 2 && i < 23;
      relief[k] = tiled ? 0.038 * band * (1 - Math.abs(fillet - 2) * 0.41) - 0.021 : 0;
      color.setHex(
        ring ? 0xf3ac44 : tiled && band === 0 ? 0x103440 : j % 5 === 0 ? 0x42978b : shade,
      );
      color.multiplyScalar(0.76 + 0.21 * cos(3 * a + i * 0.17) + 0.08 * sin(7 * a + i * 0.22));
      if (tiled) color.multiplyScalar(0.67 + 0.15 * band);
      tint.setXYZ(k, color.r, color.g, color.b);
    }
  }
  skin.setAttribute("position", pos);
  skin.setAttribute("normal", normal);
  skin.setAttribute("color", tint);
  skin.setAttribute("uv", uv);
  skin.setIndex(indices);
  const mesh = new T.Mesh(skin, new T.MeshPhongMaterial({ vertexColors: true }));
  mesh.frustumCulled = false;
  parent.add(mesh);
  const origin = vec(),
    dir = vec(),
    side = vec(),
    across = vec(),
    first = vec(),
    last = vec(),
    mid = vec();
  return (a: T.Vector3, b: T.Vector3, c: T.Vector3, flex: number, breath: number) => {
    first.subVectors(b, a);
    last.subVectors(c, b);
    const compression = 1 - Math.min(1, first.length() / 1.91);
    const strain = Math.min(1, Math.max(0, last.length() / 1.85 - 1));
    mid.subVectors(c, a).multiplyScalar(0.53);
    side.set(0, 1, 0);
    for (let i = 0; i <= rows; i++) {
      const upper = i <= rows / 2;
      const t = (2 * i) / rows - (upper ? 0 : 1);
      const from = upper ? a : b,
        segment = upper ? first : last;
      const v0 = upper ? first : mid,
        v1 = upper ? mid : last;
      origin
        .copy(from)
        .addScaledVector(segment, t * t * (3 - 2 * t))
        .addScaledVector(v0, t * (1 - t) ** 2)
        .addScaledVector(v1, t * t * (t - 1));
      dir
        .copy(segment)
        .multiplyScalar(6 * t * (1 - t))
        .addScaledVector(v0, 1 + t * (3 * t - 4))
        .addScaledVector(v1, t * (3 * t - 2))
        .normalize();
      // Parallel transport avoids the twist discontinuity at a vertical wrist.
      side.addScaledVector(dir, -side.dot(dir));
      if (side.lengthSq() < 0.001) side.set(1, 0, 0).addScaledVector(dir, -dir.x);
      side.normalize();
      across.crossVectors(dir, side);
      const belly = sin(PI * t) ** 2;
      const surge = cos(0.34 * i - flex),
        wave = sin(0.34 * i - flex);
      const collar = Math.min(1, i / 8);
      const r = throat
        ? 0.82 +
          0.15 * sin((i * PI) / rows) +
          0.065 * cos(i * 1.257) +
          breath * (0.133 + 0.123 * surge) * collar
        : upper
          ? 0.45 - 0.16 * t + (0.102 + 0.162 * flex + 0.093 * compression) * belly
          : 0.29 -
            0.079 * t +
            (0.092 + 0.145 * flex - 0.081 * strain) * sin(PI * t ** 0.72) ** 2 +
            (i === 24 || i === 26 ? 0.044 : 0);
      // The local flank normal has a longitudinal component proportional
      // to the slope of the belly. Computing this once per ring avoids a
      // second pass over the triangles and keeps glints smooth as it moves.
      const slope = throat
        ? 0.11 * sin(i * 1.257) + 0.076 * wave * breath
        : upper
          ? (0.16 - PI * (0.102 + 0.162 * flex) * sin(2 * t * PI)) * 0.535
          : (0.079 -
              PI *
                (0.092 + 0.145 * flex) *
                sin(2 * PI * t ** 0.72) *
                0.72 *
                Math.max(0.08, t) ** -0.28) *
            0.54;
      const tension = throat ? breath * 0.097 * collar : (0.039 + 0.117 * flex) * belly;
      for (let j = 0; j < facets; j++) {
        const k = i * facets + j;
        const radius = r * (1 + relief[k] + tendon[j] * tension);
        const x = cx[j] * radius * (throat ? 0.95 : 1 + flex * 0.065),
          y = cy[j] * radius * (throat ? 1.05 : 0.94);
        const tilt = slope + 1.6 * relief[k];
        normal.setXYZ(
          k,
          side.x * cx[j] + across.x * cy[j] + dir.x * tilt,
          side.y * cx[j] + across.y * cy[j] + dir.y * tilt,
          side.z * cx[j] + across.z * cy[j] + dir.z * tilt,
        );
        pos.setXYZ(
          k,
          origin.x + side.x * x + across.x * y,
          origin.y + side.y * x + across.y * y,
          origin.z + side.z * x + across.z * y,
        );
      }
    }
    pos.needsUpdate = true;
    normal.needsUpdate = true;
  };
}
