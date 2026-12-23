import oniAtlas from "./oni.webp";
import keeperAtlas from "./keeper-cels.webp";
import huntAtlas from "./hunt.webp";
import ritesAtlas from "./rites.webp";
import stepAtlas from "./footwork.webp";
import cinderAtlas from "./cinders.webp";
import fallen from "./defeat.webp";
import cutAtlas from "./katana.webp";
import elementAtlas from "./elements.webp";
import hero from "./hero.webp";
import horde from "./horde.webp";
import attack from "./attack.webp";
import maple from "./maples.webp";
import pass from "./pass.webp";
import dusk from "./dusk.webp";
import snow from "./snow.webp";
import rain from "./rain.webp";
import fireflies from "./fireflies.webp";
import aurora from "./aurora.webp";
import rime from "./rime.webp";
import mirror from "./mirror.webp";
import eclipse from "./eclipse.webp";
import { modelStage, roadShadow } from "./model-stage.ts";
import { heroCels } from "./hero-cels.ts";
import { terrain } from "./terrain.ts";
import { decodeImages } from "./images.ts";
import type { Enemy, State } from "./sim.ts";
import type { visibleBoss } from "./foes.ts";
import * as wasm from "./wasm.ts";

const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = motionPreference.matches;

// Keep the painted fallback out of decoded memory until WebGL is unavailable.
async function painted(c: CanvasRenderingContext2D) {
  const [skills, sheets] = await Promise.all([
    heroCels(),
    decodeImages(
      hero,
      horde,
      attack,
      fallen,
      cutAtlas,
      oniAtlas,
      stepAtlas,
      keeperAtlas,
      huntAtlas,
      ritesAtlas,
    ),
  ]);
  return wasm.paintedSprites(c, sheets, skills);
}

export async function scene(canvas: HTMLCanvasElement, rigBytes?: Uint8Array<ArrayBuffer>) {
  wasm.ensureWasm();
  const c = canvas.getContext("2d", { alpha: false })!;
  const models = modelStage(c, reduced, rigBytes);
  function rendererMode() {
    const active = models?.available() ?? false;
    const mode = active ? "webgl" : "canvas";
    if (canvas.dataset.renderer !== mode) {
      canvas.dataset.renderer = mode;
      (window as Window & { __ashenRenderer?: typeof mode }).__ashenRenderer = mode;
    }
    return active;
  }
  const skeletal = rendererMode();
  const fallback = skeletal ? undefined : painted(c);
  const environment = terrain();
  const skies = decodeImages(
    maple,
    elementAtlas,
    cinderAtlas,
    pass,
    dusk,
    snow,
    rain,
    fireflies,
    aurora,
    rime,
    mirror,
    eclipse,
  );
  if (skeletal) models!.warm();
  const [landscape, images, initial] = await Promise.all([environment, skies, fallback]);
  const view = new wasm.Scene(
    c,
    models,
    motionPreference,
    roadShadow(c),
    landscape,
    images,
    reduced,
  );
  let sprites = initial;
  let loading = false;
  view.renderer(skeletal, sprites);
  function ready() {
    const active = rendererMode();
    view.renderer(active, sprites);
    if (active || sprites) return true;
    if (!loading) {
      loading = true;
      void painted(c).then((art) => {
        sprites = art;
      });
    }
    return false;
  }
  return {
    resize: () => view.resize(),
    reset: () => view.reset(),
    title(t: number) {
      if (ready()) view.title(t);
    },
    paint(s: State, fraction: number, _dt: number) {
      if (ready()) view.paint(s, fraction, _dt);
    },
    update: (s: State, previous: State): number[] => view.update(s, previous),
    contactStop: (_s: State) => view.contactStop(_s),
    bossState: (boss: Enemy | undefined, tick: number): ReturnType<typeof visibleBoss> =>
      view.bossState(boss, tick),
    roadRuns: () => view.roadRuns(),
    reply: (foe: number, slot: number) => view.reply(foe, slot),
  };
}
