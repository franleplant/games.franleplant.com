# Wake Riot

An offline offshore powerboat racer built for the Franleplant Arcade. The gallery cover is a gameplay capture of The Narrows.

## Play

Auto throttle pushes the boat forward. Use A/D or the lateral arrow keys to guide the bow. Release to straighten. Hold S or Down to brake for tighter turns. W, Up or Space fires turbo. On a phone or trackpad, hold and drag sideways anywhere on the race view, pull down to brake and swipe up to fire. The on-screen Turbo button supports a second finger. P or Escape pauses, R restarts, M toggles audio and F requests full screen where available.

A white V marks each rival’s wake. Draft inside it to build charge or cross its edge at speed to jump. Orange launch ramps give more airtime. Fire turbo in flight to link a landing and earn 30% extra charge. Wait until the bow drops to add another 0.7 seconds to the burst. Impacts with striped moorings and the outer boundary cost speed and cut turbo.

## Events

- World Tour awards a star each for finishing, reaching the podium, winning and meeting the course challenge. They accumulate across attempts. Finish each course to open the next, with 6 stars for Iron Harbor and 14 for Sunspire. Check the garage for paint and hull unlocks.
- Time Trial offers every circuit from the start. Race one lap against the best local ghost.
- Daily Tide runs two mirrored laps with a fixed boat, sea state and ramp layout for the UTC day.
- Open Replay from results to scrub the field, change playback speed or cycle through Chase, Sweep and Bow. Space pauses playback, C switches cameras and Escape returns to results.

## Development

Use Node 24. Run `npm test` and `npm run build` at the arcade root. Run `npm run serve` to open `/wake-riot/` on the local server. WebGL 2 is required. All scenery, geometry, sky textures, water, music and effects are generated locally. Three.js and Barlow come from the arcade build.

The fixed 100 Hz simulation in `race.ts` runs in arc-length and lateral coordinates on smoothed closed splines. The steering assist follows the course tangent. The helm, sideways momentum, water drag, curvature, collisions, slipstream and ballistic landings govern the racing line. Rivals drive with the same input interface and a look-ahead pilot. No opponent speed scales with player position.

Race tapes sample all boats at 10 Hz. A separate display race reconstructs the wake history when seeking. Full tapes live in memory until the next race. The localStorage key `wake-riot.1` holds progression, settings and the best solo ghosts. All play works without persistent storage.
