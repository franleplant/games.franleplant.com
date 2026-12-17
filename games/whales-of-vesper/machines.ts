import * as T from "three";
import {
  Craft,
  v,
  group,
  PI,
  tau,
  glow,
  ink,
  bone,
  lemon,
  teal,
  sea,
  wood,
  brass,
  red,
  iron,
  slate,
  gold,
  plane,
  paint,
} from "./craft.ts";
import { mirrorTarget, type Prop } from "./world.ts";
import type { Voyage } from "./game.ts";
const aqua = 0x8effff,
  rose = 0xff5631;
function gear(b: Craft, x: number, y: number, z: number, size: number, n: number) {
  b.ring(gold, x, y, z, size);
  b.ring(brass, x, y, z, size * 0.83);
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n;
    b.box(
      i % 2 ? gold : brass,
      x + size * Math.cos(a),
      y + size * Math.sin(a),
      z,
      0.21 * size,
      0.13 * size,
      0.11 * size,
      0,
      a,
    );
    if (i % 3 === 0)
      b.box(
        gold,
        x + 0.4 * size * Math.cos(a),
        y + 0.4 * size * Math.sin(a),
        z,
        0.88 * size,
        0.057 * size,
        0.074 * size,
        0,
        a,
      );
  }
}
function mechanical(b: Craft, q: Prop, rotor: Craft) {
  const { kind } = q;
  if (kind === "bell") {
    for (let i = 0; i <= q.value; i++)
      b.add("leaf", lemon, 0.36 * (i - q.value / 2), 1.29, 0, 0.118, 0.24, 0.12, 0, 0, 0, true);
    b.rod(iron, 0, 4.6, 0, 0.038, 6);
    b.ring(brass, 0, 0.92, 0, 0.25);
    rotor.add("bell", gold, 0, -0.04, 0, 0.77, 1.32, 0.77);
    rotor.add("bell", brass, 0, -0.58, 0, 0.92, 0.25, 0.92);
    for (const h of [-0.66, -0.42, 0.45, 0.58])
      rotor.rod(h < 0 ? lemon : brass, 0, h, 0, h < 0 ? 0.885 : 0.5, 0.08, h === -0.42);
    rotor.add("ball", ink, 0, -0.72, 0, 0.78, 0.076, 0.78);
    rotor.add("ball", gold, 0, -0.82, 0, 0.22);
    rotor.ring(aqua, 0, 0, 0, 1.09, false, true, true);
    return;
  }
  if (kind === "hook") {
    for (let i = 0; i < 3; i++)
      rotor.ring(i === 1 ? aqua : gold, 0, 0, 0, 0.83 + i * 0.143, false, i === 1);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      rotor.box(brass, Math.sin(a), Math.cos(a), 0, 0.144, 0.46, 0.22, 0, -a);
    }
    rotor.add("leaf", aqua, 0, 0, 0, 0.27, 0.55, 0.27, 0, 0, 0, true);
    b.rod(gold, 0, -2.31, 0, 0.036, 2.44);
    b.ring(teal, 0, -3.63, 0, 1.26, true);
    b.ring(lemon, 0, -3.62, 0, 1.03, true, true, true);
    return;
  }
  if (kind === "cut") {
    rotor.add("leaf", rose, 0, 0, 0, 0.51, 0.91, 0.54, 0, 0, 0, true);
    gear(b, 0, 0, 0, 0.89, 15);
    return;
  }
  if (kind === "whale") return;
  if (kind === "exit") {
    for (let k of [-1, 1]) {
      b.rod(iron, 1.99 * k, 1.4, -0.75, 0.18, 5.1);
      for (let i = 0; i < 5; i++) b.rod(gold, 1.99 * k, i - 0.74, -0.75, 0.22, 0.094);
    }
    b.box(teal, 0, 3.98, -0.75, 4.5, 0.32, 2.7);
    b.box(gold, 0, 3.71, -0.75, 4.54, 0.17, 2.74);
    b.ring(brass, 0, 4.74, -0.75, 0.74);
    b.rod(ink, 0, 8, -0.75, 0.056, 6.29);
  }
  const big = ["tuner", "prism", "exit"].includes(kind);
  b.add("cap", iron, 0, -0.96, 0, big ? 0.92 : 0.69, 0.32, big ? 0.92 : 0.69);
  b.rod(teal, 0, -0.55, 0, 0.4, 0.83);
  b.rod(brass, 0, -0.34, 0, 0.46, 0.26);
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8;
    b.rod(gold, 0.4 * Math.sin(a), -0.56, 0.4 * Math.cos(a), 0.042, 0.64);
  }
  b.rod(ink, 0, -0.159, 0, 0.52, 0.19);
  b.rod(lemon, 0, -0.046, 0, 0.5, 0.038, true);
  switch (kind) {
    case "radio":
    case "record":
      b.box(wood, 0, 0.21, 0, 1.23, 0.5, 0.62);
      b.box(ink, 0, 0.22, 0.28, 1.14, 0.4, 0.11);
      for (let i = 0; i < 10; i++) b.box(gold, -0.49 + i * 0.049, 0.22, 0.35, 0.02, 0.29, 0.038);
      for (let i = 0; i < 2; i++)
        b.add("rod", i ? gold : sea, 0.2 + i * 0.21, 0.22, 0.37, 0.075, 0.12, 0.075, PI / 2);
      rotor.add("disc", ink, 0, 0.49, 0, 0.445, 0.044, 0.445);
      rotor.ring(lemon, 0, 0.52, 0, 0.24, true, true);
      for (let i = 0; i < 7; i++) rotor.ring(brass, 0, 0.516, 0, 0.23 + i * 0.028, true, false, true);
      rotor.add("leaf", aqua, 0, 0.71, 0, 0.108, 0.22, 0.108, 0, 0, 0, true);
      b.add("bell", gold, -0.54, 0.96, -0.21, 0.39, 0.92, 0.39, -2.33, 0, -0.64);
      b.rod(brass, -0.33, 0.5, -0.39, 0.065, 0.56);
      break;
    case "prism":
      b.rod(brass, 0, 0.51, 0, 0.127, 1.26);
      b.ring(brass, 0, 0.45, 0, 1.68, true);
      for (let i = 0; i < 32; i++) {
        const a = (i * PI) / 16;
        b.box(
          i % 4 ? gold : lemon,
          1.62 * Math.sin(a),
          0.45,
          1.62 * Math.cos(a),
          0.043,
          0.07,
          i % 4 ? 0.14 : 0.35,
          a,
        );
      }
      rotor.add("disc", teal, 0, 1.35, 0, 0.92, 0.33, 0.92, PI / 2);
      rotor.add("disc", aqua, 0, 1.35, 0.17, 0.84, 0.054, 0.84, PI / 2, 0, 0, true);
      rotor.ring(gold, 0, 1.35, 0.18, 0.93);
      rotor.add("cone", lemon, 0, 0.55, 1.35, 0.219, 0.5, 0.219, PI / 2, 0, 0, true);
      break;
    case "tuner":
      b.box(slate, 0, 0.25, -0.35, 1.26, 1.32, 0.68);
      b.add("disc", bone, 0, 0.25, 0, 0.66, 0.15, 0.66, PI / 2);
      gear(rotor, 0, 0.25, 0.19, 0.708, 24);
      rotor.box(iron, 0, 0.46, 0.15, 0.047, 0.59, 0.094);
      rotor.add("rod", red, 0.51, 0.25, 0.34, 0.093, 0.43, 0.093, PI / 2);
      break;
    case "socket":
    case "cell":
      b.rod(brass, 0, 0.066, 0, 0.4, 0.18);
      rotor.add("leaf", lemon, 0, 0.44, 0, 0.262, 0.6, 0.262, 0, 0, 0, true);
      for (let i = 0; i < 4; i++)
        rotor.rod(gold, 0.3 * Math.sin((i * PI) / 2), 0.47, 0.3 * Math.cos((i * PI) / 2), 0.038, 0.82);
      rotor.rod(gold, 0, 0.91, 0, 0.36, 0.13);
      break;
    default:
      b.box(ink, 0, 0.073, 0, 1.04, 0.25, 0.74);
      for (let i = 0; i < 2; i++) {
        b.box(brass, i ? 0.29 : -0.29, 0.236, 0, 0.16, 0.136, 0.54);
        rotor.box(gold, i ? 0.25 : -0.25, 0.52, 0, 0.056, 0.66, 0.084);
      }
      rotor.box(kind === "choice" ? [red, teal, lemon][q.value] : red, 0, 0.86, 0, 0.76, 0.156, 0.173);
      if (kind === "choice") {
        const t = paint(480, 128, (c) => {
          c.fillStyle = "#102533";
          c.fillRect(0, 0, 480, 128);
          c.strokeStyle = "#fdce81";
          c.lineWidth = 6;
          c.strokeRect(5, 5, 470, 118);
          c.fillStyle = "#ffe5ae";
          c.font = "bold 54px Georgia";
          c.textAlign = "center";
          c.fillText(["HOLD", "LAND", "FOLLOW"][q.value], 240, 82);
        });
        plane(b.parent, t, 0, 1.43, 0, 2.26, 0.61);
      }
  }
}
export function machines(scene: T.Scene, game: Voyage) {
  const parts = game.island.props.map((q) => {
    const root = group(scene, q.x, q.y, q.z),
      rotor = group(root);
    root.rotation.y = q.yaw;
    const b = new Craft(root),
      m = new Craft(rotor);
    mechanical(b, q, m);
    b.finish(false);
    m.finish(false);
    const g = glow(
      root,
      0,
      q.kind === "bell" || q.kind === "hook" ? 0 : 0.47,
      0.27,
      q.kind === "record" ? 0xffa75c : aqua,
      q.kind === "hook" ? 4 : 2,
    );
    const beam =
      q.kind === "prism"
        ? new T.Mesh(
            new T.CylinderGeometry(0.106, 0.106, 1, 8),
            new T.MeshBasicMaterial({ color: 0xffb02c, transparent: true, opacity: 0.95 }),
          )
        : null;
    if (beam) scene.add(beam);
    const tether =
      q.kind === "cut"
        ? new T.Mesh(
            new T.CylinderGeometry(0.128, 0.128, 1, 8),
            new T.MeshLambertMaterial({ color: brass }),
          )
        : undefined;
    if (tether) {
      const a = v(q.x, q.y, q.z),
        d = v(q.x * 0.26, 2.2, -37);
      tether.position.copy(a).lerp(d, 0.5);
      tether.scale.y = d.distanceTo(a);
      tether.quaternion.setFromUnitVectors(v(0, 1, 0), d.sub(a).normalize());
      scene.add(tether);
    }
    return (time: number, camera: T.Camera) => {
      const active = game.active(q),
        done = game.has(q.id);
      g.visible = active;
      g.material.opacity = 0.52 + 0.18 * Math.sin(time * 4);
      switch (q.kind) {
        case "cell":
          rotor.visible = !done;
          rotor.rotation.y = time;
          break;
        case "radio":
        case "record":
          rotor.rotation.y = time * 2;
          rotor.visible = !done;
          break;
        case "socket":
          rotor.visible = done;
          break;
        case "hook":
          rotor.quaternion.copy(camera.quaternion);
          root.visible = active;
          rotor.rotateZ(time * 0.5);
          break;
        case "cut":
          root.visible =
            !game.has(q.id[0]) &&
            !(game.chain.left > 0 && q.id[0] === game.chain.side && game.chain.next > q.value);
          tether!.visible = root.visible;
          rotor.visible = active;
          rotor.rotation.z = time * 3;
          break;
        case "prism": {
          const { angle, t } = mirrorTarget(game.island, q);
          const controlling = game.dial?.prop === q;
          rotor.rotation.y = done
            ? angle
            : controlling
              ? game.dial!.angle
              : angle + (q.id === "b" ? -1.85 : 2.45);
          const start = v(q.x, q.y + 1.35, q.z);
          const target = v(t.x, t.y + 1.35, t.z);
          if (!done && !(controlling && game.aligned))
            target.set(
              q.x + 17 * Math.sin(rotor.rotation.y),
              q.y + 1.35,
              q.z + 17 * Math.cos(rotor.rotation.y),
            );
          beam!.position.copy(start).lerp(target, 0.5);
          beam!.scale.y = start.distanceTo(target);
          beam!.quaternion.setFromUnitVectors(v(0, 1, 0), target.sub(start).normalize());
          break;
        }
        case "bell":
          root.visible = game.chapter !== 3 || game.has("eye");
          rotor.rotation.z = Math.sin(time * 2 + q.value) * 0.073;
          if (game.songNotes[game.song - 1] === q.value)
            rotor.rotation.z += Math.sin(time * 10) * game.fire * 0.7;
          break;
        case "tuner":
          rotor.rotation.z =
            game.dial?.prop === q ? -game.dial.angle * 0.074 : done ? -q.value * 0.074 : 0;
          break;
        default:
          rotor.rotation.x = done || (q.id === game.chain.side && game.chain.left > 0) ? -1 : 0.37;
      }
    };
  });
  return (t: number, c: T.Camera) => parts.forEach((f) => f(t, c));
}
export function key(scene: T.Scene) {
  const root = group(scene);
  const b = new Craft(root);
  // Lacquered receiver with a bifurcated aerial and a suspended moving compass
  b.add("ball", iron, 0.058, -0.179, 0.083, 0.105, 0.15, 0.138, -0.42);
  b.add("rod", teal, 0.13, -0.23, 0.19, 0.129, 0.246, 0.129, -0.91, 0, 0.42);
  for (let i = 0; i < 3; i++)
    b.add(
      "rod",
      i === 1 ? gold : brass,
      0.09,
      -0.168 + i * 0.015,
      0.128 - i * 0.014,
      0.123,
      0.016,
      0.123,
      -0.91,
      0,
      0.42,
    );
  for (let i = 0; i < 4; i++)
    b.add("ball", i % 2 ? wood : iron, -0.04, -0.133 + i * 0.033, -0.018, 0.053, 0.024, 0.062, -0.2);
  b.add("ball", wood, -0.065, -0.089, 0.062, 0.044, 0.077, 0.039, -0.3, 0, -0.53);
  b.add("disc", ink, 0, 0, -0.095, 0.108, 0.249, 0.108, PI / 2);
  for (let j = 0; j < 4; j++)
    b.add("disc", j % 2 ? brass : gold, 0, 0, -0.22 + j * 0.064, 0.115, 0.024, 0.115, PI / 2);
  b.add("disc", teal, 0, 0, 0.04, 0.105, 0.046, 0.105, PI / 2);
  b.add("disc", ink, 0, 0, 0.065, 0.091, 0.007, 0.091, PI / 2);
  b.ring(gold, 0, 0, 0.07, 0.097);
  b.ring(aqua, 0, 0, 0.07, 0.067, false, true, true);
  for (let i = 0; i < 36; i++) {
    const a = (i * PI) / 18;
    b.box(
      i % 3 ? bone : lemon,
      0.079 * Math.sin(a),
      0.079 * Math.cos(a),
      0.072,
      0.002,
      0.003 + (i % 3 ? 0.003 : 0.011),
      0.002,
      0,
      -a,
      0,
      true,
    );
  }
  for (let k of [-1, 1]) {
    b.line(brass, v(0.073 * k, 0, -0.17), v(k * 0.114, 0.11, -0.284), 0.024);
    b.line(gold, v(k * 0.114, 0.11, -0.284), v(k * 0.087, 0.15, -0.477), 0.016);
    b.add("leaf", aqua, 0.087 * k, 0.15, -0.477, 0.021, 0.044, 0.021, 0, 0, 0, true);
  }
  b.ring(gold, 0, 0.142, -0.369, 0.084);
  b.ring(aqua, 0, 0.142, -0.369, 0.068, false, true, true);
  const compass = group(root, 0, 0, 0.078),
    needle = new Craft(compass);
  needle.add("leaf", lemon, 0, 0.037, 0, 0.014, 0.045, 0.007, 0, 0, 0, true);
  needle.add("leaf", red, 0, -0.032, 0, 0.012, 0.035, 0.006);
  needle.add("ball", gold, 0, 0, 0.005, 0.012);
  b.finish(false);
  needle.finish(false);
  const l = glow(root, 0, 0.14, -0.43, aqua, 0.34);
  return { root, compass, l };
}
