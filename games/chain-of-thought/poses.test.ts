import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, Quaternion, Ray, Vector3 } from "three";
import type { Model } from "./models.ts";
import { motionFlow, type Motion } from "./flow.ts";
import { pose } from "./poses.ts";

// The same joint pivots and lengths as the production humanoids, without
// canvas textures. This exercises the WebAssembly IK solve in Node.
function actor(kind: "hero" | "duelist") {
  function joint(parent: Group, x = 0, y = 0, z = 0) {
    const bone = new Group();
    bone.position.set(x, y, z);
    parent.add(bone);
    return bone;
  }
  const root = joint(new Group());
  const hips = joint(root),
    body = joint(hips, 0, 0.07);
  const arms = [-1, 1].map((s) => {
    const arm = joint(body, s * 0.341, 0.539);
    const elbow = joint(arm, 0, -0.419);
    const hand = joint(elbow, 0, -0.391);
    return { arm, elbow, hand, s, k: 0 };
  });
  const legs = [-1, 1].map((s) => {
    const thigh = joint(hips, s * 0.144);
    const knee = joint(thigh, 0, -0.585);
    return { thigh, knee, foot: joint(knee, 0, -0.555), s };
  });
  return {
    kind,
    root,
    hips,
    body,
    head: joint(body, 0, 0.92),
    arms,
    legs,
    tails: [],
    tip: joint(arms[0].hand, 0, 0.12, kind === "hero" ? 2.32 : 2.09),
    hilt: joint(arms[0].hand, 0, 0, 0.35),
  } as unknown as Model;
}
const idle: Motion = { step: 0, time: 0, run: 0, wind: 0 };
const point = (joint: Group) => joint.getWorldPosition(new Vector3());
// Support envelope used by the IK targets. A pitched foot contacts the
// ground at its toe or heel, not directly below the ankle.
const sole = (foot: Group) =>
  Math.min(
    foot.localToWorld(new Vector3(0, -0.118, 0.25)).y,
    foot.localToWorld(new Vector3(0, -0.118, -0.122)).y,
  );

test("a buffered chain at hitstop does not insert a dodge landing", () => {
  const rig = actor("hero");
  motionFlow(rig, idle);
  const parked = { ...idle, time: 0.1, recovery: 1, dodge: 0.001 };
  motionFlow(rig, parked);
  const slash = motionFlow(rig, { ...idle, time: 0.12, attack: 0.2, direction: -1 });
  assert.equal(slash.landing, 0);
  motionFlow(rig, { ...idle, time: 0.14, dodge: 0.92 });
  assert.ok(motionFlow(rig, { ...idle, time: 0.16 }).landing > 0);
});

for (const fps of [30, 60, 120]) {
  test(`the Fox starts running on the forward boot at ${fps} Hz`, () => {
    const fox = actor("duelist");
    const group = fox.root.parent!;
    group.scale.setScalar(1.17);
    pose(fox, idle);
    const front = fox.legs[1].foot,
      rear = fox.legs[0].foot;
    const plant = point(front);
    for (let i = 1; i <= fps * 0.1; i++) {
      const time = i / fps;
      group.position.z = time * 6.4;
      pose(fox, { ...idle, time, step: group.position.z * 3.4, run: 1 - Math.exp(-time * 24) });
      assert.ok(point(front).distanceTo(plant) < 0.015, "the leading sole skated");
    }
    assert.ok(sole(rear) > 0.06, "the trailing knee should be swinging through");
  });

  test(`only the travelling slash leaves the floor at ${fps} Hz`, () => {
    for (const distance of [0, 3.6]) {
      const hero = actor("hero");
      pose(hero, idle);
      const steps = Math.round(fps * 0.12);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        hero.root.parent!.position.z = distance * t * t * (3 - 2 * t);
        pose(hero, { ...idle, attack: t, time: i / fps });
        const heel = sole(hero.legs[1].foot);
        if (t >= 0.4 && t <= 0.6)
          assert.ok(distance ? heel > 0.125 : Math.abs(heel) < 0.001, "lost rear toe support");
      }
      assert.ok(sole(hero.legs[0].foot) < 0.04, "lead heel must land by contact");
    }
  });

  test(`the support arm gathers into the overhead strike at ${fps} Hz`, () => {
    const rig = actor("hero");
    const { arm, elbow } = rig.arms[1];
    const previous = new Quaternion(),
      hinge = new Quaternion();
    let time = 0;
    const sample = (frame: Partial<Motion>) => {
      previous.copy(arm.quaternion);
      hinge.copy(elbow.quaternion);
      pose(rig, { ...idle, time, combo: 2, ...frame });
      if (time) {
        assert.ok(arm.quaternion.angleTo(previous) <= 37.01 / fps);
        assert.ok(elbow.quaternion.angleTo(hinge) <= 35.01 / fps);
      }
      time += 1 / fps;
    };
    for (let i = 0; i < 0.15 * fps; i++) sample({ recovery: 1 - i / (0.24 * fps), direction: -1 });
    const steps = Math.round(0.15 * fps);
    for (let i = 1; i <= steps; i++) sample({ attack: i / steps, finisher: true });
    assert.ok(point(rig.tip).z > 2.75);
    const pommel = rig.arms[0].hand.localToWorld(new Vector3(0, 0, -0.205));
    assert.ok(pommel.distanceTo(point(rig.arms[1].hand)) < 0.03, "loose two-hand grip at impact");
    for (let i = 0; i < 0.24 * fps; i++) {
      sample({ recovery: 1 - i / (0.24 * fps), finisher: true, combo: 3 });
      assert.ok(point(rig.tip).y > 0, "the follow-through should clear the roof");
    }
  });
  test(`the Fox and Ronin meet at the bind at ${fps} Hz`, () => {
    const hero = actor("hero"),
      fox = actor("duelist");
    fox.root.parent!.position.z = 3.43;
    fox.root.parent!.rotation.y = Math.PI;
    fox.root.parent!.scale.setScalar(1.17);
    for (let i = 0; i <= Math.ceil(0.073 * fps); i++) {
      const frame = { ...idle, time: i / fps, clash: Math.min(1, i / fps / 0.052) };
      fox.root.parent!.position.z = 2.05 + 1.38 * (1 - frame.clash) ** 2;
      pose(hero, frame);
      pose(fox, { ...frame, wind: 1 - frame.clash });
      if (frame.clash > 0.3 && frame.clash < 0.7)
        assert.ok(
          fox.legs.every(({ foot }) => sole(foot) > 0.075),
          "sliding into the bind",
        );
    }
    assert.ok(
      fox.legs.every(({ foot }) => Math.abs(sole(foot)) < 0.015),
      "unplanted bind",
    );
    const hilt = point(hero.hilt),
      tip = point(hero.tip);
    const ray = new Ray(hilt, tip.clone().sub(hilt).normalize());
    const closest = new Vector3();
    const gap = ray.distanceSqToSegment(point(fox.hilt), point(fox.tip), closest);
    assert.ok(closest.distanceTo(hilt) <= hilt.distanceTo(tip));
    assert.ok(gap < 0.03 ** 2, `missed bind by ${Math.sqrt(gap)}`);
  });
}
