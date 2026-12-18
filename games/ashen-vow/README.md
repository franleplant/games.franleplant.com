# Ashen Vow

Hold the cathedral for as many waves as possible. The knight stays in the center, targets the closest foe and sweeps the sword through nearby enemies. Critical hits deal double damage. A new wave begins every 22 seconds, or once the current Bone King falls if he survives the timer. A king arrives every third wave.

| Key | Spell | Base cooldown | Use |
| --- | --- | --- | --- |
| 1 | Meteor | 7s | Strike up to three groups after a short delay. The first impact targets the king if present. |
| 2 | Frost | 10s | Freeze all current enemies for three seconds. Hits on frozen enemies deal double damage. |
| 3 | Storm | 8s | Lightning strikes up to eight enemies with the most remaining health. |
| 4 | Heal | 14s | Restore 40% of maximum health and block damage for two seconds. |

Tap a spell or press its number. At each level, tap one of three blessings or press 1–3. Auto-pick takes the first randomly drawn blessing at future levels. Change this in How to play or during a pause. P or Escape pauses. M toggles sound.

## Development

Rust owns the combat state, seeded enemy spawns, leveling and upgrades. TypeScript reads the fixed-size WebAssembly view for rendering and audio. A local checkpoint records the seed, elapsed ticks and player inputs. Increment the journal version in `sim.ts` when changing simulation rules in ways that invalidate old replays.

The normal Node.js 24 build uses the checked-in module. After editing `engine.rs`, install the target with `rustup target add wasm32-unknown-unknown` if needed, then run these commands from the repository root.

```sh
node games/ashen-vow/compile.ts
npm test
npm run build
npm run serve
```

[Open the local game](http://127.0.0.1:4173/ashen-vow/) · [Artwork and fonts](ART.md)
