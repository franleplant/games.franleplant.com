# Ashen Vow

The swordsman runs and swings automatically. Every third cut catches enemies farther down the road. Critical hits deal double damage. Defeat the Red Oni at Maple Pass, the River Spirit at Lantern Ford and the Ashen Lord at Snow Keep. Each gate restores a quarter of your health. The road loops with stronger enemies until you fall.

| Key | Skill | Base cooldown | Effect |
| --- | --- | --- | --- |
| 1 | Dash | 5s | Surge forward, hit the pack and dodge attacks during the dash. |
| 2 | Tide | 8s | Knock back, stun and soak enemies. Each red warning you interrupt takes two seconds off Bolt's remaining cooldown. |
| 3 | Bolt | 9s | Strike the enemy with the most health and every soaked enemy. A soaked primary target takes double damage. |
| 4 | Bloom | 13s | Recover 40% of maximum health and block damage for two seconds. |

Tap Upgrade or press U at any time after leveling up. Pick one of three upgrades with a tap or keys 1–3. Each level gives you health and damage immediately and saves your choice until you spend it. Auto-select takes the first random option. Enable it in How to play, Pause or the upgrade menu. P or Escape pauses and M toggles sound.

## Development

Rust runs combat, wave generation, leveling and upgrade selection at 30 steps per second. TypeScript reads the WebAssembly state and events for the canvas renderer, input, audio and menus. The local checkpoint records a seed, elapsed ticks and an input journal. Bump the journal version in `sim.ts` if a rules change invalidates replays. The road uses separate saves and distance records from the retired arena.

The regular Node.js 24 build uses the checked-in WebAssembly module. After editing `engine.rs`, install the target with `rustup target add wasm32-unknown-unknown` if needed, then run these commands from the repository root.

```sh
node games/ashen-vow/compile.ts
npm test
npm run build
npm run serve
```

[Open the local game](http://127.0.0.1:4173/ashen-vow/) · [Artwork and generation prompts](ART.md)
