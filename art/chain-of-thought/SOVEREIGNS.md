# Veil Moth and Bell Warden

Open [sovereigns.blend](sovereigns.blend) in Blender 5.3.1. Both actors have their own
armature, editable geometry and weights. Play frames 1–38 to preview the guard change.
The native action is for posing. The game reads the bind skeleton and animates each
combat beat from the fight clock.

- **Veil Moth** has 34 joints. The `sail` joints carry the upper wings, `tipwing` adds
  delayed flex to the outer rays and `fin` folds each lower swallowtail. The `plume`
  pair pivots the antennae.
- **Bell Warden** has 32 joints. The `chime` joints carry the shoulder bells and each
  `clapper` swings inside its bell. The `mane` pair trails the head turn.
- **Shared controls** include independent upper lids, a jaw, locks, shoulder guards,
  arm and leg chains and
  two-stage skirt panels. The game holds the lower `hem` edges above the floor.
  Keep the hand pivots in the grips and the last section of the train rigidly
  weighted to its hem joint.

The ankle pivots sit 0.118 units above the sole. The contact edges in the rest
pose are 0.122 behind the ankle and 0.25 forward of it. These edges match the
heel and toe roll in `footwork.ts`. Moth's slipper rises beyond the toe, while
the Warden's thicker sole has a broad bearing surface beneath the heel and ball.
Test the skinned vertices after edits because the foot bones carry no child meshes.

The editable point attribute `_CAVITY` contains local occlusion at bind time.
Its initial bake uses 24 cosine-weighted rays at each vertex, limited to 0.104
units. Strongly occluded points approach 1. Keep this channel on edited meshes.
New vertices can interpolate the values from surrounding vertices.

The neutral hand pivot sits on the hilt axis. `grip.ts` moves the elbow and
forearm around that axis after the blade solve, then restores the neutral
segment lengths before the next solve. Keep the wrist's soft inner wrap
weighted across hand and elbow, the broad guard on the elbow, and the
fingertips and haft on the hand. The pommel spans local Z from −0.295 to
−0.229 with radius 0.058. Check the wrapped shaft up to −0.15 with radius
0.046. The web combat pose is the reference for this corrective motion.

## Refreshing the game asset

1. Leave both armatures and their attached meshes in their original object transforms.
   Keep the joint names and hierarchy. Use one or two normalized influences per vertex.
   Use material names `enamel_rrggbb` for lacquer or `glow_rrggbb` for luminous inlay.
   The six lowercase hexadecimal digits set the palette in the game. Set the
   Principled BSDF's Metallic and Roughness sliders on each material. Their values
   also control the metal glint, lacquer and soft cloth response in combat.
2. At frame 1, export the whole scene as a glTF binary file with +Y up, skinning,
   materials and custom attributes enabled. Include `_CAVITY`. Disable normals, tangents, compression, cameras, lights and animation.
   Preserve the rest pose for the skin bind.
3. Run the converter from the repository root with Node.js 24. The second line checks
   both actors for normalized weights, instance isolation, articulation and floor clearance.

```sh
node tools/cot-sovereigns.ts /path/to/sovereigns.glb
node --test games/chain-of-thought/sovereigns.test.ts
```

The converter derives pivots from the inverse bind matrices, packs each pair of
cavity values into one byte, preserves the material palette and writes
`games/chain-of-thought/throne-sculpt.ts`. Each actor uses two indexed draws sharing
one skin. Keep the editable Blender file and regenerated TypeScript asset together.
