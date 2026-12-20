import { test } from "node:test";
import assert from "node:assert/strict";
import { SkinnedMesh, Vector3 } from "three";
import { model } from "./models.ts";
import { pose } from "./poses.ts";
import { Throne } from "./throne.ts";
import { Fight, start } from "./combat.ts";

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
