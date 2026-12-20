import * as T from "three";
import grove from "./grove.jpg";
import realms from "./realms.jpg";
import skyline from "./skyline.jpg";
import shadow from "./eclipse.jpg";
import { Temple } from "./temple.ts";
import { seal, shrines } from "./shrines.ts";
import type { Bounds } from "./combat.ts";

// Decode the painting and the four trial skies while the title is up. There
// is only one active view, so its camera can pan these textures in place.
const loader = new T.TextureLoader();
const original = loader.load(skyline),
  atlas = loader.load(realms);
original.colorSpace = atlas.colorSpace = T.SRGBColorSpace;

// Spread the eclipse from the centre of the painted sun along an uneven ink front.
// This plane is drawn behind the roof and excluded from its reflection pass.
function evening() {
  const night = loader.load(shadow);
  night.colorSpace = T.SRGBColorSpace;
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        day: { value: original },
        night: { value: night },
        shift: { value: original.offset },
        crop: { value: original.repeat },
        amount: { value: 0 },
        court: { value: -1 },
        time: { value: 0 },
      },
      vertexShader: `
    varying vec2 screen;
    void main(){ screen=uv; gl_Position=vec4(position.xy,1.,1.); }
    `,
      fragmentShader: `
    varying vec2 screen;
    uniform vec2 shift,crop;
    uniform float amount, court, time;
    uniform sampler2D day, night;
    void main(){
      vec2 p=screen*crop+shift;
      vec2 offset=screen-vec2(.5,.58);
      float focus=1.-smoothstep(.015,.29,dot(offset,offset));
      if(court==5.){
        // Let the distant idol recede behind a cool bank of cloud.
        // Keep the temple's gilded detail at the edges of the painting.
        vec3 sky=texture2D(day,p,.38+1.48*focus).rgb;
        vec3 steel=mix(vec3(.10,.084,.117),vec3(.019,.036,.102),screen.y);
        vec3 col=mix(sky/(1.+.72*sky),steel,.18+.49*focus);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        return;
      }
      if(court>=0. && court!=3.){
        // The moon behind the Veil, violet choir and furnace each have
        // their own shadow, fog and highlight pigments. Wind through the
        // ridges modulates a subtle luminous curtain in the upper sky.
        vec3 sky=texture2D(day,p,.27+1.26*focus).rgb;
        float luma=sqrt(dot(sky,vec3(.22,.64,.14)));
        vec3 fog = court==0. ? vec3(.66,.174,.051) :
                   court==1. ? vec3(.02,.48,.39) :
                   court==2. ? vec3(.16,.077,.54) : vec3(.77,.064,.014);
        vec3 light = court==0. ? vec3(1.,.85,.48) :
                     court==1. ? vec3(.74,1.,.9) :
                     court==2. ? vec3(.98,.8,1.) : vec3(1.,.67,.18);
        float ray=p.x*78.+sin(p.y*8.+time*.4)+sin(p.x*22.+time*.2)*4.;
        float haze=.034+.02*sin(ray)+.012*sin(ray*3.1);
        vec3 tint=vec3(.009,.004,.024)+fog*(haze+smoothstep(.04,.61,luma)*.53);
        tint=mix(tint,light,smoothstep(.48,.99,luma));
        vec3 col=mix(tint,sky,.21);
        // Indigo moonlight behind the pearl wings, plum smoke behind
        // the cleavers. Leave the strongest saturation to the figures.
        if(court==1. || court==4.){
          vec3 air = court==1. ? mix(vec3(.064,.156,.221),vec3(.029,.023,.123),screen.y)
                               : mix(vec3(.25,.057,.035),vec3(.047,.014,.054),screen.y);
          float veil=.18+.44*focus;
          vec3 pigment = court==1. ? vec3(.77,.94,1.27) : vec3(1.13,.86,.85);
          col=mix(pigment*col/(1.+col*(court==1. ? .87 : .49)),air,veil);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
        return;
      }
      vec2 d=(p-vec2(.5,.868))*vec2(1.778,1.);
      float r=length(d);
      float a=atan(d.y,d.x+.00001);
      float wave=.035*sin(a*9.+r*26.)+.023*sin(a*35.-r*9.);
      float edge=1.8*amount-.18-r+wave;
      vec3 light=texture2D(day,p).rgb, dark=texture2D(night,p).rgb;
      vec3 col=mix(light,dark,smoothstep(-.07,.08,edge));
      col+=vec3(.49,.017,.105)*exp(-abs(edge)*53.);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }
    `,
    }),
  );
  sky.frustumCulled = false;
  sky.visible = false;
  sky.renderOrder = -1000;
  return sky;
}

// Build the temple's inlaid crest once. Mipmaps keep the brushwork clean at
// a grazing angle, without any overdraw on the fighting surface.
function crest(trial = -1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.translate(256, 256);
  c.fillStyle = c.strokeStyle = "white";
  if (trial >= 0) {
    seal(c, trial);
    const tex = new T.CanvasTexture(canvas);
    tex.anisotropy = 2;
    return tex;
  }
  const tau = Math.PI * 2;
  function arc(radius: number, line: number, alpha: number, begin = 0, end = tau) {
    c.globalAlpha = alpha;
    c.lineWidth = line;
    c.beginPath();
    c.arc(0, 0, radius, begin, end);
    c.stroke();
  }
  arc(207, 2.2, 0.56);
  arc(211, 4, 0.18);
  arc(164, 1.6, 0.46);
  for (let k = 0; k < 12; k++) {
    c.rotate(tau / 12);
    arc(196, 3, 0.58, 0.046, 0.49);
    c.globalAlpha = 0.44;
    c.beginPath();
    c.moveTo(174, 0);
    c.lineTo(190, 4);
    c.lineTo(201, 0);
    c.lineTo(190, -4);
    c.closePath();
    c.fill();
    for (let j = 0; j < 6; j++) arc(180, 6, 0.32, 0.083 * j + 0.059, 0.083 * j + 0.076);
  }
  for (let k = 0; k < 3; k++) {
    c.rotate(tau / 3);
    c.globalAlpha = 0.4;
    c.beginPath();
    c.moveTo(132, 56);
    c.bezierCurveTo(130, -28, 79, -50, 43, -50);
    c.bezierCurveTo(-15, -50, -15, -130, 51, -123);
    c.bezierCurveTo(115, -115, 164, -27, 132, 56);
    c.fill();
    for (let j = 0; j < 8; j++) {
      const r = 218 + j * 2.9;
      arc(r, 2.7, 0.47 - j * 0.048, -1.2 + j * 0.033, 0.595 - j * 0.16);
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 2;
  return tex;
}

// Ripple a reduced-resolution reflection of the actual fighters over
// oiled cedar. World-space details stay anchored on camera cuts.
const fragmentShader = `
uniform sampler2D mirror, sky, goldLeaf;
uniform float time;
uniform float court, toll;
uniform vec3 tint;
uniform vec4 tileUV;
uniform vec2 extents;
varying vec3 world;
varying vec4 clip;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float band(float d,float w){return 1.-smoothstep(w,w+max(fwidth(d),.004),abs(d));}
void main(){
  vec2 p=world.xz;
  vec2 uv=clip.xy/clip.w*.5+.5;
  vec2 boundary=extents-abs(p);
  float rim=min(boundary.x,boundary.y);
  float knots=noise(p*vec2(1.31,2.32));
  float vein=p.y+.085*knots+.032*sin(p.x*1.6+knots*4.);
  float wood=noise(vec2(p.x*1.71,vein*16.));
  float grain=noise(vec2(p.x*12.,vein*48.));
  float rough=.43*knots+.15*wood+.42*noise(p*.62);
  float wet=smoothstep(.21,.8,rough);
  vec2 ripple=vec2(noise(p*vec2(4.,37.)+time*.5),noise(p*vec2(5.,21.)-time*.57))-.5;
  vec2 bend=(ripple*.021+(rough-.5)*.048)*(1.32-wet*.96);
  vec2 r=vec2(uv.x,1.-uv.y)+bend;
  vec4 reflected=texture2D(mirror,clamp(r,.003,.997));
  vec2 sun=vec2(.5+p.x*.032,.69+r.y*.261);
  vec3 env=texture2D(sky,tileUV.xy+tileUV.zw*clamp(sun+bend*1.4,.012,.988)).rgb;
  float plank=(p.y+.005*(wood-.5))/.795+.46;
  float cut=p.x/6.91+hash(vec2(floor(plank),.64));
  float surface=hash(vec2(floor(cut),floor(plank)));
  float seam=min((.5-abs(fract(plank)-.5))*.795,(.5-abs(fract(cut)-.5))*6.91);
  float leaf=texture2D(goldLeaf,p/7.55+.5).a;
  float scar=clamp(.22+.64*wood+.52*grain,.22,1.);
  vec3 base=mix(vec3(.011,.019,.030),vec3(.043,.036,.037),wood*.49+surface*.47);
  base*=vec3(.54,.63,.81)*(.66+.42*grain+.28*surface);
  // The overhead view mostly sees into the wood. At a grazing angle
  // the same boards pick up longer sky streaks and clearer silhouettes.
  vec3 eye=normalize(cameraPosition-world);
  float sheenAngle=1.-smoothstep(.09,.85,eye.y);
  base+=env*(.006+.044*wet*sheenAngle)*vec3(.78,.93,1.22);
  base+=tint*.089*exp(-abs(p.x+.24*ripple.x)*1.21)*(.14+.52*wet)*(.57+.46*ripple.y);
  if(court>=0.){
    // A low sheen of colored lacquer picks out the engraved trial seal.
    float d=length(p);
    float sheen=pow(.5+.5*cos(d*3.-time*1.65),5.);
    base*=.66;
    base+=tint*wet*(.006+.022*rough);
    base+=(tint*(.095+.061*sheen+.21*toll)+vec3(.068,.053,.034))*leaf*scar;
    base+=tint*.029*wet*exp(-abs(d-3.38)*4.);
  }else base+=vec3(.167,.095,.043)*leaf*scar;
  base*=1.-band(seam,.004)*.49;
  base+=vec3(.036,.028,.024)*band(seam-.023,.002)*scar;
  float inset=band(rim-.425,.012)+band(rim-.51,.003);
  float diamond=abs(boundary.x-.46)+abs(boundary.y-.46);
  inset+=band(diamond-.23,.018)+band(diamond,.087);
  base=mix(base,vec3(.36,.205,.064),clamp(inset*scar*.62,0.,1.));
  base*=.52+.48*smoothstep(.18,.76,rim);
  base+=tint*.42*exp(-1.65*rim)*(.33+wet)*(.24+.76*pow(abs(cos((boundary.x<boundary.y?p.y:p.x)*.72)),6.));
  float glaze=(.16+.17*sheenAngle)*(.49+.51*wet);
  base=mix(base,reflected.rgb*glaze,min(.66,reflected.a*(.24+wet*.42)));
  gl_FragColor=vec4(base,1.);
  #include <colorspace_fragment>
}`;
export class Roof {
  private dusk?: ReturnType<typeof evening>;
  private fill = new T.DirectionalLight(0xd1eeff, 2.15);
  private magenta = new T.Color(0xff216a);
  private moonlight = new T.Color(0x9abfff);
  eclipse(dt: number, reduce: boolean) {
    this.prepareSky();
    const u = this.dusk!.material.uniforms;
    if (!u.night.value.image) return;
    this.dusk!.visible = true;
    const t = (u.amount.value = reduce ? 1 : Math.min(1, u.amount.value + dt * 1.35));
    this.rim.color.setHex(0xff8847).lerp(this.magenta, t);
    this.rim.intensity = 3.7 + t * 1.65;
    this.fill.color.setHex(0xd1eeff).lerp(this.moonlight, t);
    this.material.uniforms.tint.value.setHex(0xff4818).lerp(this.magenta, t);
    if (t > 0.37) this.material.uniforms.sky.value = u.night.value;
  }
  grove?: T.Texture;
  sky = original;
  stage = 0;
  private trial = -1;
  private prepareSky() {
    if (!this.dusk) {
      this.dusk = evening();
      this.scene.add(this.dusk);
    }
  }
  region(stage: number, b: Bounds, aspect: number) {
    this.fill.color.setHex(0xd1eeff);
    const trial = stage >= 5 && stage < 10 ? stage - 5 : -1;
    const shrine = shrines[trial];
    if (this.trial !== trial) {
      const mark = this.material.uniforms.goldLeaf;
      mark.value.dispose();
      mark.value = crest(trial);
      this.trial = trial;
    }
    this.material.uniforms.court.value = trial;
    this.material.uniforms.toll.value = 0;
    this.stage = shrine?.sky ?? (stage === -1 ? 5 : stage % 5);
    this.sky =
      this.stage === 5 ? (this.grove ??= loader.load(grove)) : this.stage ? atlas : original;
    this.sky.colorSpace = T.SRGBColorSpace;
    const monument = this.stage === 4;
    if (shrine || monument) this.prepareSky();
    if (this.dusk) {
      this.dusk.visible = !!shrine || monument;
      const u = this.dusk.material.uniforms;
      u.amount.value = trial === 3 ? 0.28 : 0;
      u.court.value = monument ? 5 : trial;
      u.day.value = this.sky;
      u.shift.value = this.sky.offset;
      u.crop.value = this.sky.repeat;
    }
    this.material.uniforms.sky.value = this.sky;
    this.rim.color.setHex(
      shrine?.light ?? [0xff8847, 0x76dfff, 0xff72ed, 0xff6314, 0xffd976, 0xffc683][this.stage],
    );
    this.rim.intensity = shrine ? 5.1 : this.stage === 4 ? 4.8 : 3.7;
    this.resize(b, aspect);
  }
  mirror = new T.WebGLRenderTarget(600, 360);
  reflected = new T.PerspectiveCamera();
  scene = new T.Scene();
  frame = new Temple();
  material = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      court: { value: -1 },
      toll: { value: 0 },
      goldLeaf: { value: crest() },
      tint: { value: new T.Color() },
      extents: { value: new T.Vector2() },
      tileUV: { value: new T.Vector4() },
      mirror: { value: this.mirror.texture },
      sky: { value: this.sky },
    },
    vertexShader: `
    varying vec3 world;
    varying vec4 clip;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      clip=projectionMatrix*viewMatrix*vec4(world,1.);
      gl_Position=clip;
    }`,
    fragmentShader,
  });
  floor = new T.Mesh(new T.PlaneGeometry(1, 1), this.material);
  rim = new T.DirectionalLight(0xff8847, 3.3);
  constructor() {
    this.floor.rotation.x = -Math.PI / 2;
    this.rim.position.set(1, 4, -5);
    this.fill.position.set(-5, 6, 4);
    this.scene.add(
      this.floor,
      this.frame,
      this.rim,
      this.fill,
      new T.HemisphereLight(0xb0d5fa, 0x8d6068, 1.61),
    );
  }
  resize(b: Bounds, aspect: number) {
    this.fresh = false;
    this.mirror.setSize(Math.min(900, Math.round(440 * aspect)), 440);
    const row = this.stage === 0 ? 0 : this.stage <= 2 ? 0.5 : 0;
    const left = this.stage === 2 || this.stage === 4 ? 0.5 : 0;
    const part = this.stage && this.stage !== 5 ? 0.5 : 1;
    const accent = [0xff4818, 0x44dfff, 0xf05cff, 0xff5a0e, 0xffbc3d, 0xffb32e][this.stage];
    this.material.uniforms.tint.value.setHex(shrines[this.trial]?.light ?? accent);
    this.material.uniforms.tileUV.value.set(left, row, part, part);
    const x = b.x + 0.97,
      z = b.z + 0.85;
    // Stop at the brass rail instead of poking through the recessed tiles.
    this.floor.scale.set((x - 0.23) * 2, (z - 0.23) * 2, 1);
    this.material.uniforms.extents.value.set(x, z);
    this.frame.build(x, z, this.stage, this.trial);
  }
  // As the camera descends, lift the skyline out of the dark lower half of
  // the panorama. Retain the painted sun's aspect ratio in portrait, too.
  private horizon(camera: T.PerspectiveCamera, aim: T.Vector3) {
    const a = camera.aspect;
    const pitch = (camera.position.y - aim.y) / Math.max(0.01, camera.position.distanceTo(aim));
    const low = 1 - T.MathUtils.smoothstep(pitch, 0.11, 0.45);
    const crop = 1 - low * T.MathUtils.clamp(0.56 * a, 0.29, 0.49);
    const tile = this.material.uniforms.tileUV.value;
    const w = tile.z * 0.992 * Math.min(1, (a * 9) / 16) * crop;
    const h = tile.w * 0.992 * Math.min(1, 16 / 9 / a) * crop;
    this.sky.repeat.set(w, h);
    this.sky.offset.set(tile.x + (tile.z - w) * 0.5, tile.y + tile.w * 0.996 - h);
  }

  private fresh = false;
  render(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    aim: T.Vector3,
    time: number,
    reuse = false,
  ) {
    this.horizon(camera, aim);
    this.frame.update(time);
    if (this.dusk) this.dusk.material.uniforms.time.value = time;
    this.material.uniforms.time.value = time;
    const mirror = this.reflected;
    // Only reuse the texture on steady shots and for a single frame.
    if (
      reuse &&
      this.fresh &&
      Math.hypot(
        mirror.position.x - camera.position.x,
        mirror.position.z - camera.position.z,
        mirror.position.y + camera.position.y,
      ) < 0.23
    ) {
      this.fresh = false;
      renderer.render(this.scene, camera);
      return;
    }
    this.fresh = true;
    mirror.copy(camera);
    mirror.position.y *= -1;
    mirror.lookAt(aim.x, -aim.y, aim.z);
    this.floor.visible = false;
    const night = !!this.dusk?.visible;
    if (this.dusk) this.dusk.visible = false;
    this.frame.reflecting(true);
    this.scene.background = null;
    renderer.setRenderTarget(this.mirror);
    renderer.render(this.scene, mirror);
    renderer.setRenderTarget(null);
    this.frame.reflecting(false);
    this.floor.visible = true;
    if (this.dusk) this.dusk.visible = night;
    this.scene.background = night ? null : this.sky;
    renderer.render(this.scene, camera);
  }
}
