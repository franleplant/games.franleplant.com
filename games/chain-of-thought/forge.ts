import * as T from "three";
import type { Parts } from "./models.ts";

export type P3 = [number, number, number];
export type Ring = [y: number, rx: number, rz: number, z?: number, x?: number];
export type Point = [x: number, y: number, z: number, width: number, height?: number];
const { sin, cos, PI } = Math;
export const tau = PI * 2;
export const sides = [-1, 1];

// Retain separate UVs either side of a wrapped contour, with one normal.
// Open panels can meet at a tip, so test the entire edge before smoothing.
export function joinSeam(g: T.BufferGeometry, width: number) {
  const { position: p, normal: n } = g.attributes;
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < p.count; i += width + 1) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + width);
    if (a.distanceToSquared(b) > 1e-12) return;
  }
  g.userData.wrapSegments = width;
  for (let i = 0; i < p.count; i += width + 1) {
    a.fromBufferAttribute(n, i);
    b.fromBufferAttribute(n, i + width);
    if (a.dot(b) <= 0) continue;
    a.add(b).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
    n.setXYZ(i + width, a.x, a.y, a.z);
  }
}

// Bake every indexed panel into the same joint mesh.
export function surface(
  p: Parts,
  color: number,
  uCount: number,
  vCount: number,
  shape: (u: number, v: number, i: number, j: number) => P3,
  detail: boolean | "straw" = false,
) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= vCount; j++)
    for (let i = 0; i <= uCount; i++) {
      const u = i / uCount,
        v = j / vCount;
      positions.push(...shape(u, v, i, j));
      uv.push(u, v);
      if (i && j) {
        const k = i + j * (uCount + 1),
          b = k - uCount - 1;
        index.push(b - 1, b, k, b - 1, k, k - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  joinSeam(g, uCount);
  p.add(g, color, 0, 0, 0);
  if (detail) p.pieces.at(-1)!.userData.detail = detail;
}

// Offset elliptical contours give the coat, calves and arms a weight-bearing axis.
export function form(p: Parts, color: number, rings: Ring[], n = 14, fold = 0, brocade = false) {
  surface(
    p,
    color,
    n,
    rings.length - 1,
    (u, v, _i, j) => {
      const [y, rx, rz, z = 0, x = 0] = rings[j],
        a = u * tau;
      const r = 1 + fold * (cos(7 * a + v * 1.64) + 0.47 * sin(4 * a - v * 2.1));
      return [x + rx * sin(a) * r, y + fold * 0.046 * sin(a * 3 - v * 11), z + rz * cos(a) * r];
    },
    brocade,
  );
}

// A tapered curved sweep with a transported local frame for hair, cords and tusks.
export function line(p: Parts, color: number, knots: Point[], s = 1, facets = 6, div = 2) {
  const path = new T.CatmullRomCurve3(knots.map(([x, y, z]) => new T.Vector3(s * x, y, z)));
  const tangent = new T.Vector3(),
    right = new T.Vector3(1, 0, 0),
    normal = new T.Vector3(),
    point = new T.Vector3();
  const n = (knots.length - 1) * div;
  const curves = Array.from({ length: n + 1 }, (_, j) => {
    const t = j / n;
    path.getTangent(t, tangent);
    path.getPoint(t, point);
    if (j === 0 && Math.abs(tangent.x) > 0.85) right.set(0, 1, 0);
    right.addScaledVector(tangent, -right.dot(tangent)).normalize();
    normal.crossVectors(tangent, right);
    const k = Math.min(knots.length - 2, Math.floor(j / div)),
      w = j / div - k;
    const a = knots[k],
      b = knots[k + 1];
    const width = a[3] * (1 - w) + b[3] * w,
      height = (a[4] ?? a[3]) * (1 - w) + (b[4] ?? b[3]) * w;
    return {
      o: point.clone(),
      r: right.clone().multiplyScalar(width),
      h: normal.clone().multiplyScalar(height),
    };
  });
  surface(p, color, facets, n, (u, _v, _i, j) => {
    const { o, r, h } = curves[j],
      x = cos(u * tau),
      y = sin(u * tau);
    return [o.x + r.x * x + h.x * y, o.y + r.y * x + h.y * y, o.z + r.z * x + h.z * y];
  });
}

export function stud(
  p: Parts,
  c: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry = rx,
  rz = rx,
) {
  p.add(new T.IcosahedronGeometry(1).scale(rx, ry, rz), c, x, y, z);
}
export function loop(
  p: Parts,
  c: number,
  x: number,
  y: number,
  z: number,
  r: number,
  d: number,
  rx = 0,
  ry = 0,
) {
  const small = r < 0.08;
  p.add(new T.TorusGeometry(r, d, small ? 3 : 4, small ? 11 : 16), c, x, y, z, rx, ry);
}

// One shared texture atlas for brushed metal and gilded wave embroidery.
// The hem repeats around each garment in its own parameter space.
let finish: T.MeshPhongMaterial | undefined;
function brocade() {
  if (finish) return finish;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#f2efe6";
  c.fillRect(0, 0, 512, 512);
  let seed = 3397;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 32000; i++) {
    const x = rand() * 512,
      y = rand() * 512;
    c.fillStyle = i % 7 ? "#1d141223" : "#72512043";
    c.fillRect(x, y, 1 + rand() * 2, 1 + rand());
    if (i % 68 === 0) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + rand() * 51, y - 11 * rand());
      c.strokeStyle = "#36190758";
      c.lineWidth = rand() * 1.42;
      c.stroke();
    }
  }
  for (let j = -1; j < 8; j++)
    for (let i = -1; i < 9; i++) {
      const x = i * 64 + (j % 2) * 32,
        y = 35 + j * 31;
      c.beginPath();
      c.arc(x, y, 43, PI, 2 * PI);
      c.fillStyle = i % 2 ? "#dcd1b9" : "#ece4d7";
      c.fill();
      for (const r of [10, 18, 24, 27, 39, 43]) {
        c.beginPath();
        c.arc(x, y, r, PI, 2 * PI);
        c.strokeStyle = r === 43 ? "#432c1b" : "#8f6332";
        c.lineWidth = r === 43 ? 3 : 1.7;
        c.stroke();
      }
    }
  for (let i = 0; i < 512; i += 3) {
    c.fillStyle = "#27160710";
    c.fillRect(i, 0, 1, 512);
    c.fillRect(0, i, 512, 1);
  }
  // A wicker weave along the cone, with alternating split bamboo strips.
  c.fillStyle = "#584337";
  c.fillRect(0, 256, 512, 128);
  for (let i = 0; i < 512; i += 6)
    for (let j = 256; j < 384; j += 5) {
      c.fillStyle = (i / 6 + (j - 256) / 5) % 2 ? "#c2ad91" : "#9c8262";
      c.fillRect(i + 1, j, 5, 4);
      c.fillStyle = rand() > 0.23 ? "#edd7b6" : "#846e5c";
      c.fillRect(i + 1, j + 1, 5, 1);
    }
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  finish = new T.MeshPhongMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.006,
    side: T.DoubleSide,
    specular: 0x353332,
    shininess: 32,
  });
  return finish;
}

// Approximate ambient occlusion in the joint's rest space. Splat the local
// relief into three paired depth maps and test both directions along each
// axis. A two-sided sheet is only enclosed where *both* sides are covered.
// This is done once per prefab, so shading stays attached to the moving
// geometry without sampling the depth buffer during combat or in reflections.
const cells = 72,
  near = new Float32Array(cells * cells),
  far = new Float32Array(cells * cells);
function recesses(g: T.BufferGeometry) {
  const { position, normal } = g.attributes;
  const n = position.count,
    v = position.array,
    dirs = normal.array;
  const coverage = new Float32Array(n);
  const tile = new Uint16Array(n);
  const bounds = new T.Box3().setFromBufferAttribute(position as T.BufferAttribute);
  const min = bounds.min.toArray();
  const scale = Math.min(
    64,
    (cells - 2) / Math.max(...bounds.getSize(new T.Vector3()).toArray()),
  );
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3,
      w = (d + 2) % 3;
    near.fill(Infinity);
    far.fill(-Infinity);
    for (let i = 0; i < v.length; i += 3) {
      const s = Math.floor((v[i + u] - min[u]) * scale + 0.5),
        t = Math.floor((v[i + w] - min[w]) * scale + 0.5),
        k = s + cells * t,
        z = v[i + d];
      tile[i / 3] = k;
      near[k] = Math.min(near[k], z);
      far[k] = Math.max(far[k], z);
    }
    for (let i = 0; i < v.length; i += 3) {
      const k = tile[i / 3],
        z = v[i + d];
      const depth = Math.min(z - near[k], far[k] - z);
      coverage[i / 3] +=
        (0.17 + 0.49 * dirs[i + d] ** 2) * T.MathUtils.smoothstep(depth * scale, 0.08, 1.26);
    }
  }
  // A one-ring filter removes grid stipple, particularly on porcelain.
  // Index adjacency keeps the filter off nearby, disconnected ornament.
  const indices = g.index!.array;
  const sum = new Float32Array(n);
  const weight = new Uint16Array(n);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    sum[a] += coverage[b] + coverage[c];
    sum[b] += coverage[a] + coverage[c];
    sum[c] += coverage[a] + coverage[b];
    weight[a] += 2;
    weight[b] += 2;
    weight[c] += 2;
  }
  const ao = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const shade = (sum[i] + 2 * coverage[i]) / (weight[i] + 2);
    ao[i] = Math.round(255 * Math.min(1, shade));
  }
  g.setAttribute("recess", new T.BufferAttribute(ao, 1, true));
}

let maskFinish: T.MeshPhongMaterial | undefined;
let wicker: T.MeshPhongMaterial | undefined;
export function lacquered(p: Parts, mask = false) {
  const woven = p.pieces.some((g) => g.userData.detail === "straw");
  for (const g of p.pieces) {
    const uv = g.attributes.uv;
    const offset = g.userData.detail === "straw" ? 0.26 : g.userData.detail ? 0.51 : 0.01;
    const scale = offset > 0.5 ? 0.477 : 0.225;
    for (let i = 0; i < uv.count; i++) uv.setY(i, offset + scale * uv.getY(i));
  }
  const m = p.mesh();
  recesses(m.geometry);
  m.material = brocade();
  if (mask) {
    if (!maskFinish) {
      maskFinish = m.material.clone();
      maskFinish.shininess = 86;
      maskFinish.specular.setHex(0xa09286);
      maskFinish.bumpScale = 0.0014;
    }
    m.material = maskFinish;
  } else if (woven) {
    if (!wicker) {
      wicker = m.material.clone();
      wicker.shininess = 16;
      wicker.specular.setHex(0x151219);
      wicker.bumpScale = 0.023;
    }
    m.material = wicker;
  }
  return m;
}
