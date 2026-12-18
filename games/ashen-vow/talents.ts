import { mastery, rootOf } from "./mastery.ts";

// The first four nodes use the same artwork as the spell bar. Each pair
// below them forks from one spell, in the order used by the Wasm talent mask.
const talentsList = [
  ["Dash", "Dash recharges one second sooner.", "0 0"],
  ["Tide", "Tide keeps enemies soaked for one extra second.", "100% 0"],
  ["Bolt", "Bolt recharges one second sooner.", "0 100%"],
  ["Bloom", "Bloom protects you for one extra second.", "100% 100%"],
  ["Blaze", "Dash deals 50% more damage."],
  ["Siphon", "Heal 3 HP for each enemy you hit with Dash."],
  ["Freeze", "Tide stuns foes and staggers bosses for 0.5s longer."],
  ["Current", "Each Tide cast takes one second off Bolt’s cooldown."],
  ["Fork", "Bolt also hits an extra enemy that isn’t soaked."],
  ["Surge", "Bolt deals 30% more damage to soaked enemies."],
  ["Petals", "Bloom restores 55% of your maximum health."],
  ["Renew", "Bloom takes two seconds off your other cooldowns."],
];
function twig(id: number) {
  const [name, , art] = talentsList[id];
  const symbol =
    id < 4
      ? '<span class="icon" style="--pos:' + art + '"></span>'
      : '<span class="twig" style="background-position:' +
        ((id % 4) * 100) / 3 +
        "% " +
        (id < 8 ? 0 : 100) +
        '%"></span>';
  return (
    '<button type="button" data-node="' +
    id +
    '"><span class="seal">' +
    symbol +
    "</span><span>" +
    name +
    "</span></button>"
  );
}
function path(root: number) {
  const child = root * 2 + 4;
  return (
    '<div class="branch" role="group" aria-label="' +
    talentsList[root][0] +
    '">' +
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M25 67C25 37 50 47 50 20C50 47 75 37 75 67" vector-effect="non-scaling-stroke"/></svg>' +
    twig(root) +
    twig(child) +
    twig(child + 1) +
    "</div>"
  );
}
export function talents() {
  let store: Storage | undefined;
  try {
    store = localStorage;
  } catch {}
  const book = mastery(store);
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
    guidance = "";
  function render() {
    const { points, ranks, level, progress, goal, xp } = book.stats();
    field("points").textContent =
      points + (points === 1 ? " point" : " points");
    field("masteryLevel").textContent = "Mastery " + level;
    field("masteryXp").textContent = goal
      ? progress + " / " + goal + " XP"
      : xp + " XP · Max";
    tree.querySelector<HTMLElement>(".mastery i")!.style.transform =
      "scaleX(" + (goal ? progress / goal : 1) + ")";
    for (const node of nodes) {
      const id = Number(node.dataset.node);
      const state = ranks[id]
        ? "learned"
        : id < 4 || ranks[rootOf(id)]
          ? "available"
          : "locked";
      node.dataset.state = state;
      node.setAttribute("aria-pressed", String(id === selected));
      node.setAttribute("aria-label", talentsList[id][0] + ", " + state);
    }
    const root = rootOf(selected),
      isChild = selected !== root;
    const locked = isChild && !ranks[root],
      learned = !!ranks[selected];
    const [name, effect] = talentsList[selected];
    const parent = talentsList[root][0];
    field("skillName").textContent =
      (isChild ? parent + " · " : "") + name + (learned ? " ✓" : "");
    field("skillEffect").textContent = effect;
    const cost = isChild ? 1 : 1 + ranks[4 + 2 * root] + ranks[5 + 2 * root];
    const children = isChild
      ? []
      : [4 + root * 2, 5 + root * 2]
          .filter((id) => ranks[id])
          .map((id) => talentsList[id][0]);
    field("treeHint").textContent = children.length
      ? "Refund also removes " + children.join(" and ") + "."
      : guidance;
    buy.disabled = !locked && !learned && !points;
    buy.textContent = learned
      ? "Refund " + cost + (cost === 1 ? " point" : " points")
      : locked
        ? "View " + parent
        : points
          ? "Learn · 1 point"
          : goal
            ? "Need " + (goal - progress) + " XP"
            : "Refund a skill first";
    buy.classList.toggle("refund", learned);
    buy.onclick = () => {
      if (locked) selected = root;
      else if (learned) book.refund(selected);
      else book.learn(selected);
      render();
    };
  }
  for (const node of nodes)
    node.onclick = () => {
      selected = Number(node.dataset.node);
      render();
    };
  field("treeBack").onclick = () => tree.close();
  function open(inRun: boolean, onClose: () => void) {
    book.sync();
    guidance = inRun
      ? "Changes apply on your next run. Refunds are free."
      : "1 Mastery XP per kill · 30 per gate · Free refunds";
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
