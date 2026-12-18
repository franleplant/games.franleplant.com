# Stormline

Two manta fighters share an electric tether. Sweep it across a formation to cut through several targets at once. Each new crossing deals a burst of damage. Keep both ships moving to charge the tether faster. During a dash the line widens and slings intercepted bullets back at the nearest attacker for five times a normal shot’s damage. At 100%, either pilot can trigger four seconds of Overload to clear hostile shots, protect both ships and amplify the beam.

Each mission has three waves followed by Leviathan. Chain kills within three seconds for up to a 9× multiplier. Tether kills score double. Taking damage breaks the chain. A disabled pilot can still drift toward the other fighter. Stay within 105 world units for up to one second to rescue a wingmate with four hull points. If both ships go down, the mission ends.

| Mission | Score | Rescue |
| --- | --- | --- |
| Breakwater | 1× | Automatic after eight seconds with two hull points, or fly close to rescue |
| Tempest | 1.5× | Same, with more enemies and faster projectiles |
| Abyss | 2× | Proximity rescue only, including between waves |

## Local play

Use Node.js 24 LTS. From the arcade root, install the locked dependencies if necessary, then run the build and static server.

```sh
npm ci
npm test
npm run build
npm run serve
```

Open [Stormline](http://127.0.0.1:4173/stormline/) and choose **Solo flight** for a local match with a computer wingmate. The checked-in `engine.wasm` is bundled into the game.

For online play, run a second terminal from the arcade root.

```sh
cd games/stormline
npx wrangler@4.176.0 dev --local --config wrangler.jsonc --inspector-port 9296
```

Choose **Play online** and **Create room**, then open the invite in another browser window on the same computer. Both pilots must choose **Ready**. Rooms listen on port 8796 during development. From the root, exercise the actual WebSocket client and Worker with `node games/stormline/room-smoke.ts --rematch`. Omit `--rematch` for the shorter test.

## How it works

- `engine.rs` simulates movement, steering, weapons, waves, scoring and rescues at 60 ticks per second. Each game owns one WebAssembly instance. `sim.ts` exposes input, binary snapshots and interpolation. The networked client sends only movement and two action buttons during play.
- `worker.ts` validates upgrades and routes each six-character invite to a two-seat Squadron Durable Object. The first character encodes the host's mission. The server advances three ticks per update and sends the same binary snapshot to both pilots 20 times per second. `network.ts` smooths motion by matching entity IDs between snapshots.
- Rooms are temporary. Anyone with the invite can occupy the open seat. Leaving or reloading ends the room. A rematch needs both pilots' votes. The lobby and results expire after three minutes and can hibernate between messages. In combat the server releases stale controls after half a second and closes the room after 15 seconds without a pilot's input packets.
- To rebuild after editing Rust, install the target with `rustup target add wasm32-unknown-unknown` and run `node games/stormline/compile.ts` from the root. Keep the binary in sync with the source. Run `node --test games/stormline/*.test.ts` for the focused checks. The [art notes](ART.md) document the assets.

## Deployment

Deploy the room backend first, then publish the arcade build through its own Worker from the repository root. The room Worker handles only `games.franleplant.com/stormline/room/*`. It has a SQLite-backed Durable Object binding. Active games use timers and live WebSockets, so monitor Durable Object requests and duration as traffic increases.

```sh
npx wrangler@4.176.0 deploy --config games/stormline/wrangler.jsonc
npm run build
npx wrangler@4.176.0 deploy
node games/stormline/room-smoke.ts --live --rematch
```

The live test creates a temporary room and verifies both clients, rematch and shutdown. For a different host, update the route and `ARCADE_ORIGIN` together.
