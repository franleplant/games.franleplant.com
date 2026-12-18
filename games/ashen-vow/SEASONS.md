# Return visits

The first three stages use the original views from [ART.md](ART.md). Stages 4–6 take a second route through Maple Pass, Lantern Ford and Snow Keep. This six-stage sequence repeats. The title always opens on the original Maple Pass.

## Generation prompts

The built-in ImageGen tool used the source painting for `pass.webp` as the style reference for all three illustrations. Each prompt consisted of this shared direction followed by the corresponding scene description below.

Use case: stylized-concept. Paint a gorgeous new wide 16:9 full-bleed panoramic background plate for a prestige Japanese fantasy side-scroller. Image 1 is the art direction reference, match its sweeping scale, richly pigmented ukiyo-e palette, gently grainy gouache washes, striking elegant silhouettes and fine brushwork exactly. Depict a DIFFERENT view in this world. All distant, with layers of atmospheric depth. Keep the focal landmark near 43 percent from the left edge, above mid-height, beautiful even in the center portrait crop. Reserve the whole lower third as luminous pale haze, low contrast, for dark fighters to be drawn over. No close foreground elements, no ground plane, no people, no characters, no interface, no words or symbols, no border or watermark.

### rain.webp

Maple Pass, the sunshower. An autumn gorge just after a soft rain. A windswept monumental old vermilion Japanese maple with a gnarled trunk in a pool of golden sunlight clings to the top of a tall narrow stone spire at center-left, beside a tiny wooden shrine with a charcoal tiled roof, silhouetted against creamy shafts of light. Delicate rope footbridge trails over the gorge to a cluster of pagodas far off on the right. Fan of long white falls, glittering with gold. Some distant clouds dark with rain in the upper corners, misty jade green mountain ridges, moss and rich burnt orange foliage dissolve into layers of luminous opaline seafoam mist across the bottom. Exquisite warm golden afternoon sunbeams rake diagonally from upper right. Restful negative space, expansive and inviting. No sun disk.

### fireflies.webp

Lantern Ford, the firefly festival. The great floating gate of a Japanese seaside shrine stands in a sheltered lagoon at violet twilight. An iconic lacquered vermilion torii with elegant curled black cap is the focal shape just left of center against a glowing coral sunset horizon. Several small golden paper lanterns hang from its crossbar. Vast luminous violet to peach sky with a fine ivory crescent above the gate, streaks of long rose clouds. Ancient Japanese wooden stilt houses and curved tiled rooftops stack up the steep hills at far right, studded with glowing lanterns. Delicate tiny dots of golden fireflies gleam above the shore. Hazy plum and periwinkle islands recede in the distance. Calm pastel lilac and apricot water below with a few rich golden reflections dissolving into light lavender river mist. Serene, magical, refined.

### aurora.webp

Snow Keep, the aurora. A breathtaking winter midnight panorama of an ancient isolated black Japanese castle at center-left. High on a snowy crag, a silhouette of layered snow-dusted curved roofs, a few gold glowing windows and two thin tattered crimson banners stretching to the right. A huge long sweep of luminous celadon and mint turquoise northern lights ripples like an ink brush stroke across the upper third of a rich deep midnight indigo sky of scattered tiny icy stars. One small pearl white moon near the right. A serene snow-clad volcano far to the right, fractured icy cliffs and rows of tiny snow-laden Japanese pines fade into bands of luminous pale glacial blue fog across the bottom. Quiet, majestic and mystical.

## Encoding

Each PNG was encoded with `cwebp -m 6 -resize 1536 864 -q 85`. For `fireflies.webp`, the quality setting was 87 to preserve the sunset gradients.
