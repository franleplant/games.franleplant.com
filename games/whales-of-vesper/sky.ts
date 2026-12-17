import * as T from "three";
import {
  Craft,
  v,
  group,
  PI,
  tau,
  rand,
  glow,
  ink,
  teal,
  wood,
  red,
  lemon,
  gold,
  slate,
  cream,
  bone,
  brass,
} from "./craft.ts";
import { whale } from "./whale.ts";
import type { Voyage } from "./game.ts";

const palettes = [
  [0x15649c, 0x76d8e6, 0xffd5a0, 0xffe5ab, 0xfff8cb, 0xc48167],
  [0x154199, 0x54cde6, 0xffedc7, 0xffedc2, 0xfffeed, 0xa2a6b0],
  [0x110f34, 0x655185, 0xff9373, 0xffac91, 0xffd295, 0x685783],
  [0x090c2d, 0x214275, 0x51bcc4, 0xaaeaff, 0xccfbff, 0x374578],
  [0x2d174c, 0xd95566, 0xffb657, 0xffce78, 0xfff4aa, 0xba5564],
];
const color = (value: number) => new T.Color(value);
const srgb = (value: number) => color(value).convertLinearToSRGB();
function skyline(b: Craft, r: () => number, x: number, y: number, z: number, s: number) {
  b.add("cone", 0x544453, x, y - 11 * s, z, 6 * s, 24 * s, 6 * s, PI);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      dx = x + 4 * s * Math.sin(a),
      dz = z + 4 * s * Math.cos(a);
    b.add("rock", i % 2 ? 0x63515c : 0x494154, dx, y - s * 4, dz, s * 2.2, s * (5 + r() * 5), s * 2.2);
    b.add("rock", 0x39615a, dx, y + 1 * s, dz, s * 2.2, s * 1.5, s * 2.2);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      dx = x + (i ? 4 : 0) * s * Math.sin(a),
      dz = z + (i ? 4 : 0) * s * Math.cos(a),
      h = s * (i ? 3 + r() * 6 : 15),
      w = s * (i ? 1 : 2);
    b.rod(i % 2 ? bone : cream, dx, y + h * 0.5, dz, w, h);
    b.rod(brass, dx, y + h, dz, w * 1.14, 0.39 * s);
    b.add("cone", i % 3 ? teal : wood, dx, y + h + 1.64 * s, dz, w * 1.38, 3.46 * s, w * 1.38);
    b.rod(gold, dx, y + h + 3.2 * s, dz, 0.053 * s, 2 * s);
    for (let j of [-1, 0, 1]) {
      b.rod(ink, dx, y + h - s * 1.25 + j * s * 0.61, dz, w * 1.01, 0.34 * s);
      b.rod(lemon, dx, y + h - s * 1.25 + j * s * 0.61, dz, w * 1.02, 0.076 * s, true);
    }
  }
  for (let i = 0; i < 4; i++) b.ring(gold, x, y + 13 * s, z, s * (4.6 + i * 0.29), false, false, true);
}
export function sky(scene: T.Scene, game: Voyage, sun: T.DirectionalLight, hemi: T.HemisphereLight) {
  const ch = game.chapter,
    [a, b, h, light, s, c] = palettes[ch],
    dark = ch === 2 || ch === 3;
  scene.fog = new T.FogExp2(h, ch === 2 ? 0.021 : ch === 3 ? 0.016 : 0.014);
  const sunDir = v(0.52, ch === 3 ? 0.39 : 0.26, -1).normalize();
  sun.color.set(light);
  sun.intensity = dark ? 2.03 : 2.74;
  hemi.color.set(dark ? 0xa2c7ff : 0xfff5ec);
  hemi.groundColor.set(dark ? 0x916590 : 0xe2977f);
  hemi.intensity = dark ? 1.56 : 1.89;
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      topC: { value: srgb(a) },
      midC: { value: srgb(b) },
      edge: { value: srgb(h) },
      sunColor: { value: srgb(s) },
      shade: { value: srgb(c) },
      sunDir: { value: sunDir },
      time: { value: 0 },
      night: { value: ch === 3 ? 1 : 0 },
    },
    vertexShader: `varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
 varying vec3 ray;uniform vec3 topC,midC,edge,sunColor,shade,sunDir;uniform float time,night;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float fbm(vec2 p){return noise(p)*.53+noise(p*2.07)*.27+noise(p*4.14)*.125+noise(p*8.22)*.064+noise(p*16.45)*.031;}
 void main(){
 vec3 d=normalize(ray);float y=max(d.y,0.);float dst=distance(d,sunDir);
 vec3 sky=mix(edge,midC,smoothstep(.0,.36,y));sky=mix(sky,topC,smoothstep(.23,.91,y));
 float haze=exp(-dst*4.3);
 sky+=sunColor*(haze*.85+.24*exp(-abs(.099-dst)*78.));
 sky=mix(sky,vec3(1.,1.,.94),1.-smoothstep(.076,.078,dst));
 if(d.y>0.){
 vec2 coord=d.xz/(d.y+.075)*2.8+vec2(time*.013,0.);
 float m=fbm(coord*vec2(.85,1.8)); float wisps=smoothstep(.48,.83,m)*smoothstep(.0,.2,y);
 sky=mix(sky,sunColor,wisps*(.8-night*.65));
 if(night>.0){vec2 uv=d.xz/(y+.55)*210.;float stars=step(.987,hash(floor(uv)))*(1.-smoothstep(.0,.21,length(fract(uv)-.5)));sky+=stars;
 sky+=vec3(.03,.44,.25)*exp(-abs(y-.42-.16*sin(4.*d.x+d.z+time*.13))*12.)*noise(d.xz*vec2(67.,3.));}
 }else{
 vec2 uv=d.xz/(-d.y+.025)*2.8+vec2(time*.035,0.);
 float n=fbm(uv);vec3 sea=mix(shade,sunColor,smoothstep(.29,.74,n));
 sky=mix(edge,sea,smoothstep(.0,.32,-d.y));}
 gl_FragColor=vec4(sky+(hash(gl_FragCoord.xy)-.5)*.009,1.);}`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(370, 40, 24), mat);
  dome.renderOrder = -1;
  scene.add(dome);
  const r = rand(147 + ch * 39),
    builder = new Craft(scene);
  for (let i = 0; i < 26; i++) {
    const angle = ((i + 0.3) * tau) / 26,
      R = 117 + 75 * r(),
      x = Math.cos(angle) * R,
      z = Math.sin(angle) * R - 25,
      height = r() * 60 + 20;
    builder.add("rock", 0x63576f, x, -51, z, 27, height * 1.43, 32, 0.12, angle, 0.13);
    builder.add("cone", 0xceaaa1, x, -35 + 0.99 * height, z, 13, 0.55 * height, 17, 0.16, angle, 0.07);
  }
  const towers = [
    [-64, -18, -54, 1.65],
    [73, -25, -71, 1.91],
    [-8, -18, -119, 1.8],
    [75, -16, 12, 2.2],
    [-78, -6, 45, 2],
    [20, -26, 74, 3],
    [-93, -22, -104, 2.9],
  ];
  for (const [x, y, z, size] of towers) skyline(builder, r, x, y, z, size);
  for (let i = 0; i < 6; i++) {
    const [x, y, z] = towers[i],
      [u, w, t] = towers[(i + 1) % 6];
    builder.cable(v(x, y + 5, z), v(u, w + 6, t), 9, 0.116, slate);
  }
  // The cloud banks are lit from above, with lobes of varying scale around a flatter base.
  const clouds = group(scene),
    bank = new Craft(clouds);
  for (let i = 0; i < 96; i++) {
    const x = r() * 250 - 125,
      z = r() * 250 - 166,
      y = -28 + r() * 10 + (Math.abs(x) > 50 ? r() * 19 : 0);
    const width = 6 + r() * 14;
    for (let j = 0; j < 8; j++) {
      const rad = width * (0.39 + r() * 0.42);
      bank.add(
        "rock",
        dark ? 0x807696 : 0xffecd8,
        x + (r() - 0.5) * width * 2,
        y + r() * 4,
        z + (r() - 0.5) * width * 2,
        rad,
        rad * (0.42 + r() * 0.32),
        rad,
        0,
        r() * 3,
      );
    }
  }
  bank.finish(false);
  for (let i = 0; i < 4; i++) {
    const x = (r() - 0.5) * 170,
      y = 9 + r() * 30,
      z = -50 - r() * 76;
    builder.add("ball", i % 2 ? red : bone, x, y, z, 5.8, 2.2, 2.2);
    builder.box(ink, x, y - 2.6, z, 4, 1, 1.2);
    for (let j = -3; j <= 3; j++)
      builder.add(
        "wire",
        brass,
        x + j,
        y,
        z,
        2.27 * Math.sqrt(1 - (j * j) / 34),
        2.27 * Math.sqrt(1 - (j * j) / 34),
        2.27,
        0,
        PI / 2,
      );
    builder.add("leaf", teal, x + 4, y, z, 0.91, 3.2, 0.16);
  }
  builder.finish(false);
  const whales = [whale(scene, 2.14), whale(scene, 1.15, false), whale(scene, 1.51, false)];
  const calf = ch === 3 ? whale(scene, 1.29, false) : undefined;
  const birds = group(scene),
    wings = [] as T.Group[];
  for (let j = 0; j < 2; j++) {
    const flock = group(birds);
    wings.push(flock);
    const wing = new Craft(flock),
      rnd = rand(57);
    for (let i = 0; i < 25; i++) {
      const x = rnd() * 30,
        y = rnd() * 8,
        z = rnd() * 17;
      wing.add("leaf", ink, x + (j ? 0.36 : -0.36), y, z, 0.48, 0.056, 0.24, 0, 0.18, j ? 0.32 : -0.32);
    }
    wing.finish(false);
  }
  const mist = ch === 2 || ch === 4;
  const sparks = new T.BufferGeometry(),
    pts: number[] = [];
  for (let i = 0; i < (mist ? 1400 : 480); i++)
    pts.push((r() - 0.5) * 45, r() * 26 - 7, (r() - 0.5) * 45);
  sparks.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  const dust = new T.Points(
    sparks,
    new T.PointsMaterial({
      size: mist ? 0.045 : 0.069,
      color: mist ? 0xb2edff : 0xffe198,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  let mark = 0;
  const lamp = glow(scene, 0, 0, 0, 0xffe198, 6);
  return (t: number, camera: T.Camera, menu: boolean) => {
    dome.position.copy(camera.position);
    mat.uniforms.time.value = t;
    clouds.position.x = Math.sin(t * 0.037) * 8;
    birds.position.set(
      Math.sin(t * 0.11) * 49 - 18,
      11 + Math.cos(t * 0.33) * 2,
      -43 - Math.cos(t * 0.11) * 32,
    );
    wings.forEach((f, i) => (f.position.y = Math.sin(t * 5.8 + i * 0.21) * 0.21));
    whales.forEach((w, i) => {
      const a = t * (i ? 0.056 : 0.07) + i * 2.3;
      w.animate(t * 0.85 + i * 3);
      if (i === 0) {
        w.root.position.set(
          menu ? 12 + Math.sin(t * 0.11) * 1.8 : Math.cos(a + 0.51) * 31 - 1,
          (menu ? 12 : ch === 0 ? 13 : 21) + Math.sin(t * 0.42) * 1.36,
          menu ? -23 : -32 + Math.sin(a) * 7,
        );
        w.root.rotation.y = menu ? -0.44 : Math.cos(a) * -0.36;
        if (game.end >= 0) {
          const f = Math.min(16, game.endingTime),
            e = game.end;
          w.root.position.set(
            23 + Math.sin(t * 0.18) * 2 - (e === 2 ? 0.27 : 0) * f,
            (e === 1 ? 20 : 26) + Math.sin(t * 0.54) * 1.2 + (e === 0 ? 0.73 : e === 2 ? 0.35 : 0) * f,
            -78 - (e === 1 ? f : 0),
          );
          w.root.rotation.y = -0.43;
        }
      } else {
        w.root.position.set(
          Math.cos(a) * 45,
          22 + 4 * Math.sin(t * 0.26 + i * 5),
          -36 + Math.sin(a) * 47,
        );
        w.root.rotation.y = PI / 2 - a;
      }
    });
    lamp.position.copy(whales[0].root.position).add(v(-3.4, 9, 0));
    if (calf) {
      calf.animate(t * 0.64);
      const f = game.has("eye") ? Math.min(1, (game.time - mark) * 0.27) : 0;
      if (!game.has("eye")) mark = game.time;
      calf.root.position.set(5.5 + f * 19, 2.4 + Math.sin(t * 0.72) * 0.28 + f * 11, -37 - f * 10);
    }
    const arr = sparks.attributes.position;
    dust.position.copy(camera.position);
    for (let i = 0; i < arr.count; i++) {
      const y = pts[i * 3 + 1];
      arr.setY(
        i,
        ((((pts[i * 3 + 1] +
          37 +
          (mist && game.stormOn ? -1 : 1) * t * (mist && game.stormOn ? 16 : 0.39)) %
          26) +
          26) %
          26) -
          8,
      );
      arr.setX(i, pts[i * 3] + Math.sin(y * 0.45 + t * 0.46 + i) * 0.54);
    }
    arr.needsUpdate = true;
  };
}
