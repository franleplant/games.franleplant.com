import * as T from "three";
import { Batch, Model, bright, seed, tau } from "./world-mesh.ts";
import { haze } from "./world-props.ts";

function crown(group: T.Group) {
  const m = new Model();
  const shape = new T.Shape();
  shape.moveTo(-0.21, -0.103);
  shape.lineTo(-0.29, 0.11);
  shape.lineTo(-0.132, 0.02);
  shape.lineTo(0, 0.179);
  shape.lineTo(0.132, 0.02);
  shape.lineTo(0.29, 0.11);
  shape.lineTo(0.21, -0.103);
  shape.closePath();
  const gold = new T.ExtrudeGeometry(shape, {
    depth: 0.039,
    bevelSegments: 2,
    bevelThickness: 0.013,
    bevelSize: 0.012,
  });
  m.add(gold, [0, 0, 0], [1.1, 1.12, 1], 0xab5220);
  m.add(gold, [0, 0, 0.022], [1.03, 1.04, 1], 0xfff9a2);
  m.add(gold, [0, 0, 0.041], [0.946, 0.9, 1], 0xffb410);
  m.box([0, -0.121, 0.059], [0.471, 0.043, 0.045], 0xff8b05, 0.015);
  m.box([0, -0.102, 0.081], [0.468, 0.016, 0.02], 0xffef87);
  for (const s of [-1, 0, 1]) {
    const y = s === 0 ? 0.196 : 0.122;
    m.oval([s * 0.304, y, 0.028], [0.046, 0.046, 0.046], 0xffb51c, undefined, true);
    m.oval([s * 0.304 - 0.01, y + 0.012, 0.062], [0.019, 0.019, 0.013], 0xfffbcd, undefined, true);
    m.oval([s * 0.149, -0.048, 0.11], [0.025, 0.025, 0.019], 0xfffa9e, undefined, true);
  }
  m.box([0, -0.003, 0.112], [0.124, 0.124, 0.028], 0xfff5b6, 0.017, [0, 0, tau / 8]);
  m.box([0, -0.003, 0.129], [0.086, 0.086, 0.028], 0xe31f56, 0.016, [0, 0, tau / 8]);
  m.oval([-0.014, 0.015, 0.151], [0.015, 0.014, 0.009], 0xffffec);
  return m.build(group, bright, false);
}

function dais(group: T.Group) {
  const m = new Model();
  const bands = [
    [0, 0.59, 0.425, 0.469, 0x126071],
    [0.56, 0.62, 0.493, 0.493, 0xf7a51d],
    [0.62, 0.705, 0.53, 0.53, 0x163357],
    [0.705, 0.75, 0.5, 0.49, 0xffc63a],
    [0.75, 0.78, 0.456, 0.456, 0x00898c],
    [0.78, 0.795, 0.38, 0.38, 0x285478],
  ];
  for (const [lo, hi, r, t, c] of bands) m.rod([0, lo, 0], [0, hi, 0], r, c, t, 32);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    m.box([0.473 * Math.sin(a), 0.36, 0.473 * Math.cos(a)], [0.1, 0.1, 0.025], 0xffdc53, 0.014, [
      0,
      a,
      tau / 8,
    ]);
  }
  const podium = m.build(group);
  podium.castShadow = false;
  return podium;
}

function vignette(group: T.Group) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!,
    grad = ctx.createRadialGradient(128, 141, 17, 128, 141, 164);
  grad.addColorStop(0, "#00123a00");
  grad.addColorStop(0.42, "#04113b72");
  grad.addColorStop(1, "#06082fd9");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false }),
  );
  mesh.renderOrder = 20;
  group.add(mesh);
  return mesh;
}

export function victory(scene: T.Scene) {
  const group = new T.Group(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 65);
  const podium = dais(group),
    jewel = crown(group),
    shade = vignette(group);
  const gold = new Batch(group, new T.BoxGeometry(), new T.MeshBasicMaterial(), 126);
  const light = new Batch(group, new T.PlaneGeometry(), haze(), 3);
  Object.assign(light.material, { blending: T.AdditiveBlending, opacity: 0.65 });
  const stars = new Batch(group, new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 40);
  const rand = seed(4128);
  const pieces = Array.from({ length: 126 }, (_, i) => ({
    angle: rand() * tau,
    radius: 0.78 + rand() * 2.45,
    spin: rand() * 9 + 4,
    offset: rand(),
    color: [0xffba14, 0xffef79, 0xffe7bb, 0xff6022, 0x53ffd0][i % 5],
  }));
  scene.add(group);

  // Keep the gameplay camera intact, including its asymmetric HUD insets.
  return (
    play: T.OrthographicCamera,
    root: T.Group | undefined,
    elapsed: number,
    reduced: boolean,
    longEars: boolean,
  ) => {
    group.visible = !!root && elapsed > 0.6;
    if (!group.visible || !root) return play;
    const t = elapsed - 0.6;
    const rise = reduced ? 1 : T.MathUtils.smootherstep(t, 0, 0.94);
    const zoom = reduced ? 1 : T.MathUtils.smootherstep(t, 0, 1.18);
    const { x, z } = root.position;
    group.position.set(x, 0, z);
    podium.scale.y = rise;
    root.position.y += 0.795 * rise;
    const pitch = T.MathUtils.lerp(tau / 6, 0.713, zoom);
    const cx = T.MathUtils.lerp(6, x, zoom),
      cz = T.MathUtils.lerp(5, z, zoom),
      cy = 1.64 * zoom;
    const aspect = (play.right - play.left) / (play.top - play.bottom);
    const span = T.MathUtils.lerp(play.top - play.bottom, 5.17, zoom);
    const offset = T.MathUtils.lerp((play.top + play.bottom) / 2, span * 0.05, zoom);
    camera.position.set(cx, cy + 25 * Math.sin(pitch), cz + 25 * Math.cos(pitch));
    camera.lookAt(cx, cy, cz);
    camera.left = -span * aspect * 0.5;
    camera.right = -camera.left;
    camera.top = span * 0.5 + offset;
    camera.bottom = offset - span * 0.5;
    camera.updateProjectionMatrix();
    shade.quaternion.copy(camera.quaternion);
    shade.position.set(cx - x, cy + offset * Math.cos(pitch), cz - z - offset * Math.sin(pitch));
    shade.scale.set(span * aspect, span, 1);
    shade.material.opacity = zoom;

    const show = reduced ? 1 : T.MathUtils.smoothstep(t, 0.64, 1.03);
    const bounce = reduced ? 0 : 0.17 * Math.max(0, Math.sin(elapsed * 9));
    const y = 0.795 * rise + (longEars ? 1.68 : 1.52) + bounce;
    jewel.position.set(0, y, -0.25);
    jewel.rotation.set(-pitch, reduced ? 0 : 0.23 * Math.sin(t * 4), reduced ? 0 : 0.087 * Math.sin(3 * t));
    jewel.scale.setScalar(show * (1 + 0.18 * Math.sin(show * tau * 0.5)));
    gold.count = stars.count = light.count = 0;
    if (show > 0) {
      light.put(0, y, -0.35, 1.51 * show, 1.25 * show, 1.25 * show, 0xffad19, 0, -pitch);
      light.put(0, 0.72, 0, 1.95 * show, 1.9 * show, 1.9 * show, 0xffac2a, 0, -pitch);
    }
    if (!reduced && show > 0) {
      for (let i = 0; i < 10; i++) {
        const a = i * 2.39 + t * 0.55,
          s = 0.023 * show * (1 + Math.sin(11 * t + i * 4));
        const dx = 0.51 * Math.cos(a),
          dy = 0.26 * Math.sin(a);
        stars.put(dx, y + dy, -0.25, s, s * 2.35, s, 0xfffa92, 0, -pitch);
        stars.put(dx, y + dy, -0.25, s * 2.05, s, s, 0xfffae3, 0, -pitch);
      }
      for (const { angle, radius, spin, offset, color } of pieces) {
        const h = (t * 0.43 + offset) % 1;
        const dx = radius * Math.cos(angle) + 0.18 * Math.sin(t * 3 + spin),
          dz = radius * Math.sin(angle);
        if (Math.abs(dx) < 0.48) continue;
        const size = 0.043 * show * (0.53 + offset);
        gold.put(dx, h * -4.3 + 4.8, dz, size, size * 2.1, 0.01, color, angle, t * spin, t * spin * 0.61);
      }
    }
    return camera;
  };
}
