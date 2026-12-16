import * as T from "three";
import { V, random, TAU, clamp, damp, Batch, halo } from "./mesh.js";

export const courses = [
  { name: "Palm Bay", count: 16, base: 30, radius: 8, space: 98, seed: 98 },
  { name: "Ember Coast", count: 18, base: 33, radius: 7.4, space: 94, seed: 474 },
  { name: "Starfall Isles", count: 20, base: 36, radius: 6.9, space: 90, seed: 85 },
];
export function layout(i) {
  const c = courses[i],
    rng = random(c.seed);
  const gates = [V(0, 15, -55), V(-11, 18, -55 - c.space), V(-22, 26, -55 - 2 * c.space)];
  const low = 14,
    high = 42;
  for (let j = 3; j < c.count; j++) {
    const last = gates[j - 1];
    let x = last.x,
      y = last.y;
    do {
      const a = rng() * TAU,
        len = 15 + rng() * 9 + i;
      x = last.x + len * Math.cos(a);
      y = last.y + len * 0.8 * Math.sin(a);
    } while (Math.abs(x) > 26 || y < low || y > high);
    gates.push(V(x, y, -55 - j * c.space));
  }
  return gates;
}
export function createRace(index) {
  const course = courses[index],
    gates = layout(index);
  const length = -gates.at(-1).z;
  const targets = [1.149, 1.35, 1.59].map((mult) => Math.ceil((mult * length) / (course.base * 1.6)));
  return {
    index,
    course,
    gates,
    length,
    targets,
    elapsed: 0,
    penalty: 0,
    boost: 1,
    boosting: false,
    exhausted: false,
    pos: V(0, 15, 0),
    vx: 0,
    vy: 0,
    speed: course.base,
    stage: 0,
    hits: 0,
    perfect: 0,
    streak: 0,
    longest: 0,
  };
}
export function advance(race, axes, dt) {
  const { pos, course } = race;
  if (race.boost > 0.18 || !axes.boost) race.exhausted = false;
  const boost = axes.boost && !race.exhausted && race.boost > 0;
  race.boosting = boost;
  race.boost = clamp(race.boost + dt * (boost ? -0.22 : 0.032), 0, 1);
  if (race.boost === 0) race.exhausted = true;
  race.speed = damp(race.speed, course.base * (boost ? 1.6 : 1), 4.1, dt);
  const gate = race.gates[race.stage];
  const step = race.stage === race.gates.length - 1 ? Math.min(dt, (pos.z - gate.z) / race.speed) : dt;
  const prevX = pos.x,
    prevY = pos.y,
    prevZ = pos.z;
  const steering = 17.5 + race.index * 1.3 + (boost ? 4 : 0);
  race.vx = damp(race.vx, axes.x * steering, axes.x ? 8.8 : 12, step);
  race.vy = damp(race.vy, axes.y * steering * 0.87, axes.y ? 8.8 : 12, step);
  const nextZ = pos.z - race.speed * step;
  const maxX = 36 - 22 * clamp(1 - Math.abs(nextZ + 96) / 57, 0, 1);
  pos.x = clamp(pos.x + race.vx * step, -35, maxX);
  pos.y = clamp(pos.y + race.vy * step, 12.2, 48);
  pos.z = nextZ;
  race.elapsed += step;
  if (pos.z > gate.z + 0.0001) return null;
  const f = clamp((prevZ - gate.z) / (prevZ - pos.z), 0, 1);
  const d = Math.hypot(prevX + (pos.x - prevX) * f - gate.x, prevY + (pos.y - prevY) * f - gate.y);
  const hit = d <= course.radius,
    perfect = d <= course.radius * 0.41;
  if (hit) {
    race.boost = Math.min(1, race.boost + (perfect ? 0.46 : 0.29));
    race.hits++;
    race.streak++;
    race.longest = Math.max(race.streak, race.longest);
    if (perfect) race.perfect++;
  } else {
    race.streak = 0;
    race.penalty += 3;
  }
  race.stage++;
  return { gate, hit, perfect, finished: race.stage === race.gates.length };
}

function gateModel(radius, finish, night) {
  const root = new T.Group(),
    r = radius,
    b = new Batch();
  const torus = (color, radius, width, start = 0, length = TAU) => {
    const geo = new T.TorusGeometry(radius, width, 10, Math.ceil((112 * length) / TAU), length);
    geo.rotateZ(start);
    b.add(geo, color);
  };
  torus(0xf48809, r, 0.61);
  torus(0xffde29, r, 0.534);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    torus(0xffc617, r, 0.644, a + 0.075, TAU / 8 - 0.15);
    torus(0xfff9e3, r, 0.659, a - 0.08, 0.16);
    for (let s of [-1, 1]) torus(0xe76a02, r, 0.67, a + s * 0.095 - 0.013, 0.026);
  }
  if (finish)
    for (let i = 0; i < 40; i++)
      torus(i % 2 ? 0xffffff : 0x091e39, r + 0.79, 0.38, (i * TAU) / 40, TAU / 40);
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    emissive: 0x9c4901,
    shininess: 36,
    specular: 0xffef84,
  });
  root.add(b.mesh(material, false));
  const bands = new Batch();
  bands.add(new T.TorusGeometry(r - 0.57, 0.094, 6, 112), 0xffffa8);
  bands.add(new T.TorusGeometry(r + 0.55, 0.085, 6, 112), 0xffed75);
  const lights = bands.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false);
  root.add(lights);
  const anim = new T.Group();
  for (let j = 0; j < 4; j++) {
    const a = (j * TAU) / 4 + 0.32;
    const g = halo(0xffb01b, night ? 6 : 4.44, 0.94);
    g.position.set(Math.sin(a) * r, Math.cos(a) * r, 0.64);
    anim.add(g);
  }
  root.add(anim);
  return root;
}
export function raceArt(race) {
  const root = new T.Group();
  const regular = gateModel(race.course.radius, false, race.index === 2);
  const rings = race.gates.map((p, j) => {
    const m =
      j === race.gates.length - 1
        ? gateModel(race.course.radius, true, race.index === 2)
        : regular.clone();
    m.position.copy(p);
    root.add(m);
    return m;
  });
  const beads = new T.Group(),
    gem = new T.OctahedronGeometry(0.41),
    glint = new T.MeshBasicMaterial({ color: 0xffeb75 });
  for (let i = 0; i < 7; i++) {
    const bead = new T.Mesh(gem, glint);
    bead.add(halo(0xffbe26, 2.8, 0.99));
    beads.add(bead);
  }
  root.add(beads);
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(0.17, 0.52, 0.14),
    new T.MeshBasicMaterial(),
    86,
  );
  sparks.frustumCulled = false;
  sparks.visible = false;
  root.add(sparks);
  const temp = new T.Object3D();
  const particles = Array.from({ length: sparks.count }, (_, i) => {
    sparks.setColorAt(i, new T.Color([0xffce00, 0xffffff, 0xff8226, 0xffff99][i % 4]));
    return [Math.random() * TAU, Math.random() * 13, Math.random() * 28];
  });
  let burst = 0;
  return {
    root,
    flash(event) {
      if (!event.hit) return;
      burst = 0.77;
      sparks.position.copy(event.gate);
    },
    update(race, t, dt, menu) {
      rings.forEach((m, i) => {
        m.visible = i >= race.stage && i < race.stage + (menu ? 2 : 4);
        m.position.y = race.gates[i].y + (menu ? 3.1 : 0);
        m.children[2].rotation.z = t * 0.85;
        m.rotation.z = t * 0.115;
      });
      const j = race.stage;
      beads.visible = !menu && j < rings.length - 1;
      if (beads.visible)
        beads.children.forEach((bead, i) => {
          bead.position.lerpVectors(rings[j].position, rings[j + 1].position, (i + 1) / 8);
          bead.rotation.y = t * 2.5 + i;
          bead.scale.setScalar(0.73 + 0.31 * Math.sin(t * 5 - i));
        });
      burst -= dt;
      sparks.visible = burst > 0;
      if (sparks.visible) {
        const a = 0.77 - burst;
        particles.forEach(([angle, speed, z], i) => {
          const r = 2.6 + a * speed;
          temp.position.set(Math.cos(angle) * r, Math.sin(angle) * r - 5 * a * a, -a * (z + 26));
          temp.rotation.set(angle + a * 6, speed + a * 8, z + a * 9);
          temp.scale.setScalar(burst * 1.8);
          temp.updateMatrix();
          sparks.setMatrixAt(i, temp.matrix);
        });
        sparks.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
