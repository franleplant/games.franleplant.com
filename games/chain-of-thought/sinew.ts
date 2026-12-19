import * as T from "three";

const rows = 28,
  facets = 28,
  vertices = (rows + 1) * facets;
const { sin, cos, PI } = Math;
const vec = () => new T.Vector3();

// Overlapping lamellae use the hide as a cage. Each vertex remembers its
// four bracketing samples, lift off the skin and bevel. The geometry shares
// the same buffers and draw as the living tendons underneath it.
function lamellae(hand: number, indices: number[]) {
  const slots: {
    a: number;
    b: number;
    f: number;
    g: number;
    z: number;
    curl: number;
    edge: number;
    u: number;
    v: number;
    ink: T.Color;
  }[] = [];
  if (!hand) return slots;
  function plate(
    ring: number,
    meridian: number,
    length: number,
    span: number,
    crest: boolean,
    reverse: boolean,
  ) {
    const width = 6,
      rows = 5;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        tip = i === rows;
      for (let j = 0; j <= width; j++) {
        const u = j / width,
          x = 2 * u - 1;
        const q = x * x;
        const w = span * (0.77 + 0.26 * sin(PI * t) - 0.12 * t);
        const v = tip ? 0.91 : t;
        const r = ring + length * (v - 0.33 * q + 0.145 * (1 - Math.abs(x))) * (reverse ? -1 : 1);
        const d = (meridian + w * x + 0.44 * (v - 0.5)) * hand + facets;
        const row = Math.floor(r),
          col = Math.floor(d);
        const a = row * facets + (col % facets),
          b = row * facets + ((col + 1) % facets);
        const lip = i === rows - 1;
        const edge = j === 0 || j === width;
        const relief = tip
          ? -0.031
          : edge
            ? -0.007
            : 0.008 +
              (0.041 + (crest ? 0.103 : 0.063) * (1 - q)) * (0.36 + 0.64 * t) +
              0.038 * (1 - Math.abs(x));
        const ink = new T.Color(
          tip
            ? 0x071323
            : lip
              ? crest
                ? 0xf6bd54
                : 0x8fcbab
              : edge
                ? 0x16302e
                : crest
                  ? 0x154455
                  : 0x197266,
        );
        if (crest && j === 3 && !tip) ink.lerp(new T.Color(0xe1b557), 0.45);
        ink.multiplyScalar(0.66 + 0.28 * t + 0.21 * (1 - q));
        const k = vertices + slots.length;
        if (i && j) {
          const n = k - width - 1;
          if (hand > 0 !== reverse) indices.push(n - 1, n, k, n - 1, k, k - 1);
          else indices.push(n - 1, k, n, n - 1, k - 1, k);
        }
        slots.push({
          a,
          b,
          f: d - col,
          g: r - row,
          z: relief,
          curl: (reverse ? -1 : 1) * (tip ? 1 : lip ? 0.36 : -0.26),
          edge: x * (edge ? 0.72 : 0.33) * hand,
          u,
          v: t,
          ink,
        });
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    plate(24.92 - i * 2.29, -2.85, 3.8, 2.64, true, true);
    for (const j of [-1, 1]) plate(25.43 - i * 2.27, -2.63 + j * 4.38, 3.03, 2.62, false, true);
  }
  for (let i = 0; i < 3; i++) {
    plate(2.35 + i * 2.12, 5.6, 3.35, 3.21, true, false);
    plate(2.13 + i * 2.12, 1.19, 3.25, 2.69, false, false);
  }
  return slots;
}

// Ring skin swept over two bones. The flexor and extensor ridges follow
// the moving hinge and the muscle bellies shorten and swell under load.
export function sinew(parent: T.Group, hand = 0) {
  const throat = !hand;
  const skin = new T.BufferGeometry(),
    indices: number[] = [];
  const plates = lamellae(hand, indices),
    count = vertices + plates.length;
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const normal = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const tint = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2);
  const cx = new Float32Array(facets),
    cy = new Float32Array(facets);
  // Stagger the borders of the small arm scales around the extensors.
  // The relief stretches with the muscle, while the wrist collars stay
  // round. Precompute the grooves so the pose loop only samples them.
  const relief = new Float32Array(vertices),
    tendon = new Float32Array(facets);
  const color = new T.Color();
  const insertion = new Float32Array(vertices),
    flexor = new Float32Array(vertices),
    extensor = new Float32Array(vertices);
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
      if (hand) {
        const u = i / 14;
        const angle = a * hand;
        // The triceps runs past the biceps toward the olecranon. Two
        // extensor heads turn into taut parallel cords at the wrist.
        if (u <= 1) {
          insertion[k] =
            0.072 *
            Math.exp(-((u - 0.2) ** 2) / 0.066) *
            Math.max(0, Math.cos(angle - 1.12)) ** 4;
          flexor[k] =
            0.148 * Math.sin(u * PI) ** 2 * Math.max(0, Math.cos(angle + 0.62 + 0.51 * u)) ** 3;
          extensor[k] =
            0.097 *
            Math.sin(u ** 1.2 * PI) ** 2 *
            Math.max(0, Math.cos(angle - 2.12 - 0.38 * u)) ** 2;
        } else {
          const s = u - 1;
          const b = Math.sin(s ** 0.78 * PI) ** 2;
          const phi = angle + 0.73 + 0.41 * s;
          insertion[k] =
            (0.019 + 0.033 * b) *
            Math.max(0, Math.cos(phi * 3.01)) ** 3 *
            Math.cos((s - 0.5) * PI);
          flexor[k] = 0.079 * b * Math.max(0, Math.cos(phi - 2.2)) ** 2;
          extensor[k] = 0.071 * b * Math.max(0, Math.cos(phi + 0.51)) ** 4;
        }
      }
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
  for (let i = 0; i < plates.length; i++) {
    const p = plates[i];
    tint.setXYZ(vertices + i, p.ink.r, p.ink.g, p.ink.b);
    uv.setXY(vertices + i, p.u, p.v);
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
  const transverse = vec(),
    tangent = vec(),
    out = vec(),
    sample = vec();
  return (a: T.Vector3, b: T.Vector3, c: T.Vector3, flex: number, breath: number, twist = 0) => {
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
      if (hand && i > 14) {
        side.applyAxisAngle(dir, (hand * twist) / 14);
        across.crossVectors(dir, side);
      }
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
      const compressionPulse = hand ? Math.max(0, breath) * (i / rows) ** 2 : 0;
      for (let j = 0; j < facets; j++) {
        const k = i * facets + j;
        const radius =
          r * (1 + relief[k] + tendon[j] * tension) +
          insertion[k] +
          flexor[k] * (0.23 + 0.77 * flex) +
          extensor[k] * (1.24 - flex * 0.65 + compressionPulse);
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
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i],
        a = p.a,
        b = p.b;
      const aa = a + facets,
        bb = b + facets;
      const w = (1 - p.f) * (1 - p.g),
        x = p.f * (1 - p.g),
        y = (1 - p.f) * p.g,
        z = p.f * p.g;
      origin.fromBufferAttribute(pos, a).multiplyScalar(w);
      origin.addScaledVector(sample.fromBufferAttribute(pos, b), x);
      origin.addScaledVector(sample.fromBufferAttribute(pos, aa), y);
      origin.addScaledVector(sample.fromBufferAttribute(pos, bb), z);
      out.fromBufferAttribute(normal, a).multiplyScalar(w);
      out.addScaledVector(sample.fromBufferAttribute(normal, b), x);
      out.addScaledVector(sample.fromBufferAttribute(normal, aa), y);
      out.addScaledVector(sample.fromBufferAttribute(normal, bb), z).normalize();
      transverse.fromBufferAttribute(pos, b).sub(sample.fromBufferAttribute(pos, a)).normalize();
      tangent.fromBufferAttribute(pos, aa).sub(sample.fromBufferAttribute(pos, a)).normalize();
      origin.addScaledVector(out, p.z * (0.89 + 0.25 * flex));
      out.addScaledVector(transverse, p.edge).addScaledVector(tangent, p.curl).normalize();
      pos.setXYZ(vertices + i, origin.x, origin.y, origin.z);
      normal.setXYZ(vertices + i, out.x, out.y, out.z);
    }
    pos.needsUpdate = true;
    normal.needsUpdate = true;
  };
}
