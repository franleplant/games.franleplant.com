import * as T from "three";
import { Forms, halo } from "./forms.ts";

const ivory = 0xfff2d7,
  blush = 0xf7807d,
  ink = 0x301d35,
  gold = 0xffb51d;
const sash = [0xf42d32, 0x2684ed, 0xb443f9, 0xff951e];

export function rabbit(costume: number) {
  const red = sash[costume];
  const root = new T.Group();
  const torso = new Forms();
  torso.ball(0x175274, 0, 0.58, 0, 0.38, 0.46, 0.32);
  torso.ball(0x27b5b2, 0, 0.65, 0, 0.41, 0.34, 0.35);
  torso.ball(0xffe4b5, 0, 0.57, 0.18, 0.28, 0.29, 0.19);
  torso.ball(ivory, 0, 0.39, -0.35, 0.177);
  torso.ball(red, 0, 0.895, 0, 0.49, 0.2, 0.435);
  torso.ball(red, 0.04, 0.96, 0, 0.5, 0.158, 0.434, 0, 0, 0.08);
  torso.ball(gold, 0, 0.772, 0.41, 0.12);
  torso.ball(ink, 0, 0.737, 0.522, 0.025);
  torso.box(0x763629, 0, 0.61, -0.32, 0.45, 0.31, 0.16);
  torso.box(0xbd562a, 0, 0.67, -0.36, 0.46, 0.18, 0.16);
  torso.box(gold, 0, 0.61, -0.45, 0.09, 0.085, 0.04);
  root.add(torso.build());
  const head = new Forms();
  head.ball(ivory, 0, 0, 0, 0.65, 0.554, 0.587);
  const ears: T.Mesh[] = [],
    feet: T.Mesh[] = [],
    arms: T.Mesh[] = [];
  const face = new Forms();
  for (const sign of [-1, 1]) {
    head.ball(blush, sign * 0.413, -0.127, 0.463, 0.113, 0.058, 0.025, 0, sign * 0.59);
    face.ball(ink, sign * 0.267, 0, 0.522, 0.061, 0.089, 0.044, 0, sign * 0.37);
    face.ball(0xffffff, sign * 0.266 - 0.014, 0.031, 0.561, 0.017);
    head.ball(ink, sign * 0.039, -0.162, 0.584, 0.045, 0.011, 0.013, 0, 0, sign * 0.33);
    const ear = new Forms();
    ear.ball(ivory, 0, 0.446, 0, 0.19, 0.577, 0.147);
    ear.ball(0xff8f83, 0, 0.484, 0.061, 0.121, 0.435, 0.099);
    if (sign === 1) {
      ear.ball(0x55b715, 0.17, 0.28, 0, 0.17, 0.067, 0.068, 0, 0, 0.42);
      ear.ball(0x99d921, 0.083, 0.35, 0.027, 0.08, 0.15, 0.053, 0, 0, 0.36);
      ear.ball(red, 0.02, 0.229, 0.125, 0.105);
      ear.ball(gold, 0.02, 0.229, 0.196, 0.052);
    }
    const e = ear.build();
    e.position.set(sign * 0.249, 0.32, 0);
    e.rotation.z = sign * -0.195;
    ears.push(e);
    const leg = new Forms();
    leg.ball(0x68333b, 0, -0.172, 0.086, 0.148, 0.147, 0.215);
    leg.ball(0xa74929, 0, -0.116, 0, 0.16, 0.158, 0.159);
    leg.post(gold, 0, -0.053, 0, 0.165, 0.052);
    const foot = leg.build();
    foot.position.set(sign * 0.192, 0.32, 0);
    feet.push(foot);
    root.add(foot);
    const sleeve = new Forms();
    sleeve.ball(0x177d94, 0, -0.08, 0, 0.16, 0.186, 0.15);
    sleeve.ball(ivory, 0, -0.223, 0.024, 0.142, 0.153, 0.142);
    const arm = sleeve.build();
    arm.position.set(sign * 0.35, 0.782, 0);
    arm.rotation.z = sign * 0.26;
    arms.push(arm);
    root.add(arm);
  }
  head.ball(ink, 0, -0.089, 0.585, 0.049, 0.036, 0.028);
  head.box(ink, 0, -0.127, 0.584, 0.016, 0.071, 0.018);
  const skull = head.build(),
    eyes = face.build();
  skull.add(...ears, eyes);
  skull.position.y = 1.386;
  root.add(skull);
  const scarf = new Forms();
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    scarf.box(
      i === 8 ? 0xffda60 : red,
      0,
      0.064 * Math.sin(t * 6) - t * 0.18,
      -t,
      0.067 + i * 0.0006,
      0.215,
      0.148,
      0.3 * Math.cos(t * 6) - 0.18,
    );
  }
  const tail = scarf.build();
  tail.position.set(0.308, 0.909, -0.24);
  root.add(tail);
  function animate(time: number, walk: number, jump: number, land: number, title: boolean) {
    const step = Math.sin(time * 19) * walk;
    skull.rotation.z = 0.032 * Math.sin(time * 2.1) + (title ? 0.08 : 0);
    skull.rotation.x = title ? -0.067 : -0.014 + 0.144 * jump;
    eyes.scale.y = time % 4.5 < 0.13 ? 0.1 : 1;
    tail.rotation.x = 0.23 * Math.sin(time * 4) + walk * 0.41 + jump * 0.45;
    tail.rotation.y = -0.92 + walk * 0.62 + 0.14 * Math.cos(time * 3);
    root.scale.y = 1 + 0.021 * Math.sin(time * 3) - land * 0.17;
    root.rotation.x = walk * 0.14;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1;
      ears[i].rotation.x =
        (title ? -0.18 : 0.08) + 0.11 * Math.sin(time * 4 + i) - 0.234 * walk - 0.126 * jump;
      feet[i].rotation.x = sign * (step * 0.98 + jump);
      arms[i].rotation.z = sign * (0.32 + jump * 0.94);
      arms[i].rotation.x = sign * step * 0.74;
    }
  }
  return { root, animate };
}

export function butterfly() {
  const shape = new Forms();
  for (const sign of [-1, 1]) {
    shape.ball(0x013c78, sign * 0.26, 0.15, 0, 0.21, 0.36, 0.084, 0, 0, -sign * 0.73);
    shape.ball(0x09edff, sign * 0.25, 0.15, 0.036, 0.165, 0.292, 0.081, 0, 0, -sign * 0.73);
    shape.ball(0x0279f4, sign * 0.218, -0.154, 0, 0.213, 0.18, 0.089);
    shape.ball(0xffffff, sign * 0.279, -0.158, 0.078, 0.06);
  }
  shape.ball(0xffce44, 0, 0, 0.03, 0.068, 0.23, 0.064);
  const mesh = shape.build();
  mesh.add(halo(0x52faff, 2.6, 0.75));
  return mesh;
}

export function wisp() {
  const shape = new Forms();
  shape.bush(0x461174, 0, 0, 0, 0.53, 0.51, 0.48);
  shape.leaf(0x9223cf, 0.15, 0.38, 0, 0.32, 0.48, 0.33, 0, 0, -0.33);
  for (const sign of [-1, 1]) {
    shape.ball(0xff527a, sign * 0.176, 0.07, 0.42, 0.118, 0.062, 0.06, 0, 0, sign * 0.41);
    shape.leaf(0xe142bb, sign * 0.36, 0.29, 0, 0.13, 0.36, 0.17, 0, 0, -sign * 0.5);
  }
  const mesh = shape.build();
  mesh.add(halo(0xff41cf, 2.2, 0.5));
  return mesh;
}

export function bell() {
  const b = new Forms();
  b.ring(gold, 0, 0.76, 0, 0.15, 0.068, 0);
  b.post(gold, 0, 0.077, 0, 0.426, 0.903, 0.63, 24);
  b.ball(gold, 0, 0.451, 0, 0.442, 0.279, 0.442);
  b.post(0xffd851, 0, -0.402, 0, 0.62, 0.21, 0.763, 24);
  b.post(0xbd4614, 0, -0.508, 0, 0.672, 0.054, 0.65, 24);
  b.ring(0xfff08a, 0, -0.287, 0, 0.613, 0.035);
  b.ring(0xfff08a, 0, 0.36, 0, 0.471, 0.036);
  b.box(0xb94117, 0, 0.054, 0.533, 0.275, 0.275, 0.065, 0, 0, Math.PI / 4);
  b.box(0xffef7e, 0, 0.056, 0.56, 0.165, 0.165, 0.07, 0, 0, Math.PI / 4);
  b.ball(0xe5631d, 0, -0.623, 0, 0.19);
  b.post(0xfc3632, 0, -0.979, 0, 0.046, 0.53, 0.105);
  const mesh = b.build();
  mesh.add(halo(0xffc42d, 4, 0.5));
  return mesh;
}
