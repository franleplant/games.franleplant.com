import * as T from "three";
export const PI = Math.PI,
  tau = PI * 2;
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const ink = 0x162836,
  slate = 0x264353,
  teal = 0x197980,
  sea = 0x32b7ac,
  gold = 0xe4a04a,
  brass = 0x986236,
  lemon = 0xffde87,
  cream = 0xffedc5,
  bone = 0xe0b580,
  red = 0xc44028,
  wood = 0x85392c,
  iron = 0x422933;
export function rand(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function paint(w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  fn(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function grain() {
  const t = paint(512, 512, (c) => {
    const r = rand(903);
    c.fillStyle = "#c8c8c8";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 42000; i++) {
      const s = i < 2400 ? r() * 29 : 1 + r() * 4;
      c.fillStyle = r() < 0.5 ? "rgba(0,0,0,.065)" : "rgba(255,255,255,.25)";
      const x = r() * 512,
        y = r() * 512;
      for (const u of [0, -512])
        for (const w of [0, -512]) c.fillRect(x + u, y + w, s, s * (0.1 + r() * 0.6));
    }
  });
  t.colorSpace = T.NoColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const tex = grain();
export function patina() {
  const material = new T.MeshPhongMaterial({ shininess: 23, specular: 0x252017 });
  material.onBeforeCompile = (s) => {
    s.uniforms.noiseMap = { value: tex };
    s.vertexShader =
      "varying vec3 wPos;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        `
 #include <project_vertex>
 #ifdef USE_INSTANCING
 wPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
 #else
 wPos=(modelMatrix*vec4(transformed,1.)).xyz;
 #endif
 `,
      );
    s.fragmentShader =
      "uniform sampler2D noiseMap;varying vec3 wPos;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 vec2 uvW=wPos.xz+wPos.y*vec2(.61,.87);
 float g=texture2D(noiseMap,uvW*.31).r;
 float g2=texture2D(noiseMap,uvW*.071).r;
 diffuseColor.rgb*=clamp(g*g2*1.68,.62,1.24);
 `,
      );
  };
  return material;
}
const shapes = {
  box: new T.BoxGeometry(),
  ball: new T.SphereGeometry(1, 16, 10),
  rock: new T.DodecahedronGeometry(1),
  cone: new T.ConeGeometry(1, 1, 8),
  rod: new T.CylinderGeometry(1, 1, 1, 10),
  disc: new T.CylinderGeometry(1, 1, 1, 32),
  bell: new T.CylinderGeometry(0.53, 1, 1, 24),
  cap: new T.CylinderGeometry(0.53, 1, 1, 8),
  ring: new T.TorusGeometry(1, 0.059, 8, 48),
  wire: new T.TorusGeometry(1, 0.019, 6, 48),
  leaf: new T.OctahedronGeometry(1),
};
type Shape = keyof typeof shapes;
const lit = new T.MeshBasicMaterial();
const surf = patina();
const up = v(0, 1, 0);
export class Craft {
  parent: T.Object3D;
  batches = new Map<string, { shape: Shape; light: boolean; items: [T.Matrix4, number][] }>();
  constructor(parent: T.Object3D) {
    this.parent = parent;
  }
  add(
    shape: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rx = 0,
    ry = 0,
    rz = 0,
    light = false,
  ) {
    const k = shape + light;
    if (!this.batches.has(k)) this.batches.set(k, { shape, light, items: [] });
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ"));
    const mat = new T.Matrix4().compose(v(x, y, z), q, v(w, h, d));
    this.batches.get(k)!.items.push([mat, color]);
    return mat;
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
    rx = 0,
    light = false,
  ) {
    return this.add("box", color, x, y, z, w, h, d, rx, ry, rz, light);
  }
  rod(color: number, x: number, y: number, z: number, r: number, h: number, light = false) {
    return this.add("rod", color, x, y, z, r, h, r, 0, 0, 0, light);
  }
  ring(
    color: number,
    x: number,
    y: number,
    z: number,
    r: number,
    flat = false,
    light = false,
    fine = false,
  ) {
    return this.add(fine ? "wire" : "ring", color, x, y, z, r, r, r, flat ? PI / 2 : 0, 0, 0, light);
  }
  line(color: number, a: T.Vector3, b: T.Vector3, r: number, light = false) {
    const m = a.clone().lerp(b, 0.5);
    const mat = this.rod(color, m.x, m.y, m.z, r, a.distanceTo(b), light);
    return mat.compose(
      m,
      new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()),
      v(r, a.distanceTo(b), r),
    );
  }
  cable(a: T.Vector3, b: T.Vector3, drop: number, r = 0.035, color = ink, n = 14) {
    let start = a;
    for (let i = 1; i <= n; i++) {
      let next = a.clone().lerp(b, i / n);
      next.y -= Math.sin((i / n) * PI) * drop;
      this.line(color, start, next, r);
      start = next;
    }
  }
  finish(shadow = true) {
    for (const { shape, light, items } of this.batches.values()) {
      const m = new T.InstancedMesh(shapes[shape], light ? lit : surf, items.length);
      items.forEach(([mat, color], i) => {
        m.setMatrixAt(i, mat);
        m.setColorAt(i, new T.Color(color));
      });
      m.receiveShadow = !light;
      m.castShadow = shadow && !light;
      this.parent.add(m);
    }
    this.batches.clear();
  }
}
const halo = paint(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [a, b] of [
    [0, 1],
    [0.09, 0.73],
    [0.23, 0.36],
    [0.53, 0.105],
    [1, 0],
  ])
    g.addColorStop(a, "rgba(255,255,255," + b + ")");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
export function glow(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  color: number,
  r: number,
  opacity = 0.75,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(r);
  g.add(s);
  return s;
}
export function plane(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function release(parent: T.Object3D) {
  const known: T.BufferGeometry[] = Object.values(shapes);
  parent.traverse((obj) => {
    if (obj instanceof T.InstancedMesh) obj.dispose();
    if (obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.Points) {
      if (!(obj instanceof T.Sprite) && !known.includes(obj.geometry)) obj.geometry.dispose();
      const m = obj.material;
      if (m !== lit && m !== surf) {
        if (m.map && m.map !== halo) m.map.dispose();
        m.dispose();
      }
    }
  });
  parent.clear();
}
