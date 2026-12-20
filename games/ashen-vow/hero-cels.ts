import flashstep from "./flashstep.webp";
import channel from "./channel.webp";
import sprint from "./sprint.webp";
import sprintback from "./sprintback.webp";
import type { Cel } from "./hero-motion.ts";
import { decodeImages } from "./images.ts";
import * as wasm from "./wasm.ts";

export async function heroCels(): Promise<{ dash: Cel[]; channeling: Cel[]; stride: Cel[] }> {
  wasm.ensureWasm();
  return wasm.heroCels(await decodeImages(flashstep, channel, sprint, sprintback));
}
