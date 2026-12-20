import { measure } from "../../arcade/metrics.ts";
import { checkpoint } from "../../src/checkpoint.ts";
import { enable } from "./audio.ts";
import bytes from "./engine.wasm";
import rigBytes from "./rig.wasm";
import { chainStopped, encounter, promptFor } from "./prompts.ts";
import { scene } from "./scene.ts";
import {
  battle,
  bossNames,
  canCast,
  canTarget,
  foxWindow,
  ruleDescriptions,
  ruleNames,
  signatureNames,
  type Run,
} from "./sim.ts";
import { ensureWasm, start_app } from "./wasm.ts";

const countPlay = measure("ashen-vow");
async function boot() {
  ensureWasm();
  // The scene owns image decoding, the model stage and its canvas fallback.
  // Keep the replay engine isolated from Wasm's prompt scratch frame.
  const sim = battle(bytes);
  const view = await scene(document.querySelector<HTMLCanvasElement>("#world")!, rigBytes);
  start_app(sim, view, countPlay, {
    enable,
    checkpoint: (capture: () => Run | null | undefined) =>
      checkpoint("ashen-vow-road", capture),
    chainStopped,
    encounter,
    promptFor,
    canCast,
    canTarget,
    foxWindow,
    bossNames,
    signatureNames,
    ruleNames,
    ruleDescriptions,
  });
}

void boot().catch((error) => {
  console.error(error);
  document.getElementById("loading")?.remove();
  const record = document.getElementById("record")!;
  record.hidden = false;
  record.textContent = "Unable to load the road. Reload to retry.";
});
