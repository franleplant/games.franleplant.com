# Bump Bay

A two-player, simultaneous-turn game for Franleplant Arcade. Tango and Finn try to bump each other off a shrinking wooden raft. First to three points wins. The browser can also run a practice match against a local CPU.

## Local review

Use Node 24 LTS. From the arcade root, with the root dependencies installed, run the following commands.

```sh
nvm use
npm test
npm run build
npm run serve
```

In a second terminal, start the local room server from this game's directory. This selects the game's Worker and isolates its local Wrangler state. There is no need to log in.

```sh
cd games/bump-bay
nvm use 24
npx wrangler@4.174.0 dev --local --config wrangler.jsonc --inspector-port 9294
```

Open [Bump Bay](http://127.0.0.1:4173/bump-bay/) in one browser and choose **Create room**. Open the invite URL in a second browser or use **Join** with the six-character code. A private window works too. The local page and WebSocket both use loopback, so these links work on the same computer. Practice works with just the static site.

Aim by tapping or dragging toward your target. The farther you aim, the harder the shot. Fine-tune with the power slider, then choose **Lock in**. Keyboard controls are left and right to rotate, Shift for finer turns, up and down to adjust power, and Space or Enter to lock. Both choices are revealed together. Yellow buoys reflect shots. A float falls when its center crosses the rim. If both survive, the raft shrinks to the dashed circle. A double fall draws the round. After five shots, the closest survivor to the center scores unless both are equally close.

## How the rooms work

- The arcade's existing build reads `game.json`, bundles `main.ts` and `styles.css`, and copies the cover. The Worker is a separate entry point in `worker.ts`.
- A browser generates a random room code and a private 128-bit seat key. The invite contains only the code. The handshake supplies the key in the WebSocket subprotocol header, so avoid logging those headers. The Worker checks the origin and handshake, then routes a code to one `Bay` Durable Object.
- A room has two seats. The server validates and locks one bounded vector per seat per turn. The other player sees readiness only. Once both submit, the server simulates both shots with `game.ts`, advances the score and broadcasts both choices and the authoritative state. The clients replay the same fixed steps for animation. Clients cannot submit scores. Both players must accept a rematch.
- The Hibernation API stores room state on the two sockets with `serializeAttachment`. There are no database writes, polling, alarms or server timers. A tab can resume with its session storage key while the other socket remains connected. Closing both sockets, explicitly leaving, or restarting the local Worker can end the room. Waiting alone in the lobby and refreshing can lose the room. No account, public matchmaking, spectators or turn timeout. For a stalled opponent, leave and create a new room.
- Run `node --test games/bump-bay/game.test.ts` from the repository root for just the game and protocol tests. To check the network manually, lock in on one client, refresh it while the other stays connected, then lock on the second client. Verify scores agree after each shot, a third browser cannot join, and a mutual rematch resets the stars.

## Production

Run `npx wrangler@4 deploy` in this directory to release `bump-bay-rooms` when its backend changes. The Worker uses SQLite-backed Durable Objects and handles only the [Cloudflare route](https://developers.cloudflare.com/workers/configuration/routing/routes/) for `games.franleplant.com/bump-bay/room/*`. The arcade's custom domain serves the rest of the site. Publish the static game separately from the repo root. For another hostname, adjust the route and `ARCADE_ORIGIN` together.

### Free plan assumptions

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) include 100,000 requests per day and 10 ms CPU per HTTP request. The entry Worker validates and forwards a handshake. No game simulation runs there.
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) allows SQLite-backed objects on Free. The daily allowances include 100,000 requests and 13,000 GB-s. An upgrade counts as a request, incoming messages use a 20:1 billing ratio, and outgoing messages are free. A normal match needs two connections and two submissions per shot.
- [Hibernating WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) keep idle rooms eligible for hibernation between moves. The Worker uses no paid add-ons. Free quotas are shared across the account and can be exhausted. Invite codes provide casual access only. Review traffic, abuse controls and available quotas before a public launch.
