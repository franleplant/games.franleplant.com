import { bindMastery } from "./mastery.ts";
import * as wasm from "./wasm.ts";

export function talents() {
  let store: Storage | undefined;
  try {
    store = localStorage;
  } catch {}
  wasm.ensureWasm();
  const native = new wasm.Mastery(store);
  const book = bindMastery(native);
  const labels = Array.from({ length: 12 }, (_, id) => {
    const talent = wasm.talentDetails(native, id, false)!;
    const { name, art } = talent;
    talent.free();
    return { name, art };
  });
  function twig(id: number) {
    const { name, art } = labels[id];
    const style =
      id < 4
        ? 'class="icon" style="--pos:'
        : 'class="twig" style="background-position:';
    return `<button type="button" data-node="${id}"><span class="seal"><span ${style}${art}"></span></span><span>${name}</span></button>`;
  }
  function path(root: number) {
    const child = root * 2 + 4;
    return `<div class="branch" role="group" aria-label="${labels[root].name}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M25 67C25 37 50 47 50 20C50 47 75 37 75 67" vector-effect="non-scaling-stroke"/></svg>
      ${twig(root)}${twig(child)}${twig(child + 1)}
    </div>`;
  }
  const tree = document.createElement("dialog");
  tree.id = "tree";
  tree.setAttribute("aria-labelledby", "treeHeading");
  tree.innerHTML = `
  <div class="treeTop">
    <h2 id="treeHeading">Skill tree</h2>
    <strong id="points"></strong>
    <button id="treeBack" aria-label="Close skill tree"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M5 19L19 5"/></svg></button>
    <div class="mastery">
      <strong id="masteryLevel"></strong>
      <div><i></i></div>
      <span id="masteryXp"></span>
    </div>
  </div>
  <div class="grove">${[0, 1, 2, 3].map(path).join("")}</div>
  <div class="treeDetail">
    <div aria-live="polite"><strong id="skillName"></strong><p id="skillEffect"></p></div>
    <button id="spend" class="brush"></button>
    <p id="treeHint"></p>
  </div>`;
  document.body.append(tree);
  const field = (id: string) => tree.querySelector<HTMLElement>("#" + id)!;
  const nodes = Array.from(
    tree.querySelectorAll<HTMLButtonElement>("[data-node]"),
  );
  const buy = tree.querySelector<HTMLButtonElement>("#spend")!;
  let selected = 0,
    inRun = false;
  function render() {
    const stats = native.stats();
    field("points").textContent = stats.pointLabel();
    field("masteryLevel").textContent = "Mastery " + stats.level;
    field("masteryXp").textContent = stats.xpLabel();
    tree.querySelector<HTMLElement>(".mastery i")!.style.transform =
      "scaleX(" + stats.fraction() + ")";
    stats.free();
    for (const node of nodes) {
      const id = Number(node.dataset.node);
      const talent = wasm.talentDetails(native, id, inRun)!;
      const state = talent.state;
      node.dataset.state = state;
      node.setAttribute("aria-pressed", String(id === selected));
      node.setAttribute("aria-label", talent.name + ", " + state);
      if (id === selected) {
        field("skillName").textContent = talent.title;
        field("skillEffect").textContent = talent.effect;
        field("treeHint").textContent = talent.hint;
        buy.disabled = talent.disabled;
        buy.textContent = talent.button;
        buy.classList.toggle("refund", state === "learned");
      }
      talent.free();
    }
  }
  buy.onclick = () => {
    selected = wasm.activateTalent(native, selected)!;
    render();
  };
  for (const node of nodes)
    node.onclick = () => {
      selected = Number(node.dataset.node);
      render();
    };
  field("treeBack").onclick = () => tree.close();
  function open(running: boolean, onClose: () => void) {
    book.sync();
    inRun = running;
    render();
    tree.onclose = onClose;
    tree.showModal();
    tree.scrollTop = 0;
  }
  return {
    stats: book.stats,
    earn: book.earn,
    runXP: book.runXP,
    sync: book.sync,
    open,
    isOpen: () => tree.open,
  };
}
