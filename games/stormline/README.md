# Stormline

Two fighters share an electric tether. Sweep it across a formation to cut through several targets at once. Each new crossing deals a burst of damage. Keep both ships moving to charge the tether faster. During a dash the line widens and slings intercepted bullets back at the nearest attacker. At 100%, either pilot can trigger four seconds of Overload to clear hostile shots, protect both ships and amplify the beam.

Each mission has three waves and a guardian. Chain kills within three seconds for up to a 9× multiplier. Tether kills score double. Taking damage breaks the chain. A disabled pilot can still drift toward the other fighter. Stay within 105 world units for up to one second to rescue a wingmate with four hull points. If both ships go down, the mission ends.

## The Lightkeepers

Play all 12 chapters with a computer wingmate or a second pilot. Select any chapter from the four acts. The campaign remembers your next chapter when you win. The final encounter leads to two playable radio epilogues. Select either response to hear its ending. A second pilot can choose independently.

| Objective | Flight plan |
| --- | --- |
| Light | Hold the line over each buoy for 1.4 seconds. Partial progress stays when the line slips. |
| Escort | Stop marked rammers. Hold the line across the moving beacon to repair it. |
| Intercept | Cut down marked runners before they leave the far side. Four escapes end the flight. |
| Survive | Compensate for the current and leave red circles before they detonate. |
| Return fire | Dash into a volley to return it. Save Overload until after the return. |
| Hunt | Defeat the guardian before both fighters go down. Sweep back across Bastion to break its armor. |

Choose Manta for a balanced cannon, Kestrel for fast dashes, Trident for spread fire, Lance for piercing shots, Lifeline for repairs or Tempest for chain lightning. In solo play you can equip the CPU independently. In online rooms each pilot chooses before voting Ready.

Switch **Normal** to **Storm** on the campaign map for stronger crosscurrents, extra salvos, reinforcement waves, depth charges along the wire and a 1.5× score multiplier. If both pilots dash within 0.6 seconds, the line deals double damage for 0.6 seconds and earns 20 charge outside Overload. A computer wingmate follows a dash when available.

Earn medals for victory, finishing with both hulls at three points or better and winning at rank A or S. The 72 medals across both difficulties unlock six new contrails. Records, streaks, kit preferences and ending choices stay in this browser. Reloading ends the current sortie.

## Online play

Choose **Play online → Find a pilot** for a public daily patrol. The normal chapter rotates at midnight UTC. Search lasts up to 60 seconds. Switching to **Fly with CPU** cancels the search. A victory on that day's chapter also counts from solo or private play. The daily streak counts one victory per UTC day and keeps the day's best winning score.

For private play select **Create room** from the online screen. Share the link or six-character code with your partner. Both choose **Ready**. After a win, vote together to replay or advance in the same room. A pilot can change the vote if the pilots disagree.

## Arcade flights

The title screen arrows select one of three standalone Leviathan runs.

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

Rooms listen on port 8796 during development. Exercise the WebSocket client and Worker from the root.

```sh
node games/stormline/room-smoke.ts --rematch
node games/stormline/room-smoke.ts --campaign --legacy
node games/stormline/room-smoke.ts --storm
node games/stormline/daily-smoke.ts
```

## How it works

- `engine.rs` and `campaign.rs` simulate movement, steering, weapons, waves, scoring and rescues at 60 ticks per second. Each game owns one WebAssembly instance. `sim.ts` exposes input, binary snapshots and interpolation. The networked client sends only movement and two action buttons during play.
- `story.ts` contains the script and subtitles. `radio.mp3` contains 99 individually encoded voice clips. `cues.ts` maps each line to its byte range. The four synthetic voices were rendered locally with Kokoro 82M v1.0 using af_heart, am_michael, bf_emma and bm_george, with radio equalization, compression and an echo for Eclipse. The game decodes one line at a time.
- The DailyQueue Durable Object pairs waiting sockets and issues one-time seat tokens. Public rooms use a separate namespace of IDs. The queue holds no persistent player profiles. A server restart can interrupt an active search. Test the queue with an isolated Worker so scripted clients never join a real player.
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
node games/stormline/room-smoke.ts --live --campaign
node games/stormline/room-smoke.ts --live --storm
```

The live test creates a temporary room and verifies both clients, rematch and shutdown. For a different host, update the route and `ARCADE_ORIGIN` together.
