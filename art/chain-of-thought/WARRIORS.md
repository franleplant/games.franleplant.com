# Ronin and Kitsune body workshop

Open `warriors.blend` in Blender 5.3.1. The scene opens at frame 23, when both fighters are loading a cut. Scrub frames 1–67 to inspect the guard, anticipation, cut and recovery. The keys sample one sword exercise from the combat rig at 60 Hz. The moving weapons reach beyond the portrait camera, so orbit the viewport to inspect their tips.

## What is editable

Select either Combat armature and enable viewport overlays to see the primary posing controls. In Armature Data Properties, show **Cloth and muscle drivers** to inspect the secondary controls. The Ronin has 22 combat joints and 159 secondary controls. Kitsune has 24 and 151 respectively. The native actions include the body, grip, joint pivots, muscle controls and animated cloth guides. The game continues to solve the movement, contacts and cloth for the live fight.

Each fighter has three collections.

- **Sculpt** holds the seven original torso surfaces for export. The Fabric core runs from the hip band to the neck. The other layers follow the scapulae, stretch around the lower ribs and form the breastplate, raised lames, trim and central seal. The control mesh was constructed in Blender and shaped with masked inflate, carve, smooth and sharpen passes. `Load • left` and `Load • right` are independently keyed for inspection. `Export • bilateral` stores the full displacement without the lateral masks.
- **Regalia** includes the continuous sleeves and trouser legs, leather facings, [gloves](TENOUCHI.md), masks, clothing and weapons. The limb meshes and their weight palettes were captured from the game for fit and continuity checks. See [the Blender studies](SCULPTS.md) for the editable garment surfaces. Watch the shoulder lining roll under the pauldron and the leg compress around the kneecap. The Workbench display uses vertex pigments. It omits the game's material atlas, shader effects, particles and lighting.
- **Foundation** is an optional full anatomical fit study. Hide Sculpt and Regalia, then enable Foundation in the viewport to see it. The welded body combines the torso, limb studies, modeled head, gloves and feet. Each volume was voxel remeshed, sculpted and weighted across the bending joints. Its smooth gloved hands and head are fit proxies. The detailed costume and mask are separate. This study stays in the Blender scene to avoid adding concealed geometry to the browser.

## Export the torso

Use a working copy of the file. Make each pair of exports from the same selection in the same session.

1. For one character, select the seven mesh objects in **Sculpt**, from Fabric through Gem. Keep their names. The part before the first dot identifies the finish.
2. Clear their parents with **Clear Parent**, then clear object transforms to put their local origins at the world origin. Remove the Armature modifiers on just those objects. The game expects spine-local coordinates.
3. In each object's shape key editor clear the animation on its shape key data and set all three relative keys to zero. Alternatively, mute both animated Load keys for the two exports. Leave the bilateral key unmuted.
4. Export the selection to Wavefront OBJ with scale 1, forward −Z and up Y. Enable Selection Only and Apply Modifiers. Disable materials, UVs, normals and triangulation. Use `ronin-rest.obj` or `fox-rest.obj`.
5. Set **Export • bilateral** to 1 on every selected object, keep the other keys at zero and export `ronin-load.obj` or `fox-load.obj`. Repeat for the second fighter. Close this working copy without replacing the source scene.
6. With Node.js 24 from the repository root, pack all four OBJ files from the same directory.

```sh
node tools/cot-body.ts /path/to/exports
```

The game consumes `games/chain-of-thought/torso-sculpt.ts`. The runtime splits the bilateral displacement by side and transfers the same continuous weight fields to the trim and the chest. Inspect both outfits under full twist before publishing an edit.
