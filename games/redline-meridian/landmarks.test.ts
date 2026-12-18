import assert from "node:assert/strict";
import test from "node:test";
import { length } from "./desert.ts";
import { Forge } from "./forge.ts";
import { scenery } from "./landmarks.ts";
import { Route } from "./road.ts";
import { book } from "./story.ts";

test("roadside landmarks clear the driving lanes and jumps on every bend", () => {
  for (const [index, leg] of book.flatMap((chapter) => chapter.legs).entries()) {
    const route = new Route(index);
    for (let id = 0; id * length < leg.length; id++) {
      const mesh = new Forge();
      scenery(mesh, route, id * length, length, id);
      for (let i = 0; i < mesh.xyz.length; i += 3) {
        const s = -mesh.xyz[i + 2];
        const offset = Math.abs(mesh.xyz[i] - route.x(s));
        const height = mesh.xyz[i + 1] - route.y(s);
        if (height >= 0 && height <= 7 && offset < 12) {
          assert.fail(`${leg.name} at ${s} m has scenery ${offset} m from the centerline`);
        }
      }
    }
  }
});
