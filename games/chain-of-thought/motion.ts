import * as T from "three";
import type { Model } from "./models.ts";
import { bladeHand } from "./poses.ts";
import { twinSlash } from "./flow.ts";

const links = 26;
const folds = 10;
const { sin, cos, min, max } = Math;
const anchor = new T.Vector3(),
  root = new T.Vector3(),
  wind = new T.Vector3(),
  back = new T.Vector3();
const normal = new T.Vector3(),
  tangent = new T.Vector3(),
  across = new T.Vector3();
const next = new T.Vector3(),
  projected = new T.Vector3(),
  airflow = new T.Vector3(),
  center = new T.Vector3();

function silk(short: boolean) {
  const geometry = new T.PlaneGeometry(1, 1, folds, links - 1);
  const colors = [];
  for (let i = 0; i < links; i++) {
    for (let j = 0; j <= folds; j++) {
      const edge = j === 0 || j === folds;
      const sheen =
        (edge ? 0.51 : 0.95 + 0.12 * cos(1.81 * j - 0.19 * i)) * (0.92 + 0.1 * sin(i * 0.34));
      colors.push(sheen, sheen, sheen);
    }
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  (geometry.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(
    geometry,
    new T.MeshPhongMaterial({
      color: short ? 0xb21519 : 0xee2017,
      side: T.DoubleSide,
      vertexColors: true,
      shininess: 27,
      specular: 0x704638,
      emissive: 0x300000,
    }),
  );
  // Thin woven selvage and a brighter thread along each edge. Keep this
  // in the silk material so the trim follows every fold and outfit color.
  mesh.material.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, USE_UV: 1 };
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      // Satin warp and a gold-edged flight feather stitched into the ends.
      // Keep the geometric silhouette legible as it falls below a pixel.
      float x = vUv.x - .5;
      float seam = .5 - abs(x);
      float width = max(fwidth(seam),.004);
      float thread = 1. - smoothstep(.009,.009 + width,abs(seam-.065));
      float light = .63 + .23*cos(23.*vUv.y) + .14*sin(79.*vUv.y);
      float detail = 1. - smoothstep(.04,.22,width);
      float arc = vUv.y - seam * .135;
      float line = abs(arc-.227);
      float band = 1. - smoothstep(.002,.009+fwidth(arc),line);
      float lining = 1. - smoothstep(.193,.207+fwidth(arc),arc);
      vec3 foil = vec3(.94,.59,.25)*light;
      float along = clamp((vUv.y-.041)*4.4,0.,1.);
      float vane = abs(x-.038*sin(7.*along));
      float radius = .318*pow(max(0.,sin(along*3.14159)),.86);
      float blade = 1.-smoothstep(radius-.014,radius+.006+width,vane);
      float barbs = .74+.26*cos((along-.23*vane)*56.);
      float shaft = 1.-smoothstep(.012,.012+width,vane);
      diffuseColor.rgb *= .83+.17*smoothstep(.04,.19,seam);
      diffuseColor.rgb = mix(diffuseColor.rgb, .04*diffuseColor.rgb+vec3(.019,.012,.03),lining*.91);
      diffuseColor.rgb = mix(diffuseColor.rgb, foil, max(.91*thread,band));
      diffuseColor.rgb = mix(diffuseColor.rgb, foil*barbs+shaft*.33,blade*lining*(.63+.32*detail));
      // A jacquard figure, woven through the warp rather than a decal.
      float repeatY = fract(vUv.y*6.0);
      float burr = abs(x + (repeatY*repeatY-.36)*.117);
      float fan = (1.-smoothstep(.012,.024+width,abs(burr-.21*sin(3.14159*repeatY))));
      float figure = fan*smoothstep(.04,.27,repeatY)*(1.-smoothstep(.81,.95,repeatY));
      diffuseColor.rgb *= .95+detail*(.046*sin(vUv.x*231.)+.035*sin(vUv.y*622.));
      diffuseColor.rgb = mix(diffuseColor.rgb, foil, .31*figure*detail*(1.-lining));

    `,
    );
  };
  mesh.frustumCulled = false;
  return {
    mesh,
    nodes: [] as T.Vector3[],
    previous: [] as T.Vector3[],
    roll: new Float32Array(links),
    spin: new Float32Array(links),
  };
}

// Project the next segment away from the face. This also runs on a frozen
// simulation frame if a parry or a new target turns the fighter around.
function drape(p: T.Vector3, a: T.Vector3, i: number, spacing: number) {
  const behind = (a.x - anchor.x) * back.x + (a.z - anchor.z) * back.z;
  const minimum = max(0.105, min(0.68, (min(i * spacing * 0.68, 0.72) - behind) / spacing));
  const heading = p.dot(back);
  if (heading < minimum) {
    p.addScaledVector(back, -heading);
    if (p.lengthSq() < 0.0001) p.set(0, -1, 0);
    p.setLength(Math.sqrt(1 - minimum * minimum)).addScaledVector(back, minimum);
  }
  p.setLength(spacing).add(a);
  p.y = max(0.045, p.y);
}

// Advect two silk tails through the wind. Only the first point is pinned.
// Inertial motion carries a turn down the cloth after a dash has stopped.
export class Scarf {
  tails = [silk(false), silk(true)];
  clear() {
    this.lag = 0;
    for (const tail of this.tails) {
      tail.nodes.length = 0;
      tail.previous.length = 0;
      tail.roll.fill(0);
      tail.spin.fill(0);
    }
  }
  update(rig: Model, time: number, dt: number, reduced = false) {
    rig.knot.getWorldPosition(anchor);
    // Use the planted heading. The transverse axis stays level through
    // a somersault, so the wind won't reverse when the head dips under.
    back.set(1, 0, 0).transformDirection(rig.root.matrixWorld);
    back.set(back.z, 0, -back.x).normalize();
    wind.copy(back);
    wind.x -= 0.97 * Math.abs(back.z);
    wind.normalize();
    // Keep inertial displacements on a fixed clock even at 120 Hz.
    const response = reduced ? 0.12 : 1;
    const h = 1 / 100;
    this.lag += min(0.09, dt);
    const steps = Math.floor(this.lag / h);
    this.lag -= steps * h;
    for (const [k, { mesh, nodes, previous, roll, spin }] of this.tails.entries()) {
      const spacing = k ? 0.096 : 0.131;
      if (!nodes.length) {
        for (let i = 0; i < links; i++) {
          const p = anchor.clone().addScaledVector(wind, i * spacing);
          p.y += sin(i * 0.23) * 0.116 - k * i * 0.007;
          p.z -= i * spacing * (k ? 0.27 : 0.06);
          nodes.push(p);
          previous.push(p.clone());
          roll[i] = response * sin(time * 5 - 0.29 * i + k) * 0.44 + k * 0.65;
        }
      }
      root.copy(nodes[0]);
      const speed = root.distanceTo(anchor) / (h * max(1, steps));
      const breeze = 0.22 / (1 + 0.08 * speed * response);
      const bank =
        response *
        T.MathUtils.clamp(
          ((anchor.x - root.x) * back.z - (anchor.z - root.z) * back.x) / (h * max(1, steps) * 6),
          -1,
          1,
        );
      for (let n = 0; n < steps; n++) {
        const t = time - (steps - n - 1) * h;
        nodes[0].lerpVectors(root, anchor, (n + 1) / steps);
        // Damped Verlet integration followed by length and bend constraints.
        for (let i = 1; i < links; i++) {
          const p = nodes[i],
            a = nodes[i - 1],
            old = previous[i];
          const q = i / (links - 1),
            phase = t * 6.5 - q * 7.4 + k * 0.75;
          // Integrate the twist of each cross-section. The free end carries
          // angular momentum after the spine stops rotating, while the
          // upstream and downstream sections resist a sharp reversal.
          const twist = roll[i];
          const laplacian = roll[i - 1] + roll[min(i + 1, links - 1)] - 2 * twist;
          const drive =
            response * (0.76 * sin(phase * 0.92) + 0.31 * cos(1.54 * phase) - 0.94 * bank) +
            0.73 * k;
          spin[i] = 0.883 * spin[i] + h * (272 * (drive - twist) + 1185 * laplacian);
          roll[i] = twist + h * spin[i];
          next
            .subVectors(p, old)
            .multiplyScalar(0.65 + 0.075 * response)
            .clampLength(0, 0.125);
          old.copy(p);
          p.add(next);
          p.addScaledVector(wind, h * h * (49 + 8 * sin(t * 1.7)));
          p.z += h * h * (response * 22 * sin(phase) - k * 19 + 6);
          p.y +=
            h *
            h *
            ((nodes[0].y - p.y) * 43 -
              11 -
              k * 8 +
              response * (28 * sin(phase + 0.49) + 9 * sin(phase * 2.7)));
          if (i <= 4) {
            // Lead away from the neck before the crosswind catches the tip.
            p.addScaledVector(back, 0.009 * (5 - i));
          }
          airflow.set(
            wind.x,
            response * (0.42 * sin(phase) + 0.15 * cos(phase * 1.48)) -
              0.24 * k -
              0.162 * (1 - q),
            wind.z + response * 0.28 * sin(phase + 0.74) - k * 0.38 - 0.082,
          );
          p.sub(a).normalize();
          if (i >= 2) {
            projected.subVectors(a, nodes[i - 2]).normalize();
            // Limit buckling when a stop compresses several links at once.
            const bend = projected.dot(p);
            p.lerp(projected, min(0.93, 0.36 + 0.56 * max(0, 0.93 - bend)));
          }
          p.lerp(airflow, breeze).normalize();
          drape(p, a, i, spacing);
        }
      }
      if (!steps) {
        // During hit stop and at high refresh rates the anchor can move
        // between physics samples. Keep every link attached on these frames.
        nodes[0].copy(anchor);
        for (let i = 1; i < links; i++) {
          const p = nodes[i],
            a = nodes[i - 1];
          projected.copy(p);
          p.sub(a).normalize();
          drape(p, a, i, spacing);
          previous[i].add(next.subVectors(p, projected));
        }
      }
      const attr = mesh.geometry.attributes.position;
      across.set(0, 1, 0);
      for (let i = 0; i < links; i++) {
        const p = nodes[i],
          q = i / (links - 1),
          phase = time * 7.7 - 8 * q + k;
        tangent.subVectors(nodes[min(i + 1, links - 1)], nodes[max(0, i - 1)]).normalize();
        center.copy(p);
        if (i && i < links - 1)
          center
            .multiplyScalar(0.56)
            .addScaledVector(nodes[i - 1], 0.22)
            .addScaledVector(nodes[i + 1], 0.22);
        // Parallel transport avoids sudden half turns when a fold points up.
        if (Math.abs(tangent.dot(across)) > 0.998) across.set(0, 0, 1);
        across.addScaledVector(tangent, -across.dot(tangent)).normalize();
        normal.crossVectors(tangent, across);
        const lateral = cos(roll[i]),
          vertical = sin(roll[i]);
        // Gather tightly at the knot and fan out again near the swallowtail.
        const width =
          (k ? 0.102 : 0.163) * (0.74 + 0.25 * sin(3.9 * q) + 0.38 * q ** 6) * (i ? 1 : 0.65);
        for (let j = 0; j <= folds; j++) {
          const x = (2 * j) / folds - 1;
          const pleat =
            (1 - x * x) *
              (0.18 * sin(phase + x * 4.6) +
                0.12 * cos(phase * 1.46 + x * 2.7) +
                0.012 * spin[i]) +
            0.069 * sin(x * 10.7 - phase * 0.7) +
            0.15 * x * x * cos(phase * 1.19);
          next
            .copy(center)
            .addScaledVector(across, width * (x * lateral - pleat * vertical))
            .addScaledVector(normal, width * (x * vertical + pleat * lateral));
          if (i === links - 1)
            next.addScaledVector(
              tangent,
              width * (1.27 * Math.abs(x) + (k ? -x : x) * 0.37 - 0.36),
            );
          attr.setXYZ(i * (folds + 1) + j, next.x, max(0.027, next.y), next.z);
        }
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  }
  private lag = 0;
}

// Sample the swept blade at subframe intervals. Interpolating a unit
// direction keeps the tip at sword length around a fast change of heading.
const samples = 37;
const lifetime = 0.173;
const handle = new T.Vector3(),
  edge = new T.Vector3(),
  socket = new T.Vector3();
const shape = new T.Vector3();
type RecordFrame = { a: T.Vector3; b: T.Vector3; age: number };
function sample(
  out: T.Vector3,
  a: T.Vector3,
  b: T.Vector3,
  c: T.Vector3,
  d: T.Vector3,
  t: number,
) {
  const t2 = t * t,
    t3 = t2 * t;
  return out
    .copy(b)
    .multiplyScalar(1 - 2.5 * t2 + 1.5 * t3)
    .addScaledVector(a, -0.5 * t + t2 - 0.5 * t3)
    .addScaledVector(c, 0.5 * t + 2 * t2 - 1.5 * t3)
    .addScaledVector(d, 0.5 * (t3 - t2));
}
const vertexShader = `varying vec2 v;
void main(){ v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
function ribbon(hue: T.Color) {
  const g = new T.PlaneGeometry(1, 1, 1, samples - 1);
  (g.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  (g.attributes.uv as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { hue: { value: hue } },
      side: T.DoubleSide,
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform vec3 hue;
      void main(){
        float width=v.x, age=1.-v.y;
        float ink=sin(width*78. + 6.*age) + sin(width*169. - 9.*age);
        float bristle=smoothstep(.75,1.78,ink);
        float outer=smoothstep(.83,.94,width) * (1.-smoothstep(.95,1.,width));
        float opacity=smoothstep(.045,.91,v.y + (.08+.15*age)*bristle);
        float grain=.038+.28*bristle;
        float edge=exp(-abs(width-.924)*105.);
        float dry=smoothstep(.39,.82,width) * (1.-smoothstep(.86,.95,width));
        float filaments=exp(-abs(width-.795+.015*age)*94.)
                     +.7*exp(-abs(width-.62-.041*age)*117.);
        vec3 color=mix(.018*hue,hue,smoothstep(.18,.87,width));
        color=mix(color,vec3(1.,.965,.827),edge+.22*outer+.37*filaments);
        gl_FragColor=vec4(color,opacity*(.24*width+grain*dry+.47*outer+.52*edge+.49*filaments));
      }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.material.forceSinglePass = true;
  mesh.renderOrder = 1;
  const bloom = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { hue: { value: hue } },
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform vec3 hue;
      void main(){
        float edge=abs(v.x-.925);
        float shine=exp(-edge*21.)+.26*exp(-abs(v.x-.795+.015*(1.-v.y))*95.);
        float frame=sin(v.x*116.+v.y*8.);
        float motes=pow(max(0.,frame),7.)*smoothstep(.53,.95,sin(v.x*31.+v.y*44.));
        gl_FragColor=vec4(hue+vec3(.46,.33,.21)*shine,
          v.y*v.y*(shine+.48*motes)*smoothstep(0.,.34,v.x));
      }`,
    }),
  );
  bloom.frustumCulled = false;
  bloom.material.forceSinglePass = true;
  bloom.renderOrder = 2;
  mesh.add(bloom);
  return mesh;
}

export class SwordTrail {
  color = new T.Color(0xff3316);
  mesh = ribbon(this.color);
  history: RecordFrame[] = [];
  private previousHand?: T.Group;
  private secondary?: { mesh: ReturnType<typeof ribbon>; history: RecordFrame[] };
  update(rig: Model, dt: number, active: boolean, hand = bladeHand(rig)) {
    if (active && hand !== this.previousHand) this.history.length = 0;
    if (active) this.previousHand = hand;
    const both = active && twinSlash(rig);
    // The second ribbon is only allocated for the Fox's airborne slam.
    // Render both hands independently through impact and the afterglow.
    if (both && !this.secondary) {
      this.secondary = { mesh: ribbon(new T.Color(0xec66fd)), history: [] };
      this.mesh.add(this.secondary.mesh);
    }
    if (this.secondary) {
      const { history, mesh } = this.secondary;
      if (!this.history.length) history.length = 0;
      this.sweep(rig, rig.arms[1].hand, dt, both, mesh, history);
    }
    this.sweep(rig, hand, dt, active, this.mesh, this.history);
  }
  private sweep(
    rig: Model,
    hand: T.Group,
    dt: number,
    active: boolean,
    mesh: ReturnType<typeof ribbon>,
    frames: RecordFrame[],
  ) {
    for (const f of frames) f.age += dt;
    while (frames.length && frames.at(-1)!.age >= lifetime) frames.pop();
    if (active) {
      // Both blades have identical fittings. Transform those socket offsets
      // through the current wrist so a backhand never spans the two swords.
      hand.updateWorldMatrix(true, false);
      handle.copy(rig.hilt.position).applyMatrix4(hand.matrixWorld);
      edge.copy(rig.tip.position).applyMatrix4(hand.matrixWorld);
      if (
        !frames.length ||
        handle.distanceToSquared(frames[0].a) + edge.distanceToSquared(frames[0].b) > 0.0002
      ) {
        frames.unshift({ a: handle.clone(), b: edge.clone(), age: 0 });
      }
    }
    const n = min(samples, frames.length);
    mesh.visible = n >= 2;
    if (n < 2) return;
    const { position, uv } = mesh.geometry.attributes;
    const fan = rig.kind === "god";
    for (let i = 0; i < samples; i++) {
      const index = ((n - 1) * i) / (samples - 1),
        k = min(n - 2, Math.floor(index)),
        t = index - k;
      const a = frames[max(0, k - 1)],
        b = frames[k],
        c = frames[k + 1],
        d = frames[min(n - 1, k + 2)];
      const age = (b.age + (c.age - b.age) * t) / lifetime;
      sample(handle, a.a, b.a, c.a, d.a, t);
      sample(edge, a.b, b.b, c.b, d.b, t);
      const length = b.b.distanceTo(b.a);
      shape.subVectors(edge, handle).setLength(length);
      // Six coincident ribbons blow out the bind. Leave the wrists exposed
      // and let the hot edge develop a little way behind each solid blade.
      const start = fan ? 0.49 : 0.1;
      const light = (1 - age) * (fan ? 0.91 - 0.72 * max(0, 1 - age * 3) ** 2 : 1);
      socket.copy(handle).addScaledVector(shape, start + (0.91 - start) * age);
      edge.copy(handle).addScaledVector(shape, 1.07);
      uv.setY(2 * i, light);
      uv.setY(2 * i + 1, light);
      position.setXYZ(2 * i, socket.x, socket.y, socket.z);
      position.setXYZ(2 * i + 1, edge.x, edge.y, edge.z);
    }
    position.needsUpdate = true;
    uv.needsUpdate = true;
  }
}

export class Shards {
  mesh = new T.InstancedMesh(
    new T.OctahedronGeometry(0.09),
    new T.MeshPhongMaterial({
      color: 0xc2b5a1,
      emissive: 0x421300,
      specular: 0xf9ddb4,
      shininess: 15,
    }),
    180,
  );
  dummy = new T.Object3D();
  chips: { p: T.Vector3; v: T.Vector3; age: number; spin: number }[] = [];
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  scatter(x: number, z: number, size: number) {
    for (let i = 0; i < 15 * size; i++) {
      const a = i * 2.4,
        speed = 1 + Math.random() * 5;
      this.chips.push({
        p: new T.Vector3(x, Math.random() * 1.8, z),
        v: new T.Vector3(Math.cos(a) * speed, Math.random() * 8, Math.sin(a) * speed),
        age: 0,
        spin: a,
      });
    }
    this.chips = this.chips.slice(-180);
  }
  update(dt: number) {
    this.chips = this.chips.filter((p) => p.age < 0.94);
    this.mesh.count = this.chips.length;
    for (const [i, o] of this.chips.entries()) {
      o.age += dt;
      o.v.y -= 21 * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.06) {
        o.p.y = 0.06;
        o.v.y = Math.abs(o.v.y) * 0.41;
        o.v.x *= 0.56;
        o.v.z *= 0.56;
      }
      this.dummy.position.copy(o.p);
      this.dummy.rotation.set(o.spin * o.age, o.spin + o.age * 21, 18 * o.age);
      this.dummy.scale.set(1, 0.5, 2.4).multiplyScalar(1 - o.age);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
