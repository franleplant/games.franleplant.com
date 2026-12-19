# Fusefall

[Play](https://games.franleplant.com/fusefall/) · [Race in Star Rush](https://games.franleplant.com/fusefall/?rush=1) · [Watch the English tutorial](https://games.franleplant.com/fusefall/?watch=1) · [Jugar en español](https://games.franleplant.com/fusefall/?lang=es)

Win two rounds in a four-spirit free-for-all. Pick a spirit and a bot difficulty for a solo match. Each of the twelve combinations gives you a crown to collect. The four spirits have identical abilities. Crowns, records, settings and win streaks stay in this browser. A reload ends your current run.

## Playing

| Action | Keyboard | Touch and mouse | Standard gamepad |
| --- | --- | --- | --- |
| Move | Arrows or WASD | Hold and drag, or steer with the on-screen stick | Left stick or D-pad |
| Plant | Space or E | Bomb or right-click | A |
| Dash | Shift or Q | Dash | B or X |
| Match menu | P or Escape | Pause icon | Start |

M toggles sound and F toggles fullscreen where supported. Solo matches pause when hidden. Online play keeps going.

Use the stick or D-pad in menus, A to select and B to go back. Gamepad labels follow the Xbox layout. Press a button to connect a controller and let the stick return to center. You can tap your next direction during a dash to turn as soon as it ends.

English is the default for new visits and shared invites. For Spanish, select **ES** on the title screen. To see the game in action, choose **How to play** and **Watch tutorial**. The [66-second video](how-to-play.mp4) has [English captions](how-to-play.vtt). It shows a scripted opening against bots in slow motion and the end of a separate bot match. Both sequences use the game engine and renderer. The voice is synthesized with Kokoro and the soundtrack comes from the game.

Move two spaces from your corner, plant by the first crate and run back around the corner. Each 2.4-second fuse ends in a cross of fire that sets off other bombs. Arrows mark the blast path. Red and gold arrows mean a blast is due within 0.8 seconds, including chain reactions. Crates stop the blast and can drop charms. A flame increases range, a bomb adds capacity, a bolt speeds you up and a shield absorbs one hit. A dash covers two tiles with a three-second cooldown. Dash before the blast, since you are vulnerable during it. At 65 seconds the outer ring falls, then another every four seconds. Red crosses warn you to move. A simultaneous wipe awards no point.

For a private match, choose **Play online** and **Create room**. Share the invite link or six-character code. When all connected players choose **Ready**, bots fill open seats. At least two people are needed. The winner gets a point and everyone returns for the next round. After a match, everyone still in the room can vote to play again. Anyone with the code can join before the first countdown. Leaving mid-match gives your seat to a bot.

## Star Rush

Race as Kiri and collect all five stars in any order. The clock starts at GO. Press R for an instant retry or open the pause menu and select **Retry course**. You earn gold at or below the target, silver within 1.5 times the target and bronze for any other finish before time runs out.

| Course | Gold | Limit | Tip |
| --- | ---: | ---: | --- |
| Lotus Loop | 10 s | 26 s | Dash to the first star and take the middle lane. |
| Twin Gates | 15 s | 36 s | Bomb the two gates and collect the side stars while you wait for the flames to pass. |
| Comet Cross | 12 s | 40 s | Watch the lanes marked by the red bombs. Run across as soon as the fire clears. |

Your best input sequence stays on this device. Rust replays and verifies it before showing your record. A translucent Kiri races alongside you on the next attempt. Each split compares the time to collect the same number of stars. A minus sign means you're ahead. Turn the ghost off on the course list. Star Rush doesn't affect arena records.

## Development

Use Node.js 24 from the repository root. The regular build embeds both checked-in Wasm modules, Three.js, local fonts and artwork in one playable HTML file. WebGL 2 is required. The title illustration is [cover.jpg](cover.jpg), with [generation notes](ART.md). The animated models and scenery are procedural meshes. The portraits and course previews were rendered from those models. The soundtrack and effects use Web Audio.

[engine.rs](engine.rs) compiles to the simulation shared by the client and room Worker. It includes [match scoring and multiplayer steps](round.rs), [blast forecasts](forecast.rs), [courses and hazards](rush.rs) and [input recording and replay](ghost.rs). [motion.rs](motion.rs) compiles to a separate client module that animates each spirit and its fabric, ears and tail. TypeScript connects these modules to browser input, the interface, Web Audio, Three.js and Cloudflare networking.

```sh
npm ci
npm test
npm run build
npm run serve
```

Open [the local arcade](http://127.0.0.1:4173/fusefall/). For rooms, run the local Worker in a second terminal. The smoke test uses four clients, checks a rejected fifth seat, compares final snapshots for two rounds and verifies a rematch and bot takeover.

```sh
npx wrangler@4.176.0 dev --local --config games/fusefall/wrangler.jsonc --inspector-port 9297
# In a separate terminal
node games/fusefall/room-smoke.ts
```

After editing Rust, rebuild both modules and rerun the focused checks. The optional `--check` command compares a fresh build with the committed files byte for byte. Use the same compiler version (rustc 1.96.0) for that comparison.

```sh
rustup target add wasm32-unknown-unknown
node games/fusefall/compile.ts
node games/fusefall/compile.ts --check
node --test games/fusefall/*.test.ts
node games/fusefall/benchmark.ts 128 90
```

## Simulation and network

One 30 Hz Rust arena uses fixed arrays for four players, twelve bombs and five 13 × 11 grids. Coordinates use 1/256 tile increments. A snapshot is 856 bytes including bot state and the random generator. The module starts with one 64 KiB memory page. Bot searches reuse fixed-size stack buffers. The benchmark simulates 128 rooms for 90 virtual seconds per case by default. It measures local packet processing and simulation. The Worker can read the winner and survivor mask without copying a full frame. The benchmark excludes WebSockets, network latency, rendering, timers and Durable Object overhead.

The room Worker validates the upgrade and assigns a SQLite-backed Garden Durable Object per invite. The server owns input acceptance, seeds, scoring and match transitions. A browser sends a two-byte message on input changes or after 650 ms of silence. Every two simulation steps, the server relays nine bytes per player connection, or 135 bytes per second before protocol overhead. The browser repeats those steps in the same Wasm binary. A second instance replays pending inputs to predict local motion. Ordered delivery is required. Change the WebSocket subprotocol if the simulation or the wire format changes incompatibly.

Lobbies and results can hibernate. Live matches use a timer and expire stale input. The last disconnect clears the match. A Worker restart during a round may close the room. There is no public matchmaking or persistent player identity. Monitor active duration, connections and requests separately from CPU benchmarks.

## Deployment

Deploy the room Worker first, then the arcade. The room Worker only serves `games.franleplant.com/fusefall/room/*`. The live smoke test opens an isolated invite.

```sh
npx wrangler@4.176.0 deploy --config games/fusefall/wrangler.jsonc
npm run build
npx wrangler@4.176.0 deploy
node games/fusefall/room-smoke.ts --live
```
