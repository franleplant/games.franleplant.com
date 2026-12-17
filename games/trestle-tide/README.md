# Trestle & Tide

Build a bridge, send the train, and refine the structure after inspecting the loads. The campaign has 16 crossings. Each records three independent stars for delivery, reaching the cost target and carrying heavy freight. The hint shows one freight-capable layout. The cheaper targets reward experimenting with alternative designs. Earned stars unlock engine paint in the shed.

Daily dispatch changes at midnight UTC. Workshop allows unlimited materials, 3–12 panels, 0–6 cars, three wind settings and four foundation layouts. The browser stores each design, its best cost and the cheapest successful layout locally. Use Pause → Recall best to recover that layout.

## Controls

| Action                | Pointer or touch                                         | Keyboard                               |
| --------------------- | -------------------------------------------------------- | -------------------------------------- |
| Build                 | Drag or tap two dots                                     | Arrows or WASD, then Enter at each end |
| Refund                | Tap near the middle of a beam                            | Redraw it with the same material       |
| Change material       | Tap a material, then redraw a beam to replace it         | 1–3                                    |
| Undo and redo         | Curved arrows                                            | Z and Y                                |
| Zoom                  | Magnifier, then drag background                          | + or −, move cursor to pan             |
| Blueprint and freight | Light bulb and crate                                     | H and G                                |
| Run and change speed  | Send train, then speed                                   | Space                                  |
| Inspect               | Magnifier during a run or Inspect in results, then scrub | I, then tab to slider and use arrows   |
| Camera                | Drag during a run, camera to freeze, tap to resume       | C freezes and resumes                  |
| Return to build       | Edit                                                     | R                                      |
| Pause and mute        | Pause and music                                          | P and M                                |

## Implementation

The bridge is a planar truss in a 3D scene. Both sides share the same structural model. The engine uses 600 fixed steps per second. Each wheel samples the deformed track, distributing a sprung contact load to its supporting joints. Axial elasticity, damping, compression limits, overload duration, material mass, wind, tension-only cables and moving pontoons determine the result. Train speed is prescribed, and derailment uses arcade limits for pitch and displacement. This is a game model.

The inspector re-simulates up to a selected time with the original layout. Orange indicates compression, mint indicates tension, and red marks imminent overload. The ring identifies the highest load relative to a member’s capacity.

Run the game tests from the arcade root with Node 24 using `node --test games/trestle-tide/engine.test.ts`. The tests exercise actual campaign layouts, cheaper designs, both train loads, daily contracts, material limits, failures, replay, workshop and undo behavior.
