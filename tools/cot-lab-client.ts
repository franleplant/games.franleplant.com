import * as T from "three";
import type { Fight, start } from "../games/chain-of-thought/combat.ts";
import type { Model } from "../games/chain-of-thought/models.ts";
import type { View } from "../games/chain-of-thought/view.ts";

type Build = { View: typeof View; Fight: typeof Fight; start: typeof start };
const get = (id: string) => document.getElementById(id) as HTMLInputElement;
const canvas = () => document.createElement("canvas");
const position = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
const idle = { x: 0, z: 0 };
const tick = 1 / 60;
const joint = document.getElementById("joint") as HTMLSelectElement;
const frame = get("frame");

// Drive the same duel, input buffering and pose pipeline as the game. Both
// views of an actor render a single solved frame, including secondary motion.
class Replay {
  view: View;
  fight!: Fight;
  factory: Build;
  index = 0;
  gold = 0;
  red = 0;
  release = 0;
  ready = 8;
  opponent?: View["hero"];

  constructor(factory: Build, element: HTMLCanvasElement) {
    this.factory = factory;
    this.view = new factory.View(element, canvas());
    // Rasterize only the isolated characters below. Advance all poses at
    // 60 Hz even during a seek or when playing at a fraction of that rate.
    this.view.roof.render = () => {};
    this.view.renderer.setPixelRatio(1);
    this.reset();
  }
  reset() {
    const stage = Number(get("boss").value);
    const { Fight, start } = this.factory;
    this.fight = new Fight(
      { ...start(false, false, 4223), duel: true, stage },
      { x: 9, z: 5.48 },
    );
    this.index = this.gold = this.red = this.release = 0;
    this.ready = 8;
    this.opponent = undefined;
    this.view.reset(stage);
    this.view.draw(this.fight, 0);
    this.capture();
  }
  capture() {
    const f = this.fight;
    const target = f.boss ?? f.rival;
    if (target) this.opponent = this.view.actors.get(target.id);
  }
  step() {
    const f = this.fight;
    ++this.index;
    if (f.result !== "fight" || f.decided) return;
    this.gold = f.canParry ? this.gold + 1 : 0;
    this.red = f.danger ? this.red + 1 : 0;
    if (this.gold === 11) f.parry();
    if (
      this.red === 11 ||
      f.echoes.some((e) => f.canReverse(e) && e.delay - e.time <= 0.125)
    ) {
      const h = f.hero;
      f.evade({ x: h.x + (h.x < 0 ? 3 : -3), z: h.z + (h.z < 0 ? 3 : -3) });
    }
    if (
      this.index >= this.ready &&
      !this.release &&
      !f.dash &&
      !f.buffered &&
      (!f.rival || f.rival.stun) &&
      !f.warning
    ) {
      if (f.run.charge >= f.cost && (!f.storm || f.storm.charge > 0)) f.burst();
      else if (f.units.length) {
        const marks = f.storm
          ? f.storm.exposed
            ? 1
            : 2
          : f.rival
            ? 1
            : Math.min(f.units.length, f.capacity);
        f.begin();
        this.release = this.index + 5 + 14 * (marks - 1);
      }
      this.ready = this.index + 12;
    }
    if (this.release && f.focus && (this.release - this.index - 5) % 14 === 0)
      f.auto(idle);
    if (this.release && (this.index >= this.release || !f.focus)) {
      f.release();
      this.release = 0;
    }
    f.tick(tick / 2, idle);
    f.tick(tick / 2, idle);
    for (const event of f.events) this.view.emit(event, !!f.clash);
    f.events.length = 0;
    this.view.draw(f, tick);
    this.capture();
  }
  seek(to: number) {
    // Inertial state depends on the path into a frame, so a backward seek
    // replays the input stream from the beginning.
    if (to < this.index) this.reset();
    while (this.index < to) this.step();
  }
}

type Joint = [string, T.Object3D];
type Landmark = {
  joints: Joint[];
  chains: T.Object3D[][];
  feet: T.Object3D[];
  center: T.Vector3;
  target: T.Vector3;
  height: number;
  scale: number;
  palette?: T.Bone[];
  spine?: T.Vector3[];
};

function humanoid(m: Model): Landmark {
  const joints: Joint[] = [
    ["Head", m.head],
    ["Chest", m.body],
    ["Pelvis", m.hips],
  ];
  const chains: T.Object3D[][] = [[m.hips, m.body, m.head]];
  const feet: T.Object3D[] = [];
  // Approximate segment mass fractions. Share the same total arm mass
  // between all six arms so a second pair of hands cannot dominate balance.
  const center = new T.Vector3();
  function mass(a: T.Object3D, b: T.Object3D, weight: number) {
    center.addScaledVector(position(a).lerp(position(b), 0.45), weight);
  }
  mass(m.hips, m.head, 0.5);
  mass(m.head, m.head, 0.08);
  for (const { s, k, arm, elbow, hand } of m.arms) {
    const side = (s < 0 ? "R" : "L") + (k ? " " + (k + 1) : "");
    joints.push(
      [side + " shoulder", arm],
      [side + " elbow", elbow],
      [side + " wrist", hand],
    );
    chains.push([m.body, arm, elbow, hand]);
    mass(arm, elbow, 0.06 / m.arms.length);
    mass(elbow, hand, 0.04 / m.arms.length);
  }
  for (const { s, thigh, knee, foot } of m.legs) {
    const side = s < 0 ? "R" : "L";
    joints.push(
      [side + " hip", thigh],
      [side + " knee", knee],
      [side + " ankle", foot],
    );
    chains.push([m.hips, thigh, knee, foot]);
    mass(thigh, knee, 0.1);
    mass(knee, foot, 0.06);
    feet.push(foot);
  }
  const scale = m.root.getWorldScale(new T.Vector3()).x;
  const palette: T.Bone[] = [];
  m.root.traverse((node) => {
    if (node instanceof T.Bone) palette.push(node);
  });
  return {
    joints,
    chains,
    feet,
    center,
    palette,
    target: position(m.hips),
    height: (m.kind === "god" ? 5.05 : 3.36) * scale,
    scale,
  };
}

function dragon(view: View): Landmark {
  // The dragon has a procedural armature rather than humanoid bone names.
  const d = view.dragon as unknown as {
    neck: T.Object3D;
    skull: T.Object3D;
    jaw: T.Object3D;
    limbs: {
      s: number;
      shoulder: T.Object3D;
      elbow: T.Object3D;
      wrist: T.Object3D;
    }[];
    centers: T.Vector3[];
  };
  const joints: Joint[] = [
    ["Head", d.skull],
    ["Jaw", d.jaw],
    ["Neck", d.neck],
  ];
  const chains = [[d.neck, d.skull, d.jaw]];
  const feet: T.Object3D[] = [];
  const center = position(d.skull).multiplyScalar(0.3);
  for (const p of d.centers) center.addScaledVector(p, 0.6 / d.centers.length);
  for (const { s, shoulder, elbow, wrist } of d.limbs) {
    const side = s < 0 ? "R" : "L";
    joints.push(
      [side + " shoulder", shoulder],
      [side + " elbow", elbow],
      [side + " claw", wrist],
    );
    chains.push([d.neck, shoulder, elbow, wrist]);
    feet.push(wrist);
    center.addScaledVector(position(elbow), 0.05);
  }
  return {
    joints,
    chains,
    feet,
    center,
    spine: d.centers,
    target: position(d.skull).lerp(center, 0.45),
    height: 11,
    scale: 4,
  };
}

// The point on each boot or claw with lowest world Y is the support point.
// Inspect the same mesh as the automatic floor test in cot-review.ts.
function sole(foot: T.Object3D) {
  const low = new T.Vector3(0, Infinity, 0),
    p = new T.Vector3();
  foot.traverseVisible((child) => {
    if (!(child instanceof T.Mesh) || child instanceof T.InstancedMesh) return;
    const a = child.geometry.getAttribute("position");
    if (!a) return;
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(child.matrixWorld);
      if (p.y < low.y) low.copy(p);
    }
  });
  return Number.isFinite(low.y) ? low : position(foot);
}
class Overlay {
  lines = new T.BufferGeometry();
  points = new T.BufferGeometry();
  root = new T.Group();
  constructor() {
    for (const g of [this.lines, this.points]) {
      g.setAttribute(
        "position",
        new T.BufferAttribute(new Float32Array(3 * 360), 3),
      );
      g.setAttribute(
        "color",
        new T.BufferAttribute(new Float32Array(3 * 360), 3),
      );
    }
    const settings = {
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
    };
    const wires = new T.LineSegments(
      this.lines,
      new T.LineBasicMaterial(settings),
    );
    const dots = new T.Points(
      this.points,
      new T.PointsMaterial({ ...settings, size: 6, sizeAttenuation: false }),
    );
    wires.renderOrder = 1700;
    dots.renderOrder = 1701;
    dots.frustumCulled = wires.frustumCulled = false;
    this.root.add(wires, dots);
  }
  update(rig: Landmark) {
    const lines = this.lines,
      points = this.points;
    let n = 0,
      m = 0;
    const rgb = new T.Color();
    function put(
      g: T.BufferGeometry,
      index: number,
      p: T.Vector3,
      color: number,
    ) {
      rgb.setHex(color);
      g.attributes.position.setXYZ(index, p.x, p.y, p.z);
      g.attributes.color.setXYZ(index, rgb.r, rgb.g, rgb.b);
    }
    function line(a: T.Vector3, b: T.Vector3, color: number) {
      put(lines, n++, a, color);
      put(lines, n++, b, color);
    }
    if (get("bones").checked) {
      for (const chain of rig.chains)
        for (let i = 1; i < chain.length; i++)
          line(position(chain[i - 1]), position(chain[i]), 0x48e5f4);
      for (const [name, node] of rig.joints)
        put(
          points,
          m++,
          position(node),
          name === joint.value ? 0xfdb344 : 0xc4fdff,
        );
      if (rig.palette && get("surface").value === "weights") {
        for (const bone of rig.palette) {
          put(points, m++, position(bone), 0xfebb67);
          if (bone.parent)
            line(position(bone.parent), position(bone), 0x97734c);
        }
      }
      if (rig.spine) {
        const centers = rig.spine;
        for (let i = 1; i < centers.length; i += 2)
          line(
            centers[i - 1],
            centers[Math.min(i + 1, centers.length - 1)],
            0x48e5f4,
          );
      }
    }
    const status: string[] = [];
    if (get("balance").checked) {
      const { center } = rig;
      const drop = center.clone().setY(0.01);
      line(center, drop, 0xffc05a);
      put(points, m++, center, 0xffc05a);
      put(points, m++, drop, 0xffc05a);
      const contact = rig.feet.map(sole);
      line(
        contact[0].clone().setY(0.01),
        contact[1].clone().setY(0.01),
        0xc2b5d2,
      );
      for (const p of contact) {
        const color = p.y < -0.03 ? 0xff4f58 : p.y < 0.04 ? 0x5ef185 : 0x90b0ff;
        put(points, m++, p, color);
        line(p, p.clone().setY(0.01), color);
        status.push(Math.abs(p.y) < 0.0005 ? "0.0" : (p.y * 100).toFixed(1));
      }
    }
    lines.setDrawRange(0, n);
    points.setDrawRange(0, m);
    for (const g of [lines, points])
      for (const a of Object.values(g.attributes)) a.needsUpdate = true;
    return status.length ? "  ·  R / L " + status.join(" / ") + " cm" : "";
  }
}

const underlay = new T.MeshBasicMaterial({
  color: 0x1c3040,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
const wire = new T.MeshBasicMaterial({ wireframe: true, color: 0x85c9d2 });
const normal = new T.MeshNormalMaterial({ side: T.DoubleSide });
const rigid = new T.MeshBasicMaterial({
  color: 0x7386aa,
  transparent: true,
  opacity: 0.14,
  depthWrite: false,
});
const weights = new T.MeshBasicMaterial({ side: T.DoubleSide });
weights.onBeforeCompile = (shader) => {
  // Identify distinct palette entries in the actual four-weight skin map.
  // A bright yellow band marks the blended area along a joint.
  shader.vertexShader =
    "varying vec3 heat;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
    #include <begin_vertex>
    float w = max(max(skinWeight.x,skinWeight.y),max(skinWeight.z,skinWeight.w));
    float id=dot(skinWeight,skinIndex);
    vec3 palette = .47+.43*cos(id*2.41+vec3(0.,2.,4.));
    heat = mix(palette,vec3(1.,.84,.03),clamp(2.*(1.-w),0.,1.));`,
    );
  shader.fragmentShader =
    "varying vec3 heat;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      "diffuseColor.rgb = heat;",
    );
};
function inspect(objects: T.Object3D[]) {
  const mode = get("surface").value;
  const restore: (() => void)[] = [];
  let skins = 0;
  if (mode !== "lit") {
    for (const o of objects)
      o.traverseVisible((child) => {
        if (child instanceof T.Mesh && child.geometry.hasAttribute("normal")) {
          const material = child.material;
          restore.push(() => (child.material = material));
          const skinned =
            child instanceof T.SkinnedMesh &&
            child.geometry.hasAttribute("skinWeight");
          if (skinned) skins++;
          child.material =
            mode === "wire"
              ? wire
              : mode === "normal"
                ? normal
                : skinned
                  ? weights
                  : rigid;
        } else if (
          child instanceof T.Sprite ||
          child instanceof T.Mesh ||
          child instanceof T.Points ||
          child instanceof T.Line
        ) {
          restore.push(() => (child.visible = true));
          child.visible = false;
        }
      });
  }
  return { restore: () => restore.forEach((reset) => reset()), skins };
}

class Studio {
  host = document.createElement("section");
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(32, 1, 0.012, 180);
  overlay = new Overlay();
  second = new Overlay();
  grid = new T.GridHelper(48, 96, 0x505767, 0x383f4c);
  caption = document.createElement("output");
  detail = document.createElement("output");
  replay: Replay;
  constructor(factory: Build, label: string) {
    const element = canvas();
    this.caption.textContent = label;
    this.host.append(element, this.caption, this.detail);
    document.querySelector("main")!.append(this.host);
    this.replay = new Replay(factory, element);
    this.scene.background = new T.Color(0x191e29);
    const fill = new T.DirectionalLight(0xd1eeff, 2.2);
    fill.position.set(-4, 7, 3);
    const rim = new T.DirectionalLight(0xffd976, 4.6);
    rim.position.set(1, 4, -5);
    this.scene.add(
      fill,
      rim,
      new T.HemisphereLight(0xb0d5fa, 0x8d6068, 1.63),
      this.overlay.root,
      this.second.root,
      this.grid,
    );
    this.replay.view.renderer.info.autoReset = false;
  }
  portraitAngle() {
    const { view, opponent, fight } = this.replay;
    const subject = get("subject").value;
    const h = fight.hero;
    const b = fight.rival ?? fight.boss ?? fight.storm?.head;
    if (subject === "duel" && b)
      return Math.atan2(h.x - b.x, h.z - b.z) + Math.PI * 0.5;
    const angle =
      subject === "hero"
        ? view.hero.group.rotation.y
        : (opponent?.group.rotation.y ?? b?.face ?? 0);
    return angle - 0.22;
  }
  show(
    index: number,
    yaw: number,
    pitch: number,
    zoom: number,
    controls: boolean,
  ) {
    const run = this.replay;
    run.seek(index);
    const view = run.view,
      hero = view.hero;
    const subject = get("subject").value;
    const both = subject === "duel";
    const opponent = run.opponent;
    const beast = run.fight.storm && view.dragon;
    const objects: T.Object3D[] = [];
    if (subject !== "boss")
      objects.push(hero.group, ...view.scarf.tails.map((t) => t.mesh));
    if (subject !== "hero") objects.push(beast ? beast.root : opponent!.group);
    const before = this.scene.children.length;
    // Borrow roots in world space while leaving their attachment to the
    // actual scene intact. This keeps feet, capes and contacts synchronized.
    this.scene.children.push(...objects);
    this.scene.updateMatrixWorld(true);
    const selected =
      subject === "hero"
        ? humanoid(hero.rig)
        : beast
          ? dragon(view)
          : humanoid(opponent!.rig);
    const target = selected.target;
    if (controls && joint.dataset.subject !== get("boss").value + subject) {
      joint.dataset.subject = get("boss").value + subject;
      joint.replaceChildren(
        new Option("Full body", ""),
        ...selected.joints.map(([name]) => new Option(name, name)),
      );
    }
    const focus = selected.joints.find(([name]) => name === joint.value);
    let height = selected.height;
    if (focus) {
      target.copy(position(focus[1]));
      height = (focus[0] === "Head" ? 1.38 : 1.09) * selected.scale;
    } else if (both) {
      const player = position(hero.rig.hips);
      height = Math.max(
        height,
        target.distanceTo(player) * 0.83 + height * 0.5,
      );
      target.lerp(player, 0.5);
    } else if (!selected.spine)
      target.y += (selected.height > 5 ? 0.29 : 0.12) * selected.scale;
    const feet = this.overlay.update(selected);
    this.second.root.visible = both;
    if (both) this.second.update(humanoid(hero.rig));
    this.grid.visible = !focus || get("balance").checked;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    const { renderer } = view;
    const size = renderer.getSize(new T.Vector2());
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    const slices = get("split").checked ? 2 : 1;
    // Use a horizontal split on a single tall screen.
    const stack = w < h && slices > 1;
    const width = stack ? w : w / slices;
    const heightPx = stack ? h / slices : h;
    const camera = this.camera;
    camera.aspect = width / heightPx;
    camera.updateProjectionMatrix();
    const radius =
      (height * (both && !focus ? 1.18 : 1) * zoom) /
      (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect));
    const material = inspect(objects);
    const wireMode = get("surface").value === "wire";
    const flash = hero.surface.damage.value;
    const wound = opponent?.surface.damage.value;
    if (get("clean").checked) {
      hero.surface.damage.value = 0;
      if (opponent) opponent.surface.damage.value = 0;
    }
    renderer.info.reset();
    renderer.setScissorTest(true);
    try {
      for (let i = 0; i < slices; i++) {
        const x = stack ? 0 : i * width,
          y = stack ? (1 - i) * heightPx : 0;
        const angle = yaw + i * Math.PI * 0.5;
        camera.position
          .setFromSphericalCoords(radius, Math.PI * 0.5 - pitch, angle)
          .add(target);
        camera.lookAt(target);
        renderer.setViewport(x, y, width, heightPx);
        renderer.setScissor(x, y, width, heightPx);
        if (wireMode) {
          // A dark depth pass hides the occluded wireframe of armor,
          // overlapping shells and the back half of the character.
          const visible = this.grid.visible;
          this.grid.visible =
            this.overlay.root.visible =
            this.second.root.visible =
              false;
          this.scene.overrideMaterial = underlay;
          renderer.render(this.scene, camera);
          this.scene.overrideMaterial = null;
          this.overlay.root.visible = true;
          this.second.root.visible = both;
          this.grid.visible = visible;
          renderer.autoClear = false;
          this.scene.background = null;
        }
        renderer.render(this.scene, camera);
        if (wireMode) {
          renderer.autoClear = true;
          this.scene.background = new T.Color(0x191e29);
        }
      }
    } finally {
      renderer.setScissorTest(false);
      material.restore();
      hero.surface.damage.value = flash;
      if (opponent && wound !== undefined)
        opponent.surface.damage.value = wound;
      this.scene.children.length = before;
    }
    const info = renderer.info.render;
    const stats = wireMode
      ? (info.lines / 1000).toFixed(1) + "k lines"
      : get("surface").value === "weights"
        ? material.skins + " weighted meshes"
        : (info.triangles / 1000).toFixed(1) + "k tris";
    const f = run.fight;
    const state =
      f.decided || f.result !== "fight"
        ? "End"
        : f.clash
          ? "Bind"
          : f.danger
            ? "Dodge"
            : f.canParry
              ? "Parry"
              : f.dash
                ? "Lunge"
                : f.combo
                  ? "Combo " + f.combo
                  : "Guard";
    this.detail.textContent =
      state + "  ·  " + info.calls + " draws  ·  " + stats + feet;
  }
}

// Read each framebuffer in the same animation callback that submitted its
// draw calls. No need to preserve drawing buffers during live playback.
function save(scenes: Studio[], index: number) {
  const image = canvas();
  const bar = 32;
  const { domElement: first } = scenes[0].replay.view.renderer;
  image.width = first.width * scenes.length;
  image.height = first.height + bar;
  const ctx = image.getContext("2d")!;
  ctx.fillStyle = "#10131a";
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.font = "13px ui-monospace, monospace";
  const boss = (document.getElementById("boss") as HTMLSelectElement)
    .selectedOptions[0].text;
  scenes.forEach((s, i) => {
    const x = i * first.width;
    ctx.drawImage(s.replay.view.renderer.domElement, x, bar);
    ctx.fillStyle = "#edbd75";
    ctx.fillText(
      s.caption.textContent + "  /  " + boss + "  /  F" + index,
      x + 12,
      21,
    );
  });
  image.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.download = "cot-" + boss + "-" + index + ".png";
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
export function lab(builds: Build[]) {
  const scenes = builds.map(
    (factory, i) =>
      new Studio(factory, i === builds.length - 1 ? "Current" : "Baseline"),
  );
  let snapshot = false;
  let live = false,
    last = performance.now(),
    carry = 0;
  let yaw = -0.85,
    pitch = 0.13,
    zoom = 1,
    dirty = true;
  function resetCamera() {
    yaw = scenes.at(-1)!.portraitAngle();
    pitch = 0.13;
    zoom = 1;
    dirty = true;
  }
  function play(value: boolean) {
    live = value;
    carry = 0;
    get("play").textContent = live ? "Pause" : "Play";
    last = performance.now();
  }
  function move(n: number) {
    play(false);
    frame.valueAsNumber += n;
    dirty = true;
  }
  function loop(now: number) {
    const elapsed = T.MathUtils.clamp((now - last) / 1000, 0, 0.12);
    last = now;
    if (live) {
      carry += elapsed * Number(get("rate").value);
      const count = Math.floor(carry / tick);
      if (count) {
        frame.valueAsNumber += count;
        carry -= count * tick;
        dirty = true;
        if (frame.value === frame.max) play(false);
      }
    }
    if (get("spin").checked) {
      yaw += (elapsed * Math.PI) / 5;
      dirty = true;
    }
    if (dirty) {
      const index = frame.valueAsNumber;
      // Update the current build first so it owns the list of joint names.
      for (let i = scenes.length - 1; i >= 0; i--)
        scenes[i].show(index, yaw, pitch, zoom, i === scenes.length - 1);
      const end = scenes.at(-1)!.replay.fight;
      if (live && (end.decided || end.result !== "fight")) play(false);
      const progress = get("count");
      progress.textContent =
        "F" +
        String(index).padStart(4, "0") +
        " / " +
        (index * tick).toFixed(2) +
        "s";
      const mode = get("surface").value;
      get("hint").textContent =
        mode === "weights"
          ? "Bone palette · Yellow = blended influences · Faded = rigid or procedural geometry"
          : get("balance").checked
            ? "Estimated COM in gold · Green = support · Blue = lifted · Red = below floor · Heights in cm"
            : "Drag to orbit · Scroll to zoom · Space to play · ← / → to step · Second angle +90°";
      if (snapshot) {
        save(scenes, index);
        snapshot = false;
      }
      dirty = false;
    }
    requestAnimationFrame(loop);
  }
  const area = document.querySelector("main")!;
  let drag: { x: number; y: number } | undefined;
  area.onpointerdown = (e) => {
    area.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY };
    get("spin").checked = false;
  };
  area.onlostpointercapture = () => (drag = undefined);
  area.onpointermove = (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag.x) * 0.008;
    pitch = T.MathUtils.clamp(
      pitch + (e.clientY - drag.y) * 0.006,
      -1.53,
      1.53,
    );
    drag = { x: e.clientX, y: e.clientY };
    dirty = true;
  };
  area.onwheel = (e) => {
    e.preventDefault();
    zoom = T.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.0013), 0.13, 4.5);
    dirty = true;
  };
  get("capture").onclick = () => {
    snapshot = dirty = true;
  };
  get("reset").onclick = resetCamera;
  get("play").onclick = () => {
    const f = scenes.at(-1)!.replay.fight;
    if (
      !live &&
      (frame.value === frame.max || f.decided || f.result !== "fight")
    )
      move(-frame.valueAsNumber);
    play(!live);
  };
  get("prev").onclick = () => move(-1);
  get("next").onclick = () => move(1);
  get("boss").onchange = () => {
    move(-frame.valueAsNumber);
    for (const scene of scenes) scene.replay.reset();
    resetCamera();
  };
  get("subject").onchange = resetCamera;
  joint.onchange = () => {
    zoom = 1;
    dirty = true;
  };
  frame.oninput = () => play(false);
  document.oninput = () => (dirty = true);
  window.onresize = () => (dirty = true);
  window.onkeydown = (e) => {
    if (e.target instanceof HTMLSelectElement) return;
    if (e.code === "Space") get("play").click();
    else if (e.code === "ArrowLeft" || e.code === "ArrowRight")
      move(e.code === "ArrowLeft" ? -1 : 1);
    else return;
    e.preventDefault();
  };
  resetCamera();
  requestAnimationFrame(loop);
}
