import * as T from "three";
import { surfaces } from "./surfaces.ts";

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
  mesh(sky: T.Texture, kind: "fighter" | "ship" | "tower" = "ship") {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("paint", new T.Float32BufferAttribute(this.paint, 4));
    geometry.computeVertexNormals();
    // Colours and the sky photograph are display-referred. Reflections are sampled
    // in world space so the cockpit and polished panels catch the sunset in turns.
    return new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: {
          ...surfaces(sky),
          sky: { value: sky },
          wraith: { value: false },
          drive: { value: false },
          isTower: { value: kind === "tower" },
          isFighter: { value: kind === "fighter" },
        },
        side: T.DoubleSide,
        vertexShader: `
        attribute vec4 paint;
        uniform bool wraith,isFighter,isTower;
        varying vec4 coat;
        varying vec3 n, p, local, tangent;
        varying vec2 panel;
        void main(){
          coat=paint;
          if(wraith && paint.a==0.){
            if(paint.r>.9 && paint.g>.9)coat.rgb=vec3(.23,.25,.41);
            else if(paint.r>.9)coat.rgb=vec3(.86,.34,1.);
          }
          // Project each flat polygon along its dominant axis. Project in
          // object space so both the reflection and rivets track a barrel roll.
          vec3 axis=abs(normal);
          bool side=axis.x>max(axis.z,axis.y);
          tangent=mat3(modelMatrix)*(side?vec3(0.,0.,1.):vec3(1.,0.,0.));
          panel=(side?position.zy:(axis.y>axis.z?position.xz:position.xy));
          panel=panel/(isTower?10.:isFighter?2.6:4.)+vec2(.06,.14);
          local=position;
          n=mat3(modelMatrix)*normal;
          p=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `
        uniform sampler2D sky,plates;
        uniform bool isTower,isFighter,wraith,drive;
        uniform float sector;
        varying vec4 coat;
        varying vec3 n,p,local,tangent;
        varying vec2 panel;
        void main(){
          if(isTower && p.y< -18.)discard;
          vec3 V=normalize(cameraPosition-p);
          vec3 N=normalize(n);
          if(dot(N,V)<0.) N=-N;
          vec3 detail=texture2D(plates,panel).rgb;
          vec3 U=normalize(tangent);
          if(coat.a<.1) N=normalize(N+(U*(detail.g-.5)+cross(N,U)*(detail.b-.5))*.58);
          vec3 L=normalize(vec3(.55,.45,-.9));
          vec3 R=reflect(-V,N);
          vec3 env=texture2D(sky,vec2(.5+.46*R.x,.19+.78*abs(R.y))).rgb;
          float fresnel=pow(1.-clamp(dot(V,N),0.,1.),3.);
          float spec=pow(max(dot(R,L),0.),36.);
          vec3 sun=sector==2.?vec3(.33,.86,1.):sector==3.?vec3(1.,.32,.12):vec3(1.,.68,.37);
          vec3 tint=mix(vec3(.18,.22,.31),vec3(.77,.84,.95),N.y*.5+.5);
          env=mix(env,env.bgr,sector==2.?.82:0.);
          vec3 paint=coat.rgb;
          if(coat.a<.1) paint*=.25+detail.r;
          vec3 col=paint*(tint+sun*max(dot(N,L),0.)*.52);
          col+=sun*spec*.91+env*(.045+fresnel*.32+coat.a*.90);
          col+=vec3(.32,.61,.85)*pow(max(dot(R,normalize(vec3(-.7,.8,.2))),0.),20.)*.42;
          if(isFighter){
            vec3 pos=vec3(abs(local.x),local.yz);
            float root=length(pos.xy-vec2(1.14,.19));
            col*=mix(.58,1.,smoothstep(.14,.63,root));
            float engine=length(pos-vec3(.91,0.,3.08));
            vec3 thrust=drive?vec3(1.,.49,.03):wraith?vec3(.7,.09,.86):vec3(.04,.74,1.);
            col+=thrust*exp(-4.*max(0.,engine-.26));
            if(coat.a>.9 && engine<.51) {
              gl_FragColor=vec4(mix(thrust,vec3(1.),smoothstep(.35,.95,coat.r)),1.);
              return;
            }
          }
          // Compress sunlit white paint to preserve highlights and seams.
          vec3 peak=max(col-.80,vec3(0.));
          col-=peak-peak/(1.+peak*4.);
          if(coat.a>.9) col=coat.rgb;
          if(isTower){
            if(coat.a>.9 && sector==2.)col=vec3(.26,.89,1.);
            float haze=1.-exp(-.0045*length(cameraPosition-p));
            col=mix(col,sector==2.?vec3(.23,.44,.57):vec3(.56,.37,.34),haze);
          }
          gl_FragColor=vec4(col,1.);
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
    // Squadron identification bands and a slim beacon on the wingtip.
    for (const w of [3.02, 3.13])
      m.face(
        black,
        pt(w, 0.95, 0.244),
        pt(w + 0.057, 1.01, 0.244),
        pt(w + 0.057, 1.94, 0.244),
        pt(w, 1.94, 0.244),
      );
    m.face(
      ember,
      pt(1.57, 0.48, 0.249),
      pt(1.84, 0.69, 0.249),
      pt(2.31, 1.7, 0.249),
      pt(2.17, 1.68, 0.249),
    );
    m.box(black, s * 4.27, -0.088, 2.58, 0.29, 0.11, 0.19);
    m.box(cyan, s * 4.27, -0.086, 2.68, 0.22, 0.051, 0.034);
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
      s * 1.92,
      [-1.51, 0.066, -0.094, 0.041],
      [-0.56, 0.085, -0.15, 0.061],
      [0.16, 0.125, -0.22, 0.106],
    );
    m.box(alloy, s * 1.92, -0.035, -1.24, 0.197, 0.174, 0.13);
    m.box(cyan, s * 1.92, -0.033, -1.52, 0.122, 0.086, 0.058);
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
      // Twin chevrons on both sides of the canted fin.
      const mark = (u: number, z: number) => fin(u, z, h + Math.sign(h) * 0.012);
      m.face(shadow, mark(0.18, 1.88), mark(1.13, 2.21), mark(1.13, 2.33), mark(0.18, 2.108));
      for (const offset of [0, 0.205]) {
        const tip = mark(0.71 + offset, 1.785 + offset * 0.62);
        const notch = mark(0.57 + offset, 1.785 + offset * 0.62);
        for (const side of [-1, 1])
          m.face(
            offset ? ember : black,
            tip,
            notch,
            mark(0.36 + offset, 1.785 + offset * 0.62 + side * 0.22),
            mark(0.5 + offset, 1.785 + offset * 0.62 + side * 0.22),
          );
      }
      m.face(ember, mark(0.21, 1.1), mark(0.21, 1.62), mark(0.25, 1.62), mark(0.25, 1.14));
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
    for (let k = 0; k < 16; k++) {
      const nozzle = (j: number, z: number, r: number): V => [
        x + Math.cos(((k + j) * Math.PI) / 8) * r,
        Math.sin(((k + j) * Math.PI) / 8) * r,
        z,
      ];
      m.face(
        k % 2 ? alloy : shadow,
        nozzle(0, 2.49, 0.527),
        nozzle(0.78, 2.49, 0.527),
        nozzle(0.78, 2.96, 0.46),
        nozzle(0, 2.96, 0.46),
      );
      m.face(
        steel,
        nozzle(0, 2.96, 0.46),
        nozzle(0.78, 2.96, 0.46),
        nozzle(0.78, 2.96, 0.388),
        nozzle(0, 2.96, 0.388),
      );
    }
    m.ring(cyan, x, 0, 2.95, 0.37, 2.95, 0.322);
    m.ring(black, x, 0, 2.95, 0.32, 2.89, 0.265);
    m.ring(-0xe2ffff, x, 0, 2.89, 0.27, 2.89, 0);
    m.box(hot, s * 0.426, 0.205, 2.39, 0.1, 0.07, 0.59);
  }
  return m.mesh(sky, "fighter");
}

export function carrier(sky: T.Texture, stage: number) {
  const m = new Hull();
  const trim = stage === 1 ? 0xe65521 : stage === 2 ? 0x8277bf : 0xb52011;
  m.loft(black, 0, [-6, 1, -0.35, 0.6], [-1, 2, -1.6, 1.85], [1, 1.3, -1.1, 1.12]);
  m.ring(shadow, 0, 0, 0.5, 2.58, 1.07, 1.65, 12);
  m.ring(trim, 0, 0, 0.7, 2.28, 0.83, 2.07, 12);
  m.ring(steel, 0, 0, 0.8, 1.68, 1.48, 1.3, 12);
  m.ring(hot, 0, 0, 1.5, 1.31, 1.5, 1.19);
  m.ring(black, 0, 0, 1.52, 1.19, 1.33, 0.8);
  m.ring(light, 0, 0, 1.34, 0.82, 1.34, 0);
  for (const s of [-1, 1]) {
    const h = stage === 1 ? 0.32 : stage === 2 ? -0.61 : 0.72;
    for (const k of [-1, 1]) {
      const scale = k < 0 ? 0.8 : 1;
      const p = (w: number, z: number, offset = 0): V => [
        s * w * scale,
        k * (1.04 + h * (w - 2)) + offset,
        z,
      ];
      m.plate(black, 0.69, p(1, -3), p(6, -4), p(9.7, 1.8), p(6, 1), p(2, 0.15));
      m.plate(steel, 0.35, p(1, -3, 0.15), p(5.8, -4, 0.15), p(9.3, 1.6, 0.15), p(5.2, -1, 0.15));
      m.plate(trim, 0.28, p(5.1, -2, 0.22), p(5.8, -2.37, 0.22), p(8.57, 1, 0.22));
      // Sweep the armour out from the core in overlapping radial blades.
      m.face(
        steel,
        p(1.5, 0.5, 0.55),
        p(9.6, 1.9, 0.22),
        p(7.8, 1.81, -0.62),
        p(2.35, 0.73, -1.13),
      );
      m.face(
        trim,
        p(5.74, 1.5, 0.29),
        p(9.48, 1.98, 0.17),
        p(8.16, 1.92, -0.42),
        p(5.91, 1.62, -0.33),
      );
      if (stage === 1) {
        m.face(
          alloy,
          p(6.17, 1.66, 0.43),
          p(10.9, 2.4, -0.07),
          p(9.12, 2.29, -0.49),
          p(6.2, 1.93, -1.14),
        );
        m.face(
          trim,
          p(6.25, 2.25, -0.6),
          p(9.5, 2.4, -0.21),
          p(7.62, 2.34, -0.74),
          p(6.21, 2.23, -1.11),
        );
      }
      for (let i = 0; i < 5; i++) {
        const [x, y, z] = p(2.2 + i * 0.8, i * 0.16);
        m.box(shadow, x, y, z, 0.66, 0.93, 0.97);
        m.box(hot, x, y, z + 0.52, 0.55, 0.128, 0.1);
      }
    }
    m.loft(shadow, s * 3.4, [-6, 0.24, -1, 1], [-0.8, 0.83, -1.55, 1.55], [1.91, 0.5, -0.8, 0.8]);
    m.box(hot, s * 3.4, 0, 1.94, 0.3, 1.14, 0.12);
    m.box(steel, s * 1.67, 0.5, -2, 0.68, 4.25, 1.28);
    if (stage === 2) {
      // Forked outriggers frame Viper's destructible gun batteries.
      m.ring(shadow, s * 6.36, 0, -1.3, 3.66, 0.12, 3.28, 12);
      m.ring(0x605983, s * 6.36, 0, 0.12, 3.28, 0.31, 2.97, 12);
      m.ring(-0xc977ff, s * 6.36, 0, 0.31, 2.97, 0.32, 2.91, 12);
      m.loft(
        steel,
        s * 9.58,
        [-6, 0.25, -0.41, 0.4],
        [-1, 0.72, -1.3, 1.7],
        [3, 0.28, -0.51, 0.76],
      );
      m.box(trim, s * 9.58, 0, 3.05, 0.46, 0.85, 0.14);
    }
    if (stage === 3) {
      // Leviathan's twin broadside arrays rise well above the bridge.
      for (let i = 0; i < 3; i++) {
        const x = s * (6.05 + i * 1.15),
          height = 5.64 + i * 1.38;
        m.loft(
          black,
          x,
          [-4, 0.23, -height * 0.54, height * 0.83],
          [0, 0.86, -height * 0.93, height],
          [2.24, 0.43, -height * 0.77, height * 0.91],
        );
        m.box(trim, x, height * 0.38, 2.35, 0.88, height * 0.75, 0.75);
        m.box(steel, x, -height * 0.44, 2.35, 0.93, height * 0.57, 0.75);
        m.box(hot, x, 0, 2.82, 0.54, 1.98, 0.22);
        m.box(hot, x, height * 0.84, 2.3, 0.32, 0.41, 0.24);
      }
    }
  }
  return m.mesh(sky);
}
