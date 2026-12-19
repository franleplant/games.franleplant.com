# Chain of Thought simulation and character review

Run from the arcade root with Node 24. Ordinary arcade builds embed the checked-in `engine.wasm` alongside the Three.js game. Rebuild that binary after changing any of the three Rust source files. The compiler uses the standard `wasm32-unknown-unknown` target and the kernels need no third-party crates.

```sh
rustc --edition 2021 --test games/chain-of-thought/engine.rs -o /tmp/cot-engine-tests
/tmp/cot-engine-tests
node games/chain-of-thought/compile.ts
node --test games/chain-of-thought/*.test.ts
npm test
npm run build
```

## Simulation boundary

`FightClock` consumes elapsed game time in 1/120 s increments, carrying any remainder. Position samples remain separate from authoritative combat state. The camera and actors can render between samples. The presentation clock continues through a blade bind while damage and movement wait out hitstop.

`Fight` owns the journey, encounter graph, queue, progression, effects and persistent combat state. The Rust kernels handle the numerical step, movement, approach and spacing, normal attack transitions, parry eligibility, hit timing, damage, chains, projectile sweeps, Fox beat selection and the committed paths of all three bosses. TypeScript runs the encounter-specific transitions and consequences including breaches, warnings, echoes and phase changes. A telegraph and its hit test share the same target.

`engine.ts` installs one module and maps one page of linear memory. The strike and movement packet, the 64 opponent rows and the eight limb rows are synchronous scratch space. Read outputs before dispatching more actions. Neither replay state nor pointers to JavaScript objects live in these arrays. A frame sends all the limbs of one fighter together. Distinct pose and corrective passes reuse the same palette. Bump the exported version and check both sides of the boundary if offsets change.

## Character assembly

* `poses.ts` and `flow.ts` author the key poses, gaze, grip, recoil, strike arcs and handoffs. `footwork.ts` carries velocity through transitions and tracks the stance and contact points.
* `tendon.rs` solves the two-segment chains, transports elbow poles and samples projected limb extension, hinge compression, muscle scale and damped coat motion. `weave.ts` binds deformable meshes to a per-actor Three.js skeleton. Hard parts stay attached to their joint pivots. The contact and grip targets govern the visible weapon.
* The coat edges and embroidery share weights with the fabric. The Fox has a separate crest and a curved, volumetric tail fan. Stormcoil uses continuous arm surfaces and procedural neck and talon controls. The Architect uses six independent shoulder and blade chains, morphing grips, articulated boots and layered vestments.
* `lighting.ts` uses tinted specular response, Fresnel highlights, projected contact shadows and material detail from the procedural atlas. Wisps, cloth, sparks, sound and camera effects remain on the presentation side. The portrait renderer reuses one floor reflection on steady shots. Stormcoil also reduces geometry in portrait.

## Repeatable checks

For a comparison with the last pre-migration engine, give the tools a **trusted** earlier source tree. Both versions run locally. The lab produces a standalone HTML file with an orbit camera, joint close-ups, a scrubber, playback speed, paired views, normal and weight shading, estimated balance and skeleton overlays. Its scripted inputs, character poses and materials come from the game. Use Photo mode to check the in-game environment.

```sh
git worktree add --detach /tmp/cot-before 2334c11
node tools/cot-compare.ts /tmp/cot-before
node tools/cot-lab.ts /tmp/cot-before
node tools/cot-review.ts fox frames=74,77,213,300,535
node tools/cot-review.ts architect frames=273,305,517,778,879
node tools/cot-review.ts tempest phone frames=452,512,621
node tools/cot-profile.ts all before=/tmp/cot-before frames=240
```

The review and profiling tools use Chrome and Playwright Core. Set `PLAYWRIGHT` to its absolute `index.mjs` path when installed outside this checkout. The comparison script streams identical actions into both engines and checks gameplay after each tick. The seven shorter regression traces are captured at 120 Hz from the pre-migration simulator.

Motion review skips GPU work between requested screenshots. Its contact gaps use weapon segments and body axes. Sole slip is a heuristic for low, weight-bearing feet. Floor checks inspect selected meshes. Flagged frames need visual inspection. Use the profiler for wall-clock presentation, rendering costs and memory, including both world and mirror passes. Portrait measurements on a desktop GPU only validate that viewport and input layout.
