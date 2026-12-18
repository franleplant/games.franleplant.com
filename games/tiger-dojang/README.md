# Tiger Dojang

[Español](https://games.franleplant.com/tiger-dojang/?lang=es) · [English](https://games.franleplant.com/tiger-dojang/?lang=en)

Pick the belt the student wears **today**. The ten color levels run from 10th to 1st gup. The last level introduces black belt theory. Instructors set the actual grading syllabus. Colors, tip order, spelling, exam timing and the material assigned at each grade vary between schools. The game offers two practice sequences, with separate stars and best scores on this device.

- **ITF** follows a common Argentine color and tip sequence. White belt includes the four-direction exercises, then Chon-Ji through Choong-Moo. Black introduces Kwang-Gae.
- **Kukkiwon** uses the same colors for navigation. Choose by form if your colors differ. Two introductory levels lead into the eight Taegeuk forms, then Koryo. A young student's first black belt rank may be called poom.
- **Learn** lets students try to say each answer before revealing it. Switch language mid-card or play the three vocabulary clips.
- **Match** pairs the Korean terms with translations. Turn on Listen only to hide the romanization.
- **Practice test** draws eight current questions and two from earlier belts. White belt draws ten from the first lesson. A test star requires eight correct answers. Reviewing mistakes preserves the score. The game does not award a rank.

## Content and audio

The bilingual explanations and memory cues are written for this game. The following references informed the study sets.

- [ATIS grading topics for Argentine schools](https://atis.com.ar/assets/files/Temario-TeoricodeExamen2023.pdf) and [Sociedad Argentina de Taekwon-Do grading plan](https://www.sat-itf.com/plandetrabajo.htm) for current-belt assignments.
- [ITF overview](https://itftkd.sport/about-us/overview-of-itf-taekwon-do/), [ITF protocol](https://itftkd.sport/wp-content/uploads/2021/01/Official-Protocol-ITF.pdf), [color belt theory](https://itf.fi/tkd_theory/) and [pattern names and counts](https://tkdua.com/en/taekwon-do/patterns) for patterns, tenets, the student oath and history.
- [Kukkiwon poomsae](https://www.kukkiwon.or.kr/eng/board/list?boardManagementNo=55&menuLevel=3&menuNo=72&page=2), [Kukkiwon terminology](https://www.stevenagetaekwondo.co.uk/downloads/kukkiwon-terminology.pdf) and [form meanings and movements](https://www.familytkd.org/form-meanings/) for the Taegeuk material.
- [Korean commands and numbers](https://www.hanstaekwondo.ca/toronto-taekwondo/korean-commands-numbers.html) for common classroom terms. Romanization includes spellings used in class, which may differ from official transliterations.

The game bundles synthetic speech generated locally with [Supertonic 2](https://huggingface.co/Supertone/supertonic-2) voice F1. The Korean clips were generated from Hangul. The game needs no microphone or speech service. The byte ranges in `clips.ts` select standalone MP3 clips in `voice.mp3`. Run `node --test games/tiger-dojang/game.test.ts` to check cards, clip coverage, repetition, scoring and saved progress.

## Artwork

Created with the built-in image generation tool. The first illustration is also the reference for the reward sticker.

### games/tiger-dojang/cover.jpg

Use case: illustration-story. Make the actual full-bleed wide 16:9 landscape background art for a premium children's taekwondo game, a polished hand-illustrated animated adventure. A single extraordinarily lovable, energetic little orange tiger cub athlete with bold dark ink stripes, ivory muzzle and cheeks, gleaming expressive dark eyes, happy confident open smile, in pristine white taekwondo dobok with dark navy V neck, black knotted belt and flowing vermilion red headband. Our original mascot is doing a wonderful dynamic high side kick toward screen RIGHT slightly towards the camera, balanced on ONE paw on a sunlit wooden training terrace, one paw-fist in guard, tail curving to left, short elegant gold motion swoosh. Precise clean anatomy, two legs, two arms. IMPORTANT layout: place the FULL tiger completely in the LEFT HALF of the picture, head centered at x=24% y=43%, standing foot around x=25% y=86%, kicking foot x=46% y=47%. Tiger fills about 55% of canvas height. Leave the upper left quarter above its head as spacious turquoise sky with a few sweeping clouds for a logo that will be added later. Whole right half is unoccupied picturesque landscape continuing this same scene and will have a UI over it later. Lush summer Korean mountain valley, layers of distant blue-green mountain peaks, a traditional Korean training hall with elegant curving dancheong tiled roof and vermilion pillars at the right edge, puffy cream sunlit clouds, a twisted pine at far left, a few drifting pink petals. Warm honey plank floor in bottom 23 percent receding in perspective. Bright clear turquoise blue sky. Gorgeous cinematic sunny warm highlights and dimensional cool blue shadows, bold clean varied navy linework on the character, painterly gouache environment, distinctive charming high-end 2D console game key art. No other characters. No text or lettering anywhere, no watermarks, no logos, no graphic panels, no borders, no interface.

### games/tiger-dojang/reward.png

Use case: illustration-story. Create a new square original game reward sticker on transparent background, using the supplied image as character design and style reference ONLY. Show the same adorable orange tiger cub, same bold dark ink stripes, cream cheeks, red ribbon headband and white taekwondo uniform with navy v-neck. Waist-up close-up, centered, big delighted wide open smile, eyes shut with joy, triumphantly raising a fist with the other paw proudly holding a large shiny golden FIVE POINTED STAR medal around its neck on a turquoise ribbon. Dynamic, bold, easy to read at small game size. A few glints and four confetti flecks around the tiger. Rounded clean sticker silhouette with bold dark outlines. Match the high-end classic 2D animated adventure illustration from the reference. No scenery, no text, no labels, no borders, no shadow, no other props, entirely transparent background.
