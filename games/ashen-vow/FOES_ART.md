# Enemy animation art

## Canvas keepers

`keeper-cels.webp` stores the nine original 3D keepers in `bossNames` order.
For each keeper the 14 poses are guard, two alternating steps, brace, thrust,
lift, slam, invoke, release, exposed, leap, flinch, fracture and collapse.
The Canvas path interpolates position and weight transfer with the live combat
clock. A single scratch canvas holds the last contact flash.

The bake uses the game's WebGL2 `modelStage` in Chromium with its normal
14° camera, lights and rig poses. Capture the transparent character pass at
1024 × 864 with a 320 px model unit and the foot pivot at (512, 580).
Downsample to 144 px per unit, trim transparent bounds with a 2 px gutter and
pack tallest first into 1912 px rows. Store each crop and its local pivot in
`keeperCells`, keeping pose order independent of packing. Encode with
`cwebp -m 6 -q 80 -alpha_q 85`. The original lord sheet remains here for reference.

## Painted sprite sources

The built-in image generator used `games/ashen-vow/horde.webp` as its character reference. Each transparent atlas was encoded with cwebp at quality 90 and alpha quality 93. The renderer clips the gutters, registers the hips and places each weapon tip relative to the swordsman at impact.

## games/ashen-vow/lord.webp

Use case: stylized-concept. Input image 1 is character and art style reference. Draw a NEW transparent PNG animation atlas for our Japanese fantasy side-scrolling action game. EXACTLY SIX full-body sprites in THREE columns and TWO rows on a 1536x1024 canvas. Fit each inside its own separate square, consistent anatomy and scale. Every sprite is in strict side view facing LEFT. Preserve bold hand-inked black contours, sharp highlights, rich painted cel shading and exact colors and details of reference. ONLY the imposing armored samurai demon LORD in bottom right with white mane, tall golden crescent helmet, red cape, black and gold armor and one flaming katana in every pose. Six very DISTINCT new phases of one sweeping sword attack.
Top left: chest turned away and knees bent very low, twisting back to coil power, katana pulled fully behind him pointing RIGHT at belt level. Top middle: charging forward, torso leaning strongly to LEFT, long running stride, katana raised high behind head, cape snapping back. Top right: powerful airborne leap both knees tucked holding sword high overhead with both hands.
Bottom left: KEY IMPACT pose, lunging into a HORIZONTAL THRUST with katana fully extended horizontally to LEFT at waist height, arms outstretched, head down, leading knee bent deeply. Bottom middle: follow through, twisted shoulders and kneeling VERY LOW on one knee, blade angled down left scraping ground. Bottom right: reeling backwards off balance after being hit, back arched and head tilted up roaring, arms flung wide, leading foot kicked forward. Each frame centered with empty transparent margins all around, no clipping or touching. No text, labels, separators, sky, ground, shadows, motion lines or background. Full alpha transparency.

## games/ashen-vow/hunt.webp

Use case: stylized-concept. Input image 1 is character and art style reference. Draw a NEW transparent PNG animation atlas for our Japanese fantasy side-scrolling action game. EXACTLY SIX full-body sprites in THREE columns and TWO rows on a 1536x1024 canvas. Fit each inside its own separate square, consistent anatomy and scale. Every sprite is in strict side view facing LEFT. Preserve bold hand-inked black contours, sharp highlights, rich painted cel shading and exact colors and details of reference. TOP ROW only the black and white marked fiery wolf from top center, red sash and flame mane. Three distinct new gallop animation poses. Top left: gathered stride, forepaws pulled BACK beneath tummy, hind paws tucked FORWARD under tummy, back rounded and arched. Top middle: weight forward on just one vertical front paw, head low, rear paws bent flying high behind, hindquarters up. Top right: powerful rising pounce, forepaws raised high, jaws open wide, hind legs pushing off backward.
BOTTOM ROW only the little red horned goblin with white skull mask, ragged black robe, red scarf, metal sickle from top left. Three distinct new running attack animation poses. Bottom left: running to left, near knee bent high, opposite leg planted vertically beneath hip, sickle drawn back. Bottom middle: sprinting, near leg kicked back, far leg reaching forward, sickle pulled forward. Bottom right: lunging through air horizontally attacking with a long sickle EXTENDED fully forward to the left, menacing, legs trailing behind. Each frame centered with empty transparent margins all around, no clipping or touching. No text, labels, separators, sky, ground, shadows, motion lines or background. Full alpha transparency.

## games/ashen-vow/rites.webp

Use case: stylized-concept. Input image 1 is character and art style reference. Draw a NEW transparent PNG animation atlas for our Japanese fantasy side-scrolling action game. EXACTLY SIX full-body sprites in THREE columns and TWO rows on a 1536x1024 canvas. Fit each inside its own separate square, consistent anatomy and scale. Every sprite is in strict side view facing LEFT. Preserve bold hand-inked black contours, sharp highlights, rich painted cel shading and exact colors and details of reference. TOP ROW only the turquoise ghost with wide straw hat hung with paper talismans, turquoise tattered robe, long pale bony hands and red sash from bottom center. Three distinct new magical summoning poses. Top left: bowed head, long sleeves hanging down, bony hands joined in vertical prayer, faint spirit flame. Top middle: rising up, head tilted up, arms both lifted high over head summoning floating turquoise spirit flame above his straw hat. Top right: flying hard left horizontally lunging, hands extended forward hurling bright turquoise spirit fire from his palms, streaming robes behind him.
BOTTOM ROW only the muscular red oni with white mane, two horns, purple loincloth, black and gold armor and big black spiked club from bottom left. Three distinct stepping animation poses. Bottom left: stomping to left, near knee bent high, opposite leg planted vertically beneath hip, club over shoulder. Bottom middle: striding wider, near foot forward, far leg kicked back, club over shoulder. Bottom right: bracing in low defensive squat holding the club vertically with two hands as if blocking a sword slash. Each frame centered with empty transparent margins all around, no clipping or touching. No text, labels, separators, sky, ground, shadows, motion lines or background. Full alpha transparency.
