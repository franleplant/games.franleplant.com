# Franleplant Arcade

[Play in the arcade](https://games.franleplant.com/) or [open Sky Rush](https://games.franleplant.com/sky-rush/). The gallery and games are static files. No server-side code or accounts are needed.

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

The game lives in `src/`. Its routes and difficulty settings are in `src/courses.ts`. The arcade home page lives in `arcade/`. Edit the source templates and rebuild to update the generated HTML in `site/`.

## Adding another game

1. Write the game in TypeScript and put its browser-ready build in `site/<slug>/index.html` with its own assets. Use relative URLs and a link back to `../`.
2. Add a wide landscape image at `site/covers/<slug>.jpg`.
3. Add an entry with `slug`, `name`, `genre` and `description` to `arcade/catalog.ts`. The course picker is optional.
4. Rebuild, test and commit the source and updated `site/` files.

## Deployment

Push to `main` on GitHub. Run `npx wrangler@4 deploy` from the project root with the Cloudflare account that manages franleplant.com. The assets-only Worker configuration publishes just `site/` on games.franleplant.com.
