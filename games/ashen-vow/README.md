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

## Break the three seals

A gatekeeper’s guard reduces damage and protects the last point of each seal. Break one seal at a time while the boss is exposed. Try **Tide** during the Red Oni’s first slam, then tap **Bolt** within 0.6 seconds to land the lightning before your automatic counterstrike. Each cleared gate restores 25% of maximum health.

On the second circuit, the pass catches a sunshower, fireflies light the ford and an aurora rises over the keep. The two sets of landscapes alternate as the fights get faster. Returning bosses call in reinforcements and start chaining attacks. When **×2** appears, match the first hit with the right skill to cancel both.

| Gatekeeper | Region | Counter for ×2 |
| --- | --- | --- |
| Red Oni | Maple Pass | Interrupt the windup with Tide. |
| River Spirit | Lantern Ford | Reflect the first shot with Bloom. |
| Ashen Lord | Snow Keep | Dash just before the first hit lands. |

If that skill is recharging, defend the first hit with another skill and watch for the second warning.

## Build your swordsman

**Run levels** raise health and damage immediately. Open **Upgrade** with a tap or **U**. Select a perk by tapping it or pressing **1–3**. Save a choice for later or turn on **Auto-select upgrades** in How to play, Pause or the upgrade menu to take the first option. Try Quickdraw with Wind cut for more frequent sweeping strikes, or pair Flow with Spirit arts to cast more often and deal more damage. Run upgrades reset when the run ends.

**Mastery XP** carries over even if you end a run early. Earn 1 XP per kill and 30 per cleared gate. You start with one skill point and reach eight at 6,000 XP. Open **Skill tree** to strengthen one of the four skills and unlock its two talents. Try learning Bloom and then Renew. Each cast of Bloom will take two seconds off your other cooldowns. Refunds are free. Refunding a skill also returns its talent points. Changes take effect at the start of your next run.

## Local saves

Reload in the same browser to resume from a paused checkpoint. Mastery and your best distance are saved separately. Version 3 keeps your best distance from version 2, but version 2 road runs cannot resume. Clearing site data removes local progress.

## Development

Use Node.js 24 LTS from the repository root. The regular build uses the checked-in `engine.wasm`. After changing `engine.rs`, install the target once with `rustup target add wasm32-unknown-unknown` and rebuild the module with `node games/ashen-vow/compile.ts` before testing.

```sh
node --test games/ashen-vow/*.test.ts
node games/ashen-vow/balance.ts 24
npm test
npm run build
npm run serve
```

The balance simulation compares seven play styles across the requested number of seeds, with a 30-minute limit per run. Rust advances combat at 30 ticks per second. TypeScript handles input, rendering, audio and saves. Checkpoints replay the seed, starting talents and input journal up to the saved tick. Bump the journal version in `sim.ts` when rules change enough to invalidate replays.

[Local game](http://127.0.0.1:4173/ashen-vow/) · [Characters and combat art](ART.md) · [Interface art](HUD_ART.md) · [Alternate landscapes](SEASONS.md)
