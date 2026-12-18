# Riftwing

[Play locally](http://127.0.0.1:4173/riftwing/) after starting the arcade with `npm run serve`. The generated `site/riftwing/index.html` also works offline in a WebGL 2 browser.

Keep the white sight on an orange diamond to fire. Roll to evade a hit. Pulse clears flak and briefly shields the fighter. Pulse while locked for extra damage, or wait for the gold **Counter** cue to reflect damage through armour.

| Input | Fly | Roll | Pulse |
| --- | --- | --- | --- |
| Keyboard | WASD or arrows, hold C for fine steering | Shift | Space |
| Mouse | Move to steer | Left click | Right click |
| Touch | Drag anywhere on the scene | Tap Roll | Tap Pulse |
| Standard gamepad | Left stick or D-pad, hold RB for fine steering | B or LT | A or RT |

Press P, Escape or the controller Menu button to pause. **Flight controls** in the pause menu or on the title screen lets you tune steering, invert pitch, adjust the controller dead zone and steady the camera. Mouse Stick mode uses a drag to steer and Shift to roll. Settings are saved on the device.

## Campaign

Each launch picks one of six routes. The routes change the relay paths, bomber formations, mine openings and carrier movement. After a flight, retry the same route to learn its patterns or choose a different one.

**Overdrive** rewards precision. Pass through the gold center of a gate, skim a volley, roll at the last moment or counter to earn a cell. Fill all three and the next lock adds one point of cannon damage per tick for four seconds. Charged cells carry through a refit.

| Sector | Approach | Carrier |
| --- | --- | --- |
| Ember Strait | Fly through six cyan relays. Each one shortens the Pulse cooldown. | Kestrel opens its shields after firing a fan of flak. |
| Glass Reach | Intercept three bomber pairs. Clear a pair early and fly through the supply crate to repair and recharge. | Break both of Viper’s guns to open its core. The left predicts your movement and the right fires a spread. Choose which one to silence first. |
| Ash Divide | Steer through the gold gap in each mine wall. Roll through a mine if you miss the gap. | Leviathan marks a lane before firing. Below half health it fires crossing beams through the core’s path. |

Four successful passes or interceptions earn a medal, one repair and 1,500 points. After each approach, choose one of three upgrades with the pointer or keys 1–3. Upgrades last through the end of the flight. Gates, supply pickups, kills and counters build a chain up to ×5. Cannon and Pulse hits earn points for damage dealt. Carrier kills award bonuses for speed and avoiding hits.

**Flight log** tracks three medals per sector for the approach, carrier and a no-hit clear. Five medals or a victory unlocks the Wraith. It trades two hull segments for 50% more base cannon damage. A saved flight includes refits, current targets, active hazards and pending upgrade decisions.

Defeat Leviathan to unlock **Elite** in Flight log. Expect shorter approaches, tighter gates, heavier flak and crossing beams from the start of the final battle. Elite has a separate high score.

## Comparing engines

Choose **Benchmark** and set the swarm size and render scale. **Run comparison** tests both engines on a fixed reference fight independent of your campaign loadout. **Mission engine** selects which implementation runs when you fly. If WebAssembly is unavailable, the game falls back to JavaScript and disables comparison.

[campaign.ts](campaign.ts) coordinates the same objectives, refits and enemy patterns for both engines. The engine handles steering, lock, cannon and Pulse damage, projectile motion, impacts and drone movement. Each campaign dive resolves against the marked circle on the flight plane, keeping difficulty consistent across swarm sizes.

A direct link such as [the million-drone test](http://127.0.0.1:4173/riftwing/?benchmark=1048576) automatically runs the comparison unless there is a saved flight to resume. Supported counts are 2048, 16384, 65536, 262144 and 1048576. Start small on phones. The game defaults to 2,048 drones at 75% render scale for coarse pointers and 16,384 at 100% elsewhere. The base resolution caps device scale at 2× and the pixel budget at 2.6 megapixels before applying the selected multiplier.

Keep the browser in the foreground and the window size fixed. Run several trials. Compare engines at the same resolution and swarm size. The benchmark stops if the window changes size or loses focus.

- Each comparison runs four passes in Wasm, JS, JS, Wasm order. A deterministic pilot flies the same encounter from a fresh state. The benchmark checks the last complete state from each engine, including every active drone.
- Each pass warms up for 64 ticks, times 96 more ticks in batches, then renders 90 frames at one tick per frame. The CPU measurement includes the scripted input, engine call and simulation. Batching reduces the effect of browser clock precision, which still matters for small swarms.
- FPS uses elapsed time between animation callbacks. The p95 frame time is the 95th percentile of those intervals. Both include scheduling, presentation limits and the shared Three.js/WebGL 2 renderer. They do not measure GPU time directly. Live play advances a fixed 60 ticks per second and may perform multiple ticks per frame.
- The game stores scores and a small checkpoint locally. A reload restores the pilot, carrier, shots and swarm leaders. Individual drone positions regenerate to keep the save small.

## Overdrive update on Apple M4 Pro

Two local Chrome comparisons at 1320 × 780 with 1,048,576 drones produced identical final states in both engines. The Rust simulation took 2.490 and 2.442 ms per tick. JavaScript took 3.428 and 3.480 ms. Both reached 60 FPS in both runs. These are short reference encounters using the updated renderer. Campaign frame rates and physical phone performance may differ.

## Original release measurements on Apple M4 Pro

The million-drone rows report medians of three comparisons per browser. The 16,384-drone rows are single reference runs. The iOS simulator uses the Mac's hardware. Physical phone performance, power use and thermal throttling remain unmeasured.

| Browser and render size | Drones | Engine | Mean ms/tick | FPS | p95 frame ms |
| --- | ---: | --- | ---: | ---: | ---: |
| Headless Chrome 159, Metal, 1440 × 900 | 16,384 | Rust/Wasm | 0.121 | 60.0 | 17.3 |
| | 16,384 | JavaScript | 0.183 | 60.0 | 17.1 |
| | 1,048,576 | Rust/Wasm | 2.710 | 60.0 | 16.8 |
| | 1,048,576 | JavaScript | 3.605 | 60.0 | 16.8 |
| iPhone 17 simulator, iOS 26 Safari, 603 × 1071 | 16,384 | Rust/Wasm | 0.089 | 58.7 | 17.0 |
| | 16,384 | JavaScript | 0.193 | 60.0 | 17.0 |
| | 1,048,576 | Rust/Wasm | 2.453 | 60.0 | 19.0 |
| | 1,048,576 | JavaScript | 4.839 | 39.1 | 72.0 |

At maximum load Wasm used about 25% less simulation time on Chrome. Both stayed at 60 FPS there. In simulated Safari, the same load showed a larger gap in both simulation time and frame rate. These are short runs on one host. Each engine uses the same graphics code and uploads the same amount of data, so the FPS gap alone cannot identify the bottleneck.

## Engineering

[engine.rs](engine.rs) implements the Rust simulation. [sim.ts](sim.ts) contains the equivalent TypeScript implementation, the memory layout and initial conditions. Both update signed 32-bit state in centimetres, including movement, targeting, flak, damage, swarm steering, collisions and stage progression. The renderer reads the active engine's typed array and uploads the interleaved swarm buffer in one draw. At maximum load the drone data alone takes 24 MiB per engine.

The arcade build embeds [engine.wasm](engine.wasm) directly in the game page. Generate it from the root after editing Rust. The only Rust dependency is the target installed by rustup.

```sh
rustup target add wasm32-unknown-unknown
npm run build:wasm
npm test
npm run build
```

The tests exercise the shipped module against JavaScript, including a complete win, defeat, pulse, maximum allocation and the four-pass benchmark. Use Node.js 24 LTS for the build and tests. Rust 1.96.0 produced the bundled module.

## Art

[cover.jpg](cover.jpg) is a capture of the in-engine scene. The fighter, carriers, towers and cliffs use procedural geometry. The water, lighting, pulses and swarms use real-time shaders. The distant [sky.jpg](sky.jpg) is a JPEG export from the built-in image generation tool. The generation prompt was

> Create a cinematic 2048x1152 landscape sky texture for an original AAA science fiction fighter game. Only a panoramic distant environment, full bleed. From high above a vast ocean, looking level straight at a far horizon exactly 78 percent down the frame. An enormous pale cyan and charcoal blue cratered crescent moon with a brilliant thin ivory rim hangs in the upper right sky, center roughly x64% y38%, diameter 46% of image height. A fine luminous dusty diagonal planetary ring cuts across the moon. A small bright setting sun near the horizon at x57% pours rich tangerine and golden light through sundrenched billowing clouds, contrasting with deep petrol blue, cobalt and teal high sky. Scattered stars. Epic volumetric cloud banks at far edges, delicately detailed wispy clouds stretching diagonally, breathtaking realistic lighting and dramatic atmospheric perspective. Left side is mostly dark blue clouds. Thin distant jagged mountain silhouettes dissolving into gold mist at the very bottom of sky, below them a flat ocean. Luxurious widescreen adventure movie VFX matte painting, high clarity. Absolutely no foreground, no aircraft, no spacecraft, no figures, no UI, no typography, no lettering, no borders.
