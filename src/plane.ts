import * as T from "three";
import { Batch, V, TAU, halo, spriteMap } from "./mesh.ts";

const red = 0xec171c,
  dark = 0x142641,
  trim = 0x92192c,
  ivory = 0xfff6df,
  gold = 0xffb820;
const half = Math.PI / 2;

type Section = [position: number, width: number, height: number, z: number, y: number, color?: number];
function skin(b: Batch, axis: "body" | "wing" | "fin", sections: Section[], segments = 28) {
  const rings = sections.map(([at, r, h, z, y]) =>
    Array.from({ length: segments }, (_, i) => {
      const a = (i * TAU) / segments,
        u = Math.cos(a) * r,
        v = Math.sin(a) * h;
      if (axis === "wing") return V(at, y + u, z + v);
      if (axis === "fin") return V(v, at, z + u);
      return V(u, y + v, at);
    }),
  );
  for (let i = 1; i < rings.length; i++) {
    const ids = [];
    for (let j = 0; j < segments; j++) {
      let k = (j + 1) % segments;
      ids.push(j, k, k + segments, j, k + segments, j + segments);
    }
    b.faces([...rings[i - 1], ...rings[i]], ids, sections[i][5] ?? red, false);
  }
}
function wings(b: Batch) {
  for (const sign of [-1, 1]) {
    const points: Section[] = [
      [0.12, 0.194, 1, -0.46, -0.14],
      [1.22, 0.157, 0.97, -0.44, -0.1, red],
      [2.63, 0.115, 0.818, -0.37, -0.04, red],
      [2.81, 0.114, 0.796, -0.36, -0.035, ivory],
      [2.94, 0.11, 0.779, -0.35, -0.03, red],
      [3.47, 0.094, 0.722, -0.324, -0.012, ivory],
      [4.02, 0.08, 0.646, -0.3, 0.02, red],
      [4.23, 0.063, 0.56, -0.29, 0.033, red],
      [4.36, 0.033, 0.363, -0.3, 0.04, red],
      [4.4, 0, 0, -0.3, 0.045, red],
    ];
    function surface(sections: Section[]) {
      if (sign < 0)
        sections = sections
          .map<Section>(([x, w, h, z, y], i) => [-x, w, h, z, y, sections[i + 1]?.[5]])
          .reverse();
      skin(b, "wing", sections);
    }
    surface(points);
    surface([
      [0, 0.087, 0.51, 2.34, 0.19],
      [0.96, 0.065, 0.436, 2.48, 0.2, red],
      [1.19, 0.055, 0.38, 2.53, 0.2, ivory],
      [1.51, 0.041, 0.262, 2.6, 0.2, red],
      [1.61, 0, 0, 2.64, 0.2, red],
    ]);
    b.pole(trim, V(sign * 1.67, 0.003, 0.24), V(sign * 4.18, 0.085, 0.087), 0.011);
    b.pole(trim, V(sign * 1.67, 0.003, 0.24), V(sign * 1.67, -0.072, 0.48), 0.011);
    b.pole(trim, V(sign * 0.28, 0.26, 2.53), V(sign * 1.48, 0.244, 2.66), 0.01);
    b.ball(dark, sign * 4.275, 0.042, -0.41, 0.076, 0.06, 0.17);
    b.ball(sign > 0 ? 0x35ffd8 : 0xff824a, sign * 4.31, 0.06, -0.43, 0.06, 0.05, 0.13);
    b.ball(0xb7c1bd, sign * 0.685, -0.05, -1.765, 0.105, 0.15, 0.162);
    b.ball(dark, sign * 0.726, -0.05, -1.73, 0.079, 0.113, 0.159);
  }
}
function fuselage(b: Batch) {
  const sections: Section[] = [
    [-2.42, 0.34, 0.34, 0, 0],
    [-2.36, 0.609, 0.61, 0, 0, dark],
    [-2.29, 0.716, 0.714, 0, 0, red],
    [-2.18, 0.767, 0.762, 0, 0, red],
    [-1.89, 0.788, 0.772, 0, 0, red],
    [-1.84, 0.775, 0.768, 0, 0, trim],
    [-1.77, 0.768, 0.763, 0, 0, gold],
    [-1.57, 0.767, 0.76, 0, 0, red],
    [-1.31, 0.76, 0.758, 0, 0, ivory],
    [-0.74, 0.74, 0.736, 0, 0, red],
    [0.05, 0.678, 0.69, 0, 0, red],
    [0.74, 0.582, 0.586, 0, 0.065, red],
    [1.36, 0.445, 0.449, 0, 0.115, red],
    [1.52, 0.408, 0.417, 0, 0.128, ivory],
    [2.16, 0.275, 0.29, 0, 0.16, red],
    [2.74, 0.145, 0.167, 0, 0.185, red],
    [2.88, 0, 0, 0, 0.18, red],
  ];
  skin(b, "body", sections, 40);
  for (const sign of [-1, 1]) {
    const pts = [];
    for (const [z, r, h, _, y] of sections.slice(7, -1)) {
      const f = (z + 1.57) / 4.35;
      for (const angle of [0.04 + 0.08 * f, 0.42 - 0.265 * f])
        pts.push(V(sign * (r + 0.009) * Math.cos(angle), y + h * Math.sin(angle), z));
    }
    const indices = [];
    for (let j = 2; j < pts.length; j += 2) indices.push(j - 2, j, j + 1, j - 2, j + 1, j - 1);
    b.faces(pts, indices, ivory, false);
  }
  skin(b, "fin", [
    [0.18, 0.784, 0.096, 2.15, 0],
    [0.455, 0.702, 0.09, 2.255, 0, red],
    [0.82, 0.579, 0.076, 2.435, 0, red],
    [1.13, 0.464, 0.066, 2.558, 0, red],
    [1.23, 0.435, 0.064, 2.6, 0, ivory],
    [1.45, 0.367, 0.055, 2.67, 0, red],
    [1.5, 0.293, 0.048, 2.681, 0, red],
    [1.52, 0, 0, 2.72, 0, red],
  ]);
  b.ball(trim, 0, 0.567, -0.034, 0.589, 0.305, 1.12);
  b.ball(ivory, 0, 0.621, -0.05, 0.574, 0.292, 1.027);
  b.cyl(dark, 0, 0, -2.442, 0.285, 0.285, 0.225, 20, half);
  b.cyl(gold, 0, 0, -2.577, 0.355, 0.355, 0.09, 28, half);
  b.ball(red, 0, 0, -2.61, 0.349, 0.348, 0.465);
  for (let j = 0; j < 20; j++) {
    const a = (TAU * j) / 20;
    b.rock(0xdad6ce, 0.779 * Math.sin(a), 0.77 * Math.cos(a), -1.936, 0.022, 0.022, 0.022);
  }
}
function decal(
  object: T.Object3D,
  x: number,
  y: number,
  z: number,
  ry: number,
  rx: number,
  size: number,
  content: string,
) {
  const map = spriteMap((c, n) => {
    c.font = "italic 900 166px Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#fffae7";
    c.fillText(content, n / 2, n / 2 + 12, 240);
  });
  const label = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  label.position.set(x, y, z);
  label.rotation.set(rx, ry, 0);
  object.add(label);
}
function wingMark(plane: T.Group) {
  const map = spriteMap((c) => {
    c.fillStyle = "#fff9de";
    c.beginPath();
    c.arc(128, 128, 122, 0, TAU);
    c.fill();
    c.fillStyle = "#0b3158";
    c.beginPath();
    c.arc(128, 128, 104, 0, TAU);
    c.fill();
    c.fillStyle = "#ffcf18";
    c.beginPath();
    c.moveTo(142, 31);
    c.lineTo(61, 144);
    c.lineTo(120, 144);
    c.lineTo(103, 229);
    c.lineTo(198, 107);
    c.lineTo(136, 107);
    c.closePath();
    c.fill();
  });
  map.anisotropy = 4;
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  for (const s of [-1, 1]) {
    const geometry = new T.PlaneGeometry(1, 1, 12, 12);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 1.93 * s,
        z = -pos.getY(i) - 0.42;
      const f = (Math.abs(x) - 1.22) / 1.41;
      const y =
        -0.1 +
        0.06 * f +
        (0.157 - 0.042 * f) * Math.sqrt(1 - ((z + 0.44 - 0.07 * f) / (0.97 - 0.152 * f)) ** 2);
      pos.setXYZ(i, x, y + 0.005, z);
    }
    plane.add(new T.Mesh(geometry, material));
  }
}
export function makePlane() {
  const plane = new T.Group(),
    b = new Batch();
  wings(b);
  wingMark(plane);
  fuselage(b);
  plane.add(
    b.mesh(
      new T.MeshPhongMaterial({
        vertexColors: true,
        specular: 0x755554,
        shininess: 32,
        side: T.DoubleSide,
      }),
    ),
  );
  const glass = new T.Mesh(
    new T.SphereGeometry(1, 40, 24),
    new T.ShaderMaterial({
      vertexShader: `varying vec3 n; varying vec3 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal; v=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `#include <common>
    varying vec3 n; varying vec3 v;
      void main(){
        vec3 N=normalize(n), V=normalize(v);
        vec3 r=inverseTransformDirection(reflect(-V,N),viewMatrix);
        float a=smoothstep(-.26,.95,r.y);
        vec3 color=mix(vec3(.006,.013,.042),vec3(.018,.254,.41),a);
        color+=vec3(.075,.19,.21)*smoothstep(.41,.44,r.y);
        color+=vec3(1.)*pow(max(dot(r,normalize(vec3(-.5,.8,.2))),0.),20.);
        color+=vec3(.19,.3,.32)*pow(1.-max(0.,dot(N,V)),3.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  glass.position.set(0, 0.675, -0.079);
  glass.scale.set(0.535, 0.613, 0.91);
  glass.rotation.x = 0.033;
  glass.castShadow = true;
  plane.add(glass);
  const frame = new T.Mesh(
    new T.TorusGeometry(1, 0.037, 8, 48),
    new T.MeshPhongMaterial({ color: dark }),
  );
  frame.position.set(0, 0.673, 0.22);
  frame.scale.set(0.516, 0.583, 0.55);
  plane.add(frame);
  for (const sign of [-1, 1]) {
    decal(plane, sign * 0.092, 0.817, 2.438, sign * half, 0, 0.86, "07");
    const light = halo(sign === 1 ? 0x68ffe8 : 0xff6733, 0.41, 0.8);
    light.position.set(sign * 4.33, 0.08, -0.43);
    plane.add(light);
  }
  const prop = new T.Group();
  prop.position.z = -2.53;
  const blur = spriteMap((ctx, n) => {
    ctx.translate(n / 2, n / 2);
    for (let j = 0; j < 3; j++) {
      ctx.rotate(TAU / 3);
      for (let i = 0; i < 36; i++) {
        ctx.rotate(-0.035);
        ctx.globalAlpha = (1 - i / 36) * 0.62;
        ctx.fillStyle = "#1e2c42";
        ctx.fillRect(-3, 14, 6, 100);
        ctx.fillStyle = "#ffc339";
        ctx.fillRect(-3, 108, 6, 14);
      }
      ctx.rotate(0.035 * 36);
    }
    ctx.strokeStyle = "#ced9d9";
    ctx.globalAlpha = 0.29;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 122, 0, TAU);
    ctx.stroke();
  });
  prop.add(
    new T.Mesh(
      new T.PlaneGeometry(3.74, 3.74),
      new T.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false, side: T.DoubleSide }),
    ),
  );
  plane.add(prop);
  return { plane, prop };
}
