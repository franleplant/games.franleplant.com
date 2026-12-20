# A duelist’s grip

Open `tenouchi.blend` in Blender 5.3.1. Scrub frames 1–49 at 30 Hz. Frame 1 releases the fingers, 9 hooks the little finger, 17 settles the index around the wrapping and 25 locks the thumb in opposition. The remaining frames reverse the motion. Enable viewport overlays to inspect the 16 joints in Pose Mode. The cylinder represents the 0.037-unit grip.

Deerskin is one continuous closed surface of 3,058 vertices. Each finger shares the webbing of its neighbor, and the thumb emerges from a lateral opening in the palm. The leather was subdivided, then shaped by masked inflate, carve, smooth and sharpen passes. Five other mesh layers carry hard and textile finishes. All six use the same armature. The full-body study in `warriors.blend` includes the revised gloves on both fighters.

Inspect the thumb side first. On release, the thumb straightens near the palm and the index and middle fingers extend ahead of the little finger. Under load, the shorter thumb folds across the index. The saddle swells at the base of the thumb and flattens where it meets the wrapping. On the reverse side, the knuckles follow a shallow arc. The little and ring fingers curl in sooner and more tightly than the index. Keep the small leather-to-leather gap between the thumb and index when changing the final pose.

## Export

1. Preserve the saved selection of Wrist and its six meshes. Exclude the camera and hilt reference. Keep the Scene frame rate and the first 25 frames unchanged. Frame 25 is the rest pose of the hand.
2. Export glTF 2.0 in binary GLB format with Selected Objects, +Y Up, skinning and animations enabled. Choose Scene for the animation mode and limit to the scene playback range. Disable UVs, normals and materials. Do not bake the armature into the mesh.
3. Pack the result from the repository root using Node 24.

```sh
node tools/cot-tenouchi.ts /path/to/hand.glb
node --test games/chain-of-thought/tenouchi.test.ts
```

The packer writes `games/chain-of-thought/tenouchi-sculpt.ts`. It preserves the indexed geometry, material ranges and bone hierarchy, quantizes vertex weights to bytes and samples four rotations per joint. The game mirrors the hand for the opposite sword, drives the off hand from the solved clearance to the pommel, and rolls the proximal wrist toward the forearm while clearing the grip. The live poses share the existing garment draw batch.

The game adds a final adjustment to the support hand after the arm solve. During a two-handed cut, `followGrip` computes the sword axis in the receiving wrist’s frame. The palm can slide up to 0.03 units beneath the cuff, following the shaft on approach and slipping off the pommel on release. The palm returns to its neutral offset when the hand is free. This adjustment leaves the driving sword unchanged.

Check the wrist from the palm and back, in both guard and a loaded two-handed cut. The regression tests check that the glove stays closed and connected, both hands deform symmetrically, and the finger roots reach the wrapping without cutting across the grip core. The equipped-hand checks also measure the fingertip pads and the distance from the thumb to the index surface at three levels of pressure.
