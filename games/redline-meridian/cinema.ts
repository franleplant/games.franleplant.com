import * as T from "three";
import type { Road } from "./road.ts";

// A short, camera-relative shadow frustum gives the moving vehicles and
// trusses sharp contact shadows even very far from world origin.
export class Sunlight {
  private light = new T.OrthographicCamera(-49, 49, 49, -49, 1, 245);
  private depth = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    colorWrite: false,
  });
  private target: T.WebGLRenderTarget;
  private origin = new T.Vector3();
  matrix = new T.Matrix4();
  map: T.DepthTexture;
  constructor() {
    const size = matchMedia("(pointer:coarse)").matches ? 1024 : 2048;
    this.map = new T.DepthTexture(size, size);
    this.map.compareFunction = T.LessEqualCompare;
    this.map.minFilter = this.map.magFilter = T.LinearFilter;
    this.target = new T.WebGLRenderTarget(size, size, {
      depthTexture: this.map,
    });
  }
  draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    sky: T.Mesh,
    sun: T.Vector3,
    car: T.Vector3,
    shade: T.Mesh[],
  ) {
    const c = this.light;
    this.origin.copy(car);
    this.origin.z -= 22;
    c.position.copy(this.origin).addScaledVector(sun, 118);
    c.lookAt(this.origin);
    c.updateMatrixWorld();
    this.matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    sky.visible = false;
    for (const m of shade) m.layers.disable(0);
    scene.overrideMaterial = this.depth;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, c);
    scene.overrideMaterial = null;
    for (const m of shade) m.layers.enable(0);
    sky.visible = true;
    renderer.setRenderTarget(null);
  }
}

// Composite in linear light. Only the periphery blurs at speed so aiming
// and reading the road remain possible during a boost.
const grade = `
varying vec2 st;
uniform sampler2D frame;
uniform vec2 px;
uniform float rush, shock, grain;
void main(){
  vec2 p=st-.5;
  float r=dot(p,p);
  vec2 stepUV=p*max(0.,r-.031)*rush;
  vec3 col=texture2D(frame,st).rgb;
  if (rush>.001 && r>.031) {
    vec3 samples=vec3(0.);
    for(int j=1;j<=5;j++)samples+=texture2D(frame,st-stepUV*float(j)*.19).rgb;
    col=mix(col,samples*.2,smoothstep(.031,.29,r)*.93);
  }
  vec3 glow=vec3(0.);
  for(int j=0;j<8;j++){
    float a=float(j)*2.39996;
    vec2 offset=vec2(cos(a),sin(a))*float(j+1)*px;
    glow+=max(texture2D(frame,st+offset).rgb-.55,0.);
  }
  col+=glow*.047;
  col*=1.13-.91*r;
  col=col*(1.51*col+.37)/(col*(1.18*col+.57)+.095);
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=mix(vec3(lum),col,1.07);
  col+=vec3(.004,.008,.018)*(1.-lum);
  col+=vec3(.07,.32,.49)*shock*(.23+2.*r);
  gl_FragColor=vec4(max(col,vec3(0.)),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))+grain))-.5)*.017;
}`;

export class Lens {
  private screen = new T.Scene();
  private camera = new T.Camera();
  private film = new T.WebGLRenderTarget(1, 1, { samples: 2 });
  private u = {
    frame: { value: this.film.texture },
    px: { value: new T.Vector2() },
    rush: { value: 0 },
    shock: { value: 0 },
    grain: { value: 0 },
  };
  constructor() {
    const pass = new T.ShaderMaterial({
      uniforms: this.u,
      depthWrite: false,
      depthTest: false,
      vertexShader:
        "varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xyz,1.);}",
      fragmentShader: grade,
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), pass);
    quad.frustumCulled = false;
    this.screen.add(quad);
  }
  draw(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, r: Road) {
    const w = renderer.domElement.width,
      h = renderer.domElement.height;
    this.film.setSize(w, h);
    this.u.px.value.set(1.6 / w, 1.6 / h);
    this.u.rush.value = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : r.boosted
        ? 0.29
        : r.focusTime > 0
          ? 0.17
          : Math.max(0, r.speed - 20) * 0.002;
    this.u.shock.value = Math.min(1, r.deadeye * 3 + r.focusTime * 1.1);
    this.u.grain.value = r.t % 1;
    renderer.setRenderTarget(this.film);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.screen, this.camera);
  }
}
