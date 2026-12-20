import { actions, available, Controls, type Action } from "./selection.ts";

export function guide(touch: boolean) {
  const cut = touch ? "Cut" : "Space";
  const parry = touch ? "Parry" : "F";
  const dash = touch ? "Dash" : "Shift";
  return (
    '<div class="lesson">' +
    "<p><b>01</b><span>" +
    (touch
      ? "Slide to move. Tap Dash or double-tap the stick edge to dodge."
      : "Use WASD or arrows to move. Press Shift to dash out of attack lanes.") +
    "</span></p>" +
    "<p><b>02</b><span>Tap " +
    parry +
    " when <strong>Parry</strong> flashes. Then tap " +
    cut +
    " three times.</span></p>" +
    "<p><b>03</b><span>Hold " +
    cut +
    " to mark a group. " +
    (touch ? "Slide" : "Use WASD") +
    " to steer. Release to slash through them.</span></p></div>" +
    "<details><summary>Sword combos</summary>" +
    "<p><b>Feint</b> · On Standard, parry a lone rival and cut once. Stop moving and tap " +
    (touch ? "Feint" : "Shift") +
    " to spend one link and bait a real attack. Parry on gold, then tap " +
    cut +
    " for an eight-damage Riposte. Each rival falls for it once per phase.</p>" +
    "<p><b>Flank</b> · Strike from the side as a rival winds up. Change your finish if they predict it.</p>" +
    "<p><b>Crosscut</b> · Break guard, then hold " +
    cut +
    ". Release as the blades meet. Tap first for extra damage.</p>" +
    "<p><b>Thrust</b> · Tap " +
    cut +
    " between two gold flashes to spend two links. Parry again to break guard.</p>" +
    "<p><b>Meteor</b> · Hit a stunned rival twice. Stop moving and tap " +
    (touch ? "Rise" : "Shift") +
    ". Hold " +
    cut +
    " on the way up and release at the high chime. A perfect dive refunds one link.</p></details>" +
    "<details><summary>Chains &amp; reversals</summary>" +
    "<p><b>Chain</b> · Drag across enemies to cut in order. Catch two blue knots in one chain to break their shared guard. Each extra target adds a link.</p>" +
    "<p><b>Diagonal chime</b> · In the second wave of First Breath on Standard, " +
    (touch
      ? "swipe from any knot to the gold chime and lift there."
      : "hold Space, steer diagonally with WASD and release on the gold chime.") +
    " Hit those two without taking damage for 650 extra points. Finish the remaining pair with a second cut.</p>" +
    "<p><b>Reverse</b> · Leave the violet trail before the AI replays it. Or stay on it and tap " +
    dash +
    " when Reverse appears for two links.</p>" +
    "<p><b>Burst</b> · " +
    (touch ? "Tap Burst" : "Press E or right-click") +
    " to clear fire and violet trails. Red replays resist Burst. A full eight links can shatter a shared guard.</p>" +
    "<p>Break both Mirrors to drop the Architect’s shield.</p></details>" +
    "<details><summary>Modes &amp; saves</summary>" +
    "<p>Story gives more health and slower enemies. Clear waves quickly without taking a hit and counter after parries to score higher.</p>" +
    "<p>Endless, Boss Duel and Last Memory keep your campaign save. In Ghost Run, beat all five bosses on one life bar. The violet bar tracks your fastest run.</p></details>"
  );
}

const storage = "cot:keys";
export function loadControls() {
  try {
    return new Controls(JSON.parse(localStorage.getItem(storage) ?? "null"));
  } catch {
    return new Controls();
  }
}

export function labelControls(controls: Controls) {
  for (const id of Object.keys(actions) as Action[]) {
    const button = document.getElementById(id)!;
    const key = controls.keys[id];
    button.setAttribute("aria-keyshortcuts", key);
    for (const node of document.querySelectorAll(`#${id} kbd, [data-key="${id}"]`))
      node.textContent = key;
  }
}

export function addEditor(parent: HTMLElement, controls: Controls) {
  const section = document.createElement("details");
  section.innerHTML =
    '<summary>Change keys</summary><div class="keybinds"></div>' +
    "<p>Choosing a key in use swaps it with the old one. Esc or P pauses, V opens the camera and M toggles sound.</p>";
  const inputs = section.querySelector("div")!;
  const changed = () => {
    labelControls(controls);
    for (const input of inputs.querySelectorAll("select"))
      input.value = controls.keys[input.name as Action];
    try {
      localStorage.setItem(storage, JSON.stringify(controls.keys));
    } catch {}
  };
  for (const id of Object.keys(actions) as Action[]) {
    const row = document.createElement("label");
    const input = document.createElement("select");
    row.textContent = actions[id];
    input.name = id;
    for (const key of available) input.append(new Option(key));
    input.value = controls.keys[id];
    input.onchange = () => {
      controls.bind(id, input.value);
      changed();
    };
    row.append(input);
    inputs.append(row);
  }
  const reset = document.createElement("button");
  reset.textContent = "Restore defaults";
  reset.onclick = () => {
    controls.keys = new Controls().keys;
    changed();
  };
  section.append(reset);
  parent.append(section);
}
