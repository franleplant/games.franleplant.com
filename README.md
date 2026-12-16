# Sky Rush

Open `index.html` in a browser with WebGL 2. All code, fonts, sounds and scenery run locally. The game needs no server or internet connection.

Race through the gold rings over Palm Bay, Ember Coast and Starfall Isles. Hit the center for a bigger boost refill. Each miss costs three seconds. The game stores your best time per course in the current browser when local storage is available.

| Action          | Controls                                        |
| --------------- | ----------------------------------------------- |
| Turn            | A and D, left and right arrows or drag sideways |
| Climb           | S, down arrow or drag down                      |
| Dive            | W, up arrow or drag up                          |
| Boost           | Hold Space or the lightning button              |
| Pause or resume | Escape or P                                     |
| Restart         | R during a race                                 |
| Mute            | M                                               |
| Full screen     | F where supported                               |

## Development

Use Node.js 22 or later. Run `npm ci`, then `npm test` to check the courses and scoring. After editing `src/`, run `npm run build` to regenerate the standalone `index.html`.

Three.js provides the WebGL renderer. The typefaces are Changa One and Barlow. The bundled HTML includes the dependency licenses.
