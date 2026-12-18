let context: AudioContext | undefined;
let output: GainNode | undefined;
let active = false;
let listening = false;

function route(type: "playback" | "auto") {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== type) session.type = type;
  } catch {
    // Session routing is optional. The browser can still provide Web Audio.
  }
}

function recover() {
  if (!active || document.hidden || !context) return;
  route("playback");
  if (context.state === "suspended" || context.state === "interrupted") {
    void context.resume().catch(() => {});
  }
}

function listen() {
  if (listening) return;
  listening = true;
  // Safari can decline pointerdown but accept touchend in the same gesture.
  for (const event of ["touchend", "pointerup", "click", "keydown", "pageshow"]) {
    window.addEventListener(event, recover, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) route("auto");
    else recover();
  });
}

export function gameAudio() {
  if (typeof AudioContext === "undefined") return;
  try {
    if (!document.hidden) route("playback");
    if (!context || context.state === "closed") context = new AudioContext();
    active = true;
    listen();
    recover();
    return context;
  } catch {
    releaseGameAudio();
    return;
  }
}

// One-shot sounds share a bus. Detaching it also silences notes scheduled in the future.
export function gameOutput(ctx: AudioContext) {
  if (output?.context !== ctx) {
    output = ctx.createGain();
    output.connect(ctx.destination);
  }
  return output;
}

export function releaseGameAudio() {
  active = false;
  output?.disconnect();
  output = undefined;
  route("auto");
}

export function closeGameAudio() {
  releaseGameAudio();
  if (context && context.state !== "closed") void context.close().catch(() => {});
  context = undefined;
}
