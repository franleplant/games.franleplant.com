// Read by the canvas, WebGL and DOM layers on the same frame. The system
// setting is the default until the player makes an explicit motion choice.
const storage = "cot:access";
const system = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
let motionChoice: boolean | undefined;
export let reduced = false;
export let large = false;

function apply() {
  reduced = motionChoice ?? !!system?.matches;
  document.documentElement.classList.toggle("steady", reduced);
  document.documentElement.classList.toggle("largeCues", large);
  document.getElementById("rain")?.toggleAttribute("hidden", reduced);
  document.getElementById("steady")?.setAttribute("aria-pressed", String(reduced));
  document.getElementById("large")?.setAttribute("aria-pressed", String(large));
}

export function initAccess() {
  try {
    const settings = JSON.parse(localStorage.getItem(storage) ?? "{}");
    if (typeof settings?.steady === "boolean") motionChoice = settings.steady;
    large = settings?.large === true;
  } catch {}
  apply();
  system?.addEventListener("change", apply);
}

export function accessMenu(parent: HTMLElement) {
  const section = document.createElement("details");
  section.innerHTML =
    '<summary>Accessibility</summary><div class="access">' +
    '<button id="large" aria-pressed="' +
    large +
    '">Large cues</button>' +
    '<button id="steady" aria-pressed="' +
    reduced +
    '">Reduced effects</button></div>' +
    "<p>Enlarge fight prompts or turn off camera shake, impact flashes and weather. Try Practice for slower timing.</p>";
  for (const button of section.querySelectorAll("button")) {
    button.onclick = () => {
      if (button.id === "steady") motionChoice = !reduced;
      else large = !large;
      apply();
      try {
        localStorage.setItem(storage, JSON.stringify({ steady: motionChoice, large }));
      } catch {}
    };
  }
  parent.append(section);
}
