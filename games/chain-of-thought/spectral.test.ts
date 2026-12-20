import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, SkinnedMesh } from "three";
import { Phantom } from "./spectral.ts";

test("a phantom primes all surfaces invisibly, then restores culling for the first echo", (t) => {
  // Only the armor atlas and glow sprites need a canvas to build the real rig.
  const context = {
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    arc() {},
    fill() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const prior = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "document", prior);
    else Reflect.deleteProperty(globalThis, "document");
  });

  const ghost = new Phantom();
  const meshes: Mesh[] = [];
  ghost.rig.root.traverse((o) => {
    if (o instanceof Mesh) meshes.push(o);
  });
  const culling = meshes.map((o) => o.frustumCulled);
  assert.ok(culling.includes(true) && culling.includes(false));
  const hide = ghost.prime();
  assert.ok(ghost.rig.root.visible);
  assert.ok(meshes.every((o) => !o.frustumCulled && o.material === ghost.material));
  assert.equal(ghost.material.uniforms.strength.value, 0);
  assert.ok(ghost.material.transparent && !ghost.material.depthWrite);
  hide();
  assert.equal(ghost.rig.root.visible, false);
  assert.deepEqual(
    meshes.map((o) => o.frustumCulled),
    culling,
  );

  const next = new Phantom();
  for (const g of [ghost, next]) {
    g.show({
      path: [
        { x: 1, z: 1 },
        { x: 2, z: 2 },
      ],
      delay: 1,
      time: 0.8,
      fired: false,
    });
    assert.ok(g.rig.root.visible && g.material.uniforms.strength.value > 0);
    let skins = 0;
    g.rig.root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      skins++;
      assert.ok(o.boundingSphere && o.boundingSphere.radius > 0);
    });
    assert.ok(skins > 0);
  }
});
