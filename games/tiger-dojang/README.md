# Tiger Dojang

[Español](https://games.franleplant.com/tiger-dojang/?lang=es) · [English](https://games.franleplant.com/tiger-dojang/?lang=en)

Pick the belt the student wears **today**. The ten color levels run from 10th to 1st gup. The last level introduces black belt theory. Instructors set the actual grading syllabus. Colors, tip order, spelling, exam timing and the material assigned at each grade vary between schools. The game offers two practice sequences, with separate stars and best scores on this device.

- **ITF** follows a common Argentine color and tip sequence. White belt includes the four-direction exercises, then Chon-Ji through Choong-Moo. Black introduces Kwang-Gae.
- **Kukkiwon** uses the same colors for navigation. Choose by form if your colors differ. Two introductory levels lead into the eight Taegeuk forms, then Koryo. A young student's first black belt rank may be called poom.
- **Learn** pairs a visual clue with the Korean cue. Say the answer, then tap the picture to check it. Tap each paw on counting cards to hear the Korean number. The dictionary uses the same illustrations.
- **Match** pairs Korean terms with illustrated meanings. Try Listen only with Pictures only to play by ear. Labels appear when you find a pair. Round two hides labels automatically for concrete vocabulary unless you have set your own preference.
- **Practice test** draws eight current questions and two from earlier belts. White belt draws ten from the first lesson. Pictures appear only after you answer. A test star requires eight correct answers. Reviewing mistakes preserves the score. The game does not award a rank.

## Content and audio

The bilingual explanations and memory cues are written for this game. The following references informed the study sets.

- [ATIS grading topics for Argentine schools](https://atis.com.ar/assets/files/Temario-TeoricodeExamen2023.pdf) and [Sociedad Argentina de Taekwon-Do grading plan](https://www.sat-itf.com/plandetrabajo.htm) for current-belt assignments.
- [ITF overview](https://itftkd.sport/about-us/overview-of-itf-taekwon-do/), [ITF protocol](https://itftkd.sport/wp-content/uploads/2021/01/Official-Protocol-ITF.pdf), [color belt theory](https://itf.fi/tkd_theory/) and [pattern names and counts](https://tkdua.com/en/taekwon-do/patterns) for patterns, tenets, the student oath and history.
- [Kukkiwon poomsae](https://www.kukkiwon.or.kr/eng/board/list?boardManagementNo=55&menuLevel=3&menuNo=72&page=2), [Kukkiwon terminology](https://www.stevenagetaekwondo.co.uk/downloads/kukkiwon-terminology.pdf) and [form meanings and movements](https://www.familytkd.org/form-meanings/) for the Taegeuk material.
- [Korean commands and numbers](https://www.hanstaekwondo.ca/toronto-taekwondo/korean-commands-numbers.html) for common classroom terms. Romanization includes spellings used in class, which may differ from official transliterations.

The footprint diagrams use a top view with the arrow pointing forward. They illustrate broad differences in direction and spacing. Compare them with the instructor’s demonstration for exact technique. See the [ITF stance notes](https://itf.fi/tkd_theory/) and [poomsae stance diagrams](https://www.tkdclubvichy.com/medias/files/les-fondamentaux-temps-execution2.pdf).

The game bundles synthetic speech generated locally with [Supertonic 2](https://huggingface.co/Supertone/supertonic-2) voice F1. The Korean clips were generated from Hangul. The game needs no microphone or speech service. The byte ranges in `clips.ts` select standalone MP3 clips in `voice.mp3`. Run `node --test games/tiger-dojang/game.test.ts` to check cards, clip coverage, repetition, scoring and saved progress.

## Artwork

Created with the built-in image generation tool. The first illustration is also the reference for the reward sticker.

### games/tiger-dojang/cover.jpg

Use case: illustration-story. Make the actual full-bleed wide 16:9 landscape background art for a premium children's taekwondo game, a polished hand-illustrated animated adventure. A single extraordinarily lovable, energetic little orange tiger cub athlete with bold dark ink stripes, ivory muzzle and cheeks, gleaming expressive dark eyes, happy confident open smile, in pristine white taekwondo dobok with dark navy V neck, black knotted belt and flowing vermilion red headband. Our original mascot is doing a wonderful dynamic high side kick toward screen RIGHT slightly towards the camera, balanced on ONE paw on a sunlit wooden training terrace, one paw-fist in guard, tail curving to left, short elegant gold motion swoosh. Precise clean anatomy, two legs, two arms. IMPORTANT layout: place the FULL tiger completely in the LEFT HALF of the picture, head centered at x=24% y=43%, standing foot around x=25% y=86%, kicking foot x=46% y=47%. Tiger fills about 55% of canvas height. Leave the upper left quarter above its head as spacious turquoise sky with a few sweeping clouds for a logo that will be added later. Whole right half is unoccupied picturesque landscape continuing this same scene and will have a UI over it later. Lush summer Korean mountain valley, layers of distant blue-green mountain peaks, a traditional Korean training hall with elegant curving dancheong tiled roof and vermilion pillars at the right edge, puffy cream sunlit clouds, a twisted pine at far left, a few drifting pink petals. Warm honey plank floor in bottom 23 percent receding in perspective. Bright clear turquoise blue sky. Gorgeous cinematic sunny warm highlights and dimensional cool blue shadows, bold clean varied navy linework on the character, painterly gouache environment, distinctive charming high-end 2D console game key art. No other characters. No text or lettering anywhere, no watermarks, no logos, no graphic panels, no borders, no interface.

### games/tiger-dojang/reward.png

Use case: illustration-story. Create a new square original game reward sticker on transparent background, using the supplied image as character design and style reference ONLY. Show the same adorable orange tiger cub, same bold dark ink stripes, cream cheeks, red ribbon headband and white taekwondo uniform with navy v-neck. Waist-up close-up, centered, big delighted wide open smile, eyes shut with joy, triumphantly raising a fist with the other paw proudly holding a large shiny golden FIVE POINTED STAR medal around its neck on a turquoise ribbon. Dynamic, bold, easy to read at small game size. A few glints and four confetti flecks around the tiger. Rounded clean sticker silhouette with bold dark outlines. Match the high-end classic 2D animated adventure illustration from the reference. No scenery, no text, no labels, no borders, no shadow, no other props, entirely transparent background.

### Lesson illustrations

The built-in image generation tool produced seven sheets under `games/tiger-dojang/illustrations/`. The first six use `reward.png` as their character reference. Each cell is 288 pixels square. The TypeScript overlays add precise locations, arrows, footprints and quantities.

#### classroom.jpg

> Use case: illustration-story. Draw a precisely aligned SPRITE SHEET of six different vocabulary pictures for a bilingual children's Taekwondo game. Use the attached illustration ONLY as character and rendering reference: same adorable orange tiger cub with red headband, pristine white V-neck dobok, black belt, tail and expressive face, crisp varied dark ink lines, premium colorful cel shading. NO medals, confetti or text. Landscape 3:2 image. EXACTLY THREE EQUAL COLUMNS and TWO EQUAL ROWS, 6 equal square cells on the SAME plain pure white background, no visible dividers or boxes. Place each drawing centered on its cell at x=1/6, 1/2 or 5/6 of image and y=1/4 or 3/4. Each picture must fit wholly inside its square with at least 8% white margin on all sides, no overlap. Bright bold simple silhouettes for children at thumbnail size. No lettering, captions, numbers, text or logos anywhere. Each action pose shows full body from head to feet with correct anatomy. Here is the exact order.
> TOP LEFT: Interior of an empty Korean taekwondo training hall with blue and red padded floor, wooden walls, broad windows, Korean flag and red kick paddles on a rack, a small beautiful illustrated vignette on white. No characters.
> TOP CENTER: An empty crisp white V-neck taekwondo jacket with navy collar, long sleeves, with white pants visible below, presented like a neatly laid-out uniform. NO belt and no character.
> TOP RIGHT: ONLY a bright yellow martial arts fabric belt tied into a knot with two hanging ends, close up. No other clothing.
> BOTTOM LEFT: Tiger at ATTENTION. Front view. Standing tall, head up, looking ahead, legs straight and FEET TOGETHER, arms straight along his sides, hands against thighs.
> BOTTOM CENTER: Tiger BOWING respectfully at the waist, turned in profile, torso clearly leaning forward about 40 degrees, eyes closed, feet together, arms straight with hands on the outside of his thighs.
> BOTTOM RIGHT: Tiger in JUNBI basic READY stance. Front view, standing tall, legs spaced shoulder-width apart, feet parallel, both arms slightly bent and BOTH CLOSED FISTS held near each other in FRONT of the belt knot at LOWER BELLY height. No raised fists.

#### commands.jpg

> Create a precisely aligned SPRITE SHEET of six vocabulary illustrations for a children's taekwondo game. Use case: illustration-story. Match the supplied reference character design and style only. Same cute orange tiger cub, black stripes, red headband, white V-neck dobok with navy collar and tied black belt. No medal, no confetti. Expressive faces, bold clean outlines, polished colorful 2D animated feature cel shading. Landscape 3:2 image, EXACTLY THREE EQUAL COLUMNS by TWO EQUAL ROWS, six square cells. No visible dividers. All on the same plain pure white background. Center each illustration exactly at x=1/6, 1/2 or 5/6 of image width and y=1/4 or 3/4 of height. Leave 8% white space inside ALL four edges of EACH cell. Each picture must fit entirely inside its square, NO overlap, no captions, words, letters, labels, logos or watermarks. Precise anatomy. Order as follows.
> TOP LEFT: Tiger starting to run from a white starting line with a small green race flag and forward motion strokes, emphasis on BEGIN.
> TOP CENTER: Tiger standing still facing us, one open palm raised toward us in a clear STOP gesture and a small blank red octagonal stop sign hovering beside him.
> TOP RIGHT: Tiger ending an exercise by stepping BACK onto a pair of faint blue footprints, with a clear turquoise curved U-turn arrow to the footprints.
> BOTTOM LEFT: Friendly mature adult orange tiger coach with a small beard in a white dobok and black belt pointing to a teaching board with a simple footprint symbol, and one tiny student listening.
> BOTTOM CENTER: Form practice. A single tiger doing a middle punch in a deep forward stance alone above a simple cross-shaped dotted floor path.
> BOTTOM RIGHT: Sparring. Two tiger students at a safe distance facing each other in a friendly guard stance wearing protective helmets and chest protectors, one BLUE and one RED. No contact. Make these six unique tiny scenes perfectly legible.

#### values.jpg

> Create a precisely aligned SPRITE SHEET of six vocabulary illustrations for a children's taekwondo game. Use case: illustration-story. Match the supplied reference character design and style only. Same cute orange tiger cub, black stripes, red headband, white V-neck dobok with navy collar and tied black belt. No medal, no confetti. Expressive faces, bold clean outlines, polished colorful 2D animated feature cel shading. Landscape 3:2 image, EXACTLY THREE EQUAL COLUMNS by TWO EQUAL ROWS, six square cells. No visible dividers. All on the same plain pure white background. Center each illustration exactly at x=1/6, 1/2 or 5/6 of image width and y=1/4 or 3/4 of height. Leave 8% white space inside ALL four edges of EACH cell. Each picture must fit entirely inside its square, NO overlap, no captions, words, letters, labels, logos or watermarks. Precise anatomy. Order as follows.
> TOP LEFT: Courtesy. Tiger student smiling and gesturing with a welcoming open palm to invite a shy little rabbit student in a white dobok to join the class. A tiny pink heart between them.
> TOP MIDDLE: Honesty. Tiger giving back a dropped gold coin to a surprised and grateful little gray rabbit wearing a white dobok.
> TOP RIGHT: Perseverance. A determined little tiger, brow furrowed, sweat drop, hiking up a short steep rocky hill toward a tiny green triangular finish flag at the top.
> BOTTOM LEFT: Self-control. Waist-up tiger calmly breathing with eyes closed, one paw resting on chest, a few delicate aqua curved lines of air leaving mouth. Tranquil expression.
> BOTTOM MIDDLE: Courage. A brave little tiger standing tall in front of a smaller frightened rabbit in a dobok, holding a blue shield featuring a white star in front of them to protect the rabbit. Both visible.
> BOTTOM RIGHT: Energy shout. Little tiger seen from the waist up giving an energetic martial arts battle cry to the right, mouth wide open with three bright orange sound waves emanating from mouth, both fists at waist.

#### skills.jpg

> Create a precisely aligned SPRITE SHEET of six vocabulary illustrations for a children's taekwondo game. Use case: illustration-story. Match the supplied reference character design and style only. Same cute orange tiger cub, black stripes, red headband, white V-neck dobok with navy collar and tied black belt. No medal, no confetti. Expressive faces, bold clean outlines, polished colorful 2D animated feature cel shading. Landscape 3:2 image, EXACTLY THREE EQUAL COLUMNS by TWO EQUAL ROWS, six square cells. No visible dividers. All on the same plain pure white background. Center each illustration exactly at x=1/6, 1/2 or 5/6 of image width and y=1/4 or 3/4 of height. Leave 8% white space inside ALL four edges of EACH cell. Each picture must fit entirely inside its square, NO overlap, no captions, words, letters, labels, logos or watermarks. Precise anatomy. Order as follows.
> Six separate, distinct poses. TOP LEFT: FRONT KICK. side view, tiger faces RIGHT in profile standing upright, knee up and kicking straight FORWARD towards right, toes pointing UP, guard up, short vertical golden speed arc curving upward from under the foot.
> TOP CENTER: SIDE KICK. torso faces viewer while face looks right, body leans LEFT, leg extended fully horizontal to the RIGHT at hip height, HEEL leading toes sideways, one straight golden speed streak.
> TOP RIGHT: TURNING ROUNDHOUSE KICK, 3/4 view, dynamic kicking leg sweeps across from right toward the viewer with a strong curved horizontal golden swoosh indicating circular motion, toes extended.
> BOTTOM LEFT: BACK KICK. Tiger in profile facing left, torso leans forward left, leg stretched BACKWARDS to the right, heel leads and toes point toward ground. Communicate kicking to the rear.
> BOTTOM CENTER: standing upright demonstrating a forearm block, one forearm raised diagonally over forehead like a roof, other fist at the belt. Small blue translucent shield hovering over the blocking arm.
> BOTTOM RIGHT: standing in a wide stable stance, throwing one straight forward punch toward the viewer, other fist chambered. Make sure there are only TWO legs and TWO arms per character. Full body of each figure visible from head to standing foot, no contacts or other characters.

#### practice.jpg

> Create a precisely aligned SPRITE SHEET of six vocabulary illustrations for a children's taekwondo game. Use case: illustration-story. Match the supplied reference character design and style only. Same cute orange tiger cub, black stripes, red headband, white V-neck dobok with navy collar and tied black belt. No medal, no confetti. Expressive faces, bold clean outlines, polished colorful 2D animated feature cel shading. Landscape 3:2 image, EXACTLY THREE EQUAL COLUMNS by TWO EQUAL ROWS, six square cells. No visible dividers. All on the same plain pure white background. Center each illustration exactly at x=1/6, 1/2 or 5/6 of image width and y=1/4 or 3/4 of height. Leave 8% white space inside ALL four edges of EACH cell. Each picture must fit entirely inside its square, NO overlap, no captions, words, letters, labels, logos or watermarks. Precise anatomy. Order as follows.
> TOP LEFT: Self-protection. A small tiger child behind a large glossy turquoise shield with white check mark, both paws holding shield.
> TOP MIDDLE: Board breaking. Two matching broken halves of a single splintered wooden board, with a yellow impact cartoon starburst between them, no characters.
> TOP RIGHT: Demonstration. Tiger showing a martial arts pose on a small raised stage with red theater curtains, with a cheering audience seen from behind.
> BOTTOM LEFT: Grading test. Big wooden clipboard with white sheet, three green tick marks, gold seal and pencil, no text.
> BOTTOM MIDDLE: Straight-on view of just the back of one tiger standing looking away from us, headband, back, belt and tail visible, feet shoulder width apart, hands at sides. Arms down. Camera directly behind the tiger. Will have direction arrows added later.
> BOTTOM RIGHT: A single tiger facing directly toward the viewer, full body, standing straight with its arms held open diagonally 40 degrees down to the sides, one hand open and the other a closed fist, legs apart, feet clearly visible. This is an anatomy chart reference pose. No arrows or markings.

#### people.jpg

> Create a precisely aligned SPRITE SHEET of six vocabulary illustrations for a children's taekwondo game. Use case: illustration-story. Match the supplied reference character design and style only. Same cute orange tiger cub, black stripes, red headband, white V-neck dobok with navy collar and tied black belt. No medal, no confetti. Expressive faces, bold clean outlines, polished colorful 2D animated feature cel shading. Landscape 3:2 image, EXACTLY THREE EQUAL COLUMNS by TWO EQUAL ROWS, six square cells. No visible dividers. All on the same plain pure white background. Center each illustration exactly at x=1/6, 1/2 or 5/6 of image width and y=1/4 or 3/4 of height. Leave 8% white space inside ALL four edges of EACH cell. Each picture must fit entirely inside its square, NO overlap, no captions, words, letters, labels, logos or watermarks. Precise anatomy. Order as follows.
> Show the character's upper body, as large as possible, head and paws fully inside each square. TOP LEFT: HELLO, happy smiling little tiger looking at us waving enthusiastically with one raised hand with two black wave strokes, eyes open.
> TOP CENTER: THANK YOU, delighted little tiger accepting a small gift box with a ribbon in both hands, golden sparkles and a heart.
> TOP RIGHT: SORRY, apologetic tiger kid, worried eyebrows, eyes closed and head lowered, hands clasped together in apology, tiny sweat drop.
> BOTTOM LEFT: YES, happy boy tiger giving us a big thumbs up, bright green large check mark next to the thumb.
> BOTTOM CENTER: STUDENT, young tiger with a white belt listening attentively, taking notes in a small open notebook with a pencil.
> BOTTOM RIGHT: SCHOOL DIRECTOR, a friendly older tiger with silver eyebrows and short white beard in a dobok with black belt, holding an important scroll with a gold seal in front of the traditional colorful roof of the school building.

#### nature.jpg

> Use case: illustration-story. A precise educational game sprite sheet. Exactly TWELVE distinct small illustrations in an invisible grid of FOUR equal columns and THREE equal rows. Landscape 4:3 ratio. 12 equal SQUARE cells. Vibrant premium hand-illustrated cartoon sticker style with bold clean dark blue ink outlines, bright cel shading and details, readable for kids at small sizes. All on the same pure white background. Every subject is an isolated self-contained vignette filled with bright sunny colors. Leave pure white margin of 10% width inside all edges of each square. No visible dividers or borders, text, numbers, lettering, watermark or extra items. Center all twelve icons, equal emphasis. No animals or people. READ ORDER:
> TOP ROW: First, pale golden sun rising through a few fluffy white clouds against fresh blue sky. Second, a tranquil mirror-smooth small blue lake surrounded by reeds and leafy trees with reflections. Third, one bright orange and red flame. Fourth, a dark storm cloud with golden lightning.
> MIDDLE ROW: First, turquoise swirls of blowing wind carrying green leaves. Second, twisting blue river rapids rushing between rocks with plenty of white foam. Third, one high triangular mountain range with snowy peaks. Fourth, a cutaway chunk of rich brown earth with grass growing on top showing tree roots.
> BOTTOM ROW: First, blank white sheet of paper and pencil. Second, a fresh little seedling with three leaves sprouting from soil. Third, triangular yellow caution sign with bold black exclamation mark. Fourth, a tan winding path leading through green hills toward the horizon.
