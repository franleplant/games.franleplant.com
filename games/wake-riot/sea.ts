import * as T from "three";
import { random } from "./courses.ts";
export const skies = [
  // zenith, horizon, cloud, shadow, fog, ocean, crest, sun, ambient
  [
    "#1362d7",
    "#8ae7ff",
    "#fffde9",
    "#b2daff",
    "#8ecef4",
    "#0262a7",
    "#10e6dc",
    "#fffcdc",
    "#fff9ee",
  ],
  [
    "#5043bd",
    "#ffad79",
    "#fff3b9",
    "#ff8d94",
    "#eaa497",
    "#303697",
    "#0dc4cb",
    "#ffea95",
    "#ffddb9",
  ],
  [
    "#073f95",
    "#3acdda",
    "#fffce6",
    "#83c9eb",
    "#70c9d8",
    "#083a75",
    "#18dcc3",
    "#fff4b0",
    "#ffeece",
  ],
  [
    "#131148",
    "#ff5090",
    "#ff91af",
    "#673dab",
    "#834abe",
    "#120f4c",
    "#4050bd",
    "#ffd9e2",
    "#b9a6ff",
  ],
];
function skyMap(theme: number) {
  const c = document.createElement("canvas");
  c.width = 4096;
  c.height = 768;
  const ctx = c.getContext("2d")!,
    colors = skies[theme];
  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(0.5, colors[0]);
  grad.addColorStop(0.85, colors[1]);
  grad.addColorStop(1, colors[4]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4096, 768);
  const rng = random(45);
  if (theme === 3)
    for (let i = 0; i < 580; i++) {
      ctx.fillStyle = "rgba(255,247,253," + rng() + ")";
      ctx.fillRect(rng() * 4096, rng() * 500, 2, 2);
    }
  for (let i = 0; i < 33; i++) {
    const x = rng() * 4096,
      y = 400 + rng() * 251,
      r = 30 + rng() * 84;
    const blobs = Array.from({ length: 16 }, (_, j) => [
      x + (rng() - 0.5) * 4 * r,
      y - r * rng() * 0.29,
      r * (j === 0 ? 1.1 : rng() * 0.65 + 0.23),
    ]);
    for (const dx of [-4096, 0, 4096]) {
      if (x + dx < -400 || x + dx > 4496) continue;
      ctx.save();
      ctx.translate(dx, 0);
      ctx.beginPath();
      ctx.rect(x - 4 * r, y - 3 * r, 8 * r, 3.25 * r);
      ctx.clip();
      for (let k = 0; k < 2; k++) {
        ctx.fillStyle = colors[2 + k];
        for (const [a, b, s] of blobs) {
          ctx.beginPath();
          ctx.ellipse(
            a + k * 0.13 * r,
            b + r * 0.36 * k,
            1.41 * s,
            s * 0.86,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
  const y = [288, 565, 365, 493][theme],
    x = 2070;
  const sun = ctx.createRadialGradient(x, y, 40, x, y, 333);
  sun.addColorStop(0, colors[7] + "ff");
  sun.addColorStop(0.37, colors[7] + "71");
  sun.addColorStop(1, colors[7] + "00");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 4096, 768);
  ctx.fillStyle = colors[7];
  ctx.beginPath();
  ctx.arc(x, y, theme === 1 ? 91 : 44, 0, 7);
  ctx.fill();
  if (theme !== 3) {
    // Small flocks over the headlands, kept clear of the racing line.
    ctx.fillStyle = theme === 1 ? "#633659a6" : "#1b4e81a6";
    for (let flock = 0; flock < 6; flock++) {
      const x = 130 + flock * 665,
        y = 510 + rng() * 75;
      for (let j = -3; j <= 3; j++) {
        const r = 0.55 + rng() * 0.41;
        ctx.save();
        ctx.translate(
          x + j * 36 + rng() * 14,
          y - Math.abs(j) * 13 + rng() * 21,
        );
        ctx.scale(r, r);
        ctx.rotate(rng() * 0.56 - 0.28);
        ctx.beginPath();
        ctx.moveTo(-17, -5);
        ctx.quadraticCurveTo(-6, -7, 0, 0);
        ctx.quadraticCurveTo(4, -7, 16, -6);
        ctx.quadraticCurveTo(6, -4, 0, 4);
        ctx.quadraticCurveTo(-8, -3, -17, -5);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  return map;
}
export function sky(theme: number) {
  const map = skyMap(theme);
  const shader = new T.ShaderMaterial({
    uniforms: { map: { value: map } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 d;uniform sampler2D map;
    void main(){vec3 v=normalize(d);gl_FragColor=texture2D(map,vec2(atan(v.x,-v.z)*.159155+.44,clamp(.1+v.y*.97,.0,1.)));
    #include <colorspace_fragment>
   }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(780, 48, 20), shader);
  dome.renderOrder = -50;
  return { dome, map };
}
// Tileable detail normals. Broad swell matches the physics model.
function ripples() {
  const N = 256,
    rng = random(1);
  const a = new Float32Array(N * N);
  for (let n = 4; n <= 128; n *= 2) {
    const noise = Float32Array.from({ length: n * n }, () => rng() - 0.5);
    const at = (x: number, y: number) => noise[(x % n) + (y % n) * n];
    for (let i = 0; i < N * N; i++) {
      const x = ((i % N) * n) / N,
        y = (Math.floor(i / N) * n) / N,
        l = Math.floor(x),
        t = Math.floor(y);
      const u = x - l,
        v = y - t;
      a[i] +=
        ((at(l, t) * (1 - u) + at(l + 1, t) * u) * (1 - v) +
          (at(l, t + 1) * (1 - u) + at(l + 1, t + 1) * u) * v) /
        Math.sqrt(n);
    }
  }
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < a.length; i++) {
    data[4 * i] = T.MathUtils.clamp(
      128 + (a[i] - a[i % N === N - 1 ? i - N + 1 : i + 1]) * 1980,
      0,
      255,
    );
    data[4 * i + 1] = T.MathUtils.clamp(
      128 + (a[i] - a[(i + N) % a.length]) * 1980,
      0,
      255,
    );
    data[4 * i + 2] = T.MathUtils.clamp(128 + a[i] * 303, 0, 255);
    data[4 * i + 3] = 255;
  }
  const map = new T.DataTexture(data, N, N);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export function ocean(
  theme: number,
  sea: number,
  reflection: T.Texture,
  cheap = false,
) {
  const colors = skies[theme],
    map = ripples();
  const water = new T.ShaderMaterial({
    uniforms: {
      clock: { value: 0 },
      sea: { value: sea },
      noiseMap: { value: map },
      mirror: { value: reflection },
      deep: { value: new T.Color(colors[5]) },
      foam: { value: new T.Color(colors[6]) },
      mist: { value: new T.Color(colors[4]) },
      sun: { value: new T.Color(colors[7]) },
    },
    vertexShader: `uniform float clock,sea; varying vec3 world,normalWave;varying vec4 screen;
    void main(){
      vec3 p=(modelMatrix*vec4(position,1.)).xyz;
      vec3 phase=vec3(.225*p.x+.106*p.z+1.72*clock,.295*p.z-.115*p.x-1.93*clock,.56*p.x+.28*p.z-2.7*clock);
      vec3 slope=cos(phase)*vec3(.19,.12,.06)*sea;
      p.y=dot(vec3(.19,.12,.06),sin(phase))*sea;
      normalWave=vec3(-dot(vec3(.225,-.115,.56),slope),1.,-dot(vec3(.106,.295,.28),slope));
      world=p;screen=projectionMatrix*viewMatrix*vec4(p,1.);
      gl_Position=screen;
    }`,
    fragmentShader: `uniform float clock;uniform vec3 deep,foam,mist,sun;uniform sampler2D noiseMap,mirror;
     varying vec3 world,normalWave;varying vec4 screen;
     void main(){
       vec3 v=cameraPosition-world;float dist=length(v);v=normalize(v);
       vec3 a=texture2D(noiseMap,world.xz*.06+clock*vec2(.04,.018)).rgb-.5;
       vec3 b=texture2D(noiseMap,world.zx*vec2(.16,.1)+clock*vec2(.058,-.036)).rgb-.5;
       vec3 n=normalWave;n.xz+=.23*(a.xy+b.yx);n=normalize(n);
       float fre=pow(1.-clamp(dot(v,n),0.,1.),3.);
       vec2 uv=screen.xy/screen.w*.5+.5+n.xz*vec2(.12,.28)+.09*vec2(.0,a.z);
       vec3 reflection=texture2D(mirror,clamp(uv,vec2(.002),vec2(.998))).rgb;
       float f=.28+world.y*.34+n.x*.76+a.z*.3+b.z*.2;
       vec3 col=mix(deep,foam,clamp(f,.0,.94));
       col=mix(col,reflection,.15+.53*fre);
       float caustic=pow(max(0.,1.-abs(a.z-b.z+.18)*3.),4.);
       col+=foam*(1.-fre)*caustic*.097;
       vec3 light=normalize(vec3(.28,.42,-1.));
       float spot=clamp(dot(reflect(-v,n),light),0.,1.);
       col+=sun*(pow(spot,12.)*.11+pow(spot,310.)*1.42);
       float fleck=smoothstep(.43,.61,a.z+b.z+world.y*.42);
       col+=mix(foam,sun,.54)*fleck*(.52+.48*spot);
       col+=vec3(.85)*smoothstep(.58,.78,a.z+b.z+world.y*.3)*.45;
       col=mix(col,mist,smoothstep(84.,390.,dist));
       gl_FragColor=vec4(col,1.);
       #include <colorspace_fragment>
     }`,
  });
  const grid = new T.PlaneGeometry(2, 2, cheap ? 94 : 134, cheap ? 94 : 134);
  grid.rotateX(-Math.PI / 2);
  const spread = (n: number) => n * (32 + 420 * n ** 4);
  const attr = grid.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    attr.setXYZ(i, spread(attr.getX(i)), 0, spread(attr.getZ(i)));
  }
  const mesh = new T.Mesh(grid, water);
  mesh.frustumCulled = false;
  return { mesh, map };
}
