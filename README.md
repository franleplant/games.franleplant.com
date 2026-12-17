# Franleplant Arcade

[Play in the arcade](https://games.franleplant.com/). The gallery and all five games run in the browser. Bump Bay uses a separate Cloudflare Worker for multiplayer rooms. No player accounts are needed.

- [Banner Isles](https://games.franleplant.com/banner-isles/) lets you command a fleet against a rival captain.
- [Bump Bay](https://games.franleplant.com/bump-bay/) lets two players share a room or one player practice against the computer.
- [Lotus Leap](https://games.franleplant.com/lotus-leap/) has 24 ponds to solve.
- [Moonfang](https://games.franleplant.com/moonfang/) has five waves of rooftop action.
- [Sky Rush](https://games.franleplant.com/sky-rush/) has nine island courses.

## Controls

| Game | Touch and pointer | Keyboard |
| --- | --- | --- |
| Moonfang | Click or tap a spirit. Hold to slow time, aim and release to dash. | Tap WASD or arrows to dash, combine for diagonals, hold to aim, or press Space to target a spirit. P pauses and R restarts. |
| Lotus Leap | Tap a glowing pad or swipe across the pond. | WASD or arrows hop, Z undoes, H gives a hint and R restarts. |
| Banner Isles | Select a blue island, then a highlighted destination. | Arrows focus an island, Enter selects it, U undoes and E ends the turn. |
| Bump Bay | Aim on the raft, adjust power, then lock in. | Left and right turn, up and down adjust power, Shift fine-tunes and Space locks in. |

## Sky Rush

Race through nine courses, from Palm Bay to Eclipse. Gold rings stay still and blue rings move. Each miss adds three seconds. Aim for the center to refill more boost. Your best times are saved in the current browser for this site.

| Action          | Controls                                        |
| --------------- | ----------------------------------------------- |
| Turn            | A and D, left and right arrows or drag sideways |
| Climb           | S, down arrow or drag down                      |
| Dive            | W, up arrow or drag up                          |
| Boost           | Hold Space or the lightning button              |
| Pause or resume | Escape or P                                     |
| Restart         | R during a race                                 |
| Mute            | M                                               |
| Full screen     | F where supported                               |

Use `/sky-rush/?course=9` to link to an individual course. To fly offline, open `site/sky-rush/index.html` directly in a WebGL 2 browser. Its 3D artwork, audio, Three.js, Changa One, Barlow and their licenses are bundled into the file.

## Development

Use Node.js 24 LTS (`nvm use`). Run `npm ci`, `npm test`, then `npm run build`. Run `npm run serve` to preview the site at http://127.0.0.1:4173/.

All scripts are TypeScript. Node runs the build, preview server and tests directly. `npm test` runs strict type checking before the tests. The build bundles browser scripts into the static HTML.

Sky Rush lives in `src/`. Its routes and difficulty settings are in `src/courses.ts`. The arcade home page lives in `arcade/` and other games in `games/`. See the [Bump Bay guide](games/bump-bay/README.md) to run the multiplayer Worker locally. Edit the source templates and rebuild to update the generated HTML in `site/`.

## Adding another game

1. Create `games/<slug>/` using lowercase letters, digits and hyphens. Put your TypeScript entry point in `main.ts`, styles in `styles.css` and a wide landscape preview in `cover.jpg`.
2. In `index.html`, include `<!--style-->` in the head, `<!--script-->` at the end of the body and a link back to `../`.
3. Add `game.json` with three text fields, `name`, `genre` and `description`. The build generates the page title, search description, share preview, structured data and sitemap from this entry. Leave those tags out of the HTML template.
4. Run `npm test` and `npm run build`. The arcade lists the game automatically and the bundled page is in `site/<slug>/index.html`. Check it with `npm run serve` and commit the source and generated files together.

## Deployment

Push to `main` on GitHub. If the room backend has changed, [deploy it first](games/bump-bay/README.md#production). Run `npx wrangler@4 deploy` from the project root with the Cloudflare account that manages franleplant.com. The assets-only Worker configuration publishes just `site/` on games.franleplant.com.

The public sitemap lives at [sitemap.xml](https://games.franleplant.com/sitemap.xml). Run `node indexnow.ts prepare` before deploying from a fresh checkout to create the local verification file. After deploying, run `node indexnow.ts submit` to notify IndexNow of changed pages. The verification file is served publicly for ownership checks and excluded from Git.
