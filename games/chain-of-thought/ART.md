# Chain of Thought artwork

The original cover, painted landscapes, first three portraits and first eight relics use OpenAI's built-in image generation tool. The game renders the characters, rooftop, lighting, weather and combat effects in real time. The two new portraits use the playable rigs, and the second act's relics are drawn from individual vector paths.

## Act II

`sovereigns.jpg` pairs Veil Moth and Bell Warden. Each portrait uses the fighter's guard pose with a close camera aimed at the head, two directional lights and a pass that adds ink contours and brush strokes. `talismans.jpg` holds ten gilded seals, arranged in campaign order from Phoenix Ash through Falling Star.

To refresh these two sheets from the repository root, use Node 24 and Chrome. Set `PLAYWRIGHT` to your local `playwright-core/index.mjs` if needed.

```sh
node tools/cot-portraits.ts
node tools/cot-relics.ts
```

The stage ornaments and floor seals live in [shrines.ts](shrines.ts). They share the temple's existing geometry batches, wind animation and reflection pass. [rooftop.ts](rooftop.ts) lights the stages and reuses the original sky paintings. Check the new scenery in both landscape and portrait using `node tools/cot-review.ts moth frames=130,250` and `node tools/cot-review.ts warden phone frames=130,250`.

## Reviewing the boss models

See [the simulation and rig guide](RIG.md) for the 3D inspection lab, the original-engine comparison, Rust build steps and performance measurements.

During a fight, press V or choose Photo mode from Pause. The scene freezes at the current pose. Cycle through the scene, the ronin and the boss. Drag to orbit, use the wheel or zoom buttons to check details and save a PNG without the interface.

For repeatable motion checks, run the following commands from the repository root with Node 24, Chrome and Playwright Core. If Playwright Core is installed elsewhere, set `PLAYWRIGHT` to its absolute `index.mjs` path.

```sh
node tools/cot-review.ts tempest
node tools/cot-review.ts architect phone
node tools/cot-review.ts architect frames=558,609,681,684
```

The first run gives the frame numbers for each move. Repeat with `frames=` to capture anticipation, impact and recovery on either side of a cue. The temporary directory also holds a JSON trace of the projected heads, sword reach, facing, camera and combat events. Look for turns in a single frame, a head crossing the HUD and the player vanishing behind the opponent. The driver advances the simulation at 60 Hz and skips drawing between captures. Measure playback performance separately in a real browser.

## Title and arcade cover

`cover.jpg`

Original atmospheric game cover art for a fantasy world, painted as a masterful fine art Japanese sumi-e ink wash and vermilion screen print on creamy ivory washi paper, cinematic 16:9 landscape. A huge vermilion sun behind the windblown figure of an adult ronin with his back turned toward the viewer, looking left over his shoulder. He wears an intricately woven wide conical black straw hat, a beautiful black and gold lacquer mask, dark layered ink-blue robes and delicate engraved ivory shoulder armor with gold cords. One fine red slit of light under the brim. A gorgeous broad flowing red scarf streams off the RIGHT edge. A traditional sheathed sword hangs at his hip. Dynamic calligraphic ink strokes, loose ink flecks like a flock of wild birds, gestural dry black gouache and striking red paint for the scarf; detailed graphic-novel costume rendering. Position matters: all the rich dark artwork and the big red sun in the RIGHT half. The ronin's head centered at x 73 percent, y 30 percent, seen from waist up. Leftmost 45% of picture is tranquil light ivory paper negative space for menu typography to be added later. Distant pale grey ink mountains and tiny pagoda in drifting mist low at the bottom. Striking and beautiful. No lettering, no symbols, no type, no border, no logos.

## Duel portraits

`rivals.jpg`

A single wide 2:1 texture atlas of TWO SQUARE illustrations adjacent edge to edge, equally sized with exact dividing line down center and NO border or spacing. For the boss selection screen of an original prestige dark samurai action game. Two separate gorgeous confrontational portraits facing the viewer, finely detailed hand-painted Japanese ink, thick dry brush strokes, mature inked graphic novel linework with gilded metallic textures, gouache on black paper, luminous elemental flares and strokes, scratched paint, visceral mood, elegant aggressive shape design. NO text, symbols, UI, lettering or borders. LEFT SQUARE: an awe-inspiring enormous snarling supernatural Japanese storm dragon's HEAD twisting out of dark teal swirling clouds, mechanical ivory and dark turquoise dragon scales edged in gold, long gold branch horns, screaming jaws bristling with long gold teeth, pale cyan glowing lightning flowing between whiskers, wild flaring turquoise mane. RIGHT SQUARE: menacing mysterious divine Japanese six-armed mechanical samurai guardian god, huge central antique golden serene mask with blazing golden eye slits, layered splendid black armor atop body, heavy braided dark cords, slender golden swords fanned out by its six raised arms, a gigantic ornamental ancient golden solar halo, flying cinders and smoke against a dark black background, fireburst dry paint streaks surrounding it. Very strong symmetry. Both boss faces at y=40 percent in each square perfectly centered horizontally within their own halves. Their eyes must be visible at small size, dramatic lighting. The bottom 23 percent of each square naturally fades into black smoke. Exactly two separate giant illustrated boss portraits only.

## Distant skyline

`skyline.jpg`

An original lavish widescreen 16:9 background illustration for a stylized action game. Exquisite Japanese sumi ink on warm cream rice paper, controlled ink splatter and dry brush strokes mixed with detailed painted medieval Japan and a restrained science fiction twist. A brilliant, graphic vermilion red perfectly circular sun high in the sky at exactly x50% and y14% of the entire image. Sun diameter 22% of canvas HEIGHT. Clouds of warm ivory fog. Dramatic silhouette of a black traditional Japanese pagoda at upper left and another at upper right, distant spires, red pinprick lanterns and pylons with delicate cables and long high bridges disappearing into layered ink-wash mist and very distant pale shadowy mountains. Wild old dark gnarly tree trunks with dense red maple branches and vivid red leaves frame both side edges and curl along the upper corners, framing the light ivory and red sky. Some tiny black birds crossing the sun. Breathless autumn beauty. Critical layout: all scenery including the red sun and temple silhouettes must be visible in the UPPER QUARTER of the frame; the lower three quarters naturally fade down into a deep mysterious smoky dark charcoal chasm with hanging ink brush streaks, soft dissolving cliffs and trailing scarlet leaves and ember flecks. Strong silhouette and very detailed inked brushwork, golden flecks, premium illustrated title screen. NO people or game characters, NO visible ground, NO lettering or words, NO symbols, NO foreground ledge, NO interface, NO frame, no borders.

## Trial landscapes

`realms.jpg`

Generate a single high resolution environment texture atlas in wide 16:9 landscape format, composed of FOUR exact equal 16:9 landscape scenes arranged in a clean 2 by 2 grid, edge to edge with no padding, borders, lettering or lines. Each quadrant is an entirely separate spectacular environment painting for the same original prestige dark sci-fi samurai action game. Photorealistic high-end cinematic game key art, intricate, dramatic atmosphere, strong light and scale. Each landscape is the panorama behind a high rooftop: horizon and dramatic focal point always high up near the TOP SIXTH of each quadrant, skyline tapering away down into bottomless mist. The bottom 65 percent of every scene will be obscured by a 3D arena later. No foreground ledge, no characters, no UI, no symbols or words. Top left: cold blue-green winter sky, colossal bone-white crescent moon high and centered, mountainside with layers of snow-laden black Japanese temples under towering glacial ice peaks, warm orange lit windows, swirling cyan mists and delicate foreground frosted pines framing far edges. Top right: neon night violet and magenta cyberpunk Osaka stacked high rises crowded with wires and pink holographic light, giant mechanical neon ring hanging between buildings over a central abyss. Bottom left: a Japanese castle city consumed by a sprawling volcanic eruption, a broken central black volcanic peak erupting in the top center, rivers of glowing fire threading its sides, overwhelming billows of fiery copper-orange clouds, ash, dark distant pagoda silhouettes. Bottom right: the transcendent sanctum of an ancient machine god, an awe-inspiring colossal gilded calm mechanical buddha mask with luminous eyes near top center and a huge golden radiant halo of circuitry, gilded concentric filigree arcs, suspended mechanical parts and thick black and gold braided cables against black jade and antique gold fog. Perfectly straight 2x2 grid of four beautifully detailed expensive AAA game environment paintings. NO overlaid graphics, no text.

## Upgrade illustrations

`relics.jpg`

One high definition, landscape 2:1 aspect ratio game upgrade art sprite sheet. Exactly two rows and four columns of eight equally sized perfect square artworks, touching with no borders, gaps, outlines, text, letters, numbers, captions, icon frames or UI elements. Center each object at center of its own square surrounded by 13 percent breathing room. A premium original dark Japanese sci-fi action RPG. Each separate square shows ONE iconic, beautifully detailed small mechanical samurai relic floating at a cinematic diagonal angle and dramatically lit against a dark smoky background with glowing sparks, very legible silhouettes, Japanese lacquer, brushed titanium and worn metal, vivid colored energy edges, beautiful painterly photorealistic concept art, impeccable production value. First row left to right: two crossed glowing red katana swords with black and gold hilts against dark vermilion smoke; a fierce white ceramic cybernetic oni samurai face mask with orange accents on dark blue background; an ancient brass mechanical hourglass filled with cyan light floating on teal smoke; a cracked sphere of molten glowing orange lava with a shockwave in black smoke. Second row left to right: a single vivid scarlet faceted ruby blood droplet in an ornate dark gold talisman with red lightning; a golden shattering katana blade cleaving a black rock streaking golden sparks; a pair of ghostly light blue feathered wings on a silver mechanical ankle boot suspended in cyan spirit flames; an angular futuristic miniature reactor core glowing gold in rings of red electricity. No duplicates, no text, no words. Eight matching equally-sized square cropped key art images in a perfect 4x2 grid.

## Last Memory

`grove.jpg`

Create a single premium environment painting, wide 16:9 landscape, for an original sci-fi samurai action game. A mystical grove of ancient vermilion red maple trees with arching dark twisted branches and bright glowing autumn leaves at the left and right edges framing the view. In the distance, a vast flooded Japanese mountain temple complex at twilight. A luminous circular white-gold full moon at EXACT horizontal center and close to the TOP, centered at y=13 percent of height, above a silhouetted elegant black pagoda with amber windows under it on a far misty cliff. Scattered suspended, tiny folded golden paper cranes and drifting golden maple leaves glitter in the wind. A few exquisite small brass lanterns hanging from near branches on the sides. Deep midnight teal-blue sky and tiers of blue-green misty mountains fading into the distance, fine fireflies, dark mossy stone ruins on the left and right, a calm moon reflection stretching across the lake. Expensive cinematic realistic game art, chromatic contrast between glowing vermilion maple foliage, warm moon and deep cool teal shadows, intense moody atmosphere. Critical gameplay composition: the TOP QUARTER of the image has the moon, treetops and distant temple focal point. Lots of depth and detailed atmospheric beauty. The lower two thirds should just be increasingly dark water and reflections, uninterrupted open space. No visible ground in the foreground, no character, no lettering, no borders, no UI, no text, no writing, no watermark.

## The Fox in Boss Duel

`fox.jpg`

Single square fine-art portrait of the Fox, an original male samurai machine boss in a dark sword fighting game. Fierce mysterious fox kitsune white porcelain full face mask with long pointed ears, precise crimson and gold traditional markings, a pair of sharp glowing scarlet eyes, an enormous flowing windblown silver white mane tied with red cords, magenta-pink silk scarf, and deep burgundy samurai shoulder armor with finely chased gold layers. Two curved gleaming katana blades crossing low in the foreground. An intense confrontational portrait facing viewer, slightly turned, centered horizontally, eyes at y=39 percent. Silhouette of the mask and the mane must be clear at small sizes. Intricate hand painted Japanese sumi ink, thick dry brush strokes, mature inked graphic novel linework with gilded metallic textures, gouache on black paper, a hot pink sun in swirling black ink clouds behind him, luminous red flecks and streaks of pink light, scratched paint, dramatic lighting. The bottom quarter of the square naturally fades into black smoke. No text, no lettering, no logo, no borders.

## The Fox at half health

`eclipse.jpg`

A single wide 16:9 landscape background painting for a spectacular Japanese samurai sword fight. It depicts the world the instant a red sun goes into a mystical total eclipse. Gorgeous authentic Japanese ink painting, exquisite fine ink line drawing and brilliantly saturated magenta gouache over very dark indigo paper with white paint splatters for stars. A single black disk of total solar eclipse with a brilliant fine hot pink glowing fiery corona is precisely centered at x50% and very high at y14% from top, its diameter 20% of canvas HEIGHT. Ribbons of luminous cyclamen pink fog and shreds of glowing deep red flame spiral like calligraphic ink brush strokes in the sky around the eclipse. The skyline is a sweeping mountain landscape of medieval Japan in midnight blue, mysterious pagoda silhouettes around the far edges, a few glowing orange pinpoints in their windows. Two ENORMOUS ancient stone guardian fox statues like mountain peaks in profile facing in toward the eclipse, outlined with magenta light at far left and far right, illuminated pink eyes very high at y20% near x18% and x82%. A scattering of bright windblown cherry petals. Concentrate the beautiful composition and all focal details in the TOP THIRD right against the top edge, the remaining lower two thirds fade away naturally into a vast, empty deep midnight black misty chasm with layers of diaphanous clouds, atmospheric distance, sweeping dry brush strokes. No foreground ledge, no characters, no interface, no lettering or symbols, no borders. Widescreen landscape background.
