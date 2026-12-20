# Veil Moth and Bell Warden

Open [sovereigns.blend](sovereigns.blend) in Blender 5.3.1. Both actors have their own
armature, editable geometry and weights. Play frames 1–38 to preview the guard change.
The native action is for posing. The game reads the bind skeleton and animates each
combat beat from the fight clock.

- **Veil Moth** has 32 joints. The `sail` joints carry the upper wings, `tipwing` adds
  delayed flex to the outer rays and `fin` folds each lower swallowtail. The `plume`
  pair pivots the antennae.
- **Bell Warden** has 30 joints. The `chime` joints carry the shoulder bells and each
  `clapper` swings inside its bell. The `mane` pair trails the head turn.
- **Shared controls** include a jaw, locks, shoulder guards, arm and leg chains and
  two-stage skirt panels. The game holds the lower `hem` edges above the floor.
  Keep the hand pivots in the grips and the last section of the train rigidly
  weighted to its hem joint.

## Refreshing the game asset

1. Leave both armatures and their attached meshes in their original object transforms.
   Keep the joint names and hierarchy. Use one or two normalized influences per vertex.
   Use material names `enamel_rrggbb` for lacquer or `glow_rrggbb` for luminous inlay.
   The six lowercase hexadecimal digits set the palette in the game.
2. At frame 1, export the whole scene as a glTF binary file with +Y up, skinning and
   materials enabled. Disable normals, tangents, compression, cameras, lights and animation.
   Preserve the rest pose for the skin bind.
3. Run the converter from the repository root with Node.js 24. The second line checks
   both actors for normalized weights, instance isolation, articulation and floor clearance.

```sh
node tools/cot-sovereigns.ts /path/to/sovereigns.glb
node --test games/chain-of-thought/sovereigns.test.ts
```

The converter derives the pivots from the inverse bind matrices and writes
`games/chain-of-thought/throne-sculpt.ts`. Each actor uses two indexed draws sharing
one skin. Keep the editable Blender file and regenerated TypeScript asset together.
