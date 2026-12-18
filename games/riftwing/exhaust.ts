import * as T from "three";

// Core temperature falls along the nozzle axis. The bright compression bands
// contract toward the tip, which flexes a little as thrust changes.
export function afterburner(x: number) {
  const flame = new T.Mesh(
    new T.CylinderGeometry(0.34, 0.12, 1, 18, 10, true),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, tint: { value: new T.Color() } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader: `
        uniform float time;
        varying float age, edge;
        void main(){
          age=1.-uv.y;
          vec3 p=position;
          p.xz*=.93+.11*sin(18.*age-time*5.)+.04*sin(age*31.+time*17.);
          p.x+=age*age*.045*sin(11.*age+time*21.);
          p.z+=age*age*.036*cos(9.*age+time*19.);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          edge=abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz)));
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float time;
        uniform vec3 tint;
        varying float age,edge;
        void main(){
          float wave=.5+.5*cos(22.*age+.6*sin(time*21.));
          float hot=(1.-age)*(.48+.52*wave*wave);
          float a=(1.-age)*(1.-age)*(.19+edge*hot);
          gl_FragColor=vec4(mix(tint,vec3(.82,1.,1.),hot*edge*.7),a);
        }`,
    }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.x = x;
  return flame;
}

const anchors = [-4.38, 4.38, -0.91, 0.91].map(
  (x, i) => new T.Vector3(x, i < 2 ? -0.1 : 0, i < 2 ? 2.6 : 3.02),
);
const length = 18;
// Keep a short, world-space history of each emitter. Sweeping the previous
// wingtip positions toward the camera leaves helices during a barrel roll.
export class Wake {
  history = anchors.map(() => Array.from({ length }, () => new T.Vector3()));
  last = -1;
  point = new T.Vector3();
  position = new T.BufferAttribute(new Float32Array(anchors.length * length * 6), 3).setUsage(
    T.DynamicDrawUsage,
  );
  mesh;
  constructor() {
    const geometry = new T.BufferGeometry(),
      indices: number[] = [];
    geometry.setAttribute("position", this.position);
    for (let i = 0; i < anchors.length * length; i++) {
      if (i % length === length - 1) continue;
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    geometry.setIndex(indices);
    this.mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: { tint: { value: new T.Color() }, energy: { value: 0 }, turn: { value: 0 } },
        vertexShader: `
        uniform float turn,energy;
        varying float age, lateral, tip;
        void main(){
          int id=gl_VertexID/2;
          age=float(id%${length})/${length - 1}.;
          tip=id<${length * 2}?1.:0.;
          lateral=float(gl_VertexID%2)*2.-1.;
          vec4 mv=modelViewMatrix*vec4(position,1.);
          float width=mix(.42,.068+turn*.13,tip)*(1.+energy*.52);
          mv.x+=lateral*width*(1.+age*.35);
          gl_Position=projectionMatrix*mv;
        }`,
        fragmentShader: `
        varying float age,lateral,tip;
        uniform vec3 tint;
        uniform float turn,energy;
        void main(){
          float side=1.-abs(lateral);
          float a=side*side*(1.-age)*(1.-age);
          a*=mix(.47+energy*.33,.12+.57*turn,tip);
          vec3 c=mix(tint,vec3(.83,.96,1.),.47*tip+.39*step(.89,side));
          gl_FragColor=vec4(c,a);
        }`,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  update(jet: T.Object3D, tick: number, tint: T.Color, power: number, turn: number) {
    const delta = tick - this.last;
    const reset = this.last < 0 || delta < 0 || delta >= length;
    this.last = tick;
    const u = this.mesh.material.uniforms;
    u.tint.value.copy(tint);
    u.energy.value = power;
    u.turn.value = turn;
    for (let i = 0; i < anchors.length; i++) {
      const path = this.history[i];
      this.point.copy(anchors[i]).applyMatrix4(jet.matrixWorld);
      for (let j = length - 1; j >= 0; j--) {
        const p = path[j];
        if (reset || j === 0) p.copy(this.point);
        else if (j >= delta) p.copy(path[j - delta]);
        else p.lerpVectors(this.point, path[0], j / delta);
        const k = (i * length + j) * 2;
        const z = p.z + j * (0.44 + 0.1 * power);
        this.position.setXYZ(k, p.x, p.y, z);
        this.position.setXYZ(k + 1, p.x, p.y, z);
      }
    }
    this.position.needsUpdate = true;
  }
}
