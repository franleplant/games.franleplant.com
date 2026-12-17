import * as T from "three";
import { Forms, random, tau, tint } from "./forms.ts";
import { type Garden } from "./gardens.ts";
import { type Step } from "./game.ts";

function shrine(b: Forms, gate: boolean) {
  const r = gate ? 1.96 : 1.47;
  const h = gate ? 4.78 : 3.46;
  const z = gate ? 0 : -1.06;
  for (const sign of [-1, 1]) {
    const x = sign * r;
    b.post(0xad231e, x, h / 2, z, 0.18, h, 0.23);
    b.post(0x293351, x, 0.46, z, 0.238, 0.95, 0.28);
    b.post(0xffb640, x, 0.91, z, 0.255, 0.108);
    b.box(0x5e5759, x, 0.13, z, 0.76, 0.3, 0.76);
    b.box(0x302847, x, h, z, 0.65, 0.42, 0.76);
    b.box(0xffae37, x, h - 0.213, z, 0.71, 0.066, 0.82);
    b.box(0xf44623, x * 1.34, h + 0.23, z, r * 0.51, 0.27, 0.67, 0, 0, sign * 0.22);
    b.box(0x18354a, x * 1.34, h + 0.409, z, r * 0.51, 0.175, 0.8, 0, 0, sign * 0.22);
    b.post(0xefc561, x * 0.7, h - 0.87, z, 0.021, 0.67);
    b.post(0xff6939, x * 0.7, h - 1.18, z, 0.194, 0.399, 0.194, 8);
    for (const d of [-1, 1]) b.post(0xffcc53, x * 0.7, h - 1.18 + d * 0.224, z, 0.138, 0.062);
  }
  b.box(0xee3b23, 0, h - 0.56, z, 2 * r + 1.04, 0.2, 0.26);
  b.box(0xff522a, 0, h + 0.153, z, 2 * r * 1.123, 0.27, 0.67);
  b.box(0x103349, 0, h + 0.335, z, 2 * r * 1.116, 0.175, 0.8);
  b.box(0xfaa331, 0, h - 0.247, z + 0.26, 0.568, 0.724, 0.11);
  b.box(0x204258, 0, h - 0.247, z + 0.322, 0.485, 0.638, 0.06);
  b.box(0xffbf46, 0, h - 0.247, z + 0.37, 0.26, 0.26, 0.055, 0, 0, Math.PI / 4);
  if (gate) b.ring(0xeca241, 0, 1.71, 0, 1.65, 0.066, 0);
}

function blossoms(b: Forms, x: number, y: number, z: number, s: number, c: number) {
  for (let n = 0; n < 5; n++) {
    const angle = (n * tau) / 5;
    b.leaf(
      c,
      x + Math.sin(angle) * s * 0.69,
      y + 0.08 * s,
      z + Math.cos(angle) * s * 0.58,
      s * 0.55,
      s * 0.38,
      s * 0.55,
    );
  }
  b.leaf(0xffad10, x, y + s * 0.37, z, s * 0.485);
}
function tree(
  b: Forms,
  x: number,
  y: number,
  z: number,
  size: number,
  c: number,
  rng: () => number,
) {
  const s = size;
  b.post(0x49283a, x, y + 1.2 * s, z, s * 0.17, 2.46 * s, s * 0.325, 7, 0, 0, -0.144);
  b.post(0x49283a, x - 0.345 * s, y + 1.77 * s, z, s * 0.12, s * 1.5, s * 0.181, 6, 0, 0, 0.93);
  b.post(0x49283a, x + 0.8 * s, y + 2.23 * s, z, s * 0.13, s * 1.65, s * 0.19, 7, 0, 0, -0.83);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39,
      d = i < 3 ? 0.53 : 1.46;
    b.bush(
      tint(c, (i < 3 ? 1.36 : 0.62) + rng() * 0.54),
      x + Math.sin(a) * s * d,
      y + s * ((i < 3 ? 3.25 : 2.37) + rng() * 0.68),
      z + Math.cos(a) * s * d * 0.65,
      s * (1.26 + rng() * 0.46),
      s * (0.71 + rng() * 0.51),
      s * 1.2,
    );
  }
  for (let i = 0; i < 34; i++) {
    const a = (i * tau) / 34,
      d = s * (1.6 + rng());
    b.leaf(
      tint(c, 0.86 + rng() * 0.64),
      x + Math.sin(a) * d,
      y + s * (2.3 + rng() * 1.1),
      z + Math.cos(a) * d * 0.83,
      s * 0.53,
      s * 0.33,
      s * 0.53,
    );
  }
}
export function platform(s: Step, g: Garden) {
  const b = new Forms(),
    rng = random(5031 + 81 * s.id);
  const r = s.r;
  if (s.kind === "lily") {
    b.post(0x2eac55, 0, -0.115, 0, r, 0.222, r * 0.95, 20);
    b.ring(0xb2fc5e, 0, 0.025, 0, r * 0.947, 0.044);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      b.box(0x97e949, Math.sin(a) * 0.79, 0.006, Math.cos(a) * 0.79, 0.04, 0.02, 1.36, 0, a);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12;
      b.leaf(
        j % 2 ? 0xff60a0 : 0xffacd3,
        Math.sin(a) * 0.296,
        0.244,
        Math.cos(a) * 0.296 - 1.1,
        0.192,
        0.416,
        0.146,
        0.87,
        a,
      );
    }
    b.bush(0xffbe2e, 0, 0.32, -1.1, 0.231);
    return b.build();
  }
  if (s.kind === "crack") {
    b.post(0x9c4232, 0, -0.39, 0, r, 0.73, r * 0.84, 8);
    b.post(0xff7836, 0, -0.08, 0, r, 0.153, r, 8);
    for (let x = -1.2; x <= 1.21; x += 0.6) {
      b.box(0xffd360, x, 0, 0, 0.25, 0.023, Math.sqrt(2.31 - x * x) * 1.66, 0, -0.22);
    }
    return b.build();
  }
  const stone = s.kind === "bridge";
  const grass = stone ? 0xffb138 : g.grass;
  b.post(0x3a4862, 0, -s.y * 0.5 - 0.29, 0, r * 0.965, s.y + 0.21, r * 0.82, 12);
  for (let j = 0; j < 14; j++) {
    const a = (tau * j) / 14;
    const d = r * 0.775;
    b.post(
      tint(0x625466, 0.46 + 0.88 * rng()),
      Math.sin(a) * d,
      -s.y * 0.55 - 0.266,
      Math.cos(a) * d,
      r * (0.18 + rng() * 0.092),
      s.y + 0.078,
      r * 0.28,
      6,
      0,
      a,
    );
    if (j % 3 === 2)
      b.leaf(
        0x51973b,
        Math.sin(a) * r * 0.932,
        -0.245,
        Math.cos(a) * r * 0.932,
        0.215,
        0.22 + rng() * 0.636,
        0.223,
      );
  }
  b.post(tint(grass, 0.56), 0, -0.278, 0, r, 0.302, r * 0.96, 20);
  b.post(grass, 0, -0.122, 0, r * 0.979, 0.241, r * 1.02, 20);
  if (stone) {
    b.ring(0xfffcdc, 0, 0.036, 0, r * 0.756, 0.069);
    return b.build();
  }
  for (let j = 0; j < 18; j++) {
    const a = tau * j * 0.618;
    const d = r * (0.15 + rng() * 0.637);
    b.leaf(
      tint(grass, 0.735 + rng() * 0.45),
      Math.sin(a) * d,
      0.004,
      Math.cos(a) * d,
      rng() * 0.258 + 0.11,
      0.012,
      rng() * 0.188 + 0.12,
    );
  }
  const home = s.kind === "home";
  for (let j = 0; j < (home ? 91 : 42); j++) {
    const a = tau * rng();
    const d = r * (0.73 + rng() * 0.238);
    const x = Math.sin(a) * d,
      z = Math.cos(a) * d;
    if (home && z > 1 && Math.abs(x) < 1.96) continue;
    for (let k = -1; k <= 1; k++) {
      b.leaf(
        tint(g.grass, 0.485 + 0.72 * rng()),
        x + 0.114 * k,
        0.06,
        z,
        0.073,
        0.105 + rng() * 0.185,
        0.059,
        0.16,
        a,
        k * 0.46,
      );
    }
    if (j % 3 === 0)
      blossoms(b, x, 0.221, z, 0.085 + 0.111 * rng(), j % 2 === 0 ? 0xfff9c6 : 0xff5b62);
  }
  if (s.kind === "bell" || s.kind === "gate") {
    b.post(0xd4b69a, 0, 0.027, 0, r * 0.664, 0.047, r * 0.664, 16);
    const gate = s.kind === "gate";
    for (const sign of [-1, 1]) {
      b.leaf(
        0x84835e,
        sign * (gate ? 1.96 : 1.47) + 0.16,
        0.049,
        gate ? 0.1 : -0.98,
        0.54,
        0.013,
        0.392,
      );
    }
    if (!gate) b.leaf(0xb6977f, 0.226, 0.049, -0.84, 0.65, 0.012, 0.46);
    b.ring(0xffefaf, 0, 0.056, 0, r * 0.56, 0.036);
    shrine(b, s.kind === "gate");
  }
  if (home) {
    for (const sign of [-1, 1]) {
      const x = sign * 2.3;
      b.leaf(0x659b38, x + 0.112, 0.022, -0.53, 0.413, 0.012, 0.274);
      b.post(0x3d5363, x, 0.428, -0.6, 0.134, 0.86, 0.209, 6);
      b.post(0x334559, x, 0.855, -0.6, 0.325, 0.152, 0.274, 6);
      b.post(0xffc443, x, 1.13, -0.6, 0.22, 0.46, 0.22, 6);
      b.post(0x234054, x, 1.485, -0.6, 0.065, 0.277, 0.416, 6);
      b.bush(0xffb328, x, 1.691, -0.6, 0.126);
    }
  }
  return b.build();
}

// Layered cliffs leave the whole playable surface clear, even looking back from the gate.
export function valley(g: Garden) {
  const rng = random(1471 + g.name.charCodeAt(0)),
    root = new T.Group();
  const north = g.islands.at(-1)!.z;
  const width = Math.max(...g.islands.map((s) => Math.abs(s.x)));
  for (let j = 0; j < 3; j++) {
    const b = new Forms();
    const count = 28;
    for (let i = 0; i < count; i++) {
      const x = (i - count / 2) * 7 + (rng() - 0.5) * 6;
      const z = north - 13 - j * 19 - rng() * 12;
      const h = (5 + rng() * 18) * (1 + j * 0.5);
      b.post(j === 0 ? 0x307480 : 0x50597c, x, h / 2 - 0.1, z, 2 + rng() * 4, h, 7 + rng() * 5, 8);
      b.bush(0x529365, x, h, z, 3.8, 1.84, 3.8);
      if (j === 0 && i % 3 === 0) tree(b, x, h, z, 1.52, g.leaves, rng);
    }
    root.add(b.build());
  }
  for (const side of [-1, 1]) {
    const b = new Forms();
    for (let i = 0; i < 19; i++) {
      const x = (width + 10 + rng() * 10) * side;
      const z = i * -5 + 9;
      const h = 7 + 11 * rng();
      b.post(0x305872, x, h * 0.5 - 0.232, z, 5.9, h, 7.7, 8);
      b.post(0x568d53, x, h - 0.22, z, 6.04, 0.82, 5.9, 8);
      tree(b, x, h, z, 1.22, g.leaves, rng);
      if (i % 3 === 0) {
        for (let k = 0; k < 6; k++) {
          b.box(
            k % 3 ? 0x60dbed : 0xaefdfa,
            x - side * 6.4,
            h / 2 - 0.28,
            z - 1 + k * 0.385,
            0.437,
            h + 0.43,
            0.46,
          );
          b.bush(0xcafffd, x - side * 6.7, 0.12, z - 1 + k * 0.45, 1.27, rng() + 0.5, 1.34);
        }
      }
    }
    root.add(b.build());
  }
  for (let z = 4; z > north - 6; z -= 8) {
    const b = new Forms();
    for (const side of [-1, 1]) {
      const bound = g.islands.reduce(
        (max, s) =>
          Math.abs(s.z - z) < 9 ? Math.max(max, s.x * side + Math.abs(s.dx) + s.r) : max,
        3,
      );
      for (let j = 0; j < 2; j++) {
        const x = (bound + 5 + j * 4) * side;
        b.bush(0x3c5064, x, -0.22, z, 4, 2.318, 4);
        b.bush(0x439b52, x, 1.28, z, 3.8, 1.47, 3.8);
        tree(b, x, 2.55, z, 1.5 + rng() * 0.68, g.leaves, rng);
      }
    }
    root.add(b.build());
  }
  const near = new Forms();
  for (const side of [-1, 1]) {
    const x = side * 9.2;
    near.bush(0x43604d, x, -0.45, 6, 2.6, 1.58, 2.4);
    near.bush(0x61bf49, x, 0.618, 6, 2.295, 0.746, 2.106);
    tree(near, x, 1.1, 6, 1.13, g.leaves, rng);
  }
  root.add(near.build());
  // Water plants are smaller and lower than the ferries.
  for (let z = 6; z > north; z -= 12) {
    const b = new Forms();
    for (let j = 0; j < 65; j++) {
      const x = (rng() - 0.5) * (width * 2 + 17),
        zz = z - 12 * rng();
      const r = 0.152 + rng() * 0.384;
      b.post(0x55b561, x, 0.035, zz, r, 0.024, r, 8);
      if (j % 5 === 0) blossoms(b, x, 0.143, zz, 0.19, 0xff7995);
    }
    root.add(b.build());
  }
  return root;
}

export function lake(g: Garden) {
  const material = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      deep: { value: new T.Color(g.water) },
      mist: { value: new T.Color(g.mist) },
    },
    vertexShader: `
      varying vec3 p;
      void main() {
        p = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      uniform float time;
      uniform vec3 deep, mist;
      float ripple(vec2 q){
        return abs(sin(q.x)*cos(q.y)+0.5*cos(q.x*1.6+q.y*0.88)+0.55*sin(q.y*2.3-q.x));
      }
      void main(){
        vec2 q=p.xz*vec2(0.84,2.25);
        float t=time*0.59;
        float d=ripple(q+vec2(t,cos(t)));
        float f=ripple(q*.67+vec2(0.,t*.74));
        float light=0.085+0.115*sin(0.42*p.z+p.x*0.24+t)+0.085*d;
        vec3 col=mix(deep,mist,light);
        col+=0.23*vec3(.38,1.,1.)*(1.-smoothstep(.0,.08,d))*smoothstep(0.52,1.56,f);
        col+=0.64*smoothstep(1.82,2.03,d);
        gl_FragColor=vec4(mix(col,mist,smoothstep(21.,62.,distance(p,cameraPosition))),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(280, 280).rotateX(-Math.PI / 2), material);
  mesh.position.z = -30;
  return mesh;
}

export function sky(g: Garden) {
  return new T.Mesh(
    new T.SphereGeometry(135, 36, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { horizon: { value: new T.Color(g.sky) }, high: { value: new T.Color(g.mist) } },
      vertexShader: `
      varying vec3 p;
      void main(){
        p=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
      fragmentShader: `
      varying vec3 p;
      uniform vec3 horizon,high;
      void main(){
        vec3 view=normalize(p);
        vec3 col=mix(horizon,high,smoothstep(0.,.57,view.y));
        float d=distance(normalize(vec3(.18,.255,-1.)),view);
        col+=vec3(.45,.3,.13)*exp(-6.*d)+vec3(.9,.87,.62)*(1.-smoothstep(.114,.117,d));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
}
export function shadow() {
  const mat = new T.MeshBasicMaterial({
    color: 0x132032,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  return new T.Mesh(new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2), mat);
}
