import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, Line3, type Mesh, Quaternion, Ray, Raycaster, type ShaderMaterial, Vector3 } from "three";
import { Fight, start } from "./combat.ts";
import { SpiritFan } from "./foxfire.ts";
import { model, type Model } from "./models.ts";
import { motionFlow, type Motion } from "./flow.ts";
import { pose } from "./poses.ts";
import { cutPoint } from "./swordplay.ts";
import { Throne } from "./throne.ts";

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

test("a cut through the hovering waist flashes on the finite blade", () => {
  const a = new Vector3(0, 1.76, 0.35);
  const b = new Vector3(0, 2.47, 2.32);
  const point = cutPoint({ a, b }, { x: 0.3, z: 0.55 });
  assert.ok(point && Math.abs(point.y - 1.91) < 0.05);
  assert.ok(Math.abs(point.distanceTo(a) + point.distanceTo(b) - a.distanceTo(b)) < 1e-6);
  assert.equal(cutPoint({ a, b }, { x: 0.3, z: 4 }), undefined);
  assert.equal(cutPoint({ a, b }, { x: 2, z: 1 }), undefined);
});

for (const id of ["moth", "warden"] as const) {
  test(id + " binds on the forged edge beyond the guard", () => {
    const hero = actor("hero"),
      enemy = model("duelist", 0, id);
    const stance = new Group();
    stance.add(enemy.root);
    stance.position.z = id === "warden" ? 2.45 : 2.05;
    stance.rotation.y = Math.PI;
    stance.scale.setScalar(1.17);
    for (let i = 0; i <= 6; i++) {
      const frame = { ...idle, time: i / 60, clash: Math.min(1, i / 3.12) };
      pose(hero, frame);
      pose(enemy, { ...frame, wind: 1 - frame.clash });
    }
    stance.updateMatrixWorld(true);
    const start = point(hero.hilt);
    const blade = point(hero.tip).sub(start);
    const ray = new Raycaster(start, blade.clone().normalize(), 0, blade.length());
    const sculpt = enemy.root.getObjectByName(id + "-sculpt")!;
    const palm = enemy.arms[0].hand;
    const intersections = ray.intersectObject(sculpt);
    assert.ok(
      intersections.some(({ point }) => {
        const local = palm.worldToLocal(point.clone());
        return (
          local.z > 0.5 && local.z < 1.7 && Math.abs(local.x) < 0.09 && Math.abs(local.y) < 0.16
        );
      }),
      "the parrying edge missed the sculpted blade",
    );
  });
}

test("starting focus after the return keeps the two-handed guard on the same side", () => {
  const rig = actor("hero");
  for (let tick = 0; tick <= 20; tick++) {
    const winding = tick > 15;
    pose(rig, {
      ...idle,
      combo: 2,
      time: tick / 60,
      recovery: Math.max(0, 1 - tick / 15),
      direction: winding ? 1 : -1,
      wind: winding ? 0.8 : 0,
    });
    if (winding) assert.ok(point(rig.tip).x < -0.5, "swapped guard before the cut");
  }
});

test("the Fox keeps her swords crossed while absorbing the bait", () => {
  const fox = actor("duelist");
  for (let i = 0; i <= 24; i++) {
    pose(fox, {
      ...idle,
      time: i / 60,
      blocking: 1,
      hit: i < 7 ? 0 : 1 - (i - 7) / 19,
    });
    for (const { s, hand } of fox.arms) {
      const base = hand.localToWorld(fox.hilt.position.clone());
      const end = hand.localToWorld(fox.tip.position.clone());
      assert.ok(s * base.x > 0 && s * end.x < -0.35 && end.y > base.y + 1);
    }
  }
});

test("the Fox's plumes lag the vault, lift at landing and reset on reduced motion", () => {
  const fight = new Fight({ ...start(), duel: true }, { x: 9, z: 5.48 });
  fight.secondPhase = true;
  const rival = fight.rival!;
  const fan = new SpiritFan();
  const motion = (progress: number, reduce = false) => {
    fight.fox!.leap = { from: rival, to: fight.hero, progress };
    fan.update(fight, rival, 1 / 60, reduce);
  };
  motion(0);
  const mesh = fan.root.children[0] as Mesh;
  const sweep = (mesh.material as ShaderMaterial).uniforms.sweep.value as Vector3[];
  for (let i = 1; i <= 9; i++) motion(0.89 * i / 36);
  assert.ok(sweep[4].y < sweep[0].y - 0.08 && sweep[0].y < 0);
  for (let i = 10; i <= 36; i++) motion(0.89 * i / 36);
  assert.ok(sweep[4].y > sweep[8].y + 0.08 && sweep[8].y > 0);
  motion(0.95, true);
  assert.ok(sweep.every((tail) => tail.x === 0 && tail.y === 0 && tail.z === 1));
});

for (const fps of [30, 60, 120]) {
  test(`the Ronin receives the edge from a grounded rear hip at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    const toe = (leg: Model["legs"][number]) =>
      leg.foot.localToWorld(new Vector3(0, -0.118, 0.25));
    const planted = rig.legs.map(toe);
    const steps = Math.round(0.4 * fps);
    for (let i = 1; i <= steps; i++)
      pose(rig, { ...idle, time: i / fps, threat: i / steps });
    assert.ok(rig.hips.position.z < -0.14 && rig.hips.position.y < 0.99);
    assert.ok(rig.legs[1].knee.rotation.x > rig.legs[0].knee.rotation.x + 0.3);
    assert.ok(point(rig.tip).y > 2.4, "guard crossed the rival's waist");
    for (const [i, leg] of rig.legs.entries())
      assert.ok(toe(leg).distanceTo(planted[i]) < 0.001, "slid into guard");
  });

  test(`the Ronin steps in, draws back, then stamps into the cleave at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    const [lead, rear] = rig.legs;
    const toe = () => rear.foot.localToWorld(new Vector3(0, -0.118, 0.25));
    const support = toe();
    let clock = 0;
    const stroke = (combo: number) => {
      const finisher = combo === 2;
      const direction = combo === 1 ? -1 : 1;
      const swing = Math.round((finisher ? 0.152 : 0.115) * fps);
      const settle = Math.round(0.15 * fps);
      let plant = 0;
      for (let i = 1; i <= swing + settle; i++) {
        const attack = i <= swing ? i / swing : 0;
        pose(rig, {
          ...idle,
          time: ++clock / fps,
          combo: attack ? combo : combo + 1,
          attack,
          recovery: attack ? 0 : 1 - (i - swing) / (0.24 * fps),
          direction,
          finisher,
          queued: !finisher && !attack,
        });
        assert.ok(toe().distanceTo(support) < 0.001, "rear toe skated");
        assert.ok(lead.knee.rotation.x > 0.19, "front knee locked out");
        if (finisher && attack >= 0.79)
          assert.ok(sole(lead.foot) < 0.012, "the lead boot must brace before impact");
        if (i === swing) plant = point(lead.foot).z;
      }
      return { plant, center: rig.hips.position.z, height: rig.hips.position.y };
    };
    const low = stroke(0);
    const rising = stroke(1);
    const heavy = stroke(2);
    assert.ok(low.plant > rising.plant + 0.16 && heavy.plant > rising.plant + 0.24);
    assert.ok(rising.center < -0.045 && heavy.center > rising.center + 0.31);
    assert.ok(heavy.height < 0.87, "missed the loaded landing");
  });

  test(`the cleave descends into the hold and turns on the lead toe at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    const attackSteps = Math.round(0.152 * fps);
    const settleSteps = Math.round(0.24 * fps);
    let tick = 0;
    let lastPitch = Math.PI / 2;
    for (let i = 1; i <= attackSteps; i++) {
      const attack = i / attackSteps;
      pose(rig, { ...idle, time: ++tick / fps, combo: 2, attack, finisher: true });
      const blade = point(rig.tip).sub(point(rig.hilt));
      const pitch = Math.atan2(blade.y, Math.hypot(blade.x, blade.z));
      if (attack > 0.6) {
        assert.ok(pitch <= lastPitch + 0.003, "edge rebounded before contact");
        assert.ok((lastPitch - pitch) * fps < 27, "edge snapped through the shoulder");
      }
      lastPitch = pitch;
    }
    for (let i = 0; i < settleSteps; i++)
      pose(rig, {
        ...idle, time: ++tick / fps, combo: 3,
        recovery: 1 - i / settleSteps, finisher: true,
      });
    const [lead, rear] = rig.legs;
    const toe = () => lead.foot.localToWorld(new Vector3(0, -0.118, 0.25));
    const anchor = toe();
    let last = 0;
    let lifted = false;
    for (let i = 1; i <= fps * 0.22; i++) {
      const turn = Math.min(1.35, 25 * i / fps);
      rig.root.parent!.rotation.y = turn;
      pose(rig, { ...idle, time: ++tick / fps });
      const facing = turn + rig.root.rotation.y;
      assert.ok((facing - last) * fps < 11, "the whole skeleton pivoted in one beat");
      last = facing;
      if (i / fps < 0.15)
        assert.ok(toe().distanceTo(anchor) < 0.005, "lost the loaded toe");
      if (sole(rear.foot) > 0.09) lifted = true;
    }
    assert.ok(lifted && sole(rear.foot) < 0.023 && last > 1.3, "missed the pivot step");
  });

  test(`the Fox rolls the rear heel and buckles into a cleave at ${fps} Hz`, () => {
    const fox = actor("duelist");
    pose(fox, idle);
    for (let i = 1; i <= fps * 0.4; i++)
      pose(fox, { ...idle, time: i / fps, stunned: 1 });
    const [rear] = fox.legs;
    const shin = point(rear.knee).sub(point(rear.foot));
    const toe = new Vector3(0, 0, 1).applyQuaternion(rear.foot.getWorldQuaternion(new Quaternion()));
    assert.ok(shin.angleTo(toe) > 0.95, "shin folded into boot");
    const height = point(fox.head).y;
    for (let i = 1; i <= fps * 0.18; i++) {
      const t = i / fps;
      pose(fox, {
        ...idle,
        time: 0.4 + t,
        retreat: t / 0.365,
        hit: 1 - t / 0.32,
        powerful: true,
        incoming: 1,
        blocking: 0.67,
      });
    }
    assert.ok(point(fox.head).y < height - 0.12, "lifted into the strike");
    assert.ok(fox.hips.position.y < 0.88, "lost the knee bend");
    const [weapon, free] = fox.arms;
    assert.ok(point(weapon.hand).distanceTo(point(free.hand)) < 1.35, "arms splayed");
  });

  test(`the last live dash sample leaves clearance for a confirmed cleave at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    const duration = 0.152;
    const strike = Math.ceil(duration * fps);
    let previous = Math.PI / 2;
    for (let tick = 1; tick <= strike + Math.ceil(fps * 0.052); tick++) {
      const time = tick / fps;
      const live = tick < strike;
      pose(rig, {
        ...idle, time, elapsed: 1 / fps,
        attack: live ? time / duration : 0, swingDuration: live ? duration : undefined,
        recovery: live ? 0 : 1, combo: live ? 2 : 3, finisher: true,
      });
      const edge = point(rig.tip).sub(point(rig.hilt));
      const pitch = Math.atan2(edge.y, Math.hypot(edge.z, edge.x));
      if (time > 0.097) {
        assert.ok(pitch <= previous + 0.01, "tip rebounded into the mask");
        assert.ok((previous - pitch) * fps < 34, "uncontrolled wrist speed");
      }
      if (tick === strike - 1) assert.ok(pitch > 0.15, "edge arrived before the hit");
      if (tick === strike) {
        assert.ok(Math.abs(pitch) < 0.1 && point(rig.tip).z > 2.8, "contact missed");
        assert.ok(Math.abs(sole(rig.legs[0].foot)) < 0.01, "unbraced strike");
      }
      previous = pitch;
    }
  });

  test(`a Feint yields from the planted front toe and recovers under guard at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    const toe = () => rig.legs[0].foot.localToWorld(new Vector3(0, -0.118, 0.25));
    const from = toe();
    const steps = Math.round(fps * 0.175);
    for (let tick = 1; tick < fps * 0.46; tick++) {
      const t = Math.min(1, tick / steps);
      rig.root.parent!.position.z = -0.9 * t * t * (3 - 2 * t);
      pose(rig, {
        ...idle, time: tick / fps, dodge: t < 1 ? t : 0,
        threat: Math.min(1, t * t * 0.6), feint: true,
      });
      if (t < 0.29) assert.ok(toe().distanceTo(from) < 0.002, "lead toe slid at push-off");
      if (tick > steps + fps * 0.055)
        assert.ok(point(rig.tip).y > 1.75, "point fell out of guard");
    }
    assert.ok(rig.legs.every(({ foot }) => Math.abs(sole(foot)) < 0.01));
  });

  test(`only an accepted parry closes the Feint opening at ${fps} Hz`, () => {
    for (const guard of [false, true]) {
      const rig = actor("hero");
      pose(rig, idle);
      const steps = Math.round(fps * 0.29);
      for (let i = 1; i <= steps; i++) {
        pose(rig, { ...idle, time: i / fps, feint: true, threat: Math.min(1, 1.7 * i / steps) });
      }
      assert.ok(point(rig.tip).y < point(rig.hilt).y, "point already crossed the attack line");
      for (let i = 1; i <= Math.ceil(fps * 0.05); i++) {
        pose(rig, {
          ...idle, time: (steps + i) / fps,
          clash: guard ? Math.min(1, i / (fps * 0.045)) : 0,
          hit: guard ? 0 : 1 - i / (fps * 0.36),
        });
        if (!guard) {
          const height = point(rig.tip).y;
          assert.ok(height > 0 && height < point(rig.hilt).y, "false block during recoil");
        }
      }
      if (guard) assert.ok(point(rig.tip).y > point(rig.hilt).y + 0.52, "late bind");
    }
  });

  test(`crossing cuts land on the trailing toe before the forward knee loads at ${fps} Hz`, () => {
    for (const arc of [1.18, 2.42, -2.42]) {
      const rig = actor("hero");
      const actorRoot = rig.root.parent!;
      const riposte = Math.abs(arc) > 2;
      const interval = riposte ? 0.22 : 0.215;
      const toe = (leg: number) => rig.legs[leg].foot.localToWorld(new Vector3(0, -0.118, 0.25));
      const mark = new Vector3(0.369 + 0.25 * Math.sin(0.42), 0, -0.529 + 0.25 * Math.cos(0.42));
      const radius = 2.05;
      let contact = -1;
      let front!: Vector3;
      let tip = 0;
      let load = 0;
      let flight = 0;
      for (let i = 0; i < (interval + 0.09) * fps; i++) {
        const time = i / fps;
        const t = Math.min(1, time / interval);
        const yaw = -arc * (1 - t * t * (3 - 2 * t));
        actorRoot.position.set(-radius * Math.sin(yaw), 0, radius * (1 - Math.cos(yaw)));
        actorRoot.rotation.y = yaw;
        pose(rig, {
          ...idle, time, direction: -1,
          attack: t < 1 ? t : 0, recovery: t === 1 ? 1 : 0,
          combo: t === 1 ? (riposte ? 3 : 1) : 0, finisher: riposte,
          traverse: riposte ? arc : 0, riposte, backcut: riposte ? 0 : arc,
          landingMark: t < 1 ? { x: 0, z: 0, yaw: 0 } : undefined,
        });
        const [lead, rear] = rig.legs.map((leg) => leg.knee.rotation.x);
        if (t > 0.35 && t < 0.68) flight = Math.max(flight, lead - rear);
        if (t > 0.90) assert.ok(toe(1).distanceTo(mark) < 0.003, "skating trailing toe");
        if (t === 1) {
          if (contact < 0) {
            contact = lead;
            front = toe(0);
            tip = point(rig.tip).y;
          }
          assert.ok(toe(0).distanceTo(front) < 0.003 && Math.abs(front.y) < 0.01, "slipped on impact");
          load = Math.max(load, lead - contact);
        }
      }
      assert.ok(flight > 0.45, "both knees tucked together");
      assert.ok(load > 0.24, "no landing compression");
      if (!riposte) assert.ok(point(rig.tip).y > tip + 0.28, "Backcut stalled at the ribs");
    }
  });

  test(`missed guards fold away from opposite impacts at ${fps} Hz`, () => {
    const struck = (side: number) => {
      const rig = actor("hero");
      pose(rig, idle);
      for (let tick = 1; tick <= fps * 0.145; tick++) {
        const time = tick / fps;
        pose(rig, { ...idle, time, incoming: side, hit: 1 - time / 0.36 });
      }
      assert.ok(rig.hips.position.y < 1.03, "straight legs under a body shot");
      assert.ok(Math.abs(sole(rig.legs[1].foot)) < 0.01, "lost the catch foot");
      assert.ok(point(rig.tip).y > 0, "drove the sword through the floor");
      return rig.body.rotation.y;
    };
    assert.ok(struck(-1) - struck(1) > 0.9, "no directional response");
  });

  test(`lateral entry loads a stationary toe on either flank at ${fps} Hz`, () => {
    for (const side of [-1, 1]) {
      const rig = actor("hero");
      const root = rig.root.parent!;
      root.position.z = 1.8;
      root.rotation.y = Math.PI;
      pose(rig, idle);
      const support = rig.legs[side > 0 ? 1 : 0];
      let patch: Vector3 | undefined;
      let flex = 0;
      let duration = 0;
      for (let i = 1; i <= fps * 0.26; i++) {
        const time = i / fps;
        root.position.x = side * time * 7;
        root.rotation.y = Math.atan2(-root.position.x, -root.position.z);
        pose(rig, {
          ...idle, time, run: 1 - Math.exp(-time * 20), step: time * 18,
          sidestep: true, flank: time > 0.17 ? side : 0,
        });
        const toe = support.foot.localToWorld(new Vector3(0, -0.118, 0.25));
        if (time < 0.124 || toe.y > 0.01) continue;
        patch ??= toe;
        assert.ok(Math.hypot(patch.x - toe.x, patch.z - toe.z) < 0.005, "skated through the catch");
        flex = Math.max(flex, support.knee.rotation.x);
        duration += 1 / fps;
      }
      assert.ok(flex > 1.5 && duration > 0.09, "stiff supporting knee");
    }
  });

  test(`the Backcut chamber can be cancelled or carried into a strike at ${fps} Hz`, () => {
    for (const flank of [-1, 1]) {
      for (const strike of [false, true]) {
        const rig = actor("hero");
        pose(rig, idle);
        const ready = Math.ceil(0.29 * fps);
        for (let i = 1; i <= ready; i++)
          pose(rig, { ...idle, time: i / fps, threat: i / ready, flank });
        let tip = point(rig.tip);
        assert.ok(tip.x * flank > 1.3 && tip.y < 1.4, "point never reached the outside hip");
        const heel = () => rig.legs[1].foot.localToWorld(new Vector3(0, -0.118, -0.122)).y;

        for (let i = 1; i <= (strike ? 0.07 : 0.23) * fps; i++) {
          pose(rig, {
            ...idle, time: (i + ready) / fps,
            backcut: strike ? flank * 1.18 : 0,
            attack: strike ? i / (fps * 0.215) : 0,
          });
          if (strike && i / fps >= 0.03 && i / fps <= 0.04)
            assert.ok(heel() > 0.12, "tucked before rolling the rear heel");
          const next = point(rig.tip);
          assert.ok(tip.distanceTo(next) * fps < 71, "blade reversed through the guard");
          tip = next;
        }
        if (strike) assert.ok(tip.x * flank > 1.7);
        else assert.ok(tip.x < -1, "held the chamber after returning to neutral");
      }
    }
  });

  test(`Backcut reaches the exposed shoulder before it lifts and rolls away at ${fps} Hz`, () => {
    for (const side of [-1, 1]) {
      for (const angle of [0.85, 1.21, 1.46, 1.82]) {
        const ronin = actor("hero");
        const fox = actor("duelist");
        const scene = new Group();
        scene.add(ronin.root.parent!, fox.root.parent!);
        fox.root.parent!.position.z = 2.07;
        fox.root.parent!.scale.setScalar(1.17);
        fox.root.parent!.rotation.y = side * angle;
        const shoulder = fox.arms[side > 0 ? 1 : 0].arm;
        const hit = Math.round(0.215 * fps);
        const distance = () => {
          const blade = new Line3(point(ronin.hilt), point(ronin.tip));
          const at = point(shoulder);
          return blade.closestPointToPoint(at, true, new Vector3()).distanceTo(at);
        };
        let before = 0, height = 0, tip = 0, on = 0, raised = 0;
        for (let i = -hit; i <= hit + Math.ceil(0.13 * fps); i++) {
          const time = 1 + i / fps;
          const attack = i < hit ? Math.max(0, i / hit) : 0;
          pose(ronin, {
            ...idle, time, attack, flank: i <= 0 ? side : 0, direction: -1,
            backcut: side * 1.18, recovery: i >= hit ? 1 : 0,
          });
          pose(fox, {
            ...idle, time, direction: -1, wind: i < hit ? 0.96 : 0,
            hit: i >= hit ? 1 : 0, stunned: i >= hit ? 1 : 0,
          });
          if (i === hit - 1) before = distance();
          if (i === hit) {
            on = distance();
            height = point(shoulder).y;
            tip = point(ronin.tip).y;
          }
          if (i > hit) raised = Math.max(raised, point(shoulder).y - height);
        }
        assert.ok(before > 0.23, "hit the shoulder before the impact tick");
        assert.ok(on < 0.14, "missed the exposed shoulder");
        assert.ok(raised > 0.08, "struck shoulder never lifted");
        assert.ok(distance() > 0.75 && point(ronin.tip).y > tip + 0.9, "blade stuck after contact");
      }
    }
  });

  test(`the Backcut lifts from the outside hip on either flank at ${fps} Hz`, () => {
    for (const side of [-1, 1]) {
      const rig = actor("hero");
      pose(rig, idle);
      const steps = Math.round(0.215 * fps);
      let low = Infinity;
      for (let i = 1; i <= steps; i++) {
        const attack = i / steps;
        pose(rig, { ...idle, time: i / fps, attack, backcut: side * 1.18 });
        if (attack > 0.27 && attack < 0.49) {
          low = Math.min(low, point(rig.tip).y);
          assert.ok(point(rig.tip).x * side > 1.2, "loaded on the wrong flank");
        }
      }
      const tip = point(rig.tip);
      assert.ok(tip.y > low + 0.7 && tip.z > 2.8 && Math.abs(tip.x) < 0.5);
    }
  });

  test(`the Fox withdraws its point before opening guard on retreat at ${fps} Hz`, () => {
    const fox = actor("duelist");
    pose(fox, idle);
    const root = fox.root.parent!;
    root.scale.setScalar(1.17);
    const swing = Math.round(0.163 * fps);
    for (let i = 1; i <= swing; i++) {
      const attack = i / swing;
      pose(fox, { ...idle, time: i / fps, attack, direction: 1, pushOff: attack > 0.5 });
    }
    const [rear, front] = fox.legs;
    const toe = () => rear.foot.localToWorld(new Vector3(0, -0.118, 0.25));
    let patch: Vector3 | undefined;
    let raised = false;
    for (let i = 0; i < fps * 0.365; i++) {
      const retreat = i / (fps * 0.365);
      root.position.set(0, 0.51 * Math.sin(Math.PI * retreat), -2.3 * retreat * (2 - retreat));
      pose(fox, { ...idle, time: (i + swing + 1) / fps, retreat, blocking: 0.67 });
      const tip = point(fox.tip);
      // A return through the chest reads as another attack. Keep the
      // blade oblique until its point has cleared the shoulder.
      if (retreat < 0.18 && tip.y > 1.42) {
        assert.ok(tip.x > 0.52, "swept the centreline before clearing the guard");
        raised = true;
      }
      if (retreat < 0.83) continue;
      patch ??= toe();
      assert.ok(toe().distanceTo(patch) < 0.006 && Math.abs(patch.y) < 0.01, "lost the rear toe");
      if (retreat < 0.92) assert.ok(sole(front.foot) > 0.1, "the leading boot fell too early");
    }
    assert.ok(raised && patch);
  });

  test(`the Fox keeps the lead toe under the blow during hitstop at ${fps} Hz`, () => {
    const fox = actor("duelist");
    const foot = fox.legs[1].foot;
    const toe = () => foot.localToWorld(new Vector3(0, -0.118, 0.25));
    pose(fox, idle);
    const from = toe();
    // The first sample advances the retreat at its pre-freeze velocity.
    fox.root.parent!.position.set(-6.42 / fps, 0.006, 3.12 / fps);
    for (let tick = 1; tick <= Math.ceil(0.102 * fps); tick++) {
      pose(fox, {
        ...idle, time: tick / fps, powerful: true,
        retreat: 0.02, hit: 0.97, incoming: -1,
      });
      const p = toe();
      assert.ok(Math.hypot(p.x - from.x, p.z - from.z) < 0.002, "pivoted before recoil");
      assert.ok(Math.abs(p.y) < 0.012);
    }
  });

  test(`the Fox loads the rear leg before lifting the leading foot at ${fps} Hz`, () => {
    const fox = actor("duelist");
    pose(fox, idle);
    const [rear, front] = fox.legs;
    const toe = () => rear.foot.localToWorld(new Vector3(0, -0.118, 0.25));
    const plant = toe();
    let loaded = false;
    let turning = false;
    let stepped = false;
    for (let tick = 1; tick <= fps * 0.71; tick++) {
      const time = tick / fps;
      pose(fox, { ...idle, time, wind: 1 - (0.74 - time) * 0.87 });
      assert.ok(toe().distanceTo(plant) < 0.002, "lost rear toe");
      const { x, y } = fox.hips.position;
      if (x < -0.06 && y < 0.91 && sole(front.foot) < 0.001) loaded = true;
      if (loaded && fox.hips.rotation.y > -0.34 && fox.body.rotation.y < -0.6) turning = true;
      if (sole(front.foot) > 0.05) {
        assert.ok(turning, "stepped before unwinding the hip");
        stepped = true;
      }
    }
    assert.ok(stepped && fox.hips.position.x > 0.06 && sole(front.foot) < 0.001);
  });

  test(`the Warden drives through planted boots before the cleavers bottom out at ${fps} Hz`, () => {
    const rig = model("duelist", 0, "warden");
    const phrase = new Throne("warden");
    phrase.move = "quake";
    const group = new Group();
    group.add(rig.root);
    let high = 0,
      back = 0,
      carried = false;
    const end = Math.round(fps * 1.1);
    for (let i = 0; i < end; i++) {
      const t = (phrase.progress = i / end);
      pose(
        rig,
        { ...idle, time: i / fps, wind: Math.sin(Math.PI * t), elapsed: 1 / fps },
        phrase,
      );
      const { y, z } = rig.hips.position;
      if (t > 0.53 && t < 0.7) {
        high = Math.max(high, y);
        back = Math.min(back, z);
      }
      if (t > 0.8 && high - y > 0.19 && point(rig.tip).y > 1.3) carried = true;
      if (t > 0.3) for (const { foot } of rig.legs) assert.ok(Math.abs(sole(foot)) < 0.001);
    }
    assert.ok(carried, "shoulders swung before the legs drove down");
    assert.ok(high - rig.hips.position.y > 0.28 && rig.hips.position.z - back > 0.24);
    assert.ok(rig.body.rotation.x > 0.52 && point(rig.tip).y > 0);
  });

  test(`Moth gathers at the apex and sweeps forward into the landing at ${fps} Hz`, () => {
    const rig = model("duelist", 0, "moth");
    const phrase = new Throne("moth");
    phrase.move = "leap";
    const end = Math.round(fps * 1.02);
    let behind = false;
    for (let i = 0; i <= Math.ceil(end * 0.862); i++) {
      const t = (phrase.progress = i / end);
      pose(
        rig,
        { ...idle, time: i / fps, elapsed: 1 / fps, leap: t, attack: t > 0.83 ? 0.08 : 0 },
        phrase,
      );
      if (t > 0.29 && t < 0.5 && point(rig.tip).z < -0.5) behind = true;
    }
    assert.ok(behind && point(rig.tip).z > 2.4, "sickle failed to travel through the dive");
    assert.ok(rig.body.rotation.x > 0.68, "torso stayed upright at impact");
    assert.ok(Math.abs(sole(rig.legs[1].foot)) < 0.012);
  });

  test(`a thrust loads back and steps beyond the front knee at ${fps} Hz`, () => {
    const rig = actor("hero");
    const frames = Math.round(0.162 * fps);
    pose(rig, idle);
    let back = 0;
    for (let i = 1; i <= frames; i++) {
      pose(rig, { ...idle, time: i / fps, thrust: true, attack: i / frames });
      back = Math.min(back, rig.hips.position.z);
      assert.ok(Math.abs(sole(rig.legs[1].foot)) < 0.001, "lost rear boot");
    }
    assert.ok(back < -0.025 && rig.hips.position.z - back > 0.27);
    assert.ok(point(rig.arms[0].hand).z > point(rig.legs[0].knee).z);
    assert.ok(Math.abs(point(rig.tip).x) < 0.1 && point(rig.tip).z > 3.2);
  });

  test(`turning toward a feint replants one foot at a time at ${fps} Hz`, () => {
    const rig = actor("hero");
    const toes = () =>
      rig.legs.map(({ foot }) => foot.localToWorld(new Vector3(0, -0.118, 0.25)));
    pose(rig, idle);
    let prev = toes(),
      steps = 0;
    for (let i = 1; i < fps * 0.48; i++) {
      rig.root.parent!.rotation.y = (4.6 * i) / fps;
      pose(rig, { ...idle, time: i / fps });
      const now = toes();
      if (now.some((foot) => foot.y > 0.045)) steps++;
      // The toe that is touching down may still be descending. Its patch
      // on the roof should stay fixed through the transfer.
      const slides = now.map((p, j) => Math.hypot(p.x - prev[j].x, p.z - prev[j].z));
      assert.ok(Math.min(...slides) < 0.008, "both toes slid");
      prev = now;
    }
    assert.ok(steps > 0.08 * fps);
  });

  test(`a light cut winds into the two-handed Crosscut by the chime at ${fps} Hz`, () => {
    for (const side of [-1, 1]) {
      const rig = actor("hero");
      let frame = 0;
      function play(motion: Partial<Motion>) {
        pose(rig, { ...idle, time: frame++ / fps, ...motion });
      }
      play({});
      const steps = Math.round(fps * 0.115);
      for (let i = 1; i <= steps; i++) play({ attack: i / steps, direction: side });
      // Focus slows the preceding recovery. The animation must collect
      // the pommel on the outgoing side before the input window opens.
      const charge = Math.ceil(0.32 * fps);
      for (let i = 0; i <= charge; i++) {
        const t = i / charge;
        const load = Math.max(0, (t - 0.28) / 0.72);
        play({
          combo: 1,
          recovery: 1 - t * 0.64,
          direction: side,
          wind: 0.93 * (1 - Math.exp(-8 * t)),
          drawLoad: load ** 2 * (3 - 2 * load),
        });
      }
      const grip = () => rig.arms[0].hand.localToWorld(new Vector3(0, 0, -0.205));
      const tip = point(rig.tip);
      assert.ok(tip.y > 3.55 && side * tip.x > 0.15, "wrong shoulder or low guard");
      assert.ok(grip().distanceTo(point(rig.arms[1].hand)) < 0.035, "missed pommel");
      assert.ok(rig.hips.position.z < -0.085, "failed to load back foot");
      const chest = rig.body.getWorldQuaternion(new Quaternion());
      play({
        combo: 1,
        attack: 1 / (fps * 0.246),
        direction: -side,
        finisher: true,
        traverse: 2.42,
      });
      assert.ok(chest.angleTo(rig.body.getWorldQuaternion(new Quaternion())) < 10 / fps);
      assert.ok(grip().distanceTo(point(rig.arms[1].hand)) < 0.04, "released during launch");
    }
  });

  test(`a pivot out of a dash catches the next cut on the rear foot at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    pose(rig, { ...idle, dodge: 0.94, time: 1 / fps });
    const pivot = Math.round(0.116 * fps);
    for (let i = 1; i <= pivot; i++) {
      rig.root.parent!.rotation.y = (i * 2.87) / pivot;
      pose(rig, { ...idle, time: (i + 1) / fps });
    }
    const steps = Math.round(fps * 0.115);
    for (let i = 1; i <= steps; i++) {
      pose(rig, { ...idle, time: (pivot + 1 + i) / fps, attack: i / steps });
      if (i / fps >= 0.016) assert.ok(sole(rig.legs[1].foot) < 0.02, "floating plant");
    }
  });

  test(`the reversed cleave stays in both hands at ${fps} Hz`, () => {
    const rig = actor("hero");
    let tick = 0;
    const step = (frame: Partial<Motion>) => pose(rig, { ...idle, time: tick++ / fps, ...frame });
    step({});
    const recovery = Math.round(0.16 * fps);
    for (let i = 0; i <= recovery; i++)
      step({ combo: 2, recovery: 1 - (2 * i) / (3 * recovery), direction: 1 });
    const steps = Math.round(0.152 * fps);
    for (let i = 1; i <= steps; i++) {
      step({ combo: 2, attack: i / steps, direction: -1, finisher: true });
      const pommel = rig.arms[0].hand.localToWorld(new Vector3(0, 0, -0.205));
      assert.ok(pommel.distanceTo(point(rig.arms[1].hand)) < 0.04, "released mid-swing");
    }
    for (let i = 0; i < 0.18 * fps; i++) {
      step({ combo: 3, recovery: 1 - i / (0.24 * fps), direction: -1, finisher: true });
      assert.ok(point(rig.tip).x < 0, "reversed through the legs");
    }
  });

  test(`a parry interrupting a forehand seats the rear palm at ${fps} Hz`, () => {
    const rig = actor("hero");
    let tick = 0;
    const step = (frame: Partial<Motion>) => pose(rig, { ...idle, time: tick++ / fps, ...frame });
    step({});
    const steps = Math.round(0.067 * fps);
    for (let i = 1; i <= steps; i++) step({ attack: (0.8 * i) / steps, direction: 1 });
    for (let i = 1; i <= Math.ceil(0.09 * fps); i++) {
      const clash = Math.min(1, i / (0.052 * fps));
      step({ clash, direction: -1, recovery: 0.13, blocking: Number(clash > 0.9) });
      if (clash > 0.95) {
        const pommel = rig.arms[0].hand.localToWorld(new Vector3(0, 0, -0.205));
        assert.ok(pommel.distanceTo(point(rig.arms[1].hand)) < 0.06, "loose parry grip");
      }
    }
  });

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

  test(`the forehand elbow clears the mask through impact at ${fps} Hz`, () => {
    const rig = actor("hero");
    const lead = rig.arms[0];
    let frame = 0;
    function sample(input: Partial<Motion>) {
      pose(rig, { ...idle, time: frame++ / fps, ...input });
    }
    for (let i = 0; i < 0.15 * fps; i++)
      sample({ combo: 2, recovery: 1 - i / (0.24 * fps), direction: -1 });
    const swingDuration = 0.152;
    for (let i = 1; i < swingDuration * fps; i++)
      sample({ combo: 2, finisher: true, swingDuration, attack: i / (swingDuration * fps) });
    let previous = point(lead.elbow);
    for (let i = 0; i < 0.055 * fps; i++) {
      sample({ combo: 3, recovery: 1, finisher: true });
      const elbow = point(lead.elbow);
      assert.ok(elbow.y < point(rig.head).y - 0.18 && elbow.y < point(lead.hand).y);
      assert.ok(previous.distanceTo(elbow) * fps < 20, "elbow snapped over the guard");
      previous = elbow;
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
    for (let i = 0; i < 0.15 * fps; i++)
      sample({ recovery: 1 - i / (0.24 * fps), direction: -1 });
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

for (const fps of [30, 60, 120]) {
  test(`the return links low to high and the heavy exits underneath at ${fps} Hz`, () => {
    const rig = actor("hero");
    const dt = 1 / fps;
    let time = 0;
    function play(seconds: number, frame: (t: number) => Partial<Motion>) {
      const steps = Math.round(seconds * fps);
      for (let i = 1; i <= steps; i++) {
        pose(rig, { ...idle, time, ...frame(i / steps) });
        time += dt;
      }
    }
    play(0.15, (t) => ({ wind: t, direction: 1 }));
    play(0.115, (attack) => ({ attack }));
    play(0.165, (t) => ({ recovery: 1 - 0.67 * t, combo: 1 }));
    const low = point(rig.tip);
    assert.ok(low.x > 2 && low.y < 0.8 && low.z < 1.5, "reversed before the rising attack");
    play(0.115, (attack) => ({ attack, direction: -1, combo: 1 }));
    play(0.165, (t) => ({ recovery: 1 - 0.67 * t, combo: 2, direction: -1 }));
    assert.ok(point(rig.tip).y > 3.45, "lost the lift as the second hand came in");
    play(0.152, (attack) => ({ attack, combo: 2, finisher: true, targetHeight: 2.3 }));
    const hit = point(rig.arms[0].hand);
    const edge = point(rig.tip).sub(hit);
    const height = hit.y + (edge.y * (2.62 - hit.z)) / edge.z;
    assert.ok(Math.abs(height - 2.3) < 0.09, "missed floating target");
    const pommel = rig.arms[0].hand.localToWorld(new Vector3(0, 0, -0.205));
    assert.ok(pommel.distanceTo(point(rig.arms[1].hand)) < 0.03);
    play(0.24, (t) => ({ finisher: true, recovery: Math.max(0.001, 1 - t), combo: 3 }));
    assert.ok(point(rig.tip).x > 0 && point(rig.tip).y < 0.72, "uncommanded second cut");
    play(0.24, () => ({}));
    assert.ok(point(rig.tip).x < -2, "did not return to guard");
  });

  test(`a late interception uses the full window at ${fps} Hz`, () => {
    const rig = actor("hero");
    const dt = 1 / fps;
    pose(rig, idle);
    const steps = Math.floor(0.07 * fps);
    for (let i = 1; i <= steps; i++)
      pose(rig, { ...idle, time: i * dt, direction: -1, recovery: 1 - (0.3 * i) / steps });
    const wrist = rig.arms[0].hand;
    for (let i = 1; i <= Math.ceil(0.052 * fps); i++) {
      const before = point(wrist);
      pose(rig, {
        ...idle,
        time: (steps + i) * dt,
        direction: -1,
        recovery: 0.7,
        clash: Math.min(1, (i * dt) / 0.052),
      });
      assert.ok(
        before.distanceTo(point(wrist)) < dt * 24,
        "compressed parry into a single frame",
      );
    }
    assert.ok(point(wrist).distanceTo(new Vector3(0.337, 1.271, 0.625)) < 0.02);
  });

  test(`interception overrides the floating target in hitstop at ${fps} Hz`, () => {
    const rig = actor("hero");
    pose(rig, idle);
    pose(rig, { ...idle, time: 1 / fps, attack: 1, targetHeight: 2.72 });
    pose(rig, { ...idle, time: 2 / fps, recovery: 1 });
    const normal = actor("hero");
    for (let i = 1; i <= Math.ceil(0.052 * fps); i++) {
      const frame = {
        ...idle,
        time: (i + 2) / fps,
        recovery: 1,
        clash: Math.min(1, i / (0.052 * fps)),
      };
      pose(rig, frame);
      pose(normal, frame);
    }
    assert.ok(point(rig.tip).distanceTo(point(normal.tip)) < 0.025);
  });

  test(`sidesteps bank into lateral travel at ${fps} Hz`, () => {
    for (const direction of [-1, 1]) {
      const rig = actor("hero");
      pose(rig, idle);
      for (let i = 1; i <= 0.08 * fps; i++) {
        rig.root.parent!.position.x += (direction * 23) / fps;
        pose(rig, { ...idle, time: i / fps, dodge: i / (0.144 * fps) });
      }
      assert.ok(direction * rig.hips.position.x > 0.06);
      assert.ok(direction * rig.body.rotation.z < -0.05);
    }
  });
}
