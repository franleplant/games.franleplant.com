# Ashen Vow

[Play Ashen Vow](https://games.franleplant.com/ashen-vow/) as a fox-masked swordsman on an endless mountain road. You run and swing automatically. Every third cut reaches farther, and critical hits deal double damage. Watch the red warnings to time your counters.

## Four skills

Tap a skill or press its number. **P** or **Escape** pauses the run. **M** toggles sound.

| Key | Skill | Base cooldown | When to use it |
| --- | --- | --- | --- |
| 1 | Dash | 5s | Cut through the pack in the last half-second before impact. A perfect dodge counters the attack, restores 8% of maximum health and halves the cooldown. |
| 2 | Tide | 8s | Stun ordinary foes and soak enemies for four seconds. Each attack you interrupt takes two seconds off Bolt’s remaining cooldown. |
| 3 | Bolt | 9s | Strike the foe with the most health in range and every soaked target. A soaked primary target takes double damage. |
| 4 | Bloom | 13s | Restore 40% of maximum health, block hits and reflect projectiles for two seconds. |

## Scatter a formation

A captain and three allies share one countdown. Time the right counter to scatter all four and earn **4 bonus run XP** on top of the kills. Other attacks can chip away at their health. If you miss the counter, the group strikes once, then leaves all four enemies open to your automatic riposte.

| Warning | How to scatter the group |
| --- | --- |
| Pack leap | Wait for **Dash now**. Cut through the four wolves as they leap. |
| Shield wall | Cast **Tide** during the windup to knock the ogre back through its followers. |
| Lantern barrage | Have **Bloom** active when the shots land, or soak the group with **Tide** and cast **Bolt** before impact. |

## Break the three seals

A gatekeeper’s guard reduces damage and protects the last point of each seal. Break one seal at a time while the boss is exposed. Try **Tide** during the Red Oni’s first slam, then tap **Bolt** within 0.6 seconds to land the lightning before your automatic counterstrike. Each cleared gate restores 25% of maximum health.

When **×2** appears, match the first hit with the right skill to cancel both. If that skill is recharging, defend the first hit with another skill and watch for the second warning.

| Gatekeeper | Region | Attack cycle on the first visit | Counter for ×2 |
| --- | --- | --- | --- |
| Red Oni | Maple Pass | Slam, Fire wave, Rush | Interrupt the windup with **Tide**. |
| River Spirit | Lantern Ford | Spirit orb, Volley, Skyfall | Reflect the first shot with **Bloom**. Skyfall strikes from overhead. |
| Ashen Lord | Snow Keep | Rush, Feint, Fire wave | **Dash** just before impact. During Feint, wait for the retreat and dodge the final lunge. |

On the second circuit, the pass catches a sunshower, fireflies light the ford and an aurora rises over the keep. The two sets of landscapes alternate as the fights get faster. Returning bosses call in reinforcements, change their opening move and chain attacks more often.

## Build your swordsman

**Run levels** raise health and damage immediately. Open **Upgrade** with a tap or **U**. Select a perk by tapping it or pressing **1–3**. Save a choice for later or turn on **Auto-select upgrades** in How to play, Pause or the upgrade menu to take the first option. Try Quickdraw with Wind cut for more frequent sweeping strikes, or pair Flow with Spirit arts to cast more often and deal more damage. Run upgrades reset when the run ends.

**Mastery XP** carries over even if you end a run early. Earn 1 XP per kill and 30 per cleared gate. You start with one skill point and reach eight at 6,000 XP. Open **Skill tree** to strengthen one of the four skills and unlock its two talents. Try learning Bloom and then Renew. Each cast of Bloom will take two seconds off your other cooldowns. Refunds are free. Refunding a skill also returns its talent points. Changes take effect at the start of your next run.

## Local saves

Reload in the same browser to resume from a paused checkpoint. The new road encounters use **journal version 4**. Runs saved in version 3 or earlier cannot resume because the same inputs now lead to different fights. Your **Mastery, talent choices and best distance** carry over in separate saves. Clearing site data removes local progress.

## Development

Use Node.js 24 LTS from the repository root. The regular build uses the checked-in `engine.wasm`. After changing `engine.rs`, install the target once with `rustup target add wasm32-unknown-unknown` and rebuild the module with `node games/ashen-vow/compile.ts` before testing.

```sh
node --test games/ashen-vow/*.test.ts
node games/ashen-vow/balance.ts 24
npm test
npm run build
npm run serve
```

The balance simulation compares ten play styles across the requested number of seeds, with a 30-minute limit per run. Use `idle`, `auto` and `casual` to check low-input play. Compare `spam`, `timed` and `trained` to see how timing and talents affect survival. Compare `optimized` with `pair` to test a Dash and Bloom build using all four skills or just those two. The `patient` and `counters` styles respond to formation and gatekeeper warnings with different builds.

Rust advances combat at 30 ticks per second. TypeScript handles input, rendering, audio and saves. The renderer calculates when each strike reaches its target and shares those timings with the audio engine. Checkpoints replay the seed, starting talents and input journal up to the saved tick. Bump the journal version in `sim.ts` when rules change enough to invalidate replays.

[Local game](http://127.0.0.1:4173/ashen-vow/) · [Characters and combat art](ART.md) · [Hero motion](MOTION_ART.md) · [Enemy animation](FOES_ART.md) · [Interface art](HUD_ART.md) · [Alternate landscapes](SEASONS.md)
