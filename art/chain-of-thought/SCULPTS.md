# Masks and limb studies

Open `masks.blend` or `limbs.blend` in Blender 5.3.1. Each file contains a selected quad mesh, a posing armature and a camera for clay inspection. The armatures let artists rotate either mask or twist individual limb studies. Enable viewport overlays to see their bones. The game binds the sculpted surfaces to its own combat rig.

The first relative shape key stores the relief pass over a subdivided cage. The mask sculpt uses localized inflate, carve, sharpen and volume-preserving smooth passes around the brows, cheekbones and smile. The limb sculpt defines the muscle bellies and tendon insertions from both sides. Set that key to zero for the earlier surface and restore it to one for both exports. The following shape keys control the expressions or muscle contractions.

## Export states

Use Object Data Properties → Shape Keys. Start from the saved armature rest position. The mask file contains 6,381 vertices and 6,064 quads in two separate shells. The limbs contain 3,400 vertices and 3,392 quads in four closed islands. Preserve the order and layout of both exports.

| Scene | Keep at one | Neutral export, motion keys at zero | Flex export, motion keys at one |
| --- | --- | --- | --- |
| masks.blend | Bone ridges and folded edges | faces-out.obj | faces-flex.obj |
| limbs.blend | Fascia and relief | muscles-out.obj | muscles-flex.obj |

The motion keys in the masks file are Kitsune • Snarl and Tengu • Frown. In the limbs file use Biceps • Guard, Flexors • Grip, Quadriceps • Push and Calf • Lift.

Select just the mesh in Object Mode. Use File → Export → Wavefront OBJ for each state. Set scale to 1, forward to −Z and up to Y. Enable Selection Only and Apply Modifiers. Leave triangulation, UVs, normals and materials disabled. The neutral and flex exports must have identical face indices. Restore motion keys to zero before saving.

## Pack the game data

From the repository root, with Node.js 24, pass the neutral OBJ first and the flex OBJ second.

```sh
node tools/cot-masks.ts /path/to/faces-out.obj /path/to/faces-flex.obj
node tools/cot-limbs.ts /path/to/muscles-out.obj /path/to/muscles-flex.obj
```

Review the affected fighters in motion and Photo mode after packing. Eye rims and the smile intentionally remain open. Check the inserts, armor clearance, and hand contact against both expression endpoints and the poses in between.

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
