import { test } from "node:test";
import assert from "node:assert/strict";
import { Bone, Ray, SkinnedMesh, Vector3 } from "three";
import { grip } from "./grip.ts";
import { model } from "./models.ts";
import { pose } from "./poses.ts";
import { Throne } from "./throne.ts";
import { Fight, start } from "./combat.ts";

test("the Warden carries his free cleaver through a parried windup", () => {
  const rig = model("duelist", 0, "warden");
  const hand = rig.arms.find(({ s }) => s === 1)!.hand;
  const phrase = new Throne("warden");
  const elapsed = 1 / 60;
  const windup = { run: 0, step: 13.6, elapsed, direction: 1, incoming: -1 };
  phrase.move = "swing";
  for (let i = 0; i <= 12; i++) {
    phrase.progress = 0.67 + i * 0.019;
    pose(rig, { ...windup, time: i * elapsed, wind: 0.756 + i * 0.0145 }, phrase);
  }
  // Hitstop freezes the actor clock while the blades settle into the bind.
  const tip = () => hand.localToWorld(rig.tip.position.clone());
  let previous = tip();
  phrase.move = "stun";
  phrase.progress = 0;
  for (const clash of [0.32, 0.64, 0.96, 1]) {
    pose(rig, { ...windup, time: 12 * elapsed, wind: 0, blocking: 1, hit: 1, clash }, phrase);
    const current = tip();
    assert.ok(current.distanceTo(previous) < 0.4, "free cleaver jumped at " + clash);
    previous = current;
  }
});

test("the Warden raises alternate cleavers before the double toll", () => {
  const fight = new Fight({ ...start(), duel: true, stage: 9 }, { x: 9, z: 5.48 });
  const boss = fight.rival!,
    phrase = fight.throne!;
  const rig = model("duelist", 0, "warden");
  fight.secondPhase = true;
  phrase.start(fight, boss);
  const raised: number[][] = [];
  for (let tick = 0; tick < 240 && phrase.move === "quake"; tick++) {
    fight.tick(1 / 60, { x: 0, z: 0 });
    const t = phrase.progress;
    pose(rig, { step: 0, run: 0, time: tick / 60, wind: Math.sin(Math.PI * t) }, phrase);
    if (t > 0.54 && t < 0.6 && raised.length === 2 - phrase.next)
      raised.push(
        rig.arms
          .filter(({ hand }) => hand.localToWorld(rig.tip.position.clone()).y > 3)
          .map(({ s }) => s),
      );
  }
  assert.deepEqual(raised, [[-1], [1], [-1, 1]]);
});

for (const id of ["moth", "warden"] as const) {
  test(id + " shares geometry but keeps pose palettes local to the actor", () => {
    const body = model("duelist", 0, id),
      twin = model("duelist", 0, id);
    const check = (region: string) => {
      const mesh = body.root.getObjectByName(id + "-" + region);
      const copy = twin.root.getObjectByName(id + "-" + region);
      assert.ok(mesh instanceof SkinnedMesh && copy instanceof SkinnedMesh);
      assert.equal(mesh.geometry, copy.geometry);
      assert.notEqual(mesh.skeleton, copy.skeleton);
      const { skinWeight, skinIndex, color, position } = mesh.geometry.attributes;
      assert.equal(color.count, position.count);
      let blended = 0;
      for (let i = 0; i < position.count; i++) {
        const a = skinWeight.getX(i),
          b = skinWeight.getY(i);
        assert.ok(Math.abs(a + b - 1) < 1e-6);
        assert.ok(mesh.skeleton.bones[skinIndex.getX(i)]);
        if (b > 0) {
          blended++;
          assert.ok(mesh.skeleton.bones[skinIndex.getY(i)]);
        }
      }
      if (region === "sculpt") assert.ok(blended > 0);
      return mesh;
    };
    assert.equal(check("sculpt").skeleton, check("inlay").skeleton);
  });

  test(
    id + " animates the secondary controls and keeps the trailing cloth clear of the stage",
    () => {
      const rig = model("duelist", 0, id),
        phrase = new Throne(id);
      const mesh = rig.root.getObjectByName(id + "-sculpt");
      assert.ok(mesh instanceof SkinnedMesh);
      const control = mesh.skeleton.getBoneByName(id === "moth" ? "tipwing1" : "clapper1");
      assert.ok(control);
      const rest = control.quaternion.clone();
      const idx = mesh.geometry.attributes.skinIndex,
        point = new Vector3(),
        edge: number[] = [];
      for (let i = 0; i < idx.count; i++)
        if (mesh.skeleton.bones[idx.getX(i)].name.startsWith("hem")) edge.push(i);
      assert.ok(edge.length > 0);
      let floor = Infinity;
      for (let i = 0; i <= 36; i++) {
        const t = (i % 12) / 12;
        phrase.move = i < 12 ? (id === "moth" ? "leap" : "quake") : i < 24 ? "stun" : "swing";
        phrase.progress = t;
        pose(
          rig,
          {
            elapsed: 1 / 30,
            time: i / 30,
            step: i * 0.04,
            run: 0,
            wind: i >= 24 && t < 0.5 ? t * 2 : 0,
            attack: i >= 24 && t >= 0.5 ? t * 2 - 1 : 0,
            stunned: phrase.move === "stun" ? 1 : 0,
            leap: phrase.move === "leap" ? t : 0,
          },
          phrase,
        );
        rig.root.updateMatrixWorld(true);
        for (const j of edge)
          floor = Math.min(floor, mesh.getVertexPosition(j, point).y + phrase.air * 1.65);
      }
      assert.ok(floor >= 0, "hem reached " + floor);
      assert.ok(control.quaternion.angleTo(rest) > 0.005);
    },
  );
}

for (const id of ["moth", "warden"] as const) {
  test(id + " plants its skinned heels and toes through the shared ankle roll", () => {
    const rig = model("duelist", 0, id);
    const mesh = rig.root.getObjectByName(id + "-sculpt");
    assert.ok(mesh instanceof SkinnedMesh);
    const { skinWeight, skinIndex, finish } = mesh.geometry.attributes;
    assert.equal(finish.count, skinIndex.count);
    const vertex = new Vector3();
    for (const { foot } of rig.legs) {
      const joint = mesh.skeleton.bones.findIndex((bone) => bone.id === foot.id);
      const sole: number[] = [];
      for (let i = 0; i < skinIndex.count; i++) {
        if (
          (skinIndex.getX(i) === joint && skinWeight.getX(i) > 0.1) ||
          (skinIndex.getY(i) === joint && skinWeight.getY(i) > 0.1)
        )
          sole.push(i);
      }
      assert.ok(sole.length);
      const rest = foot.position.clone();
      for (const angle of [-0.32, -0.15, 0, 0.16, 0.36, 0.54]) {
        const height = 0.118 * Math.cos(angle) + (angle < 0 ? -0.122 : 0.25) * Math.sin(angle);
        foot.position.y = rest.y + height - 0.118;
        foot.rotation.x = angle;
        rig.root.updateMatrixWorld(true);
        let y = Infinity;
        for (const j of sole) y = Math.min(y, mesh.getVertexPosition(j, vertex).y);
        assert.ok(Math.abs(y) < 0.0002, "support at " + angle + " drifted to " + y);
      }
      foot.position.copy(rest);
      foot.rotation.x = 0;
    }
  });
  test(id + " narrows its eyelids and opens its jaw on the strike", () => {
    const rig = model("duelist", 0, id),
      mouth = rig.root.getObjectByName("jaw")!;
    const lids = [-1, 1].map((s) => rig.root.getObjectByName("lid" + s)!);
    const frame = { time: 0, run: 0, step: 0, wind: 0 };
    pose(rig, frame);
    const rest = [mouth, ...lids].map((b) => b.rotation.x);
    pose(rig, { ...frame, attack: 1 });
    for (const [i, bone] of [mouth, ...lids].entries())
      assert.ok(bone.rotation.x > rest[i] + 0.05);
  });
}

for (const id of ["warden", "moth"] as const) {
  test(id + " clears the pommel while keeping the solved contact and blade orientation", () => {
    const rig = model("duelist", 0, id);
    const mesh = rig.root.getObjectByName(id + "-sculpt");
    assert.ok(mesh instanceof SkinnedMesh);
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const sleeves = rig.arms.map(({ elbow }) => {
      const index = mesh.skeleton.bones.findIndex((b) => b.id === elbow.id);
      const vertices = new Set<number>();
      for (let i = 0; i < skinIndex.count; i++) {
        if (skinIndex.getX(i) === index && skinWeight.getX(i) > 0.9) vertices.add(i);
      }
      const triangles: number[] = [];
      const faces = mesh.geometry.index!.array;
      for (let j = 0; j < faces.length; j += 3)
        if (vertices.has(faces[j]) && vertices.has(faces[j + 1]) && vertices.has(faces[j + 2]))
          triangles.push(faces[j], faces[j + 1], faces[j + 2]);
      assert.ok(triangles.length);
      return { triangles, vertices };
    });
    const points: Vector3[] = [];
    const hit = new Vector3();
    const ray = new Ray(new Vector3(0, 0, -0.295), new Vector3(0, 0, 1));
    const phrase = new Throne(id);
    phrase.move = id === "warden" ? "quake" : "leap";
    for (let tick = 0; tick <= 60; tick++) {
      phrase.progress = tick / 60;
      pose(
        rig,
        {
          step: 0,
          run: 0,
          time: tick / 60,
          elapsed: 1 / 60,
          wind: Math.sin(Math.PI * phrase.progress),
          leap: id === "moth" ? phrase.progress : 0,
        },
        phrase,
      );
      rig.root.updateMatrixWorld(true);
      const solved = rig.arms.map(({ hand, elbow }, i) => {
        assert.ok(Math.abs(elbow.position.length() - 0.419) < 0.03);
        const { triangles, vertices } = sleeves[i];
        const toHand = hand.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
        for (const vertex of vertices)
          mesh.getVertexPosition(vertex, (points[vertex] ??= new Vector3())).applyMatrix4(toHand);
        for (let j = 0; j < triangles.length; j += 3) {
          if (
            ray.intersectTriangle(
              points[triangles[j]],
              points[triangles[j + 1]],
              points[triangles[j + 2]],
              false,
              hit,
            )
          )
            assert.ok(hit.z > -0.15, "haft pierced sleeve at " + tick);
        }
        return hand.matrixWorld.clone();
      });
      rig.boss!.release();
      rig.root.updateMatrixWorld(true);
      for (const [i, { hand }] of rig.arms.entries())
        assert.ok(
          hand.matrixWorld.elements.every((v, j) => Math.abs(v - solved[i].elements[j]) < 1e-9),
        );
    }
  });

  test(id + " keeps the brass ferrule clear at the extremes of reach and recoil", () => {
    const rig = model("duelist", 0, id);
    const mesh = rig.root.getObjectByName(id + "-sculpt");
    assert.ok(mesh instanceof SkinnedMesh);
    const { arm, elbow, hand } = rig.arms.find(({ s }) => s === (id === "moth" ? -1 : 1))!;
    assert.ok(arm instanceof Bone && elbow instanceof Bone && hand instanceof Bone);
    const solve = grip(arm, elbow, hand, id === "moth");
    const origin = arm.position.clone();
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const sleeve = mesh.skeleton.bones.indexOf(elbow);
    // Hinge (x, w) and wrist (x, y, z, w) rotations captured before
    // grip correction during the 60 Hz duels. Reset motion history to
    // exercise the same extremes when entering a held pose directly.
    const samples =
      id === "moth"
        ? [
            [-0.74786, 0.66385, 0.6887, -0.24242, 0.2184, 0.64748],
            [-0.79961, 0.60052, 0.61783, -0.24692, 0.29291, 0.68667],
          ]
        : [
            [-0.8231, 0.5679, 0.72949, 0.30789, -0.26179, 0.55183],
            [-0.51366, 0.85799, 0.74062, 0.26783, -0.22473, 0.5738],
          ];
    const point = new Vector3();
    for (const [x, w, ...wrist] of samples) {
      elbow.quaternion.set(x, 0, 0, w).normalize();
      hand.quaternion.fromArray(wrist).normalize();
      rig.root.updateMatrixWorld(true);
      const target = hand.matrixWorld.clone();
      solve.adjust(0, 0);
      rig.root.updateMatrixWorld(true);
      assert.ok(
        hand.matrixWorld.elements.every((v, j) => Math.abs(v - target.elements[j]) < 1e-9),
      );
      assert.ok(arm.position.distanceTo(origin) <= 0.090001);
      assert.ok(Math.abs(elbow.position.length() - 0.419) < 0.03);
      const local = target.invert().multiply(mesh.matrixWorld);
      let nearest = Infinity;
      for (let i = 0; i < skinIndex.count; i++) {
        if (skinIndex.getX(i) !== sleeve || skinWeight.getX(i) <= 0.9) continue;
        mesh.getVertexPosition(i, point).applyMatrix4(local);
        if (point.z < -0.295 || point.z > -0.15) continue;
        const radius = point.z < -0.229 ? 0.058 : 0.046;
        nearest = Math.min(nearest, Math.hypot(point.x, point.y) - radius);
      }
      assert.ok(nearest > 0 && nearest < Infinity, "cuff clearance " + nearest);
      solve.release();
      assert.ok(arm.position.equals(origin));
    }
  });

  test(id + " keeps both wrist sections round through guard, windup and release", () => {
    const rig = model("duelist", 0, id);
    const mesh = rig.root.getObjectByName(id + "-sculpt");
    assert.ok(mesh instanceof SkinnedMesh);
    const { skinIndex } = mesh.geometry.attributes;
    const rings = mesh.skeleton.bones.flatMap((joint, index) => {
      if (!joint.name.startsWith("carpus-")) return [];
      const indices = [];
      for (let i = 0; i < skinIndex.count; i++) if (skinIndex.getX(i) === index) indices.push(i);
      assert.equal(indices.length, 16);
      return [indices];
    });
    assert.equal(rings.length, 4);
    const point = new Vector3(),
      center = new Vector3();
    for (let j = 0; j < 40; j++) {
      pose(rig, {
        step: 0,
        run: 0,
        wind: Math.min(1, j / 20),
        attack: Math.max(0, (j - 20) / 20),
        time: j / 60,
        elapsed: 1 / 60,
      });
      rig.root.updateMatrixWorld(true);
      for (const ring of rings) {
        center.set(0, 0, 0);
        for (const i of ring) center.add(mesh.getVertexPosition(i, point));
        center.multiplyScalar(1 / ring.length);
        for (const i of ring) {
          const radius = mesh.getVertexPosition(i, point).distanceTo(center);
          assert.ok(
            radius > (id === "moth" ? 0.04 : 0.055) && radius < 0.103,
            "collapsed or overstretched wrist section",
          );
        }
      }
    }
  });
}
