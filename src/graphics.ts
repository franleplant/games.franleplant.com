// A failed renderer leaves a canvas and menu controls that cannot respond.
// Expose the same guide available to keyboard and non-scripted visitors.
export function graphicsUnavailable() {
  const help = document.getElementById("arcade-help")!;
  help.classList.add("graphics-error");
  help.setAttribute("role", "main");
  help.insertAdjacentHTML(
    "afterbegin",
    `
    <div role="heading" aria-level="1">3D graphics unavailable</div>
    <p>This game needs WebGL 2. Enable hardware acceleration and <a href="">reload</a>
      or <a href="../#graphics">choose a game without WebGL 2</a>.</p>
  `,
  );
  document.body.replaceChildren(help);
}

export function createGraphics<T>(create: () => T): T {
  try {
    return create();
  } catch (error) {
    graphicsUnavailable();
    throw error;
  }
}
