import * as T from "three";
import { procession, shrines } from "./shrines.ts";

const { sin, cos, PI, abs, pow } = Math;
const tau = PI * 2;
type Point = [number, number, number];
const ink = 0x131319,
  tile = 0x273342,
  jade = 0x425463,
  gold = 0xc48d48,
  bronze = 0x795337,
  cedar = 0x421b1c;
const lit = new T.MeshPhongMaterial({
  side: T.DoubleSide,
  vertexColors: true,
  shininess: 27,
  specular: 0x252728,
});
const unlit = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});

// Emit indexed strips directly. A row can be a turned profile, a bent ridge
// or a row of tiles. All objects of one material share the same draw call.
export class Carving {
  xyz: number[] = [];
  rgb: number[] = [];
  tris: number[] = [];
  private tint = new T.Color();
  vertex([x, y, z]: Point, color: number, light = 1) {
    this.xyz.push(x, y, z);
    const c = this.tint.setHex(color);
    this.rgb.push(c.r * light, c.g * light, c.b * light);
  }
  grid(
    rows: number,
    cols: number,
    point: (u: number, v: number, i: number, j: number) => void,
    loop = false,
  ) {
    const start = this.xyz.length / 3,
      stride = loop ? cols : cols + 1;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < stride; j++) {
        point(i / rows, j / cols, i, j);
        if (i === 0 || (!loop && j === cols)) continue;
        const a = start + i * stride + j,
          b = start + i * stride + ((j + 1) % stride);
        this.tris.push(a - stride, a, b, b, b - stride, a - stride);
      }
  }
  turn(x: number, y: number, z: number, profile: [number, number, number][], n = 10) {
    this.grid(
      profile.length - 1,
      n,
      (_u, v, i) => {
        const [h, r, c] = profile[i];
        this.vertex(
          [x + sin(tau * v) * r, y + h, z + cos(tau * v) * r],
          c,
          0.92 + 0.08 * cos(tau * v),
        );
      },
      true,
    );
  }
  // Tubular ribbons follow a 3D path. Parallel transport keeps the
  // cross-section from flipping on the upsweep at each end of a roof.
  tube(
    color: number,
    segments: number,
    path: (t: number) => Point,
    start: number,
    end = start,
    sides = 5,
  ) {
    const normal = new T.Vector3(),
      side = new T.Vector3(),
      delta = new T.Vector3();
    const points = Array.from({ length: segments + 1 }, (_, i) => path(i / segments));
    this.grid(
      segments,
      sides,
      (u, v, i, j) => {
        const [x, y, z] = points[i];
        if (j === 0) {
          delta
            .fromArray(points[Math.min(i + 1, segments)])
            .sub(side.fromArray(points[Math.max(0, i - 1)]))
            .normalize();
          if (i === 0)
            normal.set(0, Math.abs(delta.y) < 0.9 ? 1 : 0, Math.abs(delta.y) < 0.9 ? 0 : 1);
          side.crossVectors(delta, normal).normalize();
          normal.crossVectors(side, delta);
        }
        const a = tau * v,
          r = start + (end - start) * u,
          l = r * sin(a),
          m = r * cos(a);
        this.vertex(
          [
            x + normal.x * m + side.x * l,
            y + normal.y * m + side.y * l,
            z + normal.z * m + side.z * l,
          ],
          color,
        );
      },
      true,
    );
  }
  rod(c: number, a: Point, b: Point, r: number, s = r, n = 6) {
    this.tube(c, 1, (t) => (t ? b : a), r, s, n);
  }
  mesh(mat: T.Material) {
    if (!this.xyz.length) return;
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.tris);
    if (mat instanceof T.MeshPhongMaterial) geo.computeVertexNormals();
    return new T.Mesh(geo, mat);
  }
}

// The stage, gates and processional sculpture are three depths of the
// same set. A little coloured air separates their values. Compress high
// notes in the centre of the camera's field, including lit paper and the
// rear lanterns, so the moving weapon is the sharpest highlight there.
// Run the attenuation per vertex in the existing scenery batches.
const veil = `
  float vista(vec4 screen, float z){
    vec2 p=screen.xy/max(screen.w,.01);
    float central=1.-smoothstep(.04,.87,dot(p,p));
    float distant=smoothstep(.69,3.2,-z-mist.w);
    return (.09+.37*central)+distant*(.45-.1*central);
  }
`;
function atmosphere<M extends T.Material>(
  mat: M,
  mist: T.IUniform<T.Vector4>,
  time?: T.IUniform<number>,
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.mist = mist;
    if (time) {
      shader.uniforms.clock = time;
      shader.vertexShader =
        "uniform float clock;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
          vec3 transformed=position;
          float flex=smoothstep(.2,3.7,position.y);
          transformed.x+=flex*(.055*sin(clock*1.9+position.z)+.03*sin(clock*2.9+position.x*2.4));
          transformed.y+=flex*.07*sin(clock*2.4+position.x*1.1+position.z*3.1);
        `,
        );
    }
    const air = "uniform vec4 mist; varying float haze;\n";
    shader.vertexShader =
      air +
      veil +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n haze=vista(gl_Position,position.z);",
      );
    shader.fragmentShader =
      air +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        outgoingLight=mix(outgoingLight/(1.+haze*outgoingLight*1.3),mist.rgb,haze);
        #include <opaque_fragment>
      `,
      );
  };
  mat.customProgramCacheKey = () => (time ? "leaves" : "temple");
  return mat;
}

// A few dozen lights are batched into one camera-facing mesh. They share a
// slow flicker with different phase offsets and no depth writes to the floor.
function lanternLight(
  sources: Point[],
  radius: number[],
  tint: number,
  time: T.IUniform<number>,
  mist: T.IUniform<T.Vector4>,
) {
  const p: number[] = [],
    uv: number[] = [],
    r: number[] = [],
    indices: number[] = [];
  sources.forEach((pt, i) => {
    for (let j = 0; j < 4; j++) {
      p.push(...pt);
      r.push(radius[i]);
      uv.push(j & 1, j >> 1);
    }
    const a = i * 4;
    indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  });
  const mesh = new T.BufferGeometry();
  mesh.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  mesh.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  mesh.setAttribute("radius", new T.Float32BufferAttribute(r, 1));
  mesh.setIndex(indices);
  return new T.Mesh(
    mesh,
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color(tint) }, time, mist },
      vertexShader: `
      attribute float radius;
      uniform float time;
      uniform vec4 mist;
      varying float energy;
      ${veil}
      varying vec2 st;
      void main(){
        st=uv*2.-1.;
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.xy+=st*radius*(1.+.046*sin(3.1*time+position.x*3.));
        p.z+=.23;
        gl_Position=projectionMatrix*p;
        energy=1.-vista(gl_Position,position.z);
      }`,
      fragmentShader: `
      varying vec2 st;
      uniform vec3 tint;
      varying float energy;
      void main(){
        float r=dot(st,st);
        gl_FragColor=vec4(tint,energy*energy*(.69*exp(-r*22.)+.12*exp(-r*5.)));
        #include <colorspace_fragment>
      }`,
    }),
  );
}

// Projected against the sky, the outer sprays can have a distinct silhouette.
// On the fighting surface leaves collect in low, dark clusters by the rim.
function maple(
  frame: Carving,
  leaves: Carving,
  x: number,
  z: number,
  stage: number,
  random: () => number,
) {
  const palette =
    stage === 2
      ? [0xa3446f, 0xed659f, 0xffa5c4, 0xda84b1]
      : stage === 5
        ? [0xdd480e, 0xf18d14, 0xa71c0b, 0xe32613]
        : [0x8f1613, 0xc92f0f, 0xf16919, 0xad1c12];
  function leaf([a, b, c]: Point, size: number, onFloor = false) {
    const angle = random() * tau,
      col = palette[Math.floor(random() * palette.length)];
    const tilt = onFloor ? 0 : -0.18 - random() * 1.26;
    const tone = onFloor ? 0.31 : 1;
    const base = leaves.xyz.length / 3;
    leaves.vertex([a, b, c], col, tone * 0.46);
    for (let j = -5; j <= 5; j++) {
      const t = angle + j * 0.396;
      const len = size * (j % 2 ? 0.44 : 1) * (1 - j * j * 0.019);
      const h = sin(t) * len;
      leaves.vertex(
        [a + cos(t) * len, b + h * sin(tilt), c + h * cos(tilt)],
        col,
        tone * (j % 2 ? 0.63 : 1.12),
      );
      if (j > -5) leaves.tris.push(base, base + 5 + j, base + 6 + j);
    }
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 36; i++) {
      const u = random(),
        v = random();
      const d = 0.47 + v ** 3 * 1.42;
      const a = i % 2 ? sign * (x - d) : sign * (x - 0.75) * u;
      const c = i % 2 ? (2 * u - 1) * (z - 0.68) : d - z;
      leaf([a, 0.012 + random() * 0.005, c], 0.055 + 0.12 * random(), true);
    }
    // Leave a clear lane along the back rail for every camera, including
    // the steep portrait view and the low, travelling opening shot.
    const stem = (t: number): Point => [
      sign * (x + 5.38 - 4.7 * t + 0.24 * sin(13 * t)),
      -0.63 + 3.36 * t + 0.24 * sin(t * 11 + sign),
      -z - 0.91 + 0.29 * sin(t * 3),
    ];
    frame.tube(0x351e17, 30, (t) => stem(1 - (1 - t) ** 1.65 * 1.7), 0.25, 0.018, 7);
    for (let k = 0; k < 8; k++) {
      const root = stem(0.26 + k * 0.098);
      const reach = 0.41 + random() * 0.7,
        slope = random() * 1.63 - 0.69;
      const twig = (u: number): Point => [
        root[0] - sign * reach * u,
        root[1] + 0.2 * sin(u * 4) + u * slope,
        root[2] + u * 0.43,
      ];
      frame.tube(cedar, 4, twig, 0.055, 0.011);
      for (let i = 0; i < 11; i++) {
        const [a, b, c] = twig(0.12 + 0.84 * random());
        leaf(
          [a + 0.54 * (random() - 0.5), b + 0.34 * (random() - 0.5), c + 0.48 * (random() - 0.5)],
          0.15 + random() * 0.27,
        );
      }
    }
  }
}

export class Temple extends T.Group {
  private time = { value: 0 };
  private mist = { value: new T.Vector4() };
  private carvings = atmosphere(lit.clone(), this.mist);
  private lanterns = atmosphere(unlit.clone(), this.mist);
  private canopy = atmosphere(unlit.clone(), this.mist, this.time);
  private lights?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private underRoof?: T.Mesh;
  private previous = "";
  update(time: number) {
    this.time.value = time;
  }
  // A reflection camera placed below the stage would otherwise see the
  // undersides of the tiles and brackets instead of the reflected horizon.
  reflecting(active: boolean) {
    if (this.underRoof) this.underRoof.visible = !active;
  }
  build(x: number, z: number, stage: number, trial = -1) {
    const key = [x, z, stage, trial].join("/");
    if (this.previous === key) return;
    this.previous = key;
    for (const child of this.children) if (child instanceof T.Mesh) child.geometry.dispose();
    this.lights?.material.dispose();
    this.clear();
    const frame = new Carving(),
      roof = new Carving(),
      paper = new Carving(),
      leaves = new Carving();
    const shrine = shrines[trial];
    const air = new T.Color([0x62404a, 0x404867, 0x48355e, 0x78374b, 0x514659, 0x664248][stage]);
    this.mist.value.set(air.r, air.g, air.b, z);
    const red =
      shrine?.paint ?? [0x943627, 0x263c53, 0x4f285a, 0x651d13, 0x9f6725, 0x9b3125][stage];
    const accent =
      shrine?.silk ?? [0xff5417, 0xff881d, 0xff57b4, 0xff5214, 0xffc33c, 0xff8626][stage];
    const snow = stage === 1 && !shrine;
    let seed = 13587;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sources: Point[] = [],
      radii: number[] = [];

    // Fired clay caps overlap concave pan tiles. The four sloping skirts
    // meet along curved diagonal hips, ending in upturned bronze finials.
    for (const sign of [-1, 1]) {
      for (const side of [true, false]) {
        const half = side ? z : x,
          depth = side ? x : z;
        const n = Math.ceil((2 * half) / 0.49);
        function at(t: number, q: number, raise = 0): Point {
          const a = t * (half - 0.26 + q * 1.28),
            b = (depth - 0.26 + q * 1.28) * sign;
          const y = 0.038 - q * (0.53 + 0.29 * q) + pow(abs(t), 7) * (0.045 + q * 0.51) + raise;
          return side ? [b, y, a] : [a, y, b];
        }
        roof.grid(4, n * 6, (u, v, i, j) => {
          const ridge = 0.5 + 0.5 * cos(v * n * tau);
          const cap = 0.133 * ridge ** 2 + 0.024 * ridge;
          const color =
            snow && j % 6 !== 3
              ? 0x7895ac
              : stage === 3
                ? ridge > 0.7
                  ? 0x55312b
                  : 0x251a21
                : ridge > 0.7
                  ? jade
                  : tile;
          const glint = 0.71 + 0.29 * ridge + (i === 0 ? 0.36 : 0);
          roof.vertex(at(v * 2 - 1, u, cap), color, glint * (0.89 + random() * 0.18));
        });
        for (const q of [0.33, 0.69, 0.99]) {
          roof.grid(1, n * 4, (u, v) => {
            const a = 0.5 + 0.5 * cos(v * n * tau);
            roof.vertex(
              at(v * 2 - 1, q + u * 0.025, 0.022 + 0.14 * a * a + 0.018 * a),
              q > 0.9 ? bronze : jade,
              u ? 0.53 : 1.15,
            );
          });
        }
        roof.tube(bronze, 22, (t) => at(t * 2 - 1, 0.02, 0.066), 0.074);
        roof.tube(gold, 22, (t) => at(t * 2 - 1, -0.034, 0.031), 0.021);
        roof.tube(cedar, 20, (t) => at(t * 2 - 1, 0.97, -0.12), 0.14, 0.14, 8);
        for (let i = 1; i < n; i++) {
          const t = (i / n) * 2 - 1;
          roof.rod(
            i % 3 ? tile : bronze,
            at(t, 0.96, 0.056),
            at(t, 1.05, 0.056),
            0.119,
            0.122,
            8,
          );
          roof.rod(i % 3 ? jade : gold, at(t, 1.05, 0.056), at(t, 1.061, 0.056), 0.091, 0, 8);
        }
        // Staggered rafter ends and a second, darker, layer under the eave.
        roof.grid(2, 32, (u, v) =>
          roof.vertex(at(v * 2 - 1, 1 - u * 0.26, -0.18 - u * 0.62), u ? ink : red),
        );
        for (let i = 0; i < n; i += 2) {
          const t = ((i + 1) / n) * 2 - 1;
          roof.rod(red, at(t, 0.57, -0.56), at(t, 1, -0.23), 0.118, 0.091, 6);
        }
      }
      for (const rear of [-1, 1]) {
        const corner = (q: number, h: number): Point => [
          sign * (x - 0.22 + q * 1.48),
          h - 0.32 * q + 0.56 * pow(q, 4),
          rear * (z - 0.22 + q * 1.48),
        ];
        roof.tube(tile, 9, (t) => corner(t, 0.07), 0.154, 0.1, 8);
        roof.tube(gold, 9, (t) => corner(t, 0.196), 0.039, 0.015);
        roof.tube(bronze, 9, (t) => corner(t, 0.13 + 0.46 * t ** 7), 0.091, 0.009, 6);
        if (rear === -1)
          roof.tube(gold, 10, (t) => corner(0.7 + t * 0.28, 0.08 + 0.72 * t ** 2), 0.112, 0.005);
      }
    }

    // Ribbed silk lanterns are lit from within, brightest just below the
    // equator. Only the rear pair hang high enough to meet the skyline.
    function lantern(a: number, h: number, c: number, s: number, hanging = false) {
      const profile: [number, number, number][] = [
        [-0.42, 0.09, ink],
        [-0.345, 0.165, gold],
        [-0.31, 0.16, ink],
        [0.31, 0.16, ink],
        [0.36, 0.18, bronze],
        [0.385, 0.14, gold],
        [0.42, 0.09, ink],
      ];
      frame.turn(
        a,
        h,
        c,
        profile.map(([y, r, col]) => [y * s, r * s, col]),
      );
      paper.grid(
        16,
        12,
        (u, v, i) => {
          const t = u * 2 - 1,
            curve = Math.sqrt(1 - t * t * 0.66);
          const r = (0.308 - (i % 2 ? 0 : 0.012)) * s * curve;
          const warm =
            trial === 1 ? 0xbaffef : trial === 2 ? 0xf3ddff : stage === 2 ? 0xffaaa5 : 0xffce64;
          paper.vertex(
            [a + r * cos(tau * v), h + 0.31 * s * t, c + r * sin(tau * v)],
            abs(t) > 0.6 ? accent : warm,
            i % 2 ? 1.28 : 0.71,
          );
        },
        true,
      );
      sources.push([a, h, c + 0.12 * s]);
      radii.push(1.36 * s);
      if (hanging) {
        frame.rod(ink, [a, h - 0.31 * s, c], [a, h - 0.56 * s, c], 0.032);
        frame.turn(
          a,
          h - 0.58 * s,
          c,
          [
            [-0.23 * s, 0.057, red],
            [-0.05 * s, 0.028, red],
            [0, 0.061, gold],
            [0.06, 0.02, gold],
          ],
          6,
        );
      } else {
        frame.turn(a, h, c, [
          [-h - 0.2, 0.22, ink],
          [-0.42 * s, 0.11, bronze],
          [-0.4 * s, 0.13, gold],
        ]);
        frame.turn(a, h, c, [
          [0.32 * s, 0.36 * s, ink],
          [0.37 * s, 0.37 * s, bronze],
          [0.4 * s, 0.315 * s, tile],
          [0.53 * s, 0.09 * s, ink],
          [0.67 * s, 0.002, gold],
        ]);
      }
    }
    for (const sign of [-1, 1]) {
      // Offset the veranda gates so the central avenue remains an open view.
      const gate = sign * (x * (trial === 1 || trial === 4 ? 1.11 : 0.84)),
        half = Math.min(1.6, x * 0.235),
        back = -z - 0.72,
        peak = 4.12,
        post = half * 0.88;
      const rise = (t: number) => pow(abs(t), 3) * 0.58;
      for (const dir of [-1, 1]) {
        const a = gate + dir * post;
        frame.turn(a, 0, back, [
          [-1.6, 0.33, ink],
          [0.14, 0.3, ink],
          [0.25, 0.31, bronze],
          [0.35, 0.25, ink],
          [0.94, 0.2, ink],
          [0.98, 0.22, gold],
          [1.04, 0.214, ink],
          [1.07, 0.215, bronze],
          [1.11, 0.178, red],
          [3.13, 0.146, red],
          [3.19, 0.21, gold],
          [3.34, 0.244, cedar],
          [3.57, 0.196, red],
          [3.78, 0.36, ink],
          [3.86, 0.32, gold],
          [4.12, 0.28, red],
        ]);
        frame.rod(cedar, [a, 3.13, back], [a + dir * 0.66, 3.92, back], 0.092, 0.134);
        const hang = gate + dir * post * 0.69;
        frame.rod(ink, [hang, 3.52, back], [hang, 2.55, back], 0.021);
        lantern(hang, 2.46, back, half * 0.68, true);
      }
      // Architrave, thin copper flashing and a concave ridge. Varying
      // the depth creates the visible sweep in steep overhead views.
      const wing = half * 1.67;
      const canopy = (t: number, q: number, h = 0): Point => [
        gate + t * (wing + abs(q) * 0.19),
        peak + rise(t) * (1 + abs(q) * 0.25) + 0.42 * pow(1 - abs(q), 2) + h,
        back + q * 0.65,
      ];
      frame.grid(14, 30, (u, v, i) => {
        const rib = cos(tau * v * 15);
        const col = snow ? 0xbed4df : rib > 0 ? jade : tile;
        frame.vertex(canopy(v * 2 - 1, u * 2 - 1, rib * 0.038), col, i % 2 ? 0.95 : 1.08);
      });
      for (const dir of [-1, 1]) {
        frame.tube(ink, 24, (u) => canopy(u * 2 - 1, dir, -0.12), 0.146, 0.146, 8);
        frame.tube(bronze, 24, (u) => canopy(u * 2 - 1, dir * 1.18, -0.08), 0.038);
        frame.tube(red, 24, (u) => canopy(u * 2 - 1, dir * 0.67, -0.28), 0.111);
        frame.tube(
          gold,
          10,
          (u) => canopy(dir * (0.68 + u * 0.39), 0, 0.088 + 0.42 * u ** 4),
          0.113,
          0.005,
        );
        for (let i = -6; i <= 6; i++) {
          const t = i / 7;
          frame.rod(cedar, canopy(t, 0.08 * dir, -0.61), canopy(t, dir, -0.3), 0.075, 0.062);
        }
      }
      frame.tube(snow ? 0xe4eeff : ink, 26, (t) => canopy(t * 2 - 1, 0, 0.077), 0.119, 0.119, 8);
      frame.tube(
        red,
        18,
        (t) => [gate + (t * 2 - 1) * half * 1.36, 3.48 + 0.14 * pow(t * 2 - 1, 2), back],
        0.143,
        0.143,
        8,
      );
      frame.rod(bronze, [gate, 3.22, back + 0.2], [gate, 4, back + 0.2], 0.21, 0.25, 6);
      frame.rod(gold, [gate, 3.6, back + 0.39], [gate, 3.6, back + 0.5], 0.136, 0, 8);
      // Twisted shimenawa rope with folded white shide below the lintel.
      const cord = (t: number): Point => [
        gate + (2 * t - 1) * post,
        3.17 - sin(PI * t) * 0.48,
        back + 0.27,
      ];
      frame.tube(bronze, 18, cord, 0.048);
      frame.tube(
        gold,
        56,
        (u) => {
          const [a, b, c] = cord(u);
          return [a, b + 0.044 * sin(tau * u * 12), c + 0.044 * cos(tau * u * 12)];
        },
        0.015,
      );
      for (let i = -2; i <= 2; i++) {
        const [a, b, c] = cord(0.5 + i * 0.145);
        paper.grid(4, 1, (u, v, k) =>
          paper.vertex(
            [a + (v - 0.5) * 0.072 + 0.052 * (k % 2), b - u * (i ? 0.265 : 0.39), c + u * 0.042],
            0xead5a1,
            k % 2 ? 1 : 0.6,
          ),
        );
      }
      if (snow) {
        for (let i = 0; i < 19; i++) {
          const t = i / 9 - 1;
          frame.rod(
            0xc8edff,
            canopy(t, 1, -0.11),
            canopy(t, 1, -0.26 - random() ** 3 * 0.62),
            0.046 + random() * 0.044,
            0.003,
            5,
          );
        }
      }
      if (stage === 2 || stage === 4) {
        const ring = (t: number, r: number): Point => [
          gate + cos(t * tau) * r,
          1.59 + sin(t * tau) * r,
          back - 0.35,
        ];
        frame.tube(bronze, 45, (t) => ring(t, 1.15), 0.086);
        paper.tube(accent, 45, (t) => ring(t, 1.03), 0.031);
        for (let i = 0; i < 16; i++)
          frame.rod(gold, ring(i / 16, 1.14), ring(i / 16, i % 2 ? 1.3 : 1.49), 0.035, 0.015);
      }
      for (const t of [0.34, 0.72]) lantern(sign * t * x, 0.46, -z - 0.22, t > 0.5 ? 0.95 : 0.68);
      for (const t of [-0.76, -0.26, 0.33, 0.8]) lantern(sign * (x + 0.21), 0.38, z * t, 0.87);
    }
    if (shrine) procession(trial, x, z, frame, paper, leaves, lantern, random);
    else if (stage === 0 || stage === 2 || stage === 5) maple(frame, leaves, x, z, stage, random);
    const add = (mesh?: T.Mesh) => {
      if (mesh) this.add(mesh);
    };
    this.underRoof = roof.mesh(lit);
    add(this.underRoof);
    add(frame.mesh(this.carvings));
    add(paper.mesh(this.lanterns));
    add(leaves.mesh(this.canopy));
    this.lights = lanternLight(sources, radii, accent, this.time, this.mist);
    add(this.lights);
  }
}
