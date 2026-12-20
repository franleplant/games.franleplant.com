import * as T from "three";
import { tenouchi } from "./tenouchi-sculpt.ts";
import { sculpture } from "./sculpt.ts";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";

type Channels = [number, number, number, number];

export const digits = tenouchi.joints;
const fades = T.MathUtils.smoothstep;
const template = sculpture(tenouchi.mesh);
const palette = atob(tenouchi.skin);

// The entire palm, finger webs and opposing thumb are one surface. Each of
// the five finish layers shares the exact joint weights of the Blender rig.
export function fitGlove(p: Parts, s: number, c: Suit, ids: number[], wrist: number) {
  const g = template.clone();
  if (s < 0) {
    g.scale(-1, 1, 1);
    const faces = g.index!.array;
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i];
      faces[i] = faces[i + 1];
      faces[i + 1] = a;
    }
  }
  const tint = {
    Deerskin: c.fox ? 0x633041 : 0x513339,
    Shakudo: c.fox ? 0x421830 : 0x19203a,
    Bronze: c.fox ? 0x9d404b : 0xb77041,
    Palladium: c.fox ? 0xefba78 : 0x9198ac,
    Orichalcum: 0xf8c86d,
    Silk: c.silk,
  };
  p.add(g, 0, 0, 0, 0);
  const { color, position, normal, uv } = g.attributes;
  const dye = new T.Color();
  for (const name of Object.keys(tint) as Array<keyof typeof tint>) {
    const [start, count] = tenouchi.layers[name];
    dye.setHex(tint[name]);
    for (let i = start; i < start + count; i++) {
      const x = position.getX(i) * s;
      const y = position.getY(i),
        z = position.getZ(i);
      let gain = 1;
      if (name === "Deerskin") {
        // Dye the finger valleys and the creases inside the two
        // phalangeal joints. Wrap the grain around the gripping axis.
        const exposed = fades(Math.abs(x), 0.022, 0.069);
        const fold =
          Math.exp(-(((x - 0.046) / 0.009) ** 2)) + Math.exp(-(((x - 0.002) / 0.008) ** 2));
        const inner = fades(y, -0.087, -0.065) * (1 - fades(y, -0.043, -0.02));
        const seam = normal.getZ(i) ** 4 * (1 - fades(y, -0.023, 0.022));
        gain = (0.79 + 0.56 * exposed) * (1 - 0.33 * fold * inner - 0.31 * seam);
        uv.setXY(i, 0.5 + 3.9 * z, 0.51 + 1.44 * (x + y * 0.6));
      }
      color.setXYZ(i, dye.r * gain, dye.g * gain, dye.b * gain);
    }
  }
  let cursor = 0;
  return (_x: number, y: number, _z: number, indices: Channels): Channels => {
    const w: Channels = [0, 0, 0, 0];
    let left = 255;
    for (let j = 0; j < 4; j++) {
      const b = palette.charCodeAt(cursor++);
      const id = b & 127;
      indices[j] = ids[id];
      const weight = b < 128 ? left : palette.charCodeAt(cursor++);
      w[j] = weight / 255;
      left -= weight;
      if (b < 128) {
        // Only the proximal heel and cuff turn toward the incoming radius.
        // Keep the thumb saddle and knuckles centered around the hilt.
        if (j === 0 && id === 0 && y > 0.041) {
          indices[1] = wrist;
          w[1] = fades(y, 0.041, 0.087);
          w[0] -= w[1];
        }
        break;
      }
    }
    return w;
  };
}

const across = new T.Vector3(1, 0, 0);
const from = new T.Quaternion(),
  to = new T.Quaternion();

const shaft = new T.Matrix4();
const axis = new T.Vector3();

// Let the off-hand palm flex under its bracer as the elbow catches up.
// The sword, its driving arm and the receiving wrist stay on their IK paths.
export function followGrip(palm: T.Object3D, hand: T.Object3D, clasp: number) {
  const p = palm.position;
  p.set(0, 0, 0);
  if (!palm.parent || clasp <= 0) return;
  palm.parent.updateWorldMatrix(true, false);
  hand.updateWorldMatrix(true, false);
  shaft.copy(palm.parent.matrixWorld).invert().multiply(hand.matrixWorld);
  axis.setFromMatrixColumn(shaft, 2).normalize();
  p.setFromMatrixPosition(shaft);
  const along = p.dot(axis);
  p.addScaledVector(axis, -along);
  // Bias the contact toward the index web when the shaft enters at an angle.
  p.x += 0.014 * axis.x;
  p.y += 0.014 * axis.y;
  const near = 1 - fades(p.length(), 0.04, 0.098);
  const engage = fades(clasp, 0.32, 0.88);
  // The pommel is 0.31 units behind the sword hand. Slide the heel
  // off its end during the release, then relax back to the wrist.
  const release = fades(along, 0.26, 0.326) * (1 - fades(along, 0.39, 0.45));
  p.multiplyScalar(engage);
  p.addScaledVector(axis, -0.029 * release);
  p.clampLength(0, 0.03).multiplyScalar(near * fades(clasp, 0, 0.06));
}

// The animated grip crosses four authored poses. The little finger hooks
// early, the index stays clear, then the thumb seats across it. Mapping the
// support hand to the IK clearance also reverses the gesture on a cancel.
export function closeGlove(
  bones: T.Bone[],
  ids: number[],
  s: number,
  opposition: number,
  z: number,
) {
  const phase = T.MathUtils.clamp(opposition, 0, 1) * 3;
  const stage = Math.min(2, Math.floor(phase));
  for (let i = 1; i < digits.length; i++) {
    const { samples } = digits[i];
    from.fromArray(samples[stage]).normalize();
    to.fromArray(samples[stage + 1]).normalize();
    const q = bones[ids[i]].quaternion.slerpQuaternions(from, to, phase - stage);
    q.y *= s;
    q.z *= s;
  }
  const heel = bones[ids[digits.length]];
  const tilt = Math.asin(T.MathUtils.clamp(z, -1, 1)) * 0.57;
  heel.quaternion.setFromAxisAngle(across, tilt);
  // Roll the heel around the braided grip. At the extreme wrist angle,
  // the inner rim would otherwise pass through the sword's centerline.
  heel.position.y = Math.max(
    0,
    0.035 - 0.077 * Math.cos(tilt) + 0.074 * Math.abs(Math.sin(tilt)),
  );
}
