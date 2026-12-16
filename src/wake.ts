import * as T from "three";
import { TAU, V, random } from "./mesh.ts";

function ribbon(parent: T.Scene, side: number) {
  const n = 30;
  const geom = new T.BufferGeometry(),
    idx = [];
  const pos = new T.BufferAttribute(new Float32Array(n * 6), 3);
  const rgba = new T.BufferAttribute(new Float32Array(n * 8), 4);
  const history = Array.from({ length: n }, () => V());
  for (let i = 0; i < n; i++) {
    const j = i * 2;
    if (i > 0) idx.push(j, j - 1, j + 1, j - 1, j - 2, j);
    for (let v = j; v < j + 2; v++) rgba.setXYZW(v, 0.94, 0.99, 1, (1 - i / n) ** 1.6);
  }
  geom.setAttribute("position", pos);
  geom.setAttribute("color", rgba);
  geom.setIndex(idx);
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geom, material);
  mesh.frustumCulled = false;
  parent.add(mesh);
  return function update(plane: T.Object3D, reset: boolean, power: number) {
    const v = history.pop()!;
    v.set(side * 4.23, 0.045, -0.12).applyMatrix4(plane.matrixWorld);
    if (reset) for (const p of history) p.copy(v);
    history.unshift(v);
    material.opacity = 0.44 + power * 0.53;
    for (let i = 0; i < n; i++) {
      const p = history[i],
        w = (0.051 + power * 0.115) * (1 - i / n);
      pos.setXYZ(2 * i, p.x - w, p.y - w * 0.36, p.z);
      pos.setXYZ(2 * i + 1, p.x + w, p.y + w * 0.36, p.z);
    }
    pos.needsUpdate = true;
  };
}
export function makeWake(scene: T.Scene, cam: T.Camera) {
  const rand = random(7819);
  const ribbons = [ribbon(scene, 1), ribbon(scene, -1)];
  const lines = new T.BufferGeometry();
  const pts = new T.BufferAttribute(new Float32Array(50 * 6), 3);
  lines.setAttribute("position", pts);
  const material = new T.LineBasicMaterial({
    color: 0xeeffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rush = new T.LineSegments(lines, material);
  rush.frustumCulled = false;
  cam.add(rush);
  const rays = Array.from({ length: 50 }, () => {
    const a = rand() * TAU;
    return [Math.cos(a) * 9, Math.sin(a) * 7, rand() * 60, rand() * 3 + 1];
  });
  return function update(plane: T.Object3D, reset: boolean, power: number, t: number) {
    plane.updateMatrixWorld();
    for (const trail of ribbons) trail(plane, reset, power);
    rush.visible = power > 0.03;
    if (!rush.visible) return;
    material.opacity = power * 0.66;
    rays.forEach(([x, y, start, len], i) => {
      const z = -7 - ((((start + 4096 - t * 78) % 24) + 24) % 24);
      pts.setXYZ(i * 2, x, y, z);
      pts.setXYZ(i * 2 + 1, x, y, z - len);
    });
    pts.needsUpdate = true;
  };
}
