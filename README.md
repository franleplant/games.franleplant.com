# Franleplant Arcade

[**Play today's Lotus Leap puzzle**](https://games.franleplant.com/daily/?utm_source=github) · Sink every lily pad and reach the flower last. The pond changes at midnight UTC. [Follow the daily feed](https://games.franleplant.com/daily/feed.xml) or try the [24 campaign levels](https://games.franleplant.com/lotus-leap/?utm_source=github).

[Play in the arcade](https://games.franleplant.com/). All games run in the browser with keyboard, pointer and touch controls. Fusefall, Stormline and Bump Bay use separate Cloudflare Workers for multiplayer rooms. No player accounts are needed.

## Fusefall

[Play Fusefall](https://games.franleplant.com/fusefall/) · [Watch the English tutorial](https://games.franleplant.com/fusefall/?watch=1) · [Jugar en español](https://games.franleplant.com/fusefall/?lang=es). Dash around corners, set off chain reactions and survive a collapsing sky garden. Win two rounds to take the crown. Play against bots at three difficulties or invite up to three friends. [Star Rush](https://games.franleplant.com/fusefall/?rush=1) adds three solo time trials where you can race your best ghost. [Controls, the Rust/WebAssembly engine and room deployment](games/fusefall/README.md).

## Ashen Vow

[Play Ashen Vow](https://games.franleplant.com/ashen-vow/) as a fox-masked swordsman on an endless mountain road. Chain three Fox Spirit calls to unleash Nine Tails. Face nine gatekeepers and spend a shared charge on Blood Moon, Winter Seal or Starfall. After the ninth gate, keepers shuffle and new rules change each road. Mastery carries into your next run. WebGL 2 animates the fighters in 3D, with a 2D fallback. [Skills, keeper counters and development notes](games/ashen-vow/README.md).

## Stormline

[Fly Stormline](https://games.franleplant.com/stormline/) with a friend, a matched pilot or a computer wingmate. Choose from six fighters and share an electric tether through 12 voiced chapters of The Lightkeepers. Take on Storm difficulty, fly the daily patrol or tackle three standalone arcade flights. [Campaign, controls and multiplayer setup](games/stormline/README.md).

## Pick up where you left off

Refresh a game in the same browser to return to your run. Action games pause on return. Puzzles keep completed moves. During a risky crossing or a transition, the game may take you back to a nearby safe point. Retry and restart controls still work independently.

Progress lives in this browser’s local storage. Clearing site data erases it, and blocking storage lets you play without saving. Bump Bay saves practice locally. In a live match, reload the same tab while the room is active to reclaim your seat and the server’s current turn.

## Taekwondo para chicos

[Tiger Dojang en español](https://games.franleplant.com/tiger-dojang/?lang=es) · [Play in English](https://games.franleplant.com/tiger-dojang/?lang=en)

Elegí tu cinturón actual en ITF o Kukkiwon. Repasá la teoría, escuchá palabras en coreano, español e inglés y practicá con un simulacro de diez preguntas. El [programa de estudio](games/tiger-dojang/README.md) es orientativo. Confirmá los contenidos con tu profe.

## Inglés para chicos

[El correo de Nube](https://games.franleplant.com/correo-de-nube/) invita a repartir regalos en seis rincones del bosque. Escuchá una palabra en inglés y tocá el dibujo. En el viaje de vuelta, probá reconocerla de oído. Podés repetir la palabra o pedir una pista en castellano. Con las seis estampillas se abre un vuelo sorpresa que mezcla las 18 palabras. El álbum se guarda en este navegador.

Las voces sintéticas se generaron con [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (af_heart y ef_dora). El juego incluye el audio y funciona sin micrófono.

## Story campaigns

- [Redline Meridian](https://games.franleplant.com/redline-meridian/) puts you behind the wheel of the Jackal, an armored muscle car escorting the last water tanker to Meridian Spring. Draft behind a raider to charge a piercing shot, time a drift for a burst of speed and tune the Jackal between missions. Fight four bosses across 18 missions. The towns you help can change the final vote. Choose Story for extra armor and more time or Driver for the full challenge.
- [The Velvet Hour](https://games.franleplant.com/velvet-hour/) begins when Nico receives her own death warrant in her handwriting. Lead a thief, a locksmith and a singer through seven turn-based heists in a city that forgets an hour every night. Use two crew members’ skills in one beat to earn a Duet. Spend it for an extra action or hide the whole crew in smoke. The Casebook lets you revisit a heist and change the course of the story.
- [Whales of Vesper](https://games.franleplant.com/whales-of-vesper/) starts with a radio transmission from your missing sister. Traverse a floating city in first person, tune its machinery and learn the signal bells across five chapters. Four optional recordings unlock a third ending.
- [Far Choir](https://games.franleplant.com/far-choir/) puts you at the helm of the salvage tug Needle. Find a lost convoy across six chapters and 24 encounters. Rescue six specialists, choose refits, fight capital ships and decide how the voyage ends. Story gives you extra armor and more time. Pilot rewards manual aim and requires gates in timed races.

All four campaigns support keyboard, pointer and touch controls. Progress stays in this browser on this device.

Redline Meridian’s conversations and radio calls and The Velvet Hour’s heist introductions use voices synthesized with Kokoro. Each game bundles its own recordings for offline play. Mute the voices and music to read at your own pace.

## Other 3D games

- [Riftwing](https://games.franleplant.com/riftwing/) sends you through relay gates, bomber formations and a minefield. Choose three refits, defeat three carriers and earn medals to unlock the Wraith. Choose Benchmark to compare Rust/WebAssembly and JavaScript on the same flight with up to 1,048,576 drones. See the [Riftwing development notes](games/riftwing/README.md) for the build and measurement details.
- [Wake Riot](https://games.franleplant.com/wake-riot/) pits you against six powerboats on nine coastal circuits. Jump across a wake, fire turbo as your bow drops and replay the landing from three angles. Time Trial and Daily Tide save your best ghost.
- [Cinderwake](https://games.franleplant.com/cinderwake/) follows a sword-wielding fox through three mountain regions. Break the seals, find the hidden foxes and choose your relics and vows. Pick Gentle for unlimited revivals or unlock Ascent by completing a pilgrimage.
- [Trestle & Tide](https://games.franleplant.com/trestle-tide/) has 16 railway crossings, a daily dispatch and a free-build workshop. Test your bridge with heavy freight, then scrub through the crossing to see which beam failed first.

## More games

- [Chain of Thought](https://games.franleplant.com/chain-of-thought/) is a 3D sword game about a machine samurai escaping an AI training simulation. Parry the Fox, chain sword cuts across the roof and turn the AI’s replay against it. Choose upgrades across five trials or challenge Stormcoil and the Architect in Boss Duel. Stormcoil remembers the last orb you used. Switch sides and strike the head, then parry the beam to break its shield. Endless tests your survival skills. In Last Memory, defend a golden crane for 60 seconds against an attack pattern that changes at midnight UTC. Campaign checkpoints, personal bests and six armor sets stay in this browser.
- [Bellbound](https://games.franleplant.com/bellbound/) takes you across six flooded gardens. Leap between islands, ring the bells and find hidden butterflies.
- [Orbit Putt](https://games.franleplant.com/orbit-putt/) lets you bank shots, chip across gaps and collect stars on 12 floating mini golf courses.
- [Petal Keep](https://games.franleplant.com/petal-keep/) has 12 gardens and 106 campaign waves. Stop the Empress at Starfall Peak to unlock Moonrise and continue to Lantern Fen, Coral Crown and Aurora Vale. Each Moonrise trial has a special rule, five waves and five hearts. Win nine trials for golden sails and all 12 for prism sails. In Endless, choose a blessing every three waves. Gold hunt adds a Sun thief that doubles its speed at half health. Catch it for 120 coins or lose three hearts. Spend coins on Super Bloom or upgrade a Crown’s Power or Speed. Upgrades start at 120 coins and rise by 30 per purchase on that flower.
- [Banner Isles](https://games.franleplant.com/banner-isles/) lets you command a fleet against a rival captain.
- [Bump Bay](https://games.franleplant.com/bump-bay/) lets two players share a room or one player practice against the computer.
- [Lotus Leap](https://games.franleplant.com/lotus-leap/) has 24 ponds to solve.
- [Moonfang](https://games.franleplant.com/moonfang/) has five waves of rooftop action.
- [Sky Rush](https://games.franleplant.com/sky-rush/) has nine island courses.

## Controls

| Game | Touch and pointer | Keyboard |
| --- | --- | --- |
| Fusefall | Drag to steer. Tap Bomb or right-click to plant a bomb. Tap Dash to burst forward. | WASD or arrows move. Space plants a bomb, Shift dashes, P opens the match menu and M toggles sound. |
| Ashen Vow | Tap a skill and tap again when the fox glows. Choose a signature at full charge. Tap Upgrade to choose a perk. Spend Mastery points in the Skill tree. | 1–4 cast skills. Repeat the key to call a glowing Fox Spirit. 5–7 spend shared charge on a signature. U opens upgrades, 1–3 select a perk, P or Escape pauses and M toggles sound. |
| Riftwing | Drag to steer. Tap Roll to dodge or Pulse to counter. Tap a refit to install it. | WASD or arrows steer, Shift rolls, Space triggers Pulse, 1–3 pick a refit, P pauses and M toggles sound. |
| Chain of Thought | Tap Parry on gold, then tap the enemy three times for a finisher. Swipe across enemies and release to chain cuts. Tap Dash or empty ground to evade. Tap Burst or right-click to clear fire and violet replays. Dash on white to reverse red replays. | Move with WASD or arrows. Press F to parry. Tap Space to combo or hold to mark targets and release to cut. Shift dashes, E triggers Burst, P or Escape pauses and M toggles sound. |
| Tiger Dojang | Tocá tu cinturón para ver todos los grados. En Parejas, elegí una palabra y su significado. | Flechas para elegir cinturón o ficha, 1–3 y Enter para el simulacro. Escape vuelve al menú. |
| El correo de Nube | Tocá un dibujo o arrastrá el avión en el vuelo de vuelta. Tocá a Nube para repetir la palabra. | 1, 2 o 3 para elegir, o flechas y Enter. R para repetir, H para una pista y M para el sonido. |
| Redline Meridian | Hold to drive and fire. Drag sideways to steer or down in a turn to drift. Right-click for boost and middle-click for a pulse. On touch, use Boost, Pulse and Auto. | Hold W to drive. A/D steer. Brake with S in a turn, then release for turbo. Space shoots, Shift boosts, E pulses or counters, F toggles auto-fire, M mutes and P pauses. |
| The Velvet Hour | Pick a portrait or skill. Hover or hold a lit tile to preview the move, then tap to commit. Next previews patrols. End beat moves the watch and refreshes your actions. | 1–3 select a thief. WASD or arrows move the cursor and Enter confirms. Q selects a skill, X opens Duet, R uses a tool, F previews patrols, E ends the beat, Z undoes and J opens the Casebook. |
| Whales of Vesper | Move the mouse or drag to look, click to use or fire, right-click to reel. On touch, move with the left thumb, swipe to look and tap a target. | WASD to walk, Shift to sprint, Space to jump. E uses the key, Q reels, F faces the objective, J opens the log and L switches mouse modes. P opens settings. |
| Far Choir | Aim with the mouse, hold left to fire, hold right to mark targets and release for a salvo. On touch, steer on the left and aim on the right. | WASD to fly, Shift to boost, Space to roll. Hold E to tow, Q to ping, X for Echo, F for assisted fire and R for salvo. P pauses. |
| Wake Riot | Drag sideways to steer, pull down to brake or swipe up for turbo. | A/D or arrows steer, S brakes, Space fires turbo and P pauses. |
| Cinderwake | Drag to move. Tap to Step, hold Draw and release when the ring turns white, and tap Nova or right-click to use fire. | WASD or arrows move. Space steps and counters. Hold Shift and release at the chime for Draw. Q uses Nova, Tab opens the map and P pauses. |
| Trestle & Tide | Tap two joints or drag between them. Tap a beam to refund it. | WASD or arrows move the cursor. Enter selects. 1 to 3 pick materials. Z/Y undo and redo. H shows a hint, G toggles freight, Space dispatches and I inspects. |
| Bellbound | Tap a nearby island or drag to steer. Tap Chime or right-click to ring a bell. | WASD or arrows hop. Space or E chimes. P opens the pause map and R restarts. |
| Orbit Putt | Drag toward the target and release. Drag farther for power. Return to the starting point to cancel. | Arrows or WASD aim and adjust power. Hold Shift for fine adjustments. C toggles chip shots, Space shoots, P pauses and R restarts. |
| Petal Keep | Tap a plot to plant or upgrade. Drag to rotate the garden. Choose Gold hunt before an Endless wave. | Arrows or WASD select plots. Enter opens a plot, 1 to 3 buy flowers, Space sends a wave, G triggers Gust, T opens Gardens from the title, P pauses and M toggles sound. In Endless, H opens Gold hunt and B triggers Super Bloom. |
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
| Boost           | Double-tap for a one-second burst. Hold and steer on the second tap to keep boosting. The lightning button and Space also work. |
| Pause or resume | Escape or P                                     |
| Restart         | R during a race                                 |
| Mute            | M                                               |
| Full screen     | F where supported                               |

Use `/sky-rush/?course=9` to link to an individual course. To fly offline, open `site/sky-rush/index.html` directly in a WebGL 2 browser. Its 3D artwork, audio, Three.js, Changa One, Barlow and their licenses are bundled into the file.

## Development

Use Node.js 24 LTS (`nvm use`). Run `npm ci`, `npm test`, then `npm run build`. Run `npm run serve` to preview the site at http://127.0.0.1:4173/.

All scripts are TypeScript. Node runs the build, preview server and tests directly. `npm test` runs strict type checking before the tests. The build bundles browser scripts into the static HTML.

Riftwing includes a compiled Rust simulation alongside its TypeScript implementation. Rebuild the module with `npm run build:wasm` after editing `games/riftwing/engine.rs`. This step requires Rust with the `wasm32-unknown-unknown` target. Regular builds and tests use the bundled module.

Sky Rush lives in `src/`. Its routes and difficulty settings are in `src/courses.ts`. The arcade home page lives in `arcade/` and other games in `games/`. See the [Bump Bay guide](games/bump-bay/README.md) to run the multiplayer Worker locally. Edit the source templates and rebuild to update the generated HTML in `site/`.

## Finding games and controls

Open [Game guides](https://games.franleplant.com/guides/) to compare games without loading a game engine. Link directly to a guide with `/guides/#bump-bay`. On a fresh game page, press Tab to reveal the guide shortcut. With JavaScript disabled the page shows the objective, first move and links to the guide and arcade.

Agents can start at [llms.txt](https://games.franleplant.com/llms.txt) or fetch [catalog.json](https://games.franleplant.com/catalog.json). Each game has a canonical play URL, a guide anchor and a short Markdown page at `/<slug>/index.md`. The catalog includes player counts, language, WebGL 2 requirements, controls, Sky Rush course URLs and the supported daily replay format. The sitemap contains only the arcade, the playable pages and the guide directory.

## Adding another game

1. Create `games/<slug>/` using lowercase letters, digits and hyphens. Put your TypeScript entry point in `main.ts`, styles in `styles.css` and a wide landscape preview in `cover.jpg`.
2. In `index.html`, include `<!--style-->` in the head, `<!--script-->` at the end of the body and a link back to `../`.
3. Add `game.json` with `name`, `genre`, `description`, `start`, `keyboard`, `pointer` and `tip` as plain text. Use the actual menu labels in `start` and cover touch controls in `pointer`. Set `webgl` to true for games that need WebGL 2 and `lang` to `"es"` for Spanish. For games with a CPU and two-player rooms, set `onlineDuel` for opponents or `onlineCoop` for teammates. The build generates guides, discovery files, titles and share previews. Leave those tags out of the HTML template.
4. Run `npm test` and `npm run build`. The arcade lists the game automatically and the bundled page is in `site/<slug>/index.html`. Check it with `npm run serve` and commit the source and generated files together.

The daily challenge, story campaigns and featured row are set in `arcade/catalog.ts`. The order there also determines which games come first in the sitemap and structured data. The build includes the Three.js license in each page that bundles it.

## Deployment

Push to `main` on GitHub. Deploy any changed room Workers first using the instructions for [Fusefall](games/fusefall/README.md#deployment), [Stormline](games/stormline/README.md#deployment) or [Bump Bay](games/bump-bay/README.md#production). Run `npx wrangler@4 deploy` from the project root with the Cloudflare account that manages franleplant.com. The Worker publishes `site/` and handles play counts at `/count/*`. The first deployment uses [Wrangler's automatic provisioning](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning) to create the COUNTS D1 database. Keep the resulting binding ID in `wrangler.jsonc` for subsequent releases. The first event initializes the table.

The public sitemap lives at [sitemap.xml](https://games.franleplant.com/sitemap.xml). Run `node indexnow.ts prepare` before deploying from a fresh checkout to create the local verification file. After deploying, run `node indexnow.ts submit` to notify IndexNow of changed pages. The verification file is served publicly for ownership checks and excluded from Git.

## Play counts

With Node 24, run `npx --package=wrangler@4 -- node arcade/report.ts --remote` from the repo root for the private 30-day report. Use `--local` to inspect a local D1 database after running `npx wrangler@4 dev --local`. The browser sends counts only on games.franleplant.com. Preview, offline and itch.io copies send none. The itch.io upload is rebuilt at `launch/lotus-leap.html`.
