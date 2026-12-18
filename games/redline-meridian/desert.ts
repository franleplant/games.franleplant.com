import * as T from "three";
import { Forge } from "./forge.ts";
import { rng, type Route } from "./road.ts";
import { scenery } from "./landmarks.ts";

const tones = [
  // zenith, horizon, disc, key light, fill light, rock, sand, road, sun azimuth
  [
    0x105376, 0xffb672, 0xffdf94, 0xffb568, 0xffdcc3, 0xbe5938, 0xec8c43,
    0x544454, -0.17,
  ],
  [
    0x24285f, 0xff94a4, 0xffceb7, 0xff9898, 0xead4ff, 0x704e85, 0xffd9cf,
    0x424459, 0.1,
  ],
  [
    0x100f2d, 0x9760a6, 0xfdd5f6, 0xfd757d, 0xabb4ff, 0x563a65, 0x4a4471,
    0x38334f, -0.3,
  ],
  [
    0x070a21, 0x156186, 0xdef8ff, 0x45deff, 0x7690da, 0x253552, 0x243355,
    0x343953, 0.4,
  ],
  [
    0x1d2856, 0x83a2c7, 0xe5f0ff, 0x93c9ff, 0xbbdcff, 0x8b90b0, 0xf5fcff,
    0x464255, -0.29,
  ],
  [
    0x2993a9, 0xffd6a8, 0xffeda4, 0xffcf9d, 0xf9ece1, 0xd59577, 0xecc9a3,
    0x695568, 0.01,
  ],
];
const worldVertex = `
varying vec3 vN, vP, vLocal;
varying vec4 vF;
attribute vec4 finish;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vP=p.xyz; vN=mat3(modelMatrix)*normal;vF=finish;vLocal=position;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`;
const uniforms = `
uniform vec3 zen, haz, disc, sun, key, fill, stone, soil, tar, eye;
uniform float phase, clock;
uniform sampler2D noiseMap, rockMap, asphalt, panorama;
uniform highp sampler2DShadow occlusion;
uniform mat4 lightVP;
uniform vec3 illumination;
uniform float pulse,throttle,heading;
varying vec3 vN,vP,vLocal;
varying vec4 vF;
float noise2(vec2 p){return texture2D(noiseMap,p).r;}
float visibility(vec3 n) {
  vec3 p=(lightVP*vec4(vP+n*.047,1.)).xyz*.5+.5;
  float edge=max(abs(p.x-.5),abs(p.y-.5));
  if(edge>=.5)return 1.;
  float lit=0.;
  vec2 texel=1./vec2(textureSize(occlusion,0));
  for(int i=0;i<4;i++){
    vec2 q=vec2(float(i%2),float(i/2))-.5;
    lit+=texture(occlusion,vec3(p.xy+texel*1.36*q,p.z-.00032));
  }
  return mix(.25*lit,1.,smoothstep(.385,.498,edge));
}
vec3 clouds(vec3 dir){
  float a=atan(dir.x,-dir.z);
  float h=asin(clamp(dir.y,-1.,1.));
  float x=.294+(a-atan(sun.x,-sun.z))*.36;
  float y=.173+(h-asin(sun.y))*1.24;
  vec3 sky=texture2D(panorama,vec2(x,y)).rgb;
  float lum=dot(sky,vec3(.299,.587,.114));
  if(phase==1.) sky=mix(sky,lum*vec3(1.4,.45,1.15),.63);
  else if(phase>=2. && phase<=4.)sky=lum*(phase==4.?vec3(.64,.87,1.):phase==2.?vec3(.33,.16,.53):vec3(.04,.23,.42));
  else if(phase==5.)sky=mix(sky,lum*vec3(.8,1.28,1.38),.54);
  return mix(sky,zen,smoothstep(.7,1.1,y));
}
vec3 fogged(vec3 c,float d,vec3 dir){
  vec3 sky=haz*.77+disc*pow(max(0.,dot(dir,sun)),12.)*.17;
  float haze=1.-exp(-.000009*d*d-.00039*d);
  return mix(c,sky,haze);
}
`;
const out = `
  #include <colorspace_fragment>
}
`;
const solid =
  uniforms +
  `
void main(){
  vec3 v=cameraPosition-vP;
  float d=length(v);v=normalize(v);
  vec3 n=normalize(vN);
  if(!gl_FrontFacing)n=-n;
  vec3 l=illumination;
  float lit=visibility(n);
  float s=max(0.,dot(l,n));
  float m=vF.a;
  vec3 c=vF.rgb*(fill*(.21+.25*n.y)+key*1.67*s*lit+vec3(.045,.07,.12));
  // Negative finishes mark the landscape. Sample in world space so strata
  // and shoreline ripples continue across streamed sections of the road.
  if(m<-.5) {
    float grit=noise2(vP.xz*.061);
    if(m< -1.5){
      float h=vP.y+noise2(vP.xz*.001)*5.+grit*.24;
      float strata=noise2(vec2(.13,h*.0019));
      vec3 rock=texture2D(rockMap,vec2(vP.x*.031+vP.z*.026,h*.036)).rgb;
      c*=(.24+.48*strata+.24*grit)*mix(vec3(.47),rock*3.,.9);
      c*=.76+.24*smoothstep(.04,.15,fract(h*.27));
      c*=.46+.54*smoothstep(-3.,25.,vP.y);
    } else if(phase==1.||phase==5.) {
      vec2 wave=vP.xz*vec2(.002,.04)+clock*.004;
      vec3 r=reflect(-v,normalize(vec3(.04*(grit-.5),1.,.19*(noise2(wave)-.5))));
      vec3 water=phase==1.?vec3(.29,.14,.21):vec3(.012,.39,.41);
      c=mix(water,mix(haz,zen,clamp(r.y,0.,1.)),.78-.72*smoothstep(.0,.33,v.y));
      c+=disc*pow(max(0.,dot(r,sun)),220.)*1.26;
    } else {
      c*=(.25+.36*grit+.54*noise2(vP.xz*.003))*(.12+texture2D(rockMap,vP.xz*.037).r*1.4);
    }
  }
  else if(m>1.5) c=vF.rgb*1.4;
  else if (m>.02) {
    vec3 r=reflect(-v,n);
    float edge=pow(1.-max(0.,dot(n,v)),3.);
    float h=smoothstep(-.01,.17,r.y);
    vec3 env=mix(soil*.12,clouds(r)*(.35+.65*lit),h);
    float fleck=noise2((vLocal.xz+vLocal.y*.48)*.235);
    float dust=1.-smoothstep(.04,.72,vLocal.y-.2*fleck);
    if(length(vP-eye)<4.) c=mix(c,soil*.099,dust*.22);
    float glint=pow(max(0.,dot(r,sun)),41.);
    c+=env*m*(.095+.8*edge)+key*glint*.72*m*lit;
    c+=key*m*pow(max(0.,dot(r,l)),65.)*lit;
    c*=.91+.18*fleck;
    c+=vec3(.03,.64,1.)*pulse*(.11+edge)*max(0.,1.-length(vP-eye)*.17);
  }
  gl_FragColor=vec4(fogged(c,d,-v),1.);
` +
  out;
const skyscape =
  uniforms +
  `
float mountain(float angle,float layer){
  float x=angle*1.27+layer*.065;
  return .02*sin(x*11.)+.03*sin(x*4.)+.041*noise2(vec2(x*.084,layer))+.026*noise2(vec2(x*.35,layer))+.009*noise2(vec2(x*1.59,layer));
}
void main(){
  vec3 dir=normalize(vP-cameraPosition);
  float a=atan(dir.x,-dir.z);
  float h=dir.y;
  float alignment=max(0.,dot(dir,sun));
  float r=distance(dir,sun);
  vec3 c=clouds(dir);
  c+=disc*(pow(alignment,9.)*.045+pow(alignment,165.)*.44);
  float radius=(phase==0.||phase==5.)?.019:.013;
  c=mix(c,disc*1.68,1.-smoothstep(radius-.001,radius,r));
  if(phase>=2.&&phase<=4.){
    float star=texture2D(noiseMap, (floor(vec2(a,h)*314.)+.5)/256.).g;
    c+=vec3(smoothstep(.993,1.,star)*.81*smoothstep(.08,.36,h));
  }
  float top=(phase==4.?2.2:.8)*mountain(a,.135);
  if(h<top)c=mix(c,stone*.48,clamp(.28+3.*h,0.,.8));
  if(h<mountain(a,.732)-.02)c=mix(haz,stone*.46,.62);
  c=mix(c,haz,.27*(1.-smoothstep(.0,.18,h)));
  gl_FragColor=vec4(c,1.);
` +
  out;
const highway =
  uniforms +
  `
varying vec2 uvRoad;
float stripe(float a,float b){
  return 1.-smoothstep(b,b+max(.01,fwidth(a)),abs(a));
}
void main(){
  vec3 v=cameraPosition-vP;
  float d=length(v);v=normalize(v);
  vec2 p=uvRoad;
  float x=abs(p.x);
  float grain=noise2(p*.091);
  float erode=noise2(p*.021)+noise2(p*.006)*.6;
  float variation=noise2(p*.0018);
  float noise=grain*.22+erode*.18+variation*.25;
  float streak=noise2(vec2(p.x*.038,p.y*.00024));
  float stoneGrain=texture2D(asphalt,p*vec2(.124,.102)).r;
  vec3 c=tar*(.2+1.2*noise+.51*streak)*(.18+2.16*stoneGrain);
  float traffic=abs(mod(p.x+3.,6.)-3.);
  c*=1.-stripe(traffic-1.18,.47)*streak*.43;
  c*=1.-stripe(traffic-1.2,.17)*.16;
  c*=.78+.22*step(.035,fract(p.x/5.8+.007*variation));
  c*=.83+.17*step(.028,fract(p.y/11.+.017*variation));
  float edge=stripe(x-10.45,.108);
  float line=stripe(x-3.,.111)*smoothstep(.21,.23,fract(p.y*.095))*(1.-smoothstep(.87,.89,fract(p.y*.095)));
  float rumble=stripe(x-11.5,.56);
  c=mix(c,mix(vec3(.51,.046,.016),vec3(.69,.62,.48),step(.5,fract(p.y*.21))),rumble);
  c=mix(c,vec3(.82,.76,.67),line*(.44+noise));
  c=mix(c,vec3(.95,.51,.046),edge*(.63+noise));
  c*=1.-smoothstep(11.2,12.9,x)*.73;
  float bar=smoothstep(.87,.89,fract((p.y+1.5)*.1));
  c*=1.-smoothstep(9.3,11.8,x)*bar*.28;
  float lit=visibility(vec3(0.,1.,0.));
  c*=fill*.28+key*.78*lit;
  vec3 normalRoad=normalize(vN+vec3((grain-.5)*.15,0.,streak*.022+grain*.034));
  vec3 r=reflect(-v,normalRoad);
  c+=haz*(.058+.115*variation)*pow(max(0.,1.-v.y),5.)*lit;
  c+=disc*pow(max(0.,dot(r,sun)),82.)*(.04+.34*streak)*lit*(.38+stoneGrain);
  vec2 car=vP.xz-eye.xz;
  float spill=max(0.,1.-length(vec2(abs(car.x)-.83,car.y-2.7)*vec2(1.03,.64)));
  c+=mix(vec3(.105,.005,.001),vec3(.04,.32,.77),throttle)*spill*spill;
  float period=phase==5.?72.:216.;
  float crossing=mod(p.y+12.+sun.x*p.x,period);
  float shade=1.-smoothstep(0.,2.5,abs(crossing-(phase==5.?32.:107.))-(phase==5.?3.5:.62));
  c*=mix(vec3(1.),vec3(.41,.45,.62),shade);
  float light=length(vec2((eye.x-vP.x)*1.6,(eye.z-vP.z)-6.));
  c+=vec3(.15,.095,.038)*pow(max(0.,1.-light*.135),2.);
  // Contact darkening fades as the chassis leaves the surface.
  vec2 local=vec2(car.x+car.y*heading,car.y);
  float contact=1.-smoothstep(.45,1.4,length(local*vec2(.55,.33)));
  c*=1.-contact*.88*(1.-smoothstep(.03,1.3,eye.y-vP.y));
  gl_FragColor=vec4(fogged(c,d,-v),1.);
` +
  out;

export function materials(
  panorama: T.Texture,
  asphalt: T.Texture,
  rockMap: T.Texture,
  lightVP: T.Matrix4,
  occlusion: T.Texture,
) {
  const roll = rng(263);
  const data = Uint8Array.from({ length: 256 * 256 * 4 }, () =>
    Math.floor(roll() * 256),
  );
  const texture = new T.DataTexture(data, 256, 256);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  const u = {
    lightVP: { value: lightVP },
    occlusion: { value: occlusion },
    illumination: { value: new T.Vector3() },
    panorama: { value: panorama },
    asphalt: { value: asphalt },
    rockMap: { value: rockMap },
    pulse: { value: 0 },
    throttle: { value: 0 },
    heading: { value: 0 },
    zen: { value: new T.Color() },
    haz: { value: new T.Color() },
    disc: { value: new T.Color() },
    key: { value: new T.Color() },
    fill: { value: new T.Color() },
    stone: { value: new T.Color() },
    soil: { value: new T.Color() },
    tar: { value: new T.Color() },
    sun: { value: new T.Vector3() },
    phase: { value: 0 },
    clock: { value: 0 },
    eye: { value: new T.Vector3() },
    noiseMap: { value: texture },
  };
  const shader = (fragmentShader: string, vertexShader = worldVertex) =>
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
    });
  const shell = shader(skyscape);
  shell.depthWrite = false;
  const sky = new T.Mesh(new T.SphereGeometry(670, 36, 22), shell);
  sky.renderOrder = -2;
  const painted = shader(solid);
  const road = shader(
    highway,
    "varying vec2 uvRoad;\n" + worldVertex.replace("vF=finish;", "uvRoad=uv;"),
  );
  return {
    sky,
    painted,
    road,
    u,
    set(region: number) {
      const row = tones[region];
      [u.zen, u.haz, u.disc, u.key, u.fill, u.stone, u.soil, u.tar].forEach(
        (v, i) => v.value.setHex(row[i]),
      );
      u.sun.value
        .set(row[8], [0.18, 0.115, 0.194, 0.199, 0.2, 0.144][region], -1)
        .normalize();
      u.illumination.value
        .set(row[8] < 0 ? -0.82 : 0.82, 0.56, -0.71)
        .normalize();
      u.phase.value = region;
    },
  };
}

function mesa(
  f: Forge,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  roll: () => number,
  base: number,
  snow: boolean,
) {
  const n = 10,
    drift = roll() - 0.5;
  const cuts = Array.from({ length: n }, () => 0.78 + roll() * 0.44);
  const angle = roll() * 6;
  let prev: number[][] = [];
  const c = new T.Color(base);
  const bands = [
    [0, 1.6],
    [0.33, 1],
    [0.48, 0.89],
    [0.49, 0.82],
    [0.58, 0.8],
    [0.625, 0.75],
    [0.84, 0.7],
    [0.853, 0.62],
    [0.93, 0.61],
    [1, 0.52],
  ];
  for (const [j, [level, width]] of bands.entries()) {
    const ring = cuts.map((a, k) => [
      x +
        r *
          (Math.cos(angle + (k * 2 * Math.PI) / n) * a * width +
            drift * level * 0.81),
      y + h * (level - 0.014 * a),
      z + r * Math.sin(angle + (k * 2 * Math.PI) / n) * a * width,
    ]);
    if (j > 0) {
      for (let k = 0; k < n; k++) {
        const l = (k + 1) % n;
        const tone = c
          .clone()
          .multiplyScalar(
            (0.42 + level * 0.57 + roll() * 0.17) *
              ([3, 5, 7].includes(j) ? 0.68 : j === 6 ? 1.16 : 1),
          );
        f.quad(
          prev[k],
          ring[k],
          ring[l],
          prev[l],
          snow && j > 6 ? 0xfff4e7 : tone.getHex(),
          -2,
        );
      }
    }
    prev = ring;
  }
}
function tower(
  f: Forge,
  x: number,
  y: number,
  z: number,
  n: number,
  region: number,
) {
  const dark = 0x353247,
    light = region === 3 ? 0x00eafa : 0xffc868;
  if (region === 2) {
    // Cargo crane and hanging load.
    f.box(x, y + n / 2, z, 1.29, n, 1.29, 0xca4723);
    f.box(x, y + n, z, 17, 0.8, 1.27, 0xe35b30);
    f.beam(x - 8, y + n, z, x, y + n * 1.28, z, 0.081, dark);
    f.beam(x + 8, y + n, z, x, y + n * 1.28, z, 0.081, dark);
    f.rod(x, y + n * 1.095, z, 0.26, n * 0.38, dark);
    f.box(x, y + n + 1, z, 3.5, 1.8, 2.78, dark);
    f.box(x, y + n + 1, z, 3.64, 0.49, 2.95, light, 2);
    f.box(x + 7, y + n * 0.835, z, 0.109, n * 0.33, 0.12, dark);
    f.box(x + 7, y + n * 0.63, z, 3.5, 2.5, 5, 0x198796);
  } else if (region === 1 || region === 4) {
    f.rod(x, y + n * 0.5, z, 0.61, n, 0xcdd3dc, 0.28);
    f.rod(x, y + n, z, 1.31, 3, dark, 0.25, Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + x;
      f.box(
        x + Math.sin(a) * n * 0.193,
        y + n + Math.cos(a) * n * 0.193,
        z + 1.62,
        0.82,
        0.39 * n,
        0.389,
        0xd5cbcc,
        0.41,
        0,
        0,
        -a,
      );
      f.box(
        x + Math.sin(a) * n * 0.384,
        y + n + Math.cos(a) * n * 0.384,
        z + 1.62,
        0.82,
        0.81,
        0.398,
        0xff491b,
        2,
        0,
        0,
        -a,
      );
    }
  } else if (region === 5) {
    f.box(x, y + n / 2, z, 6.8, n, 7.4, 0xeecaaa, 0.31);
    f.box(x, y + n, z, 7.9, 1.6, 8.5, 0xffede0, 0.4);
    f.rod(x, y + n + 2, z, 3.1, 3.2, 0x317176, 0.58);
    f.rod(x, y + n + 6, z, 0.21, 6, 0xdab253, 0.71);
    for (const side of [-1, 1])
      f.box(
        x + 2.27 * side,
        y + n * 0.49,
        z + 3.76,
        0.78,
        n * 0.96,
        0.3,
        0x14b4bd,
        0.26,
      );
  } else {
    // Fresnel receiver with a fan of mirrored heat shields.
    f.rod(x, y + n / 2, z, 0.71, n, 0x7b615c, 0.69);
    f.rod(x, y + n * 0.68, z, 1.67, 3, dark);
    for (let j = -3; j < 4; j++) {
      const a = j * 0.254;
      f.box(
        x + Math.sin(a) * 7,
        y + n * 0.85 + j * 0.36,
        z + Math.cos(a) * 7,
        1.67,
        n * 0.51,
        0.41,
        0x213963,
        0.82,
        -0.342,
        a,
        0.17,
      );
      f.box(
        x + Math.sin(a) * 7,
        y + n * 0.85 + j * 0.36,
        z + Math.cos(a) * 7 + 0.28,
        0.14,
        n * 0.51,
        0.036,
        light,
        2,
        -0.342,
        a,
        0.17,
      );
    }
    f.rod(x, y + n * 1.08, z, 0.264, n * 0.438, light, 2);
  }
}

export const length = 72;
export function segment(
  route: Route,
  id: number,
  m: ReturnType<typeof materials>,
) {
  const s0 = id * length;
  const roll = rng(id * 17391 + 395);
  const region = route.region,
    row = tones[region],
    salt = region === 1,
    snow = region === 4;
  const f = new Forge();
  const verts: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const ground = new T.Color(row[6]);
  let prev: number[][] = [];
  for (let j = 0; j <= 18; j++) {
    const s = s0 + j * 4,
      y = route.y(s),
      x = route.x(s);
    for (const u of [-12.7, 12.7]) {
      verts.push(x + u, y, -s);
      uv.push(u, s);
    }
    const k = j * 2;
    if (j) idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    if (j % 2 === 0) {
      const rand = rng(s * 745);
      const points = [
        -520, -130, -61, -31, -19, -11, 11, 19, 31, 61, 130, 520,
      ].map((u) => {
        const shore = Math.max(0, Math.abs(u) - 12);
        const lift =
          salt || region === 5
            ? 0
            : rand() * Math.min(7, shore * shore * 0.009);
        const drop = region === 2 || region === 5 ? 6 : salt ? 0.65 : 0.38;
        return [x + u, y - drop + lift, -s];
      });
      if (j)
        for (let t = 1; t < points.length; t++) {
          f.quad(
            prev[t - 1],
            prev[t],
            points[t],
            points[t - 1],
            ground
              .clone()
              .multiplyScalar(0.79 + 0.22 * roll())
              .getHex(),
            -1,
          );
        }
      prev = points;
    }
    for (const sign of [-1, 1]) {
      const outside = x + sign * 12.63;
      if (j) {
        const before = route.x(s - 4) + sign * 12.63;
        const dz = outside - before;
        const angle = -Math.atan2(dz, 4);
        const rails = region === 2 || region === 5;
        const cy = (y + route.y(s - 4)) * 0.5;
        f.box(
          outside - dz * 0.5,
          cy + 0.46,
          -s + 2,
          0.29,
          rails ? 1.24 : 0.52,
          Math.hypot(dz, 4) + 0.05,
          rails ? 0xbfad98 : 0x635562,
          0.23,
          Math.atan(route.grade(s)),
          angle,
        );
        if (rails || region === 3)
          f.box(
            outside - dz * 0.5,
            cy + (rails ? 1.13 : 0.76),
            -s + 2,
            0.28,
            0.109,
            Math.hypot(dz, 4) + 0.06,
            0x2df2ff,
            2,
            Math.atan(route.grade(s)),
            angle,
          );
      }
      if (j % 3 === 0 && j < 18) {
        f.box(outside, y + 0.669, -s, 0.328, 1.62, 0.369, 0x302536, 0.41);
        f.box(
          outside,
          y + 1.323,
          -s,
          0.343,
          0.279,
          0.396,
          region === 3 ? 0x02f6ec : 0xffb329,
          2,
        );
        const offset = sign * (17 + roll() * 9);
        const rock = 0.37 + roll() * 1.361;
        if (!salt && region !== 2 && region !== 5)
          f.box(
            x + offset,
            y - 0.15,
            -s,
            rock,
            rock * 1.2,
            rock * 1.8,
            row[5],
            0,
            roll() * 0.35,
            roll() * 0.7,
            0.371,
          );
        if (region === 0 && roll() < 0.43) {
          const u = x + offset + 4 * sign;
          f.rod(u, y + 1, -s, 0.241, 5, 0x4d613f);
          f.beam(u, y + 0.5, -s, u + 0.91, y + 1.05, -s, 0.216, 0x446142);
          f.rod(u + 0.9, y + 1.824, -s, 0.205, 1.61, 0x496443);
        }
      }
    }
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < (salt ? 1 : 3); j++) {
      const s = s0 + roll() * length;
      const width = 9 + roll() * 20;
      const x =
        route.x(s) +
        sign * (width * 1.48 + 24 + j * 44 + (salt || region === 5 ? 66 : 0));
      const height = (snow ? 58 : region === 2 ? 16 : 34) + roll() * 39;
      mesa(f, x, route.y(s) - 16, -s, width, height, roll, row[5], snow);
    }
    if (roll() < 0.7 || region === 5) {
      const s = s0 + roll() * length;
      tower(
        f,
        route.x(s) + (23 + roll() * 16) * sign,
        route.y(s) - 8,
        -s,
        24 + roll() * 24,
        region,
      );
    }
    if (region === 2 || region === 3 || region === 5) {
      for (let j = 0; j < 3; j++) {
        const s = s0 + roll() * length;
        const h = 22 + roll() * 61;
        const x = route.x(s) + sign * (63 + roll() * 48);
        f.box(x, h * 0.5 - 11, -s, 12, h, 13, row[5], 0.23);
        for (let k = 0; k < 6; k++)
          f.box(
            x,
            h - 14 - k * 2.57,
            -s,
            12.21,
            0.52,
            13.24,
            region === 3 ? 0x55ebff : 0xffb770,
            2,
          );
      }
    }
  }
  scenery(f, route, s0, length, id);
  if (id % 3 === 1 || region === 5) {
    const s = s0 + 26,
      x = route.x(s),
      y = route.y(s);
    for (const sign of [-1, 1]) {
      f.box(
        x + 14 * sign,
        y + 3,
        -s,
        region === 5 ? 2.6 : 0.67,
        18,
        0.98,
        region === 5 ? 0xdac2a3 : 0x4c3e43,
        0.42,
      );
      f.box(x + 14 * sign, y + 7.24, -s + 0.5, 0.146, 8, 0.18, 0xffb138, 2);
      f.beam(
        x + 14 * sign,
        y + 7,
        -s,
        x + 9 * sign,
        y + 11.5,
        -s,
        0.352,
        0x715a55,
        0.32,
      );
    }
    f.box(
      x,
      y + 11.94,
      -s,
      31,
      region === 5 ? 4.16 : 1.418,
      region === 5 ? 5 : 1,
      region === 5 ? 0xddcab1 : 0x423b4d,
      0.27,
    );
    for (let j = -1; j < 2; j++) {
      f.box(
        x + 7 * j,
        y + 11.8,
        -s + 0.536,
        6,
        0.201,
        0.24,
        region === 3 ? 0x23ffff : 0xffbe42,
        2,
      );
      if (region === 5)
        f.box(x + 9 * j, y + 14, -s, 8.94, 0.325, 5.35, 0x37ffe8, 2);
    }
  }
  const deck = new T.BufferGeometry();
  deck.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  deck.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  deck.setIndex(idx);
  deck.computeVertexNormals();
  const group = new T.Group();
  group.add(new T.Mesh(f.bake(), m.painted), new T.Mesh(deck, m.road));
  return group;
}
