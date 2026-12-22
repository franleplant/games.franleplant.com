# Character models

One recipe for every rigged character, so any two can share a frame. The loader
is `src/webgl/glb.rs`, the finish is `src/webgl/shaders.rs`. Judge a model in the
running game at 100-200 px, never from a beauty render.

## File

- glTF 2.0 binary, one skinned mesh, embedded PNGs, no animation clips, no
  Draco or meshopt. Poses are procedural.
- +X is forward, +Y is up, +Z is the near side in a right-facing character.
  Enemies and keepers are authored facing +X as well and mirrored in game.
- Every primitive needs `POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0` (RGBA),
  `JOINTS_0` and `WEIGHTS_0`. Quantize normals to int16, colors and joints to
  uint8, and weights and in-range UVs to uint16, all normalized except joints.
  Weights must sum to 1 within 0.002, with at most four joints per vertex.
- The rest height becomes 1. When horns, ears or hair rise above the height the
  poses were tuned for, store it as `asset.extras.height`. Otherwise the taller
  mesh would shrink every limb. The lowest vertex is the ground.
- Budget: 80k-170k triangles and at most 6.5 MB per file. Spend them on the
  outline (cloth hems, horns, hands). Two images: base color and
  occlusion-roughness-metallic (ORM), 1024 x 1024 each.

## Joints

All 22 are required and case sensitive:

    hips > lumbar > torso > neck > head > hair
    torso > arm > elbow > hand > weapon > tip      (near arm, +Z)
    torso > offArm > offElbow > offHand            (far arm, -Z)
    hips > thigh > knee > foot                     (near leg)
    hips > offThigh > offKnee > offFoot            (far leg)
    neck > scarf      hips > tail

Rest pose: standing, arms hanging, feet flat. Hips sit near 0.46-0.53 of the
height, shoulders 0.70-0.78, neck 0.74-0.82, knees 0.25-0.28, ankles 0.04.
`weapon` coincides with `hand`, and `tip` is the striking point: motion, trails
and contact all measure from them, so never move a joint to fix a silhouette.
Scale the vertices instead. `scarf`, `hair` and `tail` are simulated. The hero
and Lord add `train1` to `train3`, and the hero adds finger joints.

The falls in `collapse.rs` move joints that stay still in life: `mane` (Oni, on
`head`), `skirt` (River, Thorn, Bell, Sun), `disc` (Sun, on `torso`), `scabbard`
(Ronin, on `hips`) and `offWeapon` (Twin, on `offHand`). A new export must keep
them.

## Materials

The shader reads the finish from the ORM texel and base color, not from the
material name. The exceptions are names containing:

| Name contains | Effect |
| --- | --- |
| `skin`, `face`, `flesh`, `organic`, `muscle` | every non-metal texel is skin |
| `fire`, with an emissive factor | animated flame on the blade, flat glow on eyes |
| `linen` | hero cloth, pale pleats on hips and legs |
| `porcelain` | hero mask |
| `patagium` | wing membrane: the side facing away from the sun glows with its dye |

Use `Silk and steel` for cloth, armor, hair and weapon, `<Tribe> skin` for bare
skin and `Soul fire` for eyes. Keep every material opaque:
the blended pass writes no depth, so an outline hull would ink over the surface.
A wing is a closed thin solid, not a double-sided sheet.

| Finish | Roughness (G) | Metal (B) | Base color |
| --- | --- | --- | --- |
| Cloth, bone, horn, matte hair | 0.60-0.87 | 0 | any |
| Lacquered plate | 0.25-0.35 | 0.10-0.45 | dark, blue or violet lean |
| Gold trim | 0.25-0.35 | 0.60-0.75 | R >= G > 1.4 B |
| Bare steel | 0.20-0.30 | 0.55-0.75 | B >= 0.82 R, G > 0.19 linear |
| Skin | 0.60-0.80 | 0 | any |

Skin with red over 1.75 times both other channels (linear) takes the vermilion
oni ramp. Any other hue keeps its painted color through the shadow bands.

Atlases are swatch sheets: flat cells or soft vertical gradients. Do not paint
lighting. Keep fine pattern to hem bands and one crest per character.

## Vertex color

RGB is baked visibility as neutral gray: 1 is open, 0.75 a fold, 0.5 the
underside of an overlap. It moves the shadow band rather than multiplying the
paint, so stay above 0.45. Alpha is 1.

## Outline

The renderer draws it. Do not model an inverted hull. The ink is about 1.0-1.9
canvas pixels outside and thinner inside, with a warm rim on the sun side.
It extrudes along normals averaged over vertices at the same position, so:

- give cloth thickness (0.005-0.007 of the height) instead of single sheets,
- share exact positions across UV and hard-edge splits,
- keep any feature that must read at least 0.02 of the height thick.

## Value plan

The sky is pale and the paving is dark, and both sit behind every fighter.

- Three large value groups per character, visible in a thumbnail: a dark or
  saturated torso, lighter legs, and a head that contrasts with the torso.
- One tribe color covering at least a third of the body, not maple red. Red is
  an accent for scarves and cords.
- Taken: hero indigo coat, ash hakama, white mask. Imp jade skin, bone mask.
  Ogre tan skin, pale belly wrap, straw trousers. Wolf slate with fire. Bat violet with magenta wings. Oni
  vermilion with a white mane. Lord black lacquer, ivory war mask, crimson cape.
- Heads and hands run 15-30% over natural size on foes under 130 px.
- Darken the far leg to 65-75% in vertex color, and the far arm on foes. The two
  legs stay readable when a pose stacks them.
- The camera looks down 14 degrees. Anything 0.3 off the center plane shifts by
  about 0.07 of the height: down on the near side, up on the far side. Keep
  shoulder plates within 0.3 and offset each side against that shift.
- Sculpt the fist around the haft and lay the haft along the `tip` socket. If
  the club was modeled across that axis, turn the fist and the club together:
  turning the club alone leaves it crossing the finger ring.
- A coat panel over trousers needs the same thigh weight as the trousers at the
  same height, or a stride pushes them through it.
- Fire on a pack animal gets a dark crimson hull (`EMBERS`), so overlapping
  manes stay separate animals. Fire on a weapon stays unlined.
- Raise `asset.extras.height` to draw a model smaller, lower it to draw it
  larger. The joints and the poses scale with it.
