# Masks and limb studies

Open the studies in Blender 5.3.1. The posing armature in `masks.blend` rotates either mask. The two closed meshes in `limbs.blend` are the shared garment sculpts. For a posed fit check, open the [full combat rig](WARRIORS.md) and scrub the sword exercise.

The first and last relative keys on the mask mesh are structural. **Bone ridges and folded edges** carries the rolled shell. **Falcon keel and fox malar ridge** hooks the Ronin’s bill below the jaw line, defines the Fox’s whisker pads and deepens the recess below each brow. Set both to one in both exports. Animate only the two keys between them.

## Export states

Use Object Data Properties → Shape Keys. The mask file contains 6,381 vertices and 6,064 quads in two separate shells. In the limb file, **Sleeve** runs from shoulder to wrist with 2,040 vertices. **Hakama** runs from hip to ankle with 2,480 vertices. Their Load keys contract the muscle bellies, gathering the folded fabric above the elbow and knee. Preserve both names, vertex order and layout.

| Scene | Keep at one | Neutral export, motion keys at zero | Flex export, motion keys at one |
| --- | --- | --- | --- |
| masks.blend | Bone ridges and folded edges, Falcon keel and fox malar ridge | faces-out.obj | faces-flex.obj |
| limbs.blend | — | muscles-out.obj | muscles-flex.obj |

The motion keys in the masks file are Kitsune • Snarl and Tengu • Frown. Select the mask mesh at the saved rest pose. For the garment exports, work on a copy. Select both meshes and choose Object → Clear → Location to undo their side-by-side spacing. Set **Load** on both objects for each export. Preserve the 40 vertices of each **Half-angle hinge** group at their exact local Z in both states, −0.419 for Sleeve and −0.585 for Hakama.

In Object Mode, use File → Export → Wavefront OBJ for each state. Set scale to 1, forward to −Z and up to Y. Enable Selection Only and Apply Modifiers. Leave triangulation, UVs, normals and materials disabled. The neutral and flex exports must have identical face indices. Close the working copy without replacing either study.

## Pack the game data

From the repository root, with Node.js 24, pass the neutral OBJ first and the flex OBJ second.

```sh
node tools/cot-masks.ts /path/to/faces-out.obj /path/to/faces-flex.obj
node tools/cot-limbs.ts /path/to/muscles-out.obj /path/to/muscles-flex.obj
node --test games/chain-of-thought/anatomy.test.ts
```

The packer separates the two contraction regions at each hinge and closes them for inspection. During rig assembly, `anatomy.ts` removes these caps, welds each pair to a shared index loop and rebuilds the normal fan through both expressions. The inner crease and outer arc deform at different rates on three bending pivots. The test checks both left and right outfits for open edges.

Review the affected fighters in motion and Photo mode after packing. Eye rims and the smile intentionally remain open. Check the inserts, armor clearance, and hand contact against both expression endpoints and the poses in between.

## Ronin and Fox shoulder armor

Open `pauldrons.blend` in Blender 5.3.1. The Ronin shoulder has 4,948 vertices and the Fox shoulder has 4,714. Each right shoulder has seven closed layers. Keep the `Ronin.` and `Fox.` prefixes and the names Batting, Welt, Obsidian, Enamel, Pearl, Gilt and Lace.

In a working copy, select the fourteen meshes in Object Mode and clear Location with Alt-G to remove the display offset. Export the selection to a single Wavefront OBJ at scale 1, forward −Z, up Y. Enable Apply Modifiers and disable triangulation, normals, UVs and materials. Preserve all quads.

```sh
node tools/cot-pauldrons.ts /path/to/pauldrons.obj
node --test games/chain-of-thought/pauldrons.test.ts
```

`lacquer.ts` mirrors the right-hand source and shortens the rear sweep on the Ronin's drawing side. In `weave.ts`, the batting and welt track the moving deltoid under the five rigid layers. Scrub the full rig in `warriors.blend` and check the inner sleeve with the arm drawn across the sternum.

## Forearm guards

Open `kote.blend` and inspect each guard from the outside. The raised central vane points toward the wrist. The long outer lip sits over the elbow and the shorter inner lip clears the closing sleeve. Each assembly has 1,902 vertices in seven closed layers with the same material names as the shoulder armor. The game mirrors these right forearm studies over the left arm.

Use a working copy and clear Location on all fourteen selected meshes. Follow the shoulder export settings above and keep the original names. Pass `kote` as the second argument when packing.

```sh
node tools/cot-pauldrons.ts /path/to/kote.obj kote
node --test games/chain-of-thought/pauldrons.test.ts games/chain-of-thought/anatomy.test.ts
```

Inspect the guard and the `Sleeve` study together in `warriors.blend`. Scrub from the loaded cut through recovery, checking the folded crook opposite the elbow point and the clearance between the wrist cuff and the glove.

## Stormcoil's four-digit paw

Open `wyvern.blend` and play frames 1–33. The claw extends at frame 1, grips at 17, and releases at 33. Enable viewport overlays to inspect the 13-bone armature. Each digit in the demonstration has its own bone groups. The game reuses the unnumbered central finger's five source meshes across both hands, changing the length, spacing and grip for each finger.

1. Work on a copy of the file. In Object Mode select exactly `Carpus`, `Digit`, `Scutes`, `Gilt` and `Claw` with no numbered suffixes. Exclude the armature, camera and other digits.
2. Disable each selected object's Armature modifier for both viewport and render evaluation. Keep the Subdivision Surface modifiers at level 1. With all five objects selected, use Object → Clear → Location, then Rotation, then Scale. This restores the finger's local axes. Applying these transforms would bake the pose into the data.
3. Export only the selection at frame 1 as `rest.obj` and at frame 17 as `clench.obj`. Keep objects separate with their original names. Use scale 1, −Z forward, Y up and Apply Modifiers. Disable triangulation, UVs, normals and materials. Only the two flesh meshes should change between the exports. Leave the original Blender scene intact.
4. Run the commands below from the repository root. The current export stores 2,168 vertices across the five rest shapes and a second endpoint for Carpus and Digit. The tests sample floor contact, grip deformation and horn rigidity.

```sh
node tools/cot-wyrm.ts /path/to/rest.obj /path/to/clench.obj
node --test games/chain-of-thought/talons.test.ts
```

## The Architect’s six hands

Open `architect.blend` in Blender 5.3.1. Play the 33-frame loop to watch the thumb oppose four fingers around the reference hilt. Enable overlays to inspect the palm and fifteen finger bones in Pose Mode. The game mirrors this study across the two blade banks and blends the three grip samples independently on each arm.

1. Keep the six mesh layers selected as saved. These are Nappa, Gold, Bone, Garnet, Vermilion and Heme. Exclude the hilt reference and armature. Keep the existing modifiers enabled.
2. Export the selection as Wavefront OBJ at frame 1 for release, 9 for the hook and 17 for a firm lock. Use scale 1, −Z forward, Y up, Apply Modifiers and Selection Only. Disable triangulation, normals, UVs and materials. Keep mesh order identical in every sample.
3. From the repository root, run the packer and the wrist and blade checks.

```sh
node tools/cot-architect.ts release.obj hook.obj lock.obj
node --test games/chain-of-thought/mudra.test.ts
```

Only the packed mesh and two signed displacement fields ship with the game. The renderer adds roll around the hilt and bends the cuff to meet the forearm after the limb solver runs.
