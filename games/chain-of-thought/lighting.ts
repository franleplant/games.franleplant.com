import * as T from "three";
import type { Model } from "./models.ts";

// Per-actor material uniforms share the compiled lighting programs. Keep the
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
    const authored = lit && o.geometry.hasAttribute("finish");
    material.customProgramCacheKey = () =>
      authored ? "ronin-finish" : lit ? "ronin-metal" : "ronin-inlay";
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { injury: damage, burn, edge, edgeBoost });
      shader.vertexShader =
        `attribute float recess;
      ${authored ? "attribute vec2 finish; varying vec2 surfaceFinish;" : ""}
      varying float cavity;
      varying float fire;
      varying vec3 platePoint;
      varying float altitude;
      ` +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        platePoint=position;
        ${authored ? "surfaceFinish=finish;" : ""}
        #ifdef PHONG
          cavity=recess;
        #else
          fire=abs(dot(normalize(mvPosition.xyz),normalize(normalMatrix*normal)));
        #endif
        altitude=(modelMatrix*vec4(transformed,1.)).y;
      `,
        );
      shader.fragmentShader =
        `
        varying vec3 platePoint;
        varying float altitude;
        ${authored ? "varying vec2 surfaceFinish;" : ""}
        varying float cavity;
        varying float fire;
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
        // Tinted specular on metal. The atlas UV bands designate brocade
        // and wicker. The mane has its own texture across the whole strip.
        float cloth=0.;
        #ifdef USE_MAP
          cloth=max(step(.25,vMapUv.y),1.-step(14.,shininess));
        #endif
        vec3 pigment=vColor.rgb;
        float gilded=smoothstep(.034,.17,pigment.r-pigment.g)*
                     smoothstep(.016,.13,pigment.g-pigment.b);
        float steel=smoothstep(.08,.22,pigment.b-pigment.r)*
                    smoothstep(.086,.28,pigment.r);
        float metal=max(gilded,steel)*(1.-cloth);
        float glaze=smoothstep(42.,62.,shininess);
        ${
          authored
            ? `
        // Remap the roughness and metalness exported from the Blender
        // palette into the same lighting model as the painted cast.
        cloth=smoothstep(.56,.76,surfaceFinish.x);
        metal=smoothstep(.22,.82,surfaceFinish.y);
        glaze=1.-smoothstep(.26,.64,surfaceFinish.x);`
            : ""
        }
        vec3 base=mix(vec3(.044+.017*glaze),max(pigment,.06),metal);
        material.specularColor=mix(base,vec3(.018),cloth);
        // Spread a glint over the pixel footprint when a polished cord
        // or the bevel of a blade narrows to a few pixels during combat.
        vec3 slope=fwidth(nonPerturbedNormal);
        float lobe=mix(49.+46.*metal+29.*glaze,15.,cloth);
        ${authored ? "lobe=mix(11.,174.,pow(1.-surfaceFinish.x,2.));" : ""}
        material.specularShininess=lobe/(1.+min(4.,.12*lobe*dot(slope,slope)));
        material.diffuseColor*=1.-.62*metal;
      `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
        vec3 P=platePoint;
        #ifdef PHONG
          vec3 V=normalize(vViewPosition);
          float grazing=1.-clamp(dot(normal,V),0.,1.);
          float rim=grazing*grazing*grazing;
          vec3 ray=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          // A broad sky, the warm lantern strip at the eaves, and a
          // narrow moonlit streak. World-space reflections track the pose.
          vec3 sky=vec3(.33,.62,1.);
          float cloud=smoothstep(-.18,.78,ray.y);
          float lantern=1.-smoothstep(.018,.129,abs(ray.y+.047));
          float slit=1.-smoothstep(.029,.19,abs(.71*ray.x+.7*ray.z-.25));
          vec3 radiance=sky*(.39*cloud+1.62*cloud*slit)+edge*(.78+.41*ray.z)*lantern;
          vec3 coat=material.specularColor;
          coat+=(1.-coat)*(rim*grazing*grazing);
          outgoingLight+=radiance*coat*(.51+.17*metal-.39*cloth);
          // Dark lacquer picks up the sky along its edge. A silk nap
          // scatters a broad tint across folds instead of a sharp glint.
          vec3 bounce=mix(sky,edge,smoothstep(-.29,.51,normal.x));
          float turn=clamp(.62+.61*normal.y,0.,1.);
          // Give broad forms a cool reflected fill under the key. On
          // polished edges narrow the warm rim to keep the dark facets.
          vec3 silk=mix(bounce,diffuseColor.rgb,.54);
          float bevel=mix(grazing*grazing,rim*grazing,metal);
          outgoingLight+=bounce*(.096+.52*turn)*bevel*(1.-.39*metal-.31*cloth);
          outgoingLight+=cloth*(.26*diffuseColor.rgb+.11*silk)*grazing;
          outgoingLight+=diffuseColor.rgb*vec3(.16,.20,.29)*(.74+.26*normal.y);
          float detail=1.-smoothstep(.002,.013,max(length(dFdx(P)),length(dFdy(P))));
          if(detail>0.){
            float grain=fleck(floor(P*vec3(172.,580.,187.)));
            float satin=fleck(floor(P*vec3(14.,420.,19.)));
            outgoingLight*=1.+(grain*.092+satin*.118-.105)*detail;
          }
          outgoingLight*=1.-.56*cavity;
          outgoingLight*=mix(.51,1.,smoothstep(-.06,.93,altitude));
          vec3 highlight=max(outgoingLight-.67,0.);
          outgoingLight-=highlight-highlight/(1.+highlight*3.);
          outgoingLight+=vec3(1.,.58,.22)*edgeBoost*(.031+1.32*rim);
          outgoingLight+=vec3(1.,.29,.11)*injury*(.022+.45*rim);
        #else
          // Inlaid firelight concentrates through the crown of the stone.
          float lens=fire*fire;
          outgoingLight*=.72+.38*lens;
          outgoingLight+=vec3(.20,.12,.034)*lens*lens;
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
        varying float strength;
        void main(){
          sampleUV=uv*2.-1.;
          strength=instanceMatrix[1][1];
          gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 sampleUV;
        varying float strength;
        void main(){
          float d=dot(sampleUV,sampleUV);
          gl_FragColor=vec4(.014,.008,.027,.26*strength*(1.-smoothstep(.01,.98,d)));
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
  stamp(x: number, z: number, width: number, depth: number, angle = 0, strength = 1) {
    if (this.mesh.count >= this.mesh.instanceMatrix.count) return;
    this.obj.position.set(x, 0.016, z);
    this.obj.rotation.y = angle;
    // Plane vertices are in XZ. The free Y scale carries contact density.
    this.obj.scale.set(width, strength, depth);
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
      // Track the actual underside of each boot from heel through toe.
      // The closer end darkens and the other lifts away on a pivot.
      a.set(0, -0.118, -0.046).applyMatrix4(leg.foot.matrixWorld);
      b.set(0, -0.118, 0.164).applyMatrix4(leg.foot.matrixWorld);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      for (let i = 0; i < 2; i++) {
        const pt = i ? b : a;
        const contact = 1 - T.MathUtils.smoothstep(pt.y / scale, 0, 0.16);
        if (contact > 0) this.stamp(pt.x, pt.z, 0.37 * scale, 0.48 * scale, yaw, contact * 1.6);
      }
    }
    for (const arm of rig.arms) {
      segment(arm.arm, arm.hand, 0.44);
    }
    if (rig.tip) segment(rig.hilt, rig.tip, 0.08);
  }
}
