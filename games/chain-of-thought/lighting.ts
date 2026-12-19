import * as T from "three";
import type { Model } from "./models.ts";

// Per-actor material uniforms share the same two compiled programs. Keep the
// brushed finish in joint space so it travels with a rotating arm or blade.
export function lightArmor(root: T.Group) {
  const damage = { value: 0 },
    burn = { value: 0 },
    edgeBoost = { value: 0 },
    edge = { value: new T.Color(0xffbd7f) };
  const surfaces = new Map<T.Material, T.Material>();
  const flares: T.Sprite[] = [];
  root.traverse((o) => {
    if (o instanceof T.Sprite) {
      flares.push(o);
      return;
    }
    if (!(o instanceof T.Mesh)) return;
    const m = o.material;
    if (!(m instanceof T.MeshPhongMaterial || m instanceof T.MeshBasicMaterial)) return;
    if (surfaces.has(m)) {
      o.material = surfaces.get(m);
      return;
    }
    const lit = m instanceof T.MeshPhongMaterial;
    const material = m.clone();
    material.customProgramCacheKey = () => (lit ? "ronin-metal" : "ronin-inlay");
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { injury: damage, burn, edge, edgeBoost });
      shader.vertexShader =
        `varying vec3 platePoint;
      varying float altitude;
      ` +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        platePoint=position;
        altitude=(modelMatrix*vec4(transformed,1.)).y;
      `,
        );
      shader.fragmentShader =
        `
        varying vec3 platePoint;
        varying float altitude;
        uniform float injury,burn,edgeBoost;
        uniform vec3 edge;
        float fleck(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.zyx+33.33);
          return fract((p.x+p.y)*p.z);
        }
      ` +
        shader.fragmentShader
          .replace(
            "#include <lights_phong_fragment>",
            `
        #include <lights_phong_fragment>
        // Dielectrics retain a neutral highlight. Inlay reflects the tint of
        // the underlying metal. The atlas separates silk and straw from steel.
        #ifdef USE_MAP
          float weave=step(.25,vMapUv.y);
          float metal=(1.-weave)*smoothstep(.04,.30,vColor.r-vColor.b)*smoothstep(.05,.20,vColor.g);
          vec3 F0=mix(vec3(.045),clamp(vColor.rgb,vec3(.05),vec3(.95)),metal);
          material.specularColor=F0;
          material.specularShininess=mix(54.+metal*36.,15.,weave);
          material.diffuseColor*=1.-.38*metal;
        #endif
      `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
        vec3 P=platePoint;
        #ifdef PHONG
          vec3 V=normalize(vViewPosition);
          float grazing=1.-max(0.,dot(normal,V));
          vec3 ray=reflect(-V,normal);
          float sky=smoothstep(.05,.26,ray.y)*(.35+.65*smoothstep(.89,.99,ray.y));
          float band=1.-smoothstep(.013,.115,abs(ray.y-.27));
          float polish=.45+.55*clamp(max(diffuseColor.r,diffuseColor.b)*2.,0.,1.);
          float grain=fleck(floor(P*vec3(130.,410.,145.)));
          float satin=fleck(floor(P*vec3(14.,420.,19.)));
          float detail=1.-smoothstep(.003,.022,max(length(dFdx(P)),length(dFdy(P))));
          outgoingLight*=1.+(grain*.13+satin*.16-.145)*detail;
          vec3 sheen=vec3(.48,.72,1.)*sky+edge*band*.86;
          float rim=pow(grazing,3.3)*smoothstep(-.45,.9,normal.y+normal.x*.72);
          vec3 coat=material.specularColor+(1.-material.specularColor)*pow(grazing,5.);
          outgoingLight+=sheen*polish*(.019+.25*coat)+edge*rim*.56;
          outgoingLight+=vec3(1.,.58,.22)*edgeBoost*(.046+1.54*pow(grazing,2.65));
          outgoingLight*=mix(.51,1.,smoothstep(-.05,.83,altitude));
          outgoingLight+=vec3(1.,.29,.11)*injury*(.022+.45*pow(grazing,3.));
        #endif
        if(burn>0.){
          // The leading edge of the disintegration breaks into gold chips.
          float ash=fleck(floor(P*31.))*.22+fleck(floor(P*10.))*.32;
          float d=altitude*.12+ash+.18-burn*1.3;
          if(d<0.)discard;
          outgoingLight+=vec3(1.9,.46,.042)*(1.-smoothstep(.01,.115,d));
        }
        #include <opaque_fragment>
      `,
          );
    };
    surfaces.set(m, material);
    o.material = material;
  });
  return { damage, burn, edge, edgeBoost, flares };
}

// Project a tapered umbra along each moving limb. A single instanced draw
// avoids another full scene pass on phones. Heights control edge softness.
export class Shadows {
  mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 sampleUV;
        void main(){
          sampleUV=uv*2.-1.;
          gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 sampleUV;
        void main(){
          float d=dot(sampleUV,sampleUV);
          gl_FragColor=vec4(.014,.008,.027,.26*(1.-smoothstep(.01,.98,d)));
        }`,
      transparent: true,
      depthWrite: false,
    }),
    300,
  );
  a = new T.Vector3();
  b = new T.Vector3();
  obj = new T.Object3D();
  constructor() {
    this.mesh.count = 0;
    this.mesh.renderOrder = -3;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  start() {
    this.mesh.count = 0;
  }
  stamp(x: number, z: number, width: number, depth: number, angle = 0) {
    if (this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.obj.position.set(x, 0.016, z);
    this.obj.rotation.y = angle;
    this.obj.scale.set(width, 1, depth);
    this.obj.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, this.obj.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  cast(rig: Model, scale = 1) {
    rig.root.updateWorldMatrix(true, true);
    const { a, b } = this;
    const segment = (root: T.Object3D, end: T.Object3D, r: number) => {
      a.setFromMatrixPosition(root.matrixWorld);
      b.setFromMatrixPosition(end.matrixWorld);
      a.x -= a.y * 0.27;
      a.z += a.y * 0.49;
      b.x -= b.y * 0.27;
      b.z += b.y * 0.49;
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const w = r * scale + 0.13 * (a.y + b.y);
      this.stamp(
        (a.x + b.x) * 0.5,
        (a.z + b.z) * 0.5,
        w,
        Math.hypot(dx, dz) + w,
        Math.atan2(dx, dz),
      );
    };
    if (rig.kind === "eye") {
      segment(rig.lens, rig.lens, 1.15);
      return;
    }
    segment(rig.hips, rig.head, 1.08);
    segment(rig.hips, rig.head, 0.64);
    for (const leg of rig.legs) {
      segment(leg.thigh, leg.knee, 0.44);
      segment(leg.knee, leg.foot, 0.37);
      segment(leg.foot, leg.foot, 0.59);
      segment(leg.foot, leg.foot, 0.37);
    }
    for (const arm of rig.arms) {
      segment(arm.arm, arm.hand, 0.44);
    }
    if (rig.tip) segment(rig.hilt, rig.tip, 0.08);
  }
}
