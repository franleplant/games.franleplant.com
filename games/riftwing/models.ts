import * as T from "three";

type V = [number, number, number];
type Section = [z: number, width: number, bottom: number, top: number];
const pearl = 0xf3f4ea,
  alloy = 0x87959f,
  shadow = 0x283443,
  steel = 0x536270,
  black = 0x111b28,
  ember = 0xff4816,
  glass = 0x083a50,
  cyan = -0x75ffff,
  hot = -0xff3d14,
  light = -0xffebb5;

// Bake the individual plates, engine rings and running lights into one draw.
export class Hull {
  positions: number[] = [];
  paint: number[] = [];
  face(color: number, ...points: V[]) {
    const c = Math.abs(color);
    for (let i = 2; i < points.length; i++) {
      for (const p of [points[0], points[i - 1], points[i]]) {
        this.positions.push(...p);
        this.paint.push(
          (c >> 16) / 255,
          ((c >> 8) & 255) / 255,
          (c & 255) / 255,
          color < 0 ? 1 : color === glass ? 0.75 : 0,
        );
      }
    }
  }
  // Loft chamfered cross sections along the fuselage.
  loft(c: number, x: number, ...sections: Section[]) {
    let last: V[] = [];
    for (const [z, w, b, t] of sections) {
      const r = (t - b) * 0.28;
      const ring: V[] = [
        [x - w, b + r, z],
        [x - w, t - r, z],
        [x - w * 0.62, t, z],
        [x + w * 0.62, t, z],
        [x + w, t - r, z],
        [x + w, b + r, z],
        [x + w * 0.62, b, z],
        [x - w * 0.62, b, z],
      ];
      if (last.length) {
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          this.face(c, last[i], ring[i], ring[j], last[j]);
        }
      } else this.face(c, ...ring);
      last = ring;
    }
    this.face(c, ...last);
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.loft(
      c,
      x,
      [z - d / 2, w / 2, y - h / 2, y + h / 2],
      [z + d / 2, w / 2, y - h / 2, y + h / 2],
    );
  }
  plate(c: number, h: number, ...top: V[]) {
    const base = top.map(([x, y, z]): V => [x, y - h, z]);
    this.face(c, ...top);
    this.face(shadow, ...base);
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      this.face(steel, top[i], top[j], base[j], base[i]);
    }
  }
  ring(c: number, x: number, y: number, z: number, r: number, z2: number, r2: number, n = 24) {
    const pt = (i: number, d: number, radius: number): V => [
      x + Math.cos((i * 2 * Math.PI) / n) * radius,
      y + Math.sin((i * 2 * Math.PI) / n) * radius,
      d,
    ];
    for (let i = 0; i < n; i++)
      this.face(c, pt(i, z, r), pt(i + 1, z, r), pt(i + 1, z2, r2), pt(i, z2, r2));
  }
  mesh(sky: T.Texture) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("paint", new T.Float32BufferAttribute(this.paint, 4));
    geometry.computeVertexNormals();
    // Colours and the sky photograph are display-referred. Reflections are sampled
    // in world space so the cockpit and polished panels catch the sunset in turns.
    return new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: { sky: { value: sky }, wraith: { value: false } },
        side: T.DoubleSide,
        vertexShader: `
        attribute vec4 paint;
        uniform bool wraith;
        varying vec4 coat;
        varying vec3 n, p;
        void main(){
          coat=paint;
          if(wraith && paint.a==0.){
            if(paint.r>.9 && paint.g>.9)coat.rgb=vec3(.23,.25,.41);
            else if(paint.r>.9)coat.rgb=vec3(.86,.34,1.);
          }
          n=mat3(modelMatrix)*normal;
          p=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `
        uniform sampler2D sky;
        varying vec4 coat;
        varying vec3 n,p;
        void main(){
          vec3 V=normalize(cameraPosition-p);
          vec3 N=normalize(n);
          if(dot(N,V)<0.) N=-N;
          vec3 L=normalize(vec3(.55,.45,-.9));
          vec3 R=reflect(-V,N);
          vec3 env=texture2D(sky,vec2(.5+.46*R.x,.19+.78*abs(R.y))).rgb;
          float fresnel=pow(1.-clamp(dot(V,N),0.,1.),3.);
          float spec=pow(max(dot(R,L),0.),32.);
          vec3 sun=vec3(1.,.64,.33);
          vec3 tint=mix(vec3(.22,.29,.38),vec3(.92,1.,1.05),N.y*.5+.5);
          vec3 col=coat.rgb*(tint+sun*max(dot(N,L),0.)*.84);
          col+=sun*spec*.9+env*(.08+fresnel*.5+coat.a*.79);
          col+=vec3(.32,.61,.85)*pow(max(dot(R,normalize(vec3(-.7,.8,.2))),0.),20.)*.46;
          gl_FragColor=vec4(coat.a>.9?coat.rgb:col,1.);
        }`,
      }),
    );
  }
}

export function fighter(sky: T.Texture) {
  const m = new Hull();
  m.loft(
    black,
    0,
    [-4.6, 0.03, 0.02, 0.06],
    [-1.4, 0.58, -0.32, 0.34],
    [1.9, 0.63, -0.36, 0.32],
    [3.12, 0.12, -0.08, 0.17],
  );
  m.loft(
    pearl,
    0,
    [-4.48, 0.04, 0.02, 0.08],
    [-2, 0.47, -0.08, 0.48],
    [0.18, 0.65, -0.09, 0.5],
    [2.6, 0.24, 0.08, 0.26],
  );
  m.loft(
    shadow,
    0,
    [-2.66, 0.01, 0.31, 0.36],
    [-1.32, 0.43, 0.34, 0.71],
    [-0.42, 0.48, 0.3, 0.81],
    [0.64, 0.3, 0.34, 0.55],
    [1.16, 0.01, 0.32, 0.42],
  );
  m.loft(
    glass,
    0,
    [-2.44, 0.04, 0.39, 0.43],
    [-1.33, 0.36, 0.54, 0.77],
    [-0.43, 0.42, 0.55, 0.9],
    [0.49, 0.25, 0.5, 0.61],
  );
  m.loft(
    black,
    0,
    [-0.56, 0.42, 0.59, 0.895],
    [-0.47, 0.435, 0.58, 0.926],
    [-0.43, 0.43, 0.58, 0.92],
  );
  m.loft(ember, 0, [0.28, 0.16, 0.52, 0.7], [0.76, 0.25, 0.43, 0.55], [2.42, 0.08, 0.26, 0.33]);
  for (let i = 0; i < 7; i++)
    m.box(black, 0, 0.53 - i * 0.028, 0.9 + i * 0.159, 0.31 - i * 0.021, 0.04, 0.091);
  for (const s of [-1, 1]) {
    const x = s * 0.91;
    // Swept wing, leading edge slats, orange recognition stripe and split flaps.
    m.plate(
      black,
      0.18,
      [s * 0.38, 0.12, -2.04],
      [s * 4.48, -0.16, 2.19],
      [s * 4.45, -0.15, 2.61],
      [s * 0.51, 0.12, 2.01],
    );
    const pt = (w: number, z: number, h = 0.23): V => [s * w, h - w * 0.078, z];
    m.plate(pearl, 0.094, pt(0.58, -1.73), pt(3.26, 1.02), pt(3.25, 1.96), pt(0.75, 1.66));
    m.plate(ember, 0.085, pt(3.29, 1.05), pt(3.85, 1.63), pt(3.85, 2.3), pt(3.29, 2.18));
    m.plate(alloy, 0.07, pt(3.91, 1.7), pt(4.44, 2.21), pt(4.44, 2.5), pt(3.91, 2.39));
    m.plate(
      shadow,
      0.044,
      pt(1.32, -0.57, 0.238),
      pt(2.94, 1.09, 0.238),
      pt(2.31, 0.79, 0.238),
      pt(1.22, -0.12, 0.238),
    );
    m.plate(steel, 0.058, pt(1.44, 1.78), pt(2.29, 1.89), pt(2.4, 2.17), pt(1.55, 2.09));
    m.plate(pearl, 0.055, pt(2.34, 1.89), pt(3.21, 2.007), pt(3.21, 2.28), pt(2.48, 2.18));
    for (let i = 0; i < 3; i++)
      m.plate(
        shadow,
        0.01,
        pt(2.54 + i * 0.17, 1.24, 0.245),
        pt(2.65 + i * 0.17, 1.29, 0.245),
        pt(2.65 + i * 0.17, 1.52, 0.245),
        pt(2.54 + i * 0.17, 1.47, 0.245),
      );
    m.loft(
      shadow,
      s * 4.39,
      [1.35, 0.02, -0.14, -0.11],
      [2.1, 0.092, -0.2, 0.014],
      [2.93, 0.045, -0.14, -0.055],
    );
    m.box(cyan, s * 4.39, -0.093, 2.91, 0.078, 0.077, 0.12);
    m.loft(
      steel,
      s * 1.91,
      [-0.94, 0.04, -0.1, -0.02],
      [0.53, 0.21, -0.29, 0.1],
      [2.13, 0.21, -0.29, 0.04],
      [2.53, 0.093, -0.18, 0.02],
    );
    m.box(cyan, s * 1.92, 0.076, 1.65, 0.1, 0.04, 0.44);
    m.loft(
      black,
      x,
      [-2.24, 0.16, -0.13, 0.01],
      [-1.14, 0.47, -0.37, 0.4],
      [2.22, 0.57, -0.49, 0.53],
      [2.69, 0.44, -0.44, 0.44],
    );
    m.loft(
      pearl,
      x,
      [-1.79, 0.23, 0.04, 0.18],
      [-0.72, 0.48, 0.02, 0.47],
      [0.96, 0.56, 0.03, 0.57],
      [1.59, 0.51, 0.02, 0.52],
    );
    m.loft(ember, x, [1.63, 0.51, 0.02, 0.52], [1.84, 0.504, 0.02, 0.49]);
    m.loft(steel, x, [1.89, 0.5, 0.01, 0.49], [2.41, 0.456, -0.05, 0.43]);
    for (let i = 0; i < 6; i++)
      m.box(shadow, x, 0.489 + i * 0.011, -0.35 + i * 0.135, 0.48, 0.032, 0.066);
    // Canted vertical stabilizers and inset contrasting rudders.
    const fin = (u: number, v: number, inset = 0): V => [
      s * (1.16 + u * 0.48),
      0.28 + u + inset,
      v,
    ];
    m.plate(shadow, 0.08, fin(0, 0.5), fin(1.41, 2.02), fin(1.41, 2.46), fin(0, 2.26));
    for (const h of [0.012, -0.092]) {
      m.face(
        pearl,
        fin(0.17, 0.74, h),
        fin(1.15, 1.86, h),
        fin(1.15, 2.345, h),
        fin(0.17, 2.11, h),
      );
      m.face(
        ember,
        fin(1.19, 1.85, h),
        fin(1.42, 2.075, h),
        fin(1.42, 2.444, h),
        fin(1.19, 2.4, h),
      );
    }
    // Concentric turbine petals.
    m.ring(black, x, 0, 2.22, 0.5, 2.86, 0.451);
    for (let j = 0; j < 4; j++)
      m.ring(
        j === 3 ? alloy : steel,
        x,
        0,
        2.38 + j * 0.14,
        0.52 - j * 0.014,
        2.5 + j * 0.14,
        0.49 - j * 0.014,
      );
    m.ring(shadow, x, 0, 2.94, 0.45, 2.95, 0.37);
    m.ring(cyan, x, 0, 2.95, 0.37, 2.95, 0.322);
    m.ring(black, x, 0, 2.95, 0.32, 2.89, 0.265);
    m.ring(-0xe2ffff, x, 0, 2.89, 0.27, 2.89, 0);
    m.box(hot, s * 0.426, 0.205, 2.39, 0.1, 0.07, 0.59);
  }
  return m.mesh(sky);
}

export function carrier(sky: T.Texture, stage: number) {
  const m = new Hull();
  m.loft(black, 0, [-6, 1, -0.35, 0.6], [-1, 2, -1.6, 1.85], [1, 1.3, -1.1, 1.12]);
  m.ring(steel, 0, 0, 0.8, 1.68, 1.48, 1.3, 12);
  m.ring(hot, 0, 0, 1.5, 1.31, 1.5, 1.19);
  m.ring(black, 0, 0, 1.52, 1.19, 1.33, 0.8);
  m.ring(light, 0, 0, 1.34, 0.82, 1.34, 0);
  for (const s of [-1, 1]) {
    const h = stage === 1 ? 0.37 : stage === 2 ? -0.78 : 0.92;
    for (const k of [-1, 1]) {
      const scale = k < 0 ? 0.8 : 1;
      const p = (w: number, z: number, offset = 0): V => [
        s * w * scale,
        k * (1.04 + h * (w - 2)) + offset,
        z,
      ];
      m.plate(black, 0.69, p(1, -3), p(6, -4), p(9.7, 1.8), p(6, 1), p(2, 0.15));
      m.plate(steel, 0.35, p(1, -3, 0.15), p(5.8, -4, 0.15), p(9.3, 1.6, 0.15), p(5.2, -1, 0.15));
      m.plate(ember, 0.28, p(5.1, -2, 0.22), p(5.8, -2.37, 0.22), p(8.57, 1, 0.22));
      for (let i = 0; i < 5; i++) {
        const [x, y, z] = p(2.2 + i * 0.8, i * 0.16);
        m.box(shadow, x, y, z, 0.66, 0.93, 0.97);
        m.box(hot, x, y, z + 0.52, 0.55, 0.128, 0.1);
      }
    }
    m.loft(shadow, s * 3.4, [-6, 0.24, -1, 1], [-0.8, 0.83, -1.55, 1.55], [1.91, 0.5, -0.8, 0.8]);
    m.box(hot, s * 3.4, 0, 1.94, 0.3, 1.14, 0.12);
    m.box(steel, s * 1.67, 0.5, -2, 0.68, 4.25, 1.28);
  }
  return m.mesh(sky);
}
