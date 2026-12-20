//! Gatekeepers. SDF fields use millimetres, local loft controls use thousandths
//! of standing height, and armor fittings use the skeleton's local coordinates.
use super::kit::{bone::*, material::*, Shape::*, *};
use crate::rig;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

type Brush = FieldBrush<1>;

#[wasm_bindgen(js_name=createKeeper)]
pub fn build(id: u32) -> Model {
    let id = if id < 9 { id } else { 0 };
    let mut m = Model::new(id != 6);
    proportions(&mut m.rig, id);
    match id {
        1 => spirit(&mut m),
        2 => lord(&mut m),
        3 => thorn(&mut m),
        4 => ronin(&mut m),
        5 => bell(&mut m),
        6 => wyrm(&mut m),
        7 => twins(&mut m),
        8 => eclipse(&mut m),
        _ => oni(&mut m),
    }
    m.assemble(&bind_matrices(&m.rig));
    m
}

// The foot solver reads local lengths. Raise the pelvis by the extra leg
// length so both soles stay on their original bind plane.
fn proportions(r: &mut Skeleton, id: u32) {
    let b = &mut r.bones;
    b[2].scale = [0.505, 0.52, 0.45, 0.61, 0.54, 0.51, 0.73, 0.59, 0.54][id as usize];
    if !r.heroic {
        b[2].at = [0.098, 0.299, 0.];
        return;
    }
    let oni = id == 0;
    b[20].at[1] = 0.037;
    b[1].at[1] = 0.036 + if oni { 0.022 } else { 0. };
    b[21].at = [0.009, if oni { 0.253 } else { 0.226 }, 0.];
    b[4].at = [-0.04, -0.032, 0.];
    b[2].at = [
        if oni { 0.039 } else { 0.013 },
        if id <= 1 { 0.078 } else { 0.044 },
        0.,
    ];
    if oni {
        b[0].at[1] += (1. - 1.14) * b[15].at[1] + (1. - 1.21) * b[16].at[1];
    } else if id == 2 {
        b[0].at[1] += 0.032;
    }
    let (upper, lower, shoulder, hip) = match id {
        0 => (0.185, 0.183, 0.213, 0.078),
        2 => (0.196, 0.186, 0.17, 0.073),
        4 => (0.17, 0.154, 0.117, 0.061),
        5 => (0.185, 0.17, 0.154, 0.078),
        7 => (0.155, 0.15, 0.126, 0.061),
        8 => (0.155, 0.15, 0.178, 0.061),
        _ => (0.155, 0.15, 0.117, 0.061),
    };
    for (s, arm, thigh) in [(1., 6, 14), (-1., 11, 17)] {
        if oni {
            b[thigh + 1].at[1] *= 1.14;
            b[thigh + 2].at[1] *= 1.21;
        } else if id == 2 {
            b[thigh + 2].at[1] -= 0.032;
        }
        b[arm + 1].at[1] = -upper;
        b[arm + 2].at[1] = -lower;
        let y = if !oni {
            0.178
        } else if s < 0. {
            0.225
        } else {
            0.21
        };
        b[arm].at = [-s * 0.013, y, s * shoulder];
        b[thigh].at = [-s * 0.018, 0., s * hip];
    }
}

// Each surface has a local palette. Its anchor can differ from the
// bone whose coordinate frame was used to draw the profile.
fn surface(
    m: &mut Model,
    origin: usize,
    palette: &[u8],
    shape: Shape,
    style: Profile,
    sections: &[[f64; 6]],
) {
    rig::begin_mesh();
    profile(shape, style, sections);
    attach(m, finish(), origin, palette);
}

// Bind transforms include the scaled heads and the cant of the kanabo.
// Compose with the same quaternion convention used by the stage.
fn matrix(r: &Skeleton, id: usize) -> [f64; 16] {
    let b = &r.bones[id];
    let (s, w) = (b.bind_yaw / 2.).sin_cos();
    let c = (1. - s * (s + s)) * b.scale;
    let t = w * (s + s) * b.scale;
    let [x, y, z] = b.at;
    let local = [
        c, 0., -t, 0., 0., b.scale, 0., 0., t, 0., c, 0., x, y, z, 1.,
    ];
    if b.parent < 0 {
        return local;
    }
    let p = matrix(r, b.parent as usize);
    std::array::from_fn(|i| {
        let j = i % 4;
        let k = i - j;
        p[j] * local[k]
            + p[j + 4] * local[k + 1]
            + p[j + 8] * local[k + 2]
            + p[j + 12] * local[k + 3]
    })
}
fn bind_matrices(r: &Skeleton) -> Vec<f64> {
    (0..r.bones.len()).flat_map(|i| matrix(r, i)).collect()
}
fn place(p: &mut Part, r: &Skeleton, id: usize) {
    let m = matrix(r, id);
    let transform = |[x, y, z]: Point, w: f64| {
        std::array::from_fn(|k| m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12] * w)
    };
    for v in &mut p.vertices {
        v.pos = f32s(transform(wide(v.pos), 1.));
        v.normal = f32s(unit(transform(wide(v.normal), 0.)));
    }
}
fn resize(p: &mut Part, size: f64) {
    for v in &mut p.vertices {
        v.pos = f32s(scale(wide(v.pos), size));
        v.normal = f32s(unit(wide(v.normal)));
    }
}
fn attach(m: &mut Model, mut p: Part, origin: usize, palette: &[u8]) {
    place(&mut p, &m.rig, origin);
    m.mesh
        .part(p, &m.rig, palette, true, palette.first() == Some(&4));
}

fn fist(m: &mut Model, mut p: Part, hand: usize, size: f64, gripping: bool) {
    resize(&mut p, size);
    for v in &mut p.vertices {
        if !gripping {
            v.pos[1] = (v.pos[1] as f64 - 0.018) as f32;
            v.normal = f32s(unit(wide(v.normal)));
        } else if size > 0.001 {
            let (s, c) = (-1.04_f64).sin_cos();
            let turn = |[x, y, z]: Point| [x, y * c - z * s, y * s + z * c];
            v.pos = f32s(turn(wide(v.pos)));
            v.normal = f32s(unit(turn(wide(v.normal))));
        }
    }
    place(&mut p, &m.rig, hand);
    m.append(p);
}

fn falloff(t: f64) -> f64 {
    (-t * t).exp()
}
fn wedge(t: f64) -> f64 {
    (1. - t.abs()).max(0.)
}

// Diffuse arm ownership across the deltoid for a continuous shoulder socket.
fn shoulder_weights(p: &Part) -> Vec<f32> {
    let mut w: Vec<_> = p
        .vertices
        .iter()
        .map(|v| {
            if (ARM..=OFF_HAND).contains(&v.joints[0]) {
                1_f32
            } else {
                0.
            }
        })
        .collect();
    let mut counts = vec![0u32; w.len()];
    for &i in &p.triangles {
        counts[i as usize] += 1;
    }
    let mut sum = vec![0_f32; w.len()];
    for _ in 0..9 {
        sum.fill(0.);
        for face in p.triangles.chunks_exact(3) {
            let [a, b, c] = [0, 1, 2].map(|i| face[i] as usize);
            sum[a] += w[b];
            sum[b] += w[c];
            sum[c] += w[a];
        }
        for i in 0..w.len() {
            w[i] = (0.25 * w[i] as f64 + 0.75 * sum[i] as f64 / counts[i] as f64) as f32;
        }
    }
    w
}

fn body(m: &mut Model, mut p: Part, oni: bool) {
    let hips = m.rig.bones[0].at[1];
    let at = |id: u8| {
        scale(
            sub(
                m.rig.world(m.rig.palette[id as usize] as usize),
                [0., hips, 0.],
            ),
            1000.,
        )
    };
    let shoulders = shoulder_weights(&p);
    let elbows = [ELBOW, OFF_ELBOW].map(at);
    let wrists = [HAND, OFF_HAND].map(at);
    let knees = [KNEE, OFF_KNEE].map(at);
    let ankle = at(FOOT)[1];
    if oni {
        oni_planes(&mut p, knees, elbows);
    } else {
        // Quilt the undersuit before blending the flexion joints.
        for v in &mut p.vertices {
            let [x, y, z] = wide(v.pos);
            if v.surface[2] != CLOTH as f32 || y < ankle + 34. {
                continue;
            }
            let bias = 0.079 * (x + 0.72 * z.abs());
            let loft = ((0.091 * y + bias).sin() * (0.091 * y - bias).sin()).abs();
            let padding = falloff((y - knees[usize::from(z <= 0.)][1]) / 57.);
            let light = 0.52 + loft * 0.88 - 0.26 * padding * (1. - loft);
            let relief = 2. * loft + padding * (3. * loft - 2.);
            v.color = f32s(scale([0.18, 0.16, 0.26], light));
            v.pos = f32s(add(wide(v.pos), scale(wide(v.normal), relief)));
        }
    }
    for (v, w) in p.vertices.iter_mut().zip(shoulders) {
        let [x, y, z] = wide(v.pos);
        let id = v.joints[0];
        let side = usize::from(z <= 0.);
        let arm = [ARM, OFF_ARM][side];
        let thigh = [THIGH, OFF_THIGH][side];
        let on_arm = (arm..=arm + 2).contains(&id);
        let [ax, elbow, az] = elbows[side];
        let [lx, knee, _] = knees[side];
        if on_arm && y < elbow + 46. {
            if y < elbow - 68. {
                v.hinge(
                    arm + 2,
                    arm + 1,
                    smooth((y - wrists[side][1]) / if oni { 36. } else { 28. }),
                );
            } else {
                let back = ((ax - x) / 40.).clamp(0., 1.);
                let condyle = if oni {
                    falloff(((z - az).abs() - 33.) / 12.) * falloff((y - elbow - 6.) / 21.)
                } else {
                    0.
                };
                v.hinge(
                    arm + 1,
                    arm,
                    smooth((y - elbow + 24. - 18. * back + 12. * condyle) / (48. - 10. * back)),
                );
            }
        } else if on_arm || w as f64 > 0.001 || matches!(id, CHEST | LUMBAR) {
            let torso = 1. - w as f64;
            let lumbar = torso * ((260. - y) / 154.).clamp(0., 1.);
            v.joints = [arm, CHEST, LUMBAR, 0];
            v.weights = [w, (torso - lumbar) as f32, lumbar as f32, 0.];
        } else if (thigh..=thigh + 2).contains(&id) || id == HIPS {
            if y < ankle + 80. {
                v.hinge(thigh + 2, thigh + 1, smooth((y - ankle - 5.) / 54.));
            } else if y < knee + 85. {
                let front = ((x - lx) / 48.).clamp(0., 1.);
                let width = if oni {
                    52. + 86. * front
                } else {
                    40. + 35. * front
                };
                v.hinge(
                    thigh + 1,
                    thigh,
                    smooth(0.5 + (y - knee - if oni { 2. } else { 11. } * front) / width),
                );
            } else if y < 29. || id != HIPS {
                let w = smooth((-y + 29.) / 120.);
                let side = (0.5 + z / (74. + (y + 88.).min(0.) * 0.9).max(10.)).clamp(0., 1.);
                v.joints = [HIPS, THIGH, OFF_THIGH, 0];
                v.weights = [1. - w, w * side, w * (1. - side), 0.].map(|n| n as f32);
            }
        }
    }
    resize(&mut p, 0.001);
    for v in &mut p.vertices {
        v.pos[1] = (v.pos[1] as f64 + hips) as f32;
        v.normal = f32s(unit(wide(v.normal)));
    }
    m.append(p);
}

fn oni_planes(p: &mut Part, knees: [Point; 2], elbows: [Point; 2]) {
    let field: Vec<_> = p.vertices.iter().map(|v| wide(v.normal)).collect();
    p.compute_normals();
    let before: Vec<_> = p.vertices.iter().map(|v| wide(v.normal)).collect();
    for (i, v) in p.vertices.iter_mut().enumerate() {
        if v.surface[2] != SKIN as f32 {
            continue;
        }
        let [x, y, signed_z] = wide(v.pos);
        let z = signed_z.abs();
        let side = usize::from(signed_z <= 0.);
        if y > 355. {
            continue;
        }
        let [hip, knee, leg_z] = knees[side];
        let [shoulder, elbow, arm_z] = elbows[side];
        v.surface[0] = (0.55 + 0.45 * v.surface[0] as f64) as f32;
        let mut offset = 0.;
        let mut light = 0.;
        if y > 40. && x > 24. && z < 150. {
            let height = y - 22.;
            // Sternum, linea alba and the sweep below the costal margin.
            let center = falloff(z / 10.);
            offset -= center
                * (6. * falloff((height - 247.) / 53.) + 3. * falloff((height - 118.) / 79.));
            let rectus = falloff((z - 24.) / 25.) * falloff((height - 122.) / 78.);
            let bias = (if side != 0 { 1. } else { -1. }) * 3.;
            offset += 5. * rectus;
            offset -= rectus
                * (6. * falloff((height - 146. - bias + 0.18 * z) / 11.)
                    + 5. * falloff((height - 101. + bias - 0.12 * z) / 10.));
            offset -= 3.
                * falloff((z - 54. - 0.12 * (height - 144.)) / 10.)
                * falloff((height - 129.) / 61.);
            offset -=
                3. * falloff((height - 191. - 0.0017 * z * z) / 11.) * falloff((z - 58.) / 57.);
            // Carry a narrow occlusion plane under the clavicle onto the
            // deltopectoral groove, then down along the costal margin.
            let collar = height - 288. - z * (if side != 0 { 0.17 } else { 0.089 });
            let chest = falloff((z - 73.) / 73.);
            let under = falloff((height - 191. - 0.0017 * z * z) / 10.) * chest;
            light += chest
                * (0.15 * falloff((collar - 9.) / 8.) - 0.28 * falloff((collar + 5.) / 7.))
                - 0.28 * under
                - 0.19 * center * falloff((height - 216.) / 72.);
            light += 0.23 * rectus
                - 0.2
                    * falloff((z - 54. - 0.12 * (height - 144.)) / 9.)
                    * falloff((height - 129.) / 64.);
            let facing = ((x - 24.) / 27.).min(1.);
            offset = (offset - 3. * under) * facing;
            light *= facing;
        }
        // Cut the intercostal grooves across the flank rather than
        // stopping at the forward-facing abdominal plane.
        if y > 22. + 66. && y < 22. + 233. && z > 48. && z < 150. {
            let height = y - 22.;
            let flank = falloff((z - 100.) / 32.) * falloff((x - 40.) / 32.);
            for j in [0., 1., 2.] {
                let rib = height - (166. - 22. * j) - 0.63 * (z - 72. + 4. * j);
                offset += flank * (2.4 * falloff(rib / 10.) - 3. * falloff((rib + 10.) / 8.));
                light += flank * (0.11 * wedge(rib / 13.) - 0.19 * falloff((rib + 10.) / 7.));
            }
            let oblique = falloff((x - 41.) / 27.) * falloff((z - 79.) / 30.);
            offset -= oblique * 4. * falloff((height - 80. - 0.7 * (z - 73.)) / 9.);
        }
        if y < 0. && z < 160. {
            let h = y - knee;
            let lateral = z - (leg_z).abs();
            let front = x - hip;
            // Preserve the taper of the vasti in side light as well as
            // frontal light. Their two insertions sit at different heights.
            let medial = lateral < 0.;
            let side_plane = falloff(((lateral).abs() - 47.) / 21.);
            let sweep = front - (if medial { 17. } else { 3. }) + 0.16 * (h - 72.);
            let split = side_plane * falloff(sweep / 10.) * falloff((h - 119.) / 69.);
            let tear = side_plane
                * falloff((sweep - 20.) / 21.)
                * falloff((h - (if medial { 72. } else { 96. })) / 58.);
            let tendon = falloff(((lateral).abs() - 25.) / 9.)
                * falloff((front - 39.) / 17.)
                * falloff((h - 6.) / 32.);
            let joint = falloff((h + 21. - 0.24 * front) / 9.) * side_plane;
            // The pointed lower margin of the kneecap turns under into the
            // tendon. Keep this edge visible even when looking down the shin.
            let apex = h + 23. - 0.55 * (lateral).abs();
            let knee_face = falloff((front - 46.) / 24.) * falloff(lateral / 32.);
            let rim = knee_face * falloff(apex / 8.);
            light += knee_face * 0.23 * falloff((h - 10.) / 19.) - 0.54 * rim;
            offset -= 3. * rim;
            let shin = falloff((front - 32.) / 17.) * falloff((h + 132.) / 104.);
            let tibia = shin * wedge((lateral - 0.012 * (h + 43.)) / 13.);
            let heel = falloff((front + 29.) / 15.) * falloff((h + 217.) / 47.);
            offset +=
                heel * (3. * wedge(lateral / 10.) - 3. * falloff(((lateral).abs() - 13.) / 8.));
            let calf = falloff(((lateral).abs() - 40.) / 20.) * falloff((h + 102.) / 76.);
            let edge = front + 6. - 0.14 * (h + 95.);
            let hollow = falloff((front + 27.) / 21.) * falloff((h + 6.) / 28.);
            // Keep the popliteal hollow and the two planes of the calf legible
            // when the leg folds back across the thigh during a deep lunge.
            offset += calf * (3. * falloff((edge + 21.) / 21.) - 3. * falloff(edge / 9.));
            light += calf * (0.15 * falloff((edge + 21.) / 21.) - 0.33 * falloff(edge / 10.))
                - 0.32 * hollow;
            offset += 4. * tear - 4. * split - 3. * tendon - 3. * joint + 2. * tibia;
            light += 0.24 * tear - 0.31 * split - 0.43 * tendon - 0.34 * joint + 0.27 * tibia
                - 0.31 * shin * falloff(((lateral).abs() - 14.) / 9.)
                - 0.24 * heel * falloff(((lateral).abs() - 14.) / 7.);
            // The lateral vastus turns toward the knee. Keep the plane of
            // the patellar tendon intact below it and taper along the shin.
            offset += falloff((front - 49.) / 26.)
                * falloff((h - 130.) / 80.)
                * (4. * falloff((lateral - 8.) / 20.)
                    - 5. * falloff((lateral - 24. - 0.09 * h) / 11.));
            let patella = falloff((front - 40.) / 22.) * falloff((h - 4.) / 33.);
            offset += patella
                * (4. * falloff(lateral / 20.) - 3. * falloff(((lateral).abs() - 26.) / 11.));
            // Narrow behind the joint line and flare into the two condyles.
            let flank = falloff(((lateral).abs() - 43.) / 18.);
            offset += flank
                * (3. * falloff((h - 9.) / 19.)
                    - 5. * falloff((h + 22.) / 16.)
                    - 3. * falloff((h - 48.) / 19.));
            offset -= 4.
                * falloff((front - 34.) / 20.)
                * falloff((h + 27. - 0.18 * (lateral).abs()) / 12.);
            offset += falloff((front - 33.) / 18.)
                * falloff((h + 124.) / 100.)
                * (3. * falloff(lateral / 10.) - 2. * falloff((lateral - 15.) / 10.));
        }
        if z > 140. {
            let h = y - elbow;
            let lateral = z - (arm_z).abs();
            let front = x - shoulder;
            let outside = falloff(((lateral).abs() - 34.) / 18.);
            let crook = falloff((h + 0.29 * lateral - 0.32 * (front - 20.)) / 8.)
                * falloff((front - 24.) / 23.);
            let ulna = falloff((front + 35.) / 14.) * falloff((h - 1.) / 17.);
            let insertion = h - 80. - 1.46 * (front - 5.).abs();
            let deltoid = falloff(insertion / 12.) * falloff((lateral - 44.) / 18.);
            let biceps = outside * falloff((h - 79.) / 54.);
            // Sharpen the lateral insertion and the long diagonal of
            // brachioradialis against the flatter extensor compartment.
            let arm_side = falloff((lateral - 39.) / 19.);
            let radial = front - 17. - 0.12 * (h + 58.);
            let forearm = arm_side * falloff((h + 65.) / 58.);
            let crest = forearm * wedge(radial / 17.);
            offset += 3. * crest - 2. * forearm * falloff((radial + 15.) / 9.);
            light += 0.18 * crest - 0.16 * forearm * falloff((radial + 15.) / 10.);
            offset += arm_side * falloff((h - 117.) / 41.) * 4. * wedge((front - 4.) / 24.);
            offset += 2. * ulna - 3. * crook - 4. * deltoid;
            light += 0.26 * ulna - 0.48 * crook - 0.33 * deltoid
                + biceps
                    * (0.21 * falloff((front - 32.) / 19.) - 0.28 * falloff((front - 14.) / 10.));
            // Tuck the brachialis between biceps and triceps and set off
            // the long extensor plane against the straighter ulnar edge.
            offset -=
                4. * falloff((front - 42.) / 22.) * falloff((h - 154. - 0.66 * lateral) / 15.);
            offset -= 4.
                * falloff((front - 16. - 0.15 * (h - 86.)) / 12.)
                * falloff((h - 80.) / 55.)
                * falloff((lateral - 39.) / 22.);
            offset -= 3.
                * falloff((front + 4. + 0.16 * (h + 66.)) / 10.)
                * falloff((h + 69.) / 45.)
                * falloff((lateral - 37.) / 19.);
        }

        light = light.max(-0.65);
        let warmth = light.max(0.);
        let [r, g, b] = wide(v.color);
        v.color = f32s([
            (r * (1. + light)).min(1.),
            g * (1. + light) + 0.46 * warmth,
            b + 0.19 * warmth,
        ]);
        v.pos = f32s(add(wide(v.pos), scale(field[i], offset)));
    }
    // Transfer the change in slope onto the original field normals.
    p.compute_normals();
    for (i, v) in p.vertices.iter_mut().enumerate() {
        v.normal = f32s(unit(sub(add(field[i], wide(v.normal)), before[i])));
    }
}

// Surface edits are made before applying the origin's bind transform.
fn cloak(p: &mut Part, span: f64, hue: u32, lining: u32) {
    let fall = span * 0.76;
    for s in &mut p.vertices {
        let [x, y, z] = wide(s.pos);
        let v = ((-x * span - y * fall) / (span * span + fall * fall)).clamp(0., 1.);
        let u = (z + 0.035 * v) / (0.115 + 0.163 * v);
        let cut = (21. * u + (8. * u).sin()).cos().max(0.).powi(12)
            * (0.091 + 0.082 * (15. * u).sin().powi(2));
        let hem = v.powi(7);
        let turn = (u - 0.76).max(0.).powi(2);
        let wave = 0.036 * (6. * u + 4. * v).sin() + 0.029 * (12. * u - v * 3.).cos();
        s.pos = f32s([
            x + v * (0.174 * u + wave) + hem * cut,
            y + v * (-0.194 * u + wave + 0.71 * turn)
                + hem * (cut * 0.54 + 0.014 * (48. * u).sin()),
            z + v * (wave * 0.35 + 0.36 * turn),
        ]);
        let [nx, ny, _] = wide(s.normal);
        let dye = if u.abs() > 0.97 {
            0x762539
        } else if nx * fall - ny * span > 0. {
            lining
        } else {
            hue
        };
        let shade = 0.91 + 0.12 * (u * 13. + v * 3.).sin() - 0.23 * hem;
        s.color = f32s(scale(rgb(dye), shade));
    }
    p.compute_normals();
}

fn robe(p: &mut Part, edging: u32) {
    for v in &mut p.vertices {
        let [x, y, z] = wide(v.pos);
        let u = (-y / 0.49).max(0.);
        let a = z.atan2(x + 0.13 * u);
        v.pos[1] = (y - u.powi(5) * (0.021 + 0.034 * (7. * a).sin())) as f32;
        if u > 0.78 {
            v.color = f32s(rgb(edging));
        }
    }
    p.compute_normals();
}

fn blade(p: &mut Part) {
    for v in &mut p.vertices {
        let x = v.pos[0] as f64;
        let t = (x - 0.091) / 0.864;
        let slope = 0.105 * (1.18 * t + 2.46 * t.powi(5)) / 0.864;
        let [nx, ny, _] = wide(v.normal);
        let edge = (slope * nx - ny) / 1_f64.hypot(slope);
        let glint = 0.38 * wedge((x - 0.33) / 0.074) + 0.45 * wedge((x - 0.78) / 0.056);
        v.color = f32s(if edge > 0.19 {
            [0.88 + glint, 0.92 + glint, 1.]
        } else if edge > 0. {
            [0.32 + glint, 0.4 + glint, 0.52 + glint]
        } else {
            [0.095 + glint, 0.11 + glint, 0.19 + glint]
        });
    }
}

fn breastplate(p: &mut Part) {
    for v in &mut p.vertices {
        let [x, y, z] = wide(v.pos);
        let z = z.abs();
        let front = (x / 0.09).max(0.);
        let crest = wedge(z / 0.023);
        let pec = wedge((z - 0.053) / 0.055) * wedge((y - 0.149) / 0.052);
        v.pos[0] = (x + front * (crest * 0.016 + pec * 0.018)) as f32;
        v.pos[1] = (y - front * wedge((y - 0.084) / 0.073) * 0.018 * wedge(z / 0.09)) as f32;
        v.color = f32s(scale(
            [0.186, 0.208, 0.298],
            0.84 + pec * 0.25 + crest * 0.21 + z * 0.64,
        ));
    }
    p.compute_normals();
}

fn limb(p: &mut Part, side: f64, arm: bool) {
    for v in &mut p.vertices {
        let [x, y, z] = wide(v.pos);
        let d = -y;
        let z = z * side;
        let ridge = |center: f64, width: f64, along: f64, length: f64| {
            (-(((center - x) / width).powi(2) + ((d - along) / length).powi(2))).exp()
        };
        let outer = (z / 0.032).clamp(0., 1.);
        let front = (x / 0.032).clamp(0., 1.);
        let (seam, muscle, tendon) = if arm {
            (
                ridge(0.03 - 0.29 * d, 0.011, 0.106, 0.052)
                    + ridge(0.042 - 0.26 * (d - 0.21), 0.009, 0.246, 0.056),
                ridge(-0.017, 0.029, 0.041, 0.047)
                    + ridge(0.029, 0.031, 0.121, 0.045)
                    + ridge(0.016, 0.024, 0.248, 0.05),
                ridge(0.048, 0.04, 0.121, 0.041) * (-(z + 0.012).powi(2) / 0.00069).exp(),
            )
        } else {
            (
                ridge(0.036 + 0.15 * (d - 0.132), 0.012, 0.163, 0.069)
                    + ridge(0.002, 0.008, 0.342, 0.053),
                ridge(0.007, 0.044, 0.131, 0.079) + ridge(-0.022, 0.029, 0.325, 0.056),
                ridge(0.052, 0.05, 0.192, 0.046) * (-(z + 0.021).powi(2) / 0.00081).exp(),
            )
        };
        v.pos[2] = (side * (z + outer * (0.007 * muscle - 0.006 * seam))) as f32;
        v.pos[0] = (x + 0.008 * front * tendon) as f32;
        v.color = f32s(scale(
            wide(v.color),
            1. + outer * (0.06 * muscle - 0.16 * seam) + front * 0.09 * tendon,
        ));
    }
    p.compute_normals();
}

fn greave(p: &mut Part, ankle: f64) {
    for v in &mut p.vertices {
        let [x, y, z] = wide(v.pos);
        if x > 0. && z.abs() < 0.002 {
            v.pos[0] = (x + 0.009) as f32;
        }
        if y > -0.065 {
            v.pos[1] = (y - 0.013 * wedge((x + 0.03) / 0.055)) as f32;
        }
        if y < ankle + 0.051 || y > -0.046 {
            v.color = [0.52, 0.33, 0.2];
        } else if x < 0.017 {
            v.color = [0.15, 0.16, 0.25];
        }
    }
    p.compute_normals();
}

fn poleyn(p: &mut Part, weight: f64, rows: &[[f64; 4]]) {
    for v in &mut p.vertices {
        v.hinge(0, 1, weight);
        let [x, y, z] = wide(v.pos);
        let ridge = wedge(z.abs() / 0.038);
        let row = rows.iter().find(|r| (r[0] - y).abs() < 0.001).unwrap();
        v.pos[0] = (x + row[3] + 0.009 * ridge) as f32;
        v.pos[1] = (y - 0.009 * ridge) as f32;
        if (y - rows[0][0]).abs() < 0.001 {
            v.color = [0.93, 0.64, 0.28];
        } else if x < 0.015 {
            v.color = [0.13, 0.15, 0.23];
        } else if z.abs() < 0.002 {
            v.color = [0.51, 0.59, 0.71];
        }
    }
    p.compute_normals();
}

// A cloth grid carries independent weights for the two moving edge chains.
// Split at pressed folds and close the plies with a turned brass welt.
#[derive(Clone, Copy)]
struct Pin {
    at: Point,
    u: f64,
    v: f64,
    chest: f64,
}

fn sheet(
    p: &mut Part,
    rows: usize,
    cols: usize,
    pleat: usize,
    dye: u32,
    hem: bool,
    sample: impl Fn(usize, usize) -> Pin,
) {
    let stride = cols + 1;
    let grid: Vec<_> = (0..(rows + 1) * stride)
        .map(|i| sample(i / stride, i % stride))
        .collect();
    let vertex = |p: &mut Part, i: usize, depth: f64, color: u32, metal: bool| {
        let Pin { at, u, v, chest } = grid[i];
        let j = i / stride;
        let k = i % stride;
        let along = sub(
            grid[(j + 1).min(rows) * stride + k].at,
            grid[j.saturating_sub(1) * stride + k].at,
        );
        let across = sub(
            grid[j * stride + (k + 1).min(cols)].at,
            grid[j * stride + k.saturating_sub(1)].at,
        );
        let normal = unit(cross(along, across));
        let near = smooth((u + 1.) * 0.5);
        let link = ((v * 3.) as u8).min(2);
        let t = v * 3. - link as f64;
        let id = p.vertices.len() as u32;
        let mut s = Sample {
            pos: f32s(add(at, scale(normal, depth))),
            color: f32s(rgb(color)),
            surface: if metal {
                [1., 0.64, BRASS as f32]
            } else {
                [1., 0., CLOTH as f32]
            },
            joints: [
                19 + link,
                20 + link,
                if link > 0 { 22 + link } else { 19 },
                23 + link,
            ],
            weights: [
                near * (1. - t),
                near * t,
                (1. - near) * (1. - t),
                (1. - near) * t,
            ]
            .map(|w| w as f32),
            ..Default::default()
        };
        if chest > 0. {
            s.joints = [CHEST, 19, 0, 0];
            s.weights = [chest as f32, (1. - chest) as f32, 0., 0.];
        }
        p.vertices.push(s);
        id
    };
    let quad = |p: &mut Part, [a, b, c, d]: [u32; 4]| p.triangles.extend([a, b, c, c, b, d]);
    for start in (0..cols).step_by(pleat) {
        for face in [1., -1.] {
            let base = p.vertices.len() as u32;
            for j in 0..=rows {
                for i in start..=start + pleat {
                    vertex(
                        p,
                        j * stride + i,
                        face * 0.004,
                        if face > 0. { dye } else { 0x2c182e },
                        false,
                    );
                }
            }
            for j in 0..rows {
                for i in 0..pleat {
                    let a = base + (j * (pleat + 1) + i) as u32;
                    let b = a + pleat as u32 + 1;
                    quad(
                        p,
                        if face > 0. {
                            [a, b, a + 1, b + 1]
                        } else {
                            [a + 1, b + 1, a, b]
                        },
                    );
                }
            }
        }
    }
    let border: Vec<_> = (0..rows)
        .map(|j| j * stride)
        .chain((0..cols).map(|i| rows * stride + i))
        .chain((1..=rows).rev().map(|j| j * stride + cols))
        .chain((1..=cols).rev())
        .collect();
    for (i, &a) in border.iter().enumerate() {
        let b = border[(i + 1) % border.len()];
        let gilt = hem && (rows..rows + cols).contains(&i);
        let tone = if gilt { 0xebb24e } else { 0x62142a };
        let ids = [(b, 0.004), (a, 0.004), (b, -0.004), (a, -0.004)]
            .map(|(k, d)| vertex(p, k, d, tone, gilt));
        quad(p, ids);
    }
    if hem {
        for i in 0..cols {
            for j in [rows - 1, rows - 3] {
                if j == rows - 3 && i % 2 != 0 {
                    continue;
                }
                let color = if j == rows - 1 { 0xebb24e } else { 0xffd482 };
                for face in [1., -1.] {
                    let a = j * stride + i;
                    let b = a + stride;
                    let order = if face > 0. {
                        [a, b, a + 1, b + 1]
                    } else {
                        [a + 1, b + 1, a, b]
                    };
                    let ids = order.map(|k| vertex(p, k, face * (0.004 + 0.0007), color, true));
                    quad(p, ids);
                }
            }
        }
    }
}

fn mantle(r: &Skeleton) -> Part {
    let mut p = Part::default();
    let collar = sub(r.world(1), r.world(4));
    let yoke = |u: f64| [-0.083 + 0.051 * u * u, 0.035 - 0.009 * u * u, 0.174 * u];
    let lerp = |a, b, t| add(a, scale(sub(b, a), t));
    for s in [-1., 1.] {
        sheet(&mut p, 8, 8, 4, 0xb91f32, false, |j, i| {
            let t = j as f64 / 8.;
            let i = i as f64 - 4.;
            let u = s * 0.72 + i * 0.07;
            let mut at = lerp(
                add([0.079, 0.174, s * 0.093 + i * 0.004], collar),
                yoke(u),
                t,
            );
            at[1] += (PI * t).sin() * (0.043 + 0.007 * wedge(i / 2.));
            at[2] += s * 0.02 * (PI * t).sin();
            Pin {
                at,
                u,
                v: 0.,
                chest: 1. - smooth(t),
            }
        });
    }
    // Suspension, hem position, fold depth, change in hem length.
    let folds = [
        [-1., -1., 0.009, -0.014],
        [-0.84, -0.88, -0.023, 0.002],
        [-0.74, -0.67, 0.041, 0.016],
        [-0.61, -0.49, -0.032, 0.01],
        [-0.38, -0.18, 0.023, 0.028],
        [0.13, 0.07, -0.02, 0.008],
        [0.51, 0.33, 0.038, 0.015],
        [0.68, 0.52, -0.038, 0.01],
        [0.79, 0.74, 0.028, 0.005],
        [0.91, 0.89, -0.026, -0.012],
        [1., 1., 0.008, -0.052],
    ];
    for (short, steps, seam, hue) in [(false, 25, 0.009, 0xb91f32), (true, 10, 0.021, 0xcc2736)] {
        sheet(&mut p, steps + 3, 60, 6, hue, true, |j, i| {
            let len = if j < steps {
                j as f64 / steps as f64 * (1. - 4. * seam)
            } else {
                [1. - 4. * seam, 1. - 3.4 * seam, 1. - seam, 1.][j - steps]
            };
            let k = (i / 6).min(9);
            let t = i as f64 / 6. - k as f64;
            let [pin, edge, depth, drop] =
                std::array::from_fn(|n| folds[k][n] + (folds[k + 1][n] - folds[k][n]) * t);
            let v = len
                * if short {
                    0.347 + 0.066 * (1. - pin * pin) + 0.016 * pin
                } else {
                    1.
                };
            let u = pin + (edge - pin) * v;
            let fall = v * v;
            let slack = (PI * v).sin();
            let fold =
                (depth + 0.006 * (PI * t).sin()) * (1. - (-6. * v).exp()) * (1. - 0.38 * fall);
            let mut at = lerp(
                yoke(pin),
                [
                    -0.63 * (1.02 - 0.57 * edge),
                    -0.47 - 0.112 * edge + 0.064 * edge * edge - drop,
                    0.208 * edge - 0.032 * edge * edge,
                ],
                v,
            );
            at[0] -= 0.099 * slack
                + 0.044 * fall * (1. - u * u)
                + 0.029 * (2. * PI * v).sin() * slack * (0.48 - u);
            at[1] -= 0.074 * slack
                + 0.038 * fall * (1. - u * u)
                + 0.026 * (2. * PI * v + u).sin() * slack;
            at[2] += 0.067 * slack * (1. - u * u) + 0.021 * (2. * PI * v).sin() * u;
            let lift = fold + if short { 0.012 + 0.027 * len } else { 0. };
            at = add(at, scale([-0.45, 0.56, 0.82], lift));
            let turn = ((u - 0.79) / 0.21).max(0.) * fall;
            at = add(at, scale([-0.096, 0.048, 0.057], turn));
            Pin {
                at,
                u,
                v,
                chest: 0.,
            }
        });
    }
    p.contours = Some(vec![u32::MAX; p.vertices.len()]);
    p.compute_normals();
    p
}

fn paint(color: u32, gloss: f64, ink: bool) -> Paint<'static> {
    Paint {
        color,
        gloss,
        ink,
        ..Default::default()
    }
}
fn line(m: &mut Model, id: u8, color: u32, width: f64, points: &[Point], gloss: f64, sides: usize) {
    let path: Vec<_> = points
        .iter()
        .map(|&[x, y, z]| [x, y, z, width, f64::NAN])
        .collect();
    m.sweep(id, &path, sides, paint(color, gloss, false));
}
fn trim(m: &mut Model, id: u8, y: f64, r: f64, color: u32, width: f64, gloss: f64) {
    line(
        m,
        id,
        color,
        r,
        &[[0., y + width / 2., 0.], [0., y - width / 2., 0.]],
        gloss,
        10,
    );
}
fn rosette(m: &mut Model, id: u8, [x, y, z]: Point, size: f64, hue: u32) {
    for i in 0..7 {
        let a = i as f64 * PI * 2. / 7.;
        let dx = a.cos() * size;
        let dy = a.sin() * size;
        m.sweep(
            id,
            &[
                [x, y, z, 0.004, f64::NAN],
                [x + dx * 0.6, y + dy * 0.6, z + 0.005, size * 0.21, 0.006],
                [x + dx, y + dy, z, 0.003, f64::NAN],
            ],
            5,
            paint(hue, 0.78, false),
        );
    }
    m.orb(
        id,
        [x, y, z + 0.006],
        [size * 0.2, size * 0.2, 0.008],
        paint(0xfff2d2, 0.9, false),
    );
}

// One elliptical course drives both the shell and its lacing.
#[derive(Clone, Copy)]
struct Course {
    angle: f64,
    arc: f64,
    top: [f64; 4],
    bottom: [f64; 4],
    point: f64,
    thickness: f64,
}
impl Course {
    fn at(self, u: f64, v: f64, raise: f64) -> Point {
        let a = u * self.arc / 2.;
        let mix = |i: usize| self.top[i] + (self.bottom[i] - self.top[i]) * v;
        let x = mix(3) + (mix(2) + raise) * a.cos();
        let z = (mix(1) + raise) * a.sin();
        let y = mix(0) - self.point * (1. - u.abs()) * v;
        let (s, c) = self.angle.sin_cos();
        [x * c - z * s, y, z * c + x * s]
    }
    fn mount(self, m: &mut Model, b: u8, color: u32, rim: u32, stitches: usize, cord: u32) {
        let sides = if self.arc < 2. {
            6
        } else if self.arc < 3. {
            8
        } else {
            12
        };
        rig::begin_mesh();
        profile(
            Shell,
            Profile {
                axis: [0., 0., -1.],
                arc: self.arc,
                thickness: self.thickness,
                gloss: 0.59,
                steps: 1,
                sides,
                ..Profile::new(0, color, LACQUER)
            },
            &[self.top, self.bottom]
                .map(|[y, w, d, _]| [0., 1000. * y, 0., 1000. * w, 1000. * d, 0.]),
        );
        let mut p = finish();
        for node in &mut p.vertices {
            let [x, y, z] = wide(node.pos);
            let v = (y - self.top[0]) / (self.bottom[0] - self.top[0]);
            let at = |i: usize| self.top[i] + (self.bottom[i] - self.top[i]) * v;
            let (depth, width) = (at(2), at(1));
            let inset = if (x / depth).hypot(z / width) < 0.98 {
                self.thickness
            } else {
                0.
            };
            let u = 2. * (z / (width - inset)).atan2(x / (depth - inset)) / self.arc;
            node.pos = f32s(self.at(u, v, -inset));
        }
        p.compute_normals();
        attach(m, p, b as usize, &[b]);
        for (v, tone, w) in [(0.92, 0x171526, 0.0038), (1., rim, 0.0027)] {
            let path: Vec<_> = (0..=sides)
                .map(|i| self.at(2. * i as f64 / sides as f64 - 1., v, 0.001))
                .collect();
            line(m, b, tone, w, &path, 0.82, 4);
        }
        for i in 0..stitches {
            let u = (2 * i + 1) as f64 / stitches as f64 - 1.;
            let du = 0.54 / stitches as f64;
            if m.rig.bones[b as usize].name == "oniSode" {
                for side in [-1., 1.] {
                    let hole = u + side * du;
                    m.orb(
                        b,
                        self.at(hole, 0.29, 0.001),
                        [0.006; 3],
                        paint(0xa66a32, 0.86, false),
                    );
                    m.orb(
                        b,
                        self.at(hole, 0.29, 0.004),
                        [0.0035; 3],
                        paint(0xebb24e, 0.89, false),
                    );
                }
            }
            line(
                m,
                b,
                cord,
                0.0025,
                &[
                    self.at(u - du, 0.29, 0.),
                    self.at(u - du * 0.5, 0.49, 0.003),
                    self.at(u, 0.71, 0.002),
                    self.at(u + du * 0.5, 0.49, 0.003),
                    self.at(u + du, 0.29, 0.),
                ],
                0.33,
                4,
            );
        }
    }
    fn lace(self, m: &mut Model, b: u8, lower: Self) {
        for u in [-0.55, 0.55] {
            for side in [-1., 1.] {
                let points = [
                    self.at(u + 0.115 * side, 0.59, 0.003),
                    self.at(u + side * 0.036, 0.96, 0.006),
                    lower.at(u - side * 0.032, 0.35, 0.009),
                    lower.at(u - 0.115 * side, 0.62, 0.002),
                ];
                line(
                    m,
                    b,
                    if side > 0. { 0xff4833 } else { 0xc61e30 },
                    0.0043,
                    &points,
                    0.18,
                    6,
                );
                for hole in [points[0], points[3]] {
                    m.orb(b, hole, [0.0056; 3], paint(0xebb24e, 0.78, false));
                }
            }
        }
    }
}

fn mane(m: &mut Model, oni: bool, first: u8) {
    let locks = [
        [71., 19., 149., 232., 179., 54., 38., 38.],
        [64., 48., 123., 319., 107., 112., 53., -23.],
        [53., 79., 91., 255., 49., 185., 46., 39.],
        [24., 96., 47., 359., 13., 132., 57., -53.],
        [1., 101., 17., 297., -92., 208., 51., 32.],
        [-28., 83., -44., 318., -144., 122., 48., -49.],
        [-38., 74., -87., 206., -223., 171., 40., 25.],
        [0., 33., 14., 265., -174., 27., 71., -26.],
    ];
    let colors = [
        0xfff2df, 0xd8ccdb, 0xfff4df, 0xcabcce, 0xeee2dc, 0xb19eb6, 0xddd0db, 0xa18ca9,
    ];
    let mut curl = first;
    for s in [-1., 1.] {
        for (i, [root, spread, arch, reach, tip, flare, w, hook]) in locks.into_iter().enumerate() {
            let factor = if oni { 1.29 } else { 1.02 } * (1. + 0.14 * (i as f64 * 4.3 + s).sin());
            let len = reach * factor;
            let end = tip
                + 32. * (i as f64 * 3. + s).cos()
                + if !oni {
                    0.
                } else if i < 3 {
                    38.
                } else {
                    -21.
                };
            let width = w * if oni { 1.27 } else { 1. };
            let rise = arch + if oni { 26. } else { 0. };
            let turn = hook * if s > 0. { 1. } else { -0.61 };
            let path = flow(
                &[
                    [12., root, spread * 0.83, width * 0.64],
                    [-58., root * 0.52 + rise * 0.48, spread * 1.16, width],
                    [-len * 0.46, rise, flare * 0.83, width * 0.94],
                    [
                        -len * 0.68,
                        0.55 * rise + 0.45 * end + turn,
                        flare * 1.08,
                        width * 0.64,
                    ],
                    [
                        -len * 0.86,
                        0.21 * rise + end * 0.79 + turn * 0.72,
                        flare,
                        width * 0.29,
                    ],
                    [-len, end, flare * 0.88, 0.2],
                ]
                .map(|[x, y, z, r]| [x / 1000., y / 1000., s * z / 1000., r / 1000., r * 0.00071]),
            );
            let weights: [f64; 11] = std::array::from_fn(|j| j as f64 / 10.);
            let dye = |color, gloss| Paint {
                material: Some(HAIR),
                blend: Some((curl, &weights)),
                ..paint(color, gloss, false)
            };
            m.sweep(3, &path, 6, dye(colors[i], 0.13));
            let crest: Vec<_> = path
                .iter()
                .zip(weights)
                .map(|(&[x, y, z, r, _], t)| {
                    [
                        x + 0.018 * t * t,
                        y + r * 0.33 + turn * 0.0013 * t.powi(4),
                        z + s * (r * 0.52 + 0.014 * t.powi(3)),
                        r * 0.24,
                        r * 0.18,
                    ]
                })
                .collect();
            m.sweep(3, &crest, 5, dye(0xfff2d2, 0.11));
            curl += 1;
        }
    }
}

// The blade, temper line and ember trail share one bevel.
fn bevel() -> [[f64; 6]; 31] {
    std::array::from_fn(|i| {
        let t = i as f64 / 30.;
        let tip = (6. * t - 5.).max(0.).powf(1.65);
        let x = 0.091 + 0.864 * t;
        let y = 0.105 * (0.59 * t.powi(2) + 0.41 * t.powi(6));
        let slope = 0.105 * (1.18 * t + 2.46 * t.powi(5)) / 0.864;
        let w = 0.031 - 0.011 * t - 0.0197 * tip;
        let d = 0.0086 - 0.004 * t - 0.0044 * tip;
        let dy = w / 1_f64.hypot(slope);
        [x, y, -slope * dy, dy, w, d]
    })
}
fn flaming_edge(m: &mut Model) {
    let bevel = bevel();
    for s in [-1., 1.] {
        let path = bevel.map(|[x, y, dx, dy, w, d]| {
            let t = 0.56 + 0.04 * (x * 43.).sin() + 0.025 * (x * 24.).sin();
            [
                x - dx * t,
                y - dy * t,
                s * d * (0.64 / 0.54) * (1. - t),
                w * 0.052,
                d * 0.087,
            ]
        });
        m.sweep(
            9,
            &path,
            5,
            Paint {
                material: Some(STEEL),
                ..paint(0xb3c2cd, 0.72, false)
            },
        );
    }
    for (color, t, width, depth) in [
        (0xfff9dc, -0.988, 0.046, 0.17),
        (0xb72515, 0.89, 0.28, 1.2),
        (0xff6010, 1., 0.2, 1.32),
        (0xffed86, 1.09, 0.079, 1.13),
    ] {
        let path =
            bevel.map(|[x, y, dx, dy, w, d]| [x + dx * t, y + dy * t, 0., w * width, d * depth]);
        m.sweep(9, &path, 6, paint(color, 2., false));
    }
    let spine = |x: f64| {
        let i = bevel.iter().position(|p| p[0] + p[2] >= x);
        if let Some(i @ 1..) = i {
            let a = bevel[i - 1];
            let b = bevel[i];
            let t = (x - a[0] - a[2]) / (b[0] + b[2] - a[0] - a[2]);
            (1. - t) * (a[1] + a[3]) + t * (b[1] + b[3])
        } else {
            let p = bevel[i.unwrap_or(30)];
            p[1] + p[3]
        }
    };
    let mut root = 40;
    for (i, [x, len, h, bend]) in [
        [0.132, 0.13, 0.024, 0.6],
        [0.149, 0.217, 0.042, 1.1],
        [0.269, 0.126, 0.023, 0.8],
        [0.304, 0.235, 0.086, 1.33],
        [0.371, 0.145, 0.029, 0.63],
        [0.475, 0.196, 0.042, 0.63],
        [0.584, 0.224, 0.077, 1.24],
        [0.708, 0.134, 0.027, 1.],
        [0.767, 0.171, 0.037, 0.72],
    ]
    .into_iter()
    .enumerate()
    {
        let path = flow(&flow(
            &[
                [0., -0.09, 0.37],
                [0.21, 0.06, 1.],
                [0.41, 0.45 * bend, 0.83],
                [0.58, 0.32 * bend, 0.45],
                [0.74, 0.57, 0.54],
                [0.84, 0.91, 0.24],
                [1., 1., 0.],
            ]
            .map(|[u, v, t]| {
                let w = t * (0.004 + 0.19 * h);
                [
                    len * u,
                    spine(x + len * u) - spine(x) + v * h,
                    0.014 * (u * 6. + i as f64).sin() * u,
                    w,
                    0.81 * w,
                ]
            }),
        ));
        if h > 0.035 {
            for (color, w) in [(0xff4911, 0.009), (0xffd650, 0.005)] {
                let mut trail = flow(
                    &[
                        [0., 0., 0., w * 0.82],
                        [len * 0.09, h * 0.34, 0.003, w],
                        [len * 0.28, h * 0.57, 0.002, w * 0.57],
                        [len * 0.33, h * 0.89, -0.001, w * 0.29],
                        [len * 0.51, h * 1.02, -0.003, 0.],
                    ]
                    .map(|[x, y, z, r]| [x, y, z, r, r]),
                );
                for v in &mut trail {
                    v[1] -= w;
                    v[4] = v[3] * 0.73;
                }
                m.sweep(root + 1, &trail, 6, paint(color, 2., false));
            }
        }
        for (color, shift, radius) in [
            (0xe9380e, 0.08, 1.),
            (0xff9618, -0.24, 0.85),
            (0xffde64, -0.49, 0.42),
        ] {
            let trail: Vec<_> = path
                .iter()
                .map(|&[a, b, z, w, _]| [a, b + w * shift, z, w * radius, w * (1. - shift)])
                .collect();
            m.sweep(root, &trail, 5, paint(color, 2., false));
        }
        root += if h > 0.035 { 2 } else { 1 };
    }
}

fn round_sweep(m: &mut Model, id: u8, points: &[[f64; 4]], sides: usize, dye: Paint) {
    let path: Vec<_> = points
        .iter()
        .map(|&[x, y, z, w]| [x, y, z, w, f64::NAN])
        .collect();
    m.sweep(id, &path, sides, dye);
}

fn shred(m: &mut Model, id: u8, hue: u32, [x, y, z]: Point, len: f64, w: f64, side: f64) {
    let path = flow(
        &[
            [x, y, z, w * 0.75],
            [x + side * 0.053, y - len * 0.24, z + 0.01, w],
            [x - side * 0.047, y - len * 0.52, z - 0.028, w * 0.96],
            [x - 0.037, y - len * 0.77, z, w * 0.71],
            [x + side * 0.039, y - len * 0.88, z + 0.04, w * 0.5],
            [x + side * 0.03 - 0.06, y - len, z, 0.001],
        ]
        .map(|[x, y, z, r]| [x, y, z, r, r]),
    );
    m.sweep(id, &path, 7, paint(hue, 0.17, true));
}

fn kanabo_studs(m: &mut Model, b: u8) {
    for j in 0..10 {
        let (z, y) = (j as f64 * PI / 5.).sin_cos();
        line(
            m,
            b,
            if j % 2 == 1 { 0x494856 } else { 0x38445b },
            0.003,
            &[
                [0.285, 0.048 * y, 0.048 * z],
                [0.51, 0.062 * y, 0.062 * z],
                [0.752, 0.077 * y, 0.077 * z],
            ],
            0.9,
            6,
        );
    }
    for (i, x) in [0.312, 0.39, 0.465, 0.574, 0.65, 0.712]
        .into_iter()
        .enumerate()
    {
        let d = 0.048 + 0.063 * (x - 0.285);
        for j in 0..6 {
            let a = j as f64 * PI / 3. + [0., 0.41, 0.14, 0.59, 0.23, 0.58][i];
            let h = [0.022, 0.032, 0.026, 0.036, 0.029, 0.025][i]
                + 0.006 * ((i * 3 + j * 5) as f64).sin();
            let stud = |r: f64, w| {
                [
                    x + (r - d) * 0.18 + 0.005 * ((4 * j + i) as f64).cos(),
                    r * a.cos(),
                    r * a.sin(),
                    w,
                ]
            };
            round_sweep(
                m,
                b,
                &[stud(d - 0.009, 0.029), stud(d + 0.008, 0.026)],
                6,
                paint(0x0e1220, 0.56, false),
            );
            round_sweep(
                m,
                b,
                &[
                    stud(d, 0.023),
                    stud(d + 0.011, 0.024),
                    stud(d + h, if i % 2 == 1 { 0.007 } else { 0.015 }),
                    stud(d + h + 0.005, if i % 2 == 1 { 0.002 } else { 0.01 }),
                ],
                5,
                Paint {
                    crease: true,
                    material: Some(STEEL),
                    ..paint(if i == 3 { 0x82746a } else { 0x58566a }, 0.52, false)
                },
            );
        }
    }
}

fn pauldron(m: &mut Model, b: u8, s: f64) {
    let rim = 0xffd76b;
    for i in 0..3 {
        let y = 0.046 - i as f64 * 0.042;
        let w = 0.152 * (1. - i as f64 * 0.084);
        let z = s * (0.093 + i as f64 * 0.012);
        let ridge = [
            [-w * 1.13, y + 0.051, z * 0.7],
            [-w * 0.18, y + 0.037, z],
            [w * 0.86, y + 0.008, z * 0.71],
            [w, y - 0.054, z * 0.73],
            [-w * 0.29, y - 0.043, z * 1.18],
            [-w, y - 0.009, z],
        ];
        m.plate(
            b,
            ridge.to_vec(),
            0.036,
            0.009,
            Paint {
                material: Some(LACQUER),
                ..paint(0xc47a22, 0.6, true)
            },
        );
        for u in [-0.58_f64, -0.25, 0.08, 0.41] {
            let v = z * (1.12 - (u + 0.22).abs() * 0.36) + 0.009;
            let h = y - 0.012 - 0.02 * u;
            line(
                m,
                b,
                if i == 1 { rim } else { 0xa3132b },
                0.004,
                &[
                    [w * u - 0.008, h + 0.016, v - 0.007],
                    [w * u, h, v],
                    [w * u + 0.009, h + 0.017, v - 0.009],
                ],
                0.27,
                6,
            );
            m.orb(
                b,
                [w * u, h - 0.006, v],
                [0.005, 0.006, 0.006],
                paint(0xa66a32, 0.86, false),
            );
        }
        if i == 0 {
            rosette(m, b, [-w * 0.2, y + 0.008, z * 1.12 + 0.006], 0.029, rim);
        }
        let welt = [3, 4, 5].map(|i| add(ridge[i], [0., 0., 0.005 * s]));
        line(
            m,
            b,
            rim,
            if i == 2 { 0.006 } else { 0.003 },
            &welt,
            0.94,
            6,
        );
    }
}

// Keep the numeric controls for each stroke and section together.
#[rustfmt::skip]
fn oni_body() -> Part {
    sculpt([-117., -620., -307.], [174., 573., 307.], [49, 199, 103]);
    // Oni Trunk
    Brush::new(HIPS, 0xaf302a, SKIN, 19.).oval([-9., 5., 0.], [76., 76., 112.], [0., 0., 0.]);
    Brush::new(HIPS, 0xba362b, SKIN, 26.).to(LUMBAR).oval([1., 108., 0.], [65., 133., 88.], [0., 0., 0.]);
    Brush::new(LUMBAR, 0xc0392d, SKIN, 26.).to(CHEST).oval([-9., 245., 0.], [87., 114., 142.], [0., 0., 0.]);
    Brush::new(CHEST, 0x9c2929, SKIN, 23.).to(NECK).stroke([-8., 300., 0.], [18., 417., 0.], 69., 49.);
    Brush::new(NECK, 0xb43129, SKIN, 20.).to(CHEST).stroke([-24., 378., -21.], [-17., 307., -162.], 42., 36.);
    Brush::new(NECK, 0xde5036, SKIN, 12.).to(CHEST).stroke([33., 414., -41.], [54., 319., -17.], 17., 12.);
    Brush::new(CHEST, 0xb4322a, SKIN, 25.).oval([-51., 224., -92.], [42., 123., 46.], [-0.44, 0., 0.]);
    Brush::new(CHEST, 0xcf402d, SKIN, 19.).oval([53., 269., -67.], [40., 48., 78.], [0.12, -0.17, -0.09]);
    Brush::new(CHEST, 0xd2422e, SKIN, 16.).stroke([66., 248., -28.], [52., 276., -134.], 29., 25.);
    Brush::new(CHEST, 0xcf402d, SKIN, 15.).to(OFF_ARM).stroke([58., 265., -101.], [58., 272., -199.], 31., 16.);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).block([62., 313., -18.], [11., 10., 10.], 5., [-0.16, 0., -0.22]);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).stroke([64., 314., -19.], [71., 320., -73.], 10., 9.);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).stroke([71., 320., -73.], [47., 342., -139.], 9., 11.);
    Brush::new(CHEST, 0xd64932, SKIN, 9.).to(OFF_ARM).stroke([47., 342., -139.], [27., 349., -198.], 11., 10.);
    Brush::new(CHEST, 0xc73a2c, SKIN, 13.).to(OFF_ARM).oval([44., 310., -124.], [22., 29., 53.], [0.17, 0.26, 0.04]);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([70., 205., -18.], [59., 176., -67.], 13., 12.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([59., 176., -67.], [26., 157., -101.], 12., 10.);
    Brush::new(LUMBAR, 0xba362b, SKIN, 15.).to(CHEST).oval([24., 126., -69.], [34., 88., 29.], [-0.36, 0., -0.16]);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([57., 188., -72.], [26., 223., -128.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 218., -125.], [3., 236., -136.], 11., 7.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([55., 166., -68.], [26., 201., -116.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 196., -113.], [3., 214., -126.], 11., 7.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([53., 144., -64.], [26., 179., -104.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 174., -101.], [3., 192., -116.], 11., 7.);
    Brush::new(LUMBAR, 0xd1422c, SKIN, 11.).stroke([32., 155., -92.], [52., 86., -49.], 17., 14.);
    Brush::new(LUMBAR, 0xc93c28, SKIN, 14.).oval([18., 87., -75.], [31., 38., 23.], [-0.1, -0.24, -0.28]);
    Brush::new(HIPS, 0xd7492e, SKIN, 14.).to(LUMBAR).stroke([50., 68., -54.], [5., 83., -93.], 8., 7.);
    Brush::new(LUMBAR, 0xce3e2d, SKIN, 13.).to(CHEST).oval([56., 138., -25.], [26., 105., 30.], [-0.034, -0.12, -0.085]);
    Brush::new(NECK, 0xb43129, SKIN, 20.).to(CHEST).stroke([-24., 378., 21.], [-17., 307., 162.], 42., 36.);
    Brush::new(NECK, 0xde5036, SKIN, 12.).to(CHEST).stroke([33., 414., 41.], [54., 319., 17.], 17., 12.);
    Brush::new(CHEST, 0xb4322a, SKIN, 25.).oval([-51., 224., 92.], [42., 123., 46.], [0.44, 0., 0.]);
    Brush::new(CHEST, 0xcf402d, SKIN, 19.).oval([53., 269., 67.], [40., 48., 78.], [-0.12, 0.17, -0.09]);
    Brush::new(CHEST, 0xd2422e, SKIN, 16.).stroke([66., 248., 28.], [52., 261., 134.], 29., 25.);
    Brush::new(CHEST, 0xcf402d, SKIN, 15.).to(ARM).stroke([58., 265., 101.], [34., 257., 199.], 31., 16.);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).block([62., 313., 18.], [11., 10., 10.], 5., [0.16, 0., -0.22]);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).stroke([64., 314., 19.], [71., 320., 73.], 10., 9.);
    Brush::new(CHEST, 0xe85937, SKIN, 7.).stroke([71., 320., 73.], [47., 327., 139.], 9., 11.);
    Brush::new(CHEST, 0xd64932, SKIN, 9.).to(ARM).stroke([47., 327., 139.], [3., 334., 198.], 11., 10.);
    Brush::new(CHEST, 0xc73a2c, SKIN, 13.).to(ARM).oval([44., 295., 124.], [22., 29., 53.], [-0.17, -0.26, 0.04]);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([70., 205., 18.], [59., 176., 67.], 13., 12.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([59., 176., 67.], [26., 157., 101.], 12., 10.);
    Brush::new(LUMBAR, 0xba362b, SKIN, 15.).to(CHEST).oval([24., 136., 69.], [34., 78., 29.], [0.36, 0., -0.16]);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([57., 188., 72.], [26., 223., 128.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 218., 125.], [3., 236., 136.], 11., 7.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([55., 166., 68.], [26., 201., 116.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 196., 113.], [3., 214., 126.], 11., 7.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([53., 144., 64.], [26., 179., 104.], 13., 11.);
    Brush::new(CHEST, 0xcc402a, SKIN, 10.).stroke([30., 174., 101.], [3., 192., 116.], 11., 7.);
    Brush::new(LUMBAR, 0xd1422c, SKIN, 11.).stroke([32., 155., 92.], [52., 96., 49.], 17., 14.);
    Brush::new(LUMBAR, 0xc93c28, SKIN, 14.).oval([18., 97., 75.], [31., 38., 23.], [0.1, 0.24, -0.28]);
    Brush::new(HIPS, 0xd7492e, SKIN, 14.).to(LUMBAR).stroke([50., 68., 54.], [5., 93., 93.], 8., 7.);
    Brush::new(LUMBAR, 0xce3e2d, SKIN, 13.).to(CHEST).oval([56., 138., 25.], [26., 105., 30.], [0.034, 0.12, -0.085]);
    Brush::new(CHEST, 0xb12c26, SKIN, 7.).stroke([66., 305., 0.], [76., 231., 0.], 9., 6.);
    Brush::cut(9.).oval([78., 326., 0.], [15., 15., 17.], [0., 0., -0.4]);
    Brush::cut(8.).stroke([-95., 307., 0.], [-75., 108., 0.], 7., 3.);
    // Oni Skull
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).oval([45., 479., 0.], [63., 72., 62.], [0., 0., 0.]);
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).oval([88., 461., 0.], [38., 48., 53.], [0., 0., 0.]);
    Brush::new(19, 0x972328, SKIN, 10.).block([105., 413., 0.], [37., 24., 47.], 13., [0., 0., -0.19]);
    Brush::new(HEAD, 0xe45133, SKIN, 8.).stroke([84., 508., 0.], [138., 464., 0.], 16., 15.);
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).stroke([52., 480., -41.], [2., 522., -95.], 20., 3.);
    Brush::new(19, 0x972328, SKIN, 10.).stroke([62., 458., -42.], [113., 409., -36.], 22., 17.);
    Brush::new(HEAD, 0xd7472c, SKIN, 7.).block([89., 466., -45.], [28., 13., 16.], 9., [-0.08, -0.35, -0.24]);
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).block([76., 512., -38.], [23., 22., 20.], 12., [-0.39, 0., -0.25]);
    Brush::new(HEAD, 0x9b2124, SKIN, 7.).stroke([68., 516., -53.], [122., 492., -11.], 17., 11.);
    Brush::cut(4.).oval([115., 482., -44.], [38., 13., 24.], [0.21, 0.58, -0.12]);
    Brush::paint(0x260e20, SKIN, 5.).oval([115., 482., -44.], [41., 15., 27.], [0.21, 0.58, -0.12]);
    Brush::new(HEAD, 0xb33428, SKIN, 4.).oval([127., 462., -16.], [19., 11., 13.], [0., 0., 0.]);
    Brush::paint(0x361329, SKIN, 4.).stroke([72., 472., -68.], [101., 442., -52.], 7., 2.);
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).stroke([52., 480., 41.], [2., 522., 95.], 20., 3.);
    Brush::new(19, 0x972328, SKIN, 10.).stroke([62., 458., 42.], [113., 409., 36.], 22., 17.);
    Brush::new(HEAD, 0xd7472c, SKIN, 7.).block([89., 466., 45.], [28., 13., 16.], 9., [0.08, 0.35, -0.24]);
    Brush::new(HEAD, 0xb22d28, SKIN, 14.).block([76., 512., 38.], [23., 22., 20.], 12., [0.39, 0., -0.25]);
    Brush::new(HEAD, 0x9b2124, SKIN, 7.).stroke([68., 516., 53.], [122., 492., 11.], 17., 11.);
    Brush::cut(4.).oval([115., 482., 44.], [38., 13., 24.], [-0.21, -0.58, -0.12]);
    Brush::paint(0x260e20, SKIN, 5.).oval([115., 482., 44.], [41., 15., 27.], [-0.21, -0.58, -0.12]);
    Brush::new(HEAD, 0xb33428, SKIN, 4.).oval([127., 462., 16.], [19., 11., 13.], [0., 0., 0.]);
    Brush::paint(0x361329, SKIN, 4.).stroke([72., 472., 68.], [101., 442., 52.], 7., 2.);
    Brush::cut(4.).oval([137., 434., 0.], [51., 19., 63.], [0., 0., -0.09]);
    Brush::paint(0x240d1e, SKIN, 4.).oval([137., 434., 0.], [54., 21., 66.], [0., 0., -0.09]);
    Brush::paint(0x361329, SKIN, 6.).stroke([141., 393., 0.], [149., 419., 0.], 10., 5.);
    // Sculpt Leg
    Brush::new(THIGH, 0xbb3029, SKIN, 13.).stroke([-18., -16., 70.], [-18., -273., 78.], 61., 32.);
    Brush::new(THIGH, 0xc53b2b, SKIN, 14.).to(KNEE).stroke([-18., -261., 78.], [-23., -312., 78.], 34., 30.);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).stroke([-25., -323., 78.], [-18., -561.3999935091, 78.], 34., 18.);
    Brush::new(KNEE, 0xb3332b, SKIN, 10.).to(FOOT).stroke([-19., -523.3999935091, 78.], [-17., -572.3999935091, 78.], 17., 23.);
    Brush::new(THIGH, 0xbb3029, SKIN, 13.).oval([-47., -100., 84.], [39., 112., 48.], [0.06, 0., -0.12]);
    Brush::new(THIGH, 0xbb3029, SKIN, 13.).oval([-25., -91., 48.], [46., 114., 35.], [-0.14, 0., 0.12]);
    Brush::new(THIGH, 0xd8492e, SKIN, 12.).oval([18., -119., 80.], [39., 109., 34.], [0.1, -0.14, -0.08]);
    Brush::new(THIGH, 0xc83928, SKIN, 12.).oval([-7., -123., 113.], [47., 102., 35.], [0.16, 0., 0.13]);
    Brush::new(THIGH, 0xda462f, SKIN, 9.).stroke([21., -228., 51.], [20., -126., 67.], 23., 11.);
    Brush::new(THIGH, 0xda462f, SKIN, 9.).stroke([21., -229., 51.], [16., -259., 60.], 22., 9.);
    Brush::new(THIGH, 0xd4402d, SKIN, 11.).oval([0., -167., 115.], [39., 73., 30.], [0.15, 0., 0.11]);
    Brush::new(THIGH, 0xbb3029, SKIN, 13.).stroke([33., -166., 84.], [20., -266., 78.], 17., 11.);
    Brush::new(THIGH, 0xc0372a, SKIN, 9.).to(KNEE).oval([-16., -278., 53.], [29., 29., 19.], [0., 0., 0.]);
    Brush::new(THIGH, 0xc0372a, SKIN, 9.).to(KNEE).oval([-16., -278., 103.], [29., 29., 19.], [0., 0., 0.]);
    Brush::new(THIGH, 0xe65334, SKIN, 5.).to(KNEE).block([22., -275., 78.], [15., 15., 21.], 9., [0., 0., -0.16]);
    Brush::new(THIGH, 0xe65334, SKIN, 5.).to(KNEE).stroke([26., -279., 78.], [21., -300., 78.], 14., 8.);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).stroke([15., -298., 78.], [8., -338., 78.], 12., 10.);
    Brush::new(KNEE, 0xd84b31, SKIN, 6.).oval([8., -334., 78.], [13., 21., 15.], [0., 0., -0.1]);
    Brush::new(KNEE, 0xd84b31, SKIN, 6.).stroke([12., -331., 78.], [-2., -549.3999935091, 75.], 9., 5.);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).oval([-8., -392., 100.], [21., 83., 18.], [0.12, 0., -0.12]);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).oval([-50., -363., 95.], [35., 60., 32.], [0.14, 0., 0.16]);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).oval([-49., -387., 64.], [40., 75., 32.], [-0.12, 0., 0.19]);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).stroke([-46., -405., 79.], [-29., -509.3999935091, 78.], 25., 9.);
    Brush::new(KNEE, 0xce432e, SKIN, 8.).stroke([-61., -420., 78.], [-48., -555.3999935091, 78.], 14., 6.);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).stroke([-43., -490.3999935091, 78.], [-39., -558.3999935091, 78.], 12., 10.);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).oval([-21., -545.3999935091, 59.], [11., 16., 9.], [0., 0., 0.]);
    Brush::new(KNEE, 0xbe362a, SKIN, 10.).oval([-21., -555.3999935091, 97.], [11., 16., 9.], [0., 0., 0.]);
    Brush::new(FOOT, 0xb23428, SKIN, 11.).oval([-37., -570.3999935091, 78.], [29., 27., 34.], [0., 0., 0.]);
    Brush::new(FOOT, 0xb23428, SKIN, 11.).oval([9., -563.3999935091, 78.], [53., 19., 32.], [0., 0., -0.27]);
    Brush::new(FOOT, 0xb23428, SKIN, 11.).oval([55., -578.3999935091, 79.], [33., 16., 43.], [0., 0., 0.]);
    Brush::cut(10.).oval([-76., -284., 78.], [29., 19., 32.], [0., 0., 0.09]);
    // Sculpt Arm
    Brush::new(CHEST, 0xbc372b, SKIN, 23.).to(ARM).stroke([-13., 309., 160.], [-13., 285., 213.], 48., 46.);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).stroke([-13., 252., 213.], [-16., 127., 213.], 38., 26.);
    Brush::new(ARM, 0xbc3429, SKIN, 9.).to(ELBOW).stroke([-19., 142., 213.], [-13., 100., 213.], 25., 26.);
    Brush::new(ELBOW, 0xba352b, SKIN, 8.).stroke([-10., 91., 213.], [-13., -28., 213.], 30., 19.);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).oval([-13., 301., 204.], [54., 47., 56.], [-0.21, 0., 0.07]);
    Brush::new(ARM, 0xea603d, SKIN, 9.).block([-16., 345., 205.], [32., 12., 32.], 10., [-0.16, 0.17, -0.09]);
    Brush::new(ARM, 0xde482d, SKIN, 12.).oval([20., 292., 217.], [30., 58., 38.], [0.12, 0.21, -0.32]);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).oval([-46., 280., 222.], [31., 65., 39.], [0.08, -0.27, 0.27]);
    Brush::new(ARM, 0xcf3a2a, SKIN, 10.).oval([-15., 288., 250.], [40., 56., 31.], [0.26, 0.12, -0.12]);
    Brush::new(ARM, 0xd9462d, SKIN, 8.).stroke([6., 277., 256.], [-8., 201., 250.], 21., 8.);
    Brush::new(ARM, 0xd9462d, SKIN, 8.).stroke([-30., 286., 259.], [-8., 201., 250.], 20., 8.);
    Brush::new(ARM, 0xd4442f, SKIN, 11.).oval([12., 209., 208.], [35., 58., 34.], [0.08, 0., -0.2]);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).stroke([16., 188., 206.], [-1., 113., 206.], 22., 9.);
    Brush::new(ARM, 0xb9352c, SKIN, 12.).oval([-38., 217., 217.], [32., 66., 37.], [0.16, 0., -0.1]);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).stroke([-46., 197., 218.], [-41., 124., 213.], 19., 8.);
    Brush::new(ARM, 0xc43b2d, SKIN, 12.).oval([-7., 182., 237.], [24., 46., 17.], [0.16, 0., -0.08]);
    Brush::new(ELBOW, 0xd94a30, SKIN, 5.).block([-43., 116., 214.], [15., 15., 17.], 6., [0.12, 0.19, -0.42]);
    Brush::new(ARM, 0xd94a30, SKIN, 9.).block([-22., 128., 187.], [14., 16., 10.], 7., [-0.34, 0., 0.15]);
    Brush::new(ARM, 0xd94a30, SKIN, 9.).block([-22., 128., 239.], [14., 16., 10.], 7., [0.34, 0., 0.15]);
    Brush::new(ELBOW, 0xd94a30, SKIN, 5.).stroke([-43., 112., 218.], [-28., -29., 220.], 12., 6.);
    Brush::new(ELBOW, 0xd4432b, SKIN, 8.).stroke([-1., 157., 238.], [10., 79., 241.], 10., 17.);
    Brush::new(ELBOW, 0xd4432b, SKIN, 8.).stroke([10., 79., 241.], [-3., -33., 221.], 17., 4.);
    Brush::new(ELBOW, 0xba352b, SKIN, 8.).oval([-23., 64., 230.], [23., 51., 22.], [0.12, 0.25, 0.13]);
    Brush::new(ELBOW, 0xba352b, SKIN, 8.).stroke([-29., 72., 233.], [-22., -34., 225.], 17., 7.);
    Brush::new(ELBOW, 0xba352b, SKIN, 8.).oval([-5., 74., 198.], [31., 48., 27.], [-0.19, 0.13, -0.16]);
    Brush::new(ELBOW, 0xca3d2c, SKIN, 9.).stroke([9., 75., 201.], [-3., -38., 205.], 22., 7.);
    Brush::cut(6.).stroke([18., 126., 197.], [18., 115., 227.], 7., 8.);
    Brush::new(ELBOW, 0xba352b, SKIN, 8.).block([-13., -31., 213.], [17., 15., 20.], 7., [0.06, 0.19, -0.08]);
    Brush::new(ELBOW, 0xd94a30, SKIN, 5.).oval([-21., -30., 231.], [10., 11., 8.], [0., 0., 0.]);
    Brush::new(ELBOW, 0xd4432b, SKIN, 8.).oval([-4., -35., 197.], [10., 12., 8.], [0., 0., 0.]);
    Brush::new(ELBOW, 0xa92929, SKIN, 8.).to(HAND).stroke([-13., -6., 213.], [-13., -51., 213.], 20., 19.);
    // Sculpt Leg
    Brush::new(OFF_THIGH, 0xbb3029, SKIN, 13.).stroke([18., -16., -70.], [18., -273., -78.], 61., 32.);
    Brush::new(OFF_THIGH, 0xc53b2b, SKIN, 14.).to(OFF_KNEE).stroke([18., -261., -78.], [13., -312., -78.], 34., 30.);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).stroke([11., -323., -78.], [18., -561.3999935091, -78.], 34., 18.);
    Brush::new(OFF_KNEE, 0xb3332b, SKIN, 10.).to(OFF_FOOT).stroke([17., -523.3999935091, -78.], [19., -572.3999935091, -78.], 17., 23.);
    Brush::new(OFF_THIGH, 0xbb3029, SKIN, 13.).oval([-11., -100., -84.], [39., 112., 48.], [-0.06, 0., -0.12]);
    Brush::new(OFF_THIGH, 0xbb3029, SKIN, 13.).oval([11., -91., -48.], [46., 114., 35.], [0.14, 0., 0.12]);
    Brush::new(OFF_THIGH, 0xd8492e, SKIN, 12.).oval([54., -119., -80.], [39., 109., 34.], [-0.1, 0.14, -0.08]);
    Brush::new(OFF_THIGH, 0xc83928, SKIN, 12.).oval([29., -123., -113.], [47., 102., 35.], [-0.16, 0., 0.13]);
    Brush::new(OFF_THIGH, 0xda462f, SKIN, 9.).stroke([57., -228., -51.], [56., -126., -67.], 23., 11.);
    Brush::new(OFF_THIGH, 0xda462f, SKIN, 9.).stroke([57., -229., -51.], [52., -259., -60.], 22., 9.);
    Brush::new(OFF_THIGH, 0xd4402d, SKIN, 11.).oval([36., -167., -115.], [39., 73., 30.], [-0.15, 0., 0.11]);
    Brush::new(OFF_THIGH, 0xbb3029, SKIN, 13.).stroke([69., -166., -84.], [56., -266., -78.], 17., 11.);
    Brush::new(OFF_THIGH, 0xc0372a, SKIN, 9.).to(OFF_KNEE).oval([20., -278., -53.], [29., 29., 19.], [0., 0., 0.]);
    Brush::new(OFF_THIGH, 0xc0372a, SKIN, 9.).to(OFF_KNEE).oval([20., -278., -103.], [29., 29., 19.], [0., 0., 0.]);
    Brush::new(OFF_THIGH, 0xe65334, SKIN, 5.).to(OFF_KNEE).block([58., -275., -78.], [15., 15., 21.], 9., [0., 0., -0.16]);
    Brush::new(OFF_THIGH, 0xe65334, SKIN, 5.).to(OFF_KNEE).stroke([62., -279., -78.], [57., -300., -78.], 14., 8.);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).stroke([51., -298., -78.], [44., -338., -78.], 12., 10.);
    Brush::new(OFF_KNEE, 0xd84b31, SKIN, 6.).oval([44., -334., -78.], [13., 21., 15.], [0., 0., -0.1]);
    Brush::new(OFF_KNEE, 0xd84b31, SKIN, 6.).stroke([48., -331., -78.], [34., -549.3999935091, -75.], 9., 5.);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).oval([28., -392., -100.], [21., 83., 18.], [-0.12, 0., -0.12]);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).oval([-14., -363., -95.], [35., 60., 32.], [-0.14, 0., 0.16]);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).oval([-13., -387., -64.], [40., 75., 32.], [0.12, 0., 0.19]);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).stroke([-10., -405., -79.], [7., -509.3999935091, -78.], 25., 9.);
    Brush::new(OFF_KNEE, 0xce432e, SKIN, 8.).stroke([-25., -420., -78.], [-12., -555.3999935091, -78.], 14., 6.);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).stroke([-7., -490.3999935091, -78.], [-3., -558.3999935091, -78.], 12., 10.);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).oval([15., -545.3999935091, -59.], [11., 16., 9.], [0., 0., 0.]);
    Brush::new(OFF_KNEE, 0xbe362a, SKIN, 10.).oval([15., -555.3999935091, -97.], [11., 16., 9.], [0., 0., 0.]);
    Brush::new(OFF_FOOT, 0xb23428, SKIN, 11.).oval([-1., -570.3999935091, -78.], [29., 27., 34.], [0., 0., 0.]);
    Brush::new(OFF_FOOT, 0xb23428, SKIN, 11.).oval([45., -563.3999935091, -78.], [53., 19., 32.], [0., 0., -0.27]);
    Brush::new(OFF_FOOT, 0xb23428, SKIN, 11.).oval([91., -578.3999935091, -79.], [33., 16., 43.], [0., 0., 0.]);
    Brush::cut(10.).oval([-40., -284., -78.], [29., 19., 32.], [0., 0., 0.09]);
    // Sculpt Arm
    Brush::new(CHEST, 0xbc372b, SKIN, 23.).to(OFF_ARM).stroke([13., 324., -160.], [13., 300., -213.], 48., 46.);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).stroke([13., 267., -213.], [10., 142., -213.], 38., 26.);
    Brush::new(OFF_ARM, 0xbc3429, SKIN, 9.).to(OFF_ELBOW).stroke([7., 157., -213.], [13., 115., -213.], 25., 26.);
    Brush::new(OFF_ELBOW, 0xba352b, SKIN, 8.).stroke([16., 106., -213.], [13., -13., -213.], 30., 19.);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).oval([13., 316., -204.], [54., 47., 56.], [0.21, 0., 0.07]);
    Brush::new(OFF_ARM, 0xea603d, SKIN, 9.).block([10., 360., -205.], [32., 12., 32.], 10., [0.16, -0.17, -0.09]);
    Brush::new(OFF_ARM, 0xde482d, SKIN, 12.).oval([46., 307., -217.], [30., 58., 38.], [-0.12, -0.21, -0.32]);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).oval([-20., 295., -222.], [31., 65., 39.], [-0.08, 0.27, 0.27]);
    Brush::new(OFF_ARM, 0xcf3a2a, SKIN, 10.).oval([11., 303., -250.], [40., 56., 31.], [-0.26, -0.12, -0.12]);
    Brush::new(OFF_ARM, 0xd9462d, SKIN, 8.).stroke([32., 292., -256.], [18., 216., -250.], 21., 8.);
    Brush::new(OFF_ARM, 0xd9462d, SKIN, 8.).stroke([-4., 301., -259.], [18., 216., -250.], 20., 8.);
    Brush::new(OFF_ARM, 0xd4442f, SKIN, 11.).oval([38., 224., -208.], [35., 58., 34.], [-0.08, 0., -0.2]);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).stroke([42., 203., -206.], [25., 128., -206.], 22., 9.);
    Brush::new(OFF_ARM, 0xb9352c, SKIN, 12.).oval([-12., 232., -217.], [32., 66., 37.], [-0.16, 0., -0.1]);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).stroke([-20., 212., -218.], [-15., 139., -213.], 19., 8.);
    Brush::new(OFF_ARM, 0xc43b2d, SKIN, 12.).oval([19., 197., -237.], [24., 46., 17.], [-0.16, 0., -0.08]);
    Brush::new(OFF_ELBOW, 0xd94a30, SKIN, 5.).block([-17., 131., -214.], [15., 15., 17.], 6., [-0.12, -0.19, -0.42]);
    Brush::new(OFF_ARM, 0xd94a30, SKIN, 9.).block([4., 143., -187.], [14., 16., 10.], 7., [0.34, 0., 0.15]);
    Brush::new(OFF_ARM, 0xd94a30, SKIN, 9.).block([4., 143., -239.], [14., 16., 10.], 7., [-0.34, 0., 0.15]);
    Brush::new(OFF_ELBOW, 0xd94a30, SKIN, 5.).stroke([-17., 127., -218.], [-2., -14., -220.], 12., 6.);
    Brush::new(OFF_ELBOW, 0xd4432b, SKIN, 8.).stroke([25., 172., -238.], [36., 94., -241.], 10., 17.);
    Brush::new(OFF_ELBOW, 0xd4432b, SKIN, 8.).stroke([36., 94., -241.], [23., -18., -221.], 17., 4.);
    Brush::new(OFF_ELBOW, 0xba352b, SKIN, 8.).oval([3., 79., -230.], [23., 51., 22.], [-0.12, -0.25, 0.13]);
    Brush::new(OFF_ELBOW, 0xba352b, SKIN, 8.).stroke([-3., 87., -233.], [4., -19., -225.], 17., 7.);
    Brush::new(OFF_ELBOW, 0xba352b, SKIN, 8.).oval([21., 89., -198.], [31., 48., 27.], [0.19, -0.13, -0.16]);
    Brush::new(OFF_ELBOW, 0xca3d2c, SKIN, 9.).stroke([35., 90., -201.], [23., -23., -205.], 22., 7.);
    Brush::cut(6.).stroke([44., 141., -197.], [44., 130., -227.], 7., 8.);
    Brush::new(OFF_ELBOW, 0xba352b, SKIN, 8.).block([13., -16., -213.], [17., 15., 20.], 7., [-0.06, -0.19, -0.08]);
    Brush::new(OFF_ELBOW, 0xd94a30, SKIN, 5.).oval([5., -15., -231.], [10., 11., 8.], [0., 0., 0.]);
    Brush::new(OFF_ELBOW, 0xd4432b, SKIN, 8.).oval([22., -20., -197.], [10., 12., 8.], [0., 0., 0.]);
    Brush::new(OFF_ELBOW, 0xa92929, SKIN, 8.).to(OFF_HAND).stroke([13., 9., -213.], [13., -30., -213.], 20., 19.);
    extract()
}

#[rustfmt::skip]
fn oni_off_hand() -> Part {
    sculpt([-62., -70., -66.], [70., 86., 72.], [56, 64, 56]);
    // Sculpt Fist
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).oval([-3., 23., 4.], [43., 26., 37.], [-0.18, 0., 0.09]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).oval([-19., 1., 21.], [23., 33., 19.], [0.38, 0., -0.24]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).oval([19., 7., 22.], [23., 34., 22.], [0.34, 0., 0.22]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([0., 19., 0.], [0., 48., 0.], 29., 22.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).oval([-2., -10., 0.], [35., 25., 28.], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([0., 42., 1.], [28., 8., 27.], 7., [-0.21, 0., -0.19]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([1., 53., 4.], [25., 5., 25.], 4., [0.12, 0., 0.17]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-33., 8., 36.], [26., 31., 35.], 7., 7.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-32., 24., 33.], [33., 4., 40.], 6., 7.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-36., 30., 18.], [-40., 4., -21.], 7., 7.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-42., 8., 13.], [-33., -15., 26.], 6., 6.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-33., -15., 26.], [-9., -23., 26.], 6., 6.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([-9., -23., 26.], [23., -16., 36.], 6., 6.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).stroke([23., -16., 36.], [33., 4., 40.], 6., 6.);
    Brush::paint(0xffe2b3, CLOTH, 2.).stroke([-32., 21., 33.], [27., 4., 39.], 9., 9.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([17.5, 34., -1.], [35., 21., -31.], 13.8, 12.8);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).block([35., 21., -31.], [11.8, 13.8, 12.8], 8.614, [0.47, 0., -0.14]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([35., 21., -31.], [31., -11., -31.], 11.328, 10.738);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).oval([31., -11., -31.], [11.8, 12.8, 11.8], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([31., -11., -31.], [28.6, -30., -8.], 10.856, 9.558);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([28.6, -30., -8.], [29.05, -31., 13.], 9.912, 8.496);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([35., 21., -31.], [11.8, 12., 13.], 5., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([35., 23., -43.], [6.5, 6.5, 5.], 3., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([35., 11., -33.], [11.8, 4., 12.], 3., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([31., -11., -32.], [10.8, 12., 12.], 5., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([31., -4., -33.], [11.8, 4., 13.], 3., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([31., -16., -42.], [6., 6., 6.], 2., [0.4, 0., 0.]);
    Brush::new(OFF_HAND, 0xff8956, SKIN, 1.8).stroke([28.6, -35., -13.], [31., -21., -33.], 6., 6.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([5., 34., -1.], [10., 24., -34.], 14.1, 13.1);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).block([10., 24., -34.], [12.1, 14.1, 13.1], 8.833, [0.47, 0., -0.035]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([10., 24., -34.], [9., -8., -34.], 11.616, 11.011);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).oval([9., -8., -34.], [12.1, 13.1, 12.1], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([9., -8., -34.], [8.4, -33., -8.], 11.132, 9.801);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([8.4, -33., -8.], [8.3, -31., 13.], 10.164, 8.712);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([10., 24., -34.], [12.1, 12., 13.], 5., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([10., 26., -46.], [6.5, 6.5, 5.], 3., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([10., 14., -36.], [12.1, 4., 12.], 3., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([9., -8., -35.], [11.1, 12., 12.], 5., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([9., -1., -36.], [12.1, 4., 13.], 3., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([9., -13., -45.], [6., 6., 6.], 2., [0.4, 0., 0.]);
    Brush::new(OFF_HAND, 0xff8956, SKIN, 1.8).stroke([8.4, -38., -13.], [9., -18., -36.], 6., 6.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([-6.5, 34., -1.], [-13., 20., -32.], 13.3, 12.3);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).block([-13., 20., -32.], [11.3, 13.3, 12.3], 8.249, [0.47, 0., 0.07]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-13., 20., -32.], [-11., -12., -32.], 10.848, 10.283);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).oval([-11., -12., -32.], [11.3, 12.3, 11.3], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-11., -12., -32.], [-9.8, -32., -8.], 10.396, 9.153);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-9.8, -32., -8.], [-10.79, -31., 13.], 9.492, 8.136);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([-13., 20., -32.], [11.3, 12., 13.], 5., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-13., 22., -44.], [6.5, 6.5, 5.], 3., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([-13., 10., -34.], [11.3, 4., 12.], 3., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([-11., -12., -33.], [10.3, 12., 12.], 5., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([-11., -5., -34.], [11.3, 4., 13.], 3., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-11., -17., -43.], [6., 6., 6.], 2., [0.4, 0., 0.]);
    Brush::new(OFF_HAND, 0xff8956, SKIN, 1.8).stroke([-9.8, -37., -13.], [-11., -22., -34.], 6., 6.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([-17.5, 34., -1.], [-35., 13., -29.], 11.8, 10.8);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).block([-35., 13., -29.], [9.8, 11.8, 10.8], 7.154, [0.47, 0., 0.14]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-35., 13., -29.], [-31., -19., -29.], 9.408, 8.918);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).oval([-31., -19., -29.], [9.8, 10.8, 9.8], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-31., -19., -29.], [-28.6, -30., -8.], 9.016, 7.938);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([-28.6, -30., -8.], [-29.05, -31., 13.], 8.232, 7.056);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([-35., 13., -29.], [9.8, 12., 13.], 5., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-35., 15., -41.], [6.5, 6.5, 5.], 3., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([-35., 3., -31.], [9.8, 4., 12.], 3., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).block([-31., -19., -30.], [8.8, 12., 12.], 5., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([-31., -12., -31.], [9.8, 4., 13.], 3., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-31., -24., -40.], [6., 6., 6.], 2., [0.4, 0., 0.]);
    Brush::new(OFF_HAND, 0xff8956, SKIN, 1.8).stroke([-28.6, -35., -13.], [-31., -29., -31.], 6., 6.);
    Brush::cut(1.4).stroke([23., 30., -43.], [21.16, -14., -39.], 2., 2.);
    Brush::cut(1.4).stroke([21.16, -14., -39.], [18.86, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([23., 30., -43.], [21.16, -14., -39.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([21.16, -14., -39.], [18.86, -39., -4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-1., 30., -44.], [-0.92, -14., -40.], 2., 2.);
    Brush::cut(1.4).stroke([-0.92, -14., -40.], [-0.82, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-1., 30., -44.], [-0.92, -14., -40.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-0.92, -14., -40.], [-0.82, -39., -4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-24., 30., -41.], [-22.08, -14., -37.], 2., 2.);
    Brush::cut(1.4).stroke([-22.08, -14., -37.], [-19.68, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-24., 30., -41.], [-22.08, -14., -37.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-22.08, -14., -37.], [-19.68, -39., -4.], 3.8, 3.8);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([26., 14., 23.], [43., -12., 26.], 17., 14.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([43., -12., 26.], [41., -35., -4.], 15., 14.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([41., -35., -4.], [28., -38., -30.], 15., 14.);
    Brush::new(OFF_HAND, 0x341923, LACQUER, 5.).stroke([28., -38., -30.], [4., -21., -44.], 14., 12.);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([43., -34., -4.], [15., 16., 9.], 5., [-0.22, 0.15, 0.14]);
    Brush::new(OFF_HAND, 0xf7dbab, CLOTH, 1.5).block([42., -35., -13.], [14., 16., 4.], 3., [-0.22, 0.15, 0.14]);
    Brush::paint(0xffe2b3, CLOTH, 2.).block([43., -34., -5.], [17., 18., 11.], 6., [-0.22, 0.15, 0.14]);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([34., -40., -21.], [28., -38., -30.], 13., 14.);
    Brush::new(OFF_HAND, 0xe35938, SKIN, 3.).stroke([27., -40., -32.], [4., -21., -44.], 13., 12.);
    Brush::new(OFF_HAND, 0xff8956, SKIN, 1.8).stroke([23., -46., -38.], [6., -29., -50.], 6., 7.);
    Brush::paint(0xf7794a, SKIN, 3.).stroke([25., -42., -36.], [4., -21., -44.], 15., 13.);
    extract()
}

#[rustfmt::skip]
fn oni_kanabo_grip() -> Part {
    sculpt([-62., -70., -66.], [70., 86., 72.], [56, 64, 56]);
    // Sculpt Fist
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([0., 27., -6.], [0., 55., -26.], 29., 24.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).oval([-3., 23., -4.], [43., 26., 37.], [0.18, 0., 0.09]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).oval([-19., 1., -21.], [23., 33., 19.], [-0.38, 0., -0.24]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).oval([19., 7., -22.], [23., 34., 22.], [-0.34, 0., 0.22]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([0., 42., -20.], [28., 8., 27.], 7., [0.21, 0., -0.19]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([1., 53., -23.], [25., 5., 25.], 4., [-0.12, 0., 0.17]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-33., 8., -36.], [26., 31., -35.], 7., 7.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-32., 24., -33.], [33., 4., -40.], 6., 7.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-36., 30., -18.], [-40., 4., 21.], 7., 7.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-42., 8., -13.], [-33., -15., -26.], 6., 6.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-33., -15., -26.], [-9., -23., -26.], 6., 6.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([-9., -23., -26.], [23., -16., -36.], 6., 6.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).stroke([23., -16., -36.], [33., 4., -40.], 6., 6.);
    Brush::paint(0xffe2b3, CLOTH, 2.).stroke([-32., 21., -33.], [27., 4., -39.], 9., 9.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([17.5, 34., 1.], [35., 21., 31.], 13.8, 12.8);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).block([35., 21., 31.], [11.8, 13.8, 12.8], 8.614, [-0.47, 0., -0.14]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([35., 21., 31.], [31., -11., 35.], 11.328, 10.738);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).oval([31., -11., 35.], [11.8, 12.8, 11.8], [0., 0., 0.]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([31., -11., 35.], [28.6, -30., 16.], 10.856, 9.558);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([28.6, -30., 16.], [29.05, -31., -13.], 9.912, 8.496);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([35., 21., 31.], [11.8, 12., 13.], 5., [-0.24, 0.152, -0.216]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([35., 23., 43.], [6.5, 6.5, 5.], 3., [-0.24, 0.152, -0.216]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([35., 11., 33.], [11.8, 4., 12.], 3., [-0.24, 0.152, -0.216]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([31., -11., 36.], [10.8, 12., 12.], 5., [-0.24, 0.152, -0.216]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([31., -4., 37.], [11.8, 4., 13.], 3., [-0.24, 0.152, -0.216]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([31., -16., 46.], [6., 6., 6.], 2., [-0.4, 0., 0.]);
    Brush::new(WEAPON, 0xff8956, SKIN, 1.8).stroke([28.6, -35., 21.], [31., -21., 37.], 6., 6.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([5., 34., 1.], [10., 24., 34.], 14.1, 13.1);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).block([10., 24., 34.], [12.1, 14.1, 13.1], 8.833, [-0.47, 0., -0.035]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([10., 24., 34.], [9., -8., 38.], 11.616, 11.011);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).oval([9., -8., 38.], [12.1, 13.1, 12.1], [0., 0., 0.]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([9., -8., 38.], [8.4, -33., 16.], 11.132, 9.801);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([8.4, -33., 16.], [8.3, -31., -13.], 10.164, 8.712);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([10., 24., 34.], [12.1, 12., 13.], 5., [-0.24, 0.038, -0.054]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([10., 26., 46.], [6.5, 6.5, 5.], 3., [-0.24, 0.038, -0.054]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([10., 14., 36.], [12.1, 4., 12.], 3., [-0.24, 0.038, -0.054]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([9., -8., 39.], [11.1, 12., 12.], 5., [-0.24, 0.038, -0.054]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([9., -1., 40.], [12.1, 4., 13.], 3., [-0.24, 0.038, -0.054]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([9., -13., 49.], [6., 6., 6.], 2., [-0.4, 0., 0.]);
    Brush::new(WEAPON, 0xff8956, SKIN, 1.8).stroke([8.4, -38., 21.], [9., -18., 40.], 6., 6.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([-6.5, 34., 1.], [-13., 20., 32.], 13.3, 12.3);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).block([-13., 20., 32.], [11.3, 13.3, 12.3], 8.249, [-0.47, 0., 0.07]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-13., 20., 32.], [-11., -12., 36.], 10.848, 10.283);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).oval([-11., -12., 36.], [11.3, 12.3, 11.3], [0., 0., 0.]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-11., -12., 36.], [-9.8, -32., 16.], 10.396, 9.153);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-9.8, -32., 16.], [-10.79, -31., -13.], 9.492, 8.136);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([-13., 20., 32.], [11.3, 12., 13.], 5., [-0.24, -0.076, 0.108]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([-13., 22., 44.], [6.5, 6.5, 5.], 3., [-0.24, -0.076, 0.108]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([-13., 10., 34.], [11.3, 4., 12.], 3., [-0.24, -0.076, 0.108]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([-11., -12., 37.], [10.3, 12., 12.], 5., [-0.24, -0.076, 0.108]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([-11., -5., 38.], [11.3, 4., 13.], 3., [-0.24, -0.076, 0.108]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([-11., -17., 47.], [6., 6., 6.], 2., [-0.4, 0., 0.]);
    Brush::new(WEAPON, 0xff8956, SKIN, 1.8).stroke([-9.8, -37., 21.], [-11., -22., 38.], 6., 6.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([-17.5, 34., 1.], [-35., 13., 29.], 11.8, 10.8);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).block([-35., 13., 29.], [9.8, 11.8, 10.8], 7.154, [-0.47, 0., 0.14]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-35., 13., 29.], [-31., -19., 33.], 9.408, 8.918);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).oval([-31., -19., 33.], [9.8, 10.8, 9.8], [0., 0., 0.]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-31., -19., 33.], [-28.6, -30., 16.], 9.016, 7.938);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([-28.6, -30., 16.], [-29.05, -31., -13.], 8.232, 7.056);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([-35., 13., 29.], [9.8, 12., 13.], 5., [-0.24, -0.152, 0.216]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([-35., 15., 41.], [6.5, 6.5, 5.], 3., [-0.24, -0.152, 0.216]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([-35., 3., 31.], [9.8, 4., 12.], 3., [-0.24, -0.152, 0.216]);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).block([-31., -19., 34.], [8.8, 12., 12.], 5., [-0.24, -0.152, 0.216]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([-31., -12., 35.], [9.8, 4., 13.], 3., [-0.24, -0.152, 0.216]);
    Brush::new(WEAPON, 0xea9b45, BRASS, 1.5).block([-31., -24., 44.], [6., 6., 6.], 2., [-0.4, 0., 0.]);
    Brush::new(WEAPON, 0xff8956, SKIN, 1.8).stroke([-28.6, -35., 21.], [-31., -29., 35.], 6., 6.);
    Brush::cut(1.4).stroke([23., 30., 43.], [21.16, -14., 39.], 2., 2.);
    Brush::cut(1.4).stroke([21.16, -14., 39.], [18.86, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([23., 30., 43.], [21.16, -14., 39.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([21.16, -14., 39.], [18.86, -39., 4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-1., 30., 44.], [-0.92, -14., 40.], 2., 2.);
    Brush::cut(1.4).stroke([-0.92, -14., 40.], [-0.82, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-1., 30., 44.], [-0.92, -14., 40.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-0.92, -14., 40.], [-0.82, -39., 4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-24., 30., 41.], [-22.08, -14., 37.], 2., 2.);
    Brush::cut(1.4).stroke([-22.08, -14., 37.], [-19.68, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-24., 30., 41.], [-22.08, -14., 37.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-22.08, -14., 37.], [-19.68, -39., 4.], 3.8, 3.8);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([26., 14., -23.], [43., -12., -26.], 17., 14.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([43., -12., -26.], [41., -35., 4.], 15., 14.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([41., -35., 4.], [28., -38., 30.], 15., 14.);
    Brush::new(WEAPON, 0x341923, LACQUER, 5.).stroke([28., -38., 30.], [4., -21., 44.], 14., 12.);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([43., -34., 4.], [15., 16., 9.], 5., [0.22, -0.15, 0.14]);
    Brush::new(WEAPON, 0xf7dbab, CLOTH, 1.5).block([42., -35., 13.], [14., 16., 4.], 3., [0.22, -0.15, 0.14]);
    Brush::paint(0xffe2b3, CLOTH, 2.).block([43., -34., 5.], [17., 18., 11.], 6., [0.22, -0.15, 0.14]);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([34., -40., 21.], [28., -38., 30.], 13., 14.);
    Brush::new(WEAPON, 0xe35938, SKIN, 3.).stroke([27., -40., 32.], [4., -21., 44.], 13., 12.);
    Brush::new(WEAPON, 0xff8956, SKIN, 1.8).stroke([23., -46., 38.], [6., -29., 50.], 6., 7.);
    Brush::paint(0xf7794a, SKIN, 3.).stroke([25., -42., 36.], [4., -21., 44.], 15., 13.);
    Brush::cut(2.).stroke([-68., 0., 0.], [68., 0., 0.], 23.5, 23.5);
    extract()
}

#[rustfmt::skip]
fn oni(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.747, -0.084, 0.];
    r.joint("mandible", 2, [0.031, 0.049, 0.]);
    r.joint("oniSode", 6, [0., 0., -0.004]);
    r.bones[23].scale = 1.02;
    r.joint("chin", 22, [-0.031, -0.049, 0.]);
    r.joint("lock-1_0", 3, [0., 0., 0.]);
    r.bones[25].flex = Some([1., 0.55, -1.]);
    r.joint("lock-1_1", 3, [0., 0., 0.]);
    r.bones[26].flex = Some([2., 0.7098794871135004, -1.]);
    r.joint("lock-1_2", 3, [0., 0., 0.]);
    r.bones[27].flex = Some([3., 0.7227665110968795, -1.]);
    r.joint("lock-1_3", 3, [0., 0., 0.]);
    r.bones[28].flex = Some([1., 0.5768128015313748, -1.]);
    r.joint("lock-1_4", 3, [0., 0., 0.]);
    r.bones[29].flex = Some([2., 0.40620752589149367, -1.]);
    r.joint("lock-1_5", 3, [0., 0., 0.]);
    r.bones[30].flex = Some([3., 0.3678043878140037, -1.]);
    r.joint("lock-1_6", 3, [0., 0., 0.]);
    r.bones[31].flex = Some([1., 0.49691105534220414, -1.]);
    r.joint("lock-1_7", 3, [0., 0., 0.]);
    r.bones[32].flex = Some([2., 0.6748274537565699, -1.]);
    r.joint("lock1_0", 3, [0., 0., 0.]);
    r.bones[33].flex = Some([1., 0.55, 1.]);
    r.joint("lock1_1", 3, [0., 0., 0.]);
    r.bones[34].flex = Some([2., 0.7098794871135004, 1.]);
    r.joint("lock1_2", 3, [0., 0., 0.]);
    r.bones[35].flex = Some([3., 0.7227665110968795, 1.]);
    r.joint("lock1_3", 3, [0., 0., 0.]);
    r.bones[36].flex = Some([1., 0.5768128015313748, 1.]);
    r.joint("lock1_4", 3, [0., 0., 0.]);
    r.bones[37].flex = Some([2., 0.40620752589149367, 1.]);
    r.joint("lock1_5", 3, [0., 0., 0.]);
    r.bones[38].flex = Some([3., 0.3678043878140037, 1.]);
    r.joint("lock1_6", 3, [0., 0., 0.]);
    r.bones[39].flex = Some([1., 0.49691105534220414, 1.]);
    r.joint("lock1_7", 3, [0., 0., 0.]);
    r.bones[40].flex = Some([2., 0.6748274537565699, 1.]);
    r.joint("kanaboGrip", 9, [0.003657684621533561, 0., 0.07383225695981795]);
    r.bones[41].bind_yaw = 0.099;
    m.rig.register(22); // Mandible
    body(m, oni_body(), true);
    fist(m, oni_off_hand(), 13, 0.00104, false);
    fist(m, oni_kanabo_grip(), 41, 0.00104, true);

    // hips
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 48, steps: 4, gloss: 0.21, crease: 37., pleats: 12., amplitude: 0.065, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 52., 0., 80., 69., 0.], [0., 6., 0., 99., 79., 0.], [0., -40., 0., 108., 85., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xd39144, CLOTH) },
        &[
            [84., 25., 0., 7., 7., 0.],
            [81.24155333029, 31.70063761651, 5.40908043289, 7., 7., 0.],
            [74.75201728472, 34., 10.15637980317, 7., 7., 0.],
            [68.67186066373, 30.40087220528, 14.31811244815, 7., 7., 0.],
            [66.6850358252, 23.32546637604, 18.74839912784, 7., 7., 0.],
            [69.54665949281, 17.51243892934, 24.32899023964, 7., 7., 0.],
            [74.6314362476, 16.88098270669, 31.04759747125, 7., 7., 0.],
            [77.77505767755, 21.93714637384, 37.73914235521, 7., 7., 0.],
            [76.10597720627, 29.4387206689, 42.83277032334, 7., 7., 0.],
            [69.9191851029, 34.54044992896, 45.61339521211, 7., 7., 0.],
            [62.35382907248, 34., 47., 7., 7., 0.],
            [57.17621433312, 28.32317010585, 49.11272650855, 7., 7., 0.],
            [56.249223595, 21.42877977999, 53.79872865948, 7., 7., 0.],
            [58.41322208604, 18.05498928857, 61.14714317585, 7., 7., 0.],
            [60.45709431776, 20.62339314141, 69.1566855701, 7., 7., 0.],
            [59.39696961967, 27.63603896932, 74.95331880577, 7., 7., 0.],
            [54.4358122302, 34.66612797207, 76.80628047826, 7., 7., 0.],
            [47.30209457275, 37.28681353887, 75.5104332381, 7., 7., 0.],
            [40.86745310905, 34., 74.04759747125, 7., 7., 0.],
            [37.13066773821, 27.2270434675, 75.62696682792, 7., 7., 0.],
            [36., 21.70577136594, 81.40638795574, 7., 7., 0.],
            [35.62560421784, 21.35457685569, 89.52132863505, 7., 7., 0.],
            [33.88456417567, 26.67874042464, 96.20397727441, 7., 7., 0.],
            [29.85504746522, 34.43531824177, 98.31382706049, 7., 7., 0.],
            [24.249223595, 39.77835569728, 95.55467960609, 7., 7., 0.],
            [18.63497124738, 39.46485722814, 90.79702767117, 7., 7., 0.],
            [14.17434192985, 34., 88.20428304134, 7., 7., 0.],
            [10.87655421727, 27.30202254401, 90.40100415682, 7., 7., 0.],
            [7.856753611277, 24.10854677228, 96.63149898282, 7., 7., 0.],
            [4.257689395545, 26.84067296452, 103.2114030949, 7., 7., 0.],
            [5.143516556419e-15, 34., 106., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xd39144, CLOTH) },
        &[
            [5.143516556419e-15, 34., 106., 7., 7., 0.],
            [-4.257689395545, 41.15932703548, 103.2114030949, 7., 7., 0.],
            [-7.856753611277, 43.89145322772, 96.63149898282, 7., 7., 0.],
            [-10.87655421727, 40.69797745599, 90.40100415682, 7., 7., 0.],
            [-14.17434192985, 34., 88.20428304134, 7., 7., 0.],
            [-18.63497124738, 28.53514277186, 90.79702767117, 7., 7., 0.],
            [-24.249223595, 28.22164430272, 95.55467960609, 7., 7., 0.],
            [-29.85504746522, 33.56468175823, 98.31382706049, 7., 7., 0.],
            [-33.88456417567, 41.32125957536, 96.20397727441, 7., 7., 0.],
            [-35.62560421784, 46.64542314431, 89.52132863505, 7., 7., 0.],
            [-36., 46.29422863406, 81.40638795574, 7., 7., 0.],
            [-37.13066773821, 40.7729565325, 75.62696682792, 7., 7., 0.],
            [-40.86745310905, 34., 74.04759747125, 7., 7., 0.],
            [-47.30209457275, 30.71318646113, 75.5104332381, 7., 7., 0.],
            [-54.4358122302, 33.33387202793, 76.80628047826, 7., 7., 0.],
            [-59.39696961967, 40.36396103068, 74.95331880577, 7., 7., 0.],
            [-60.45709431776, 47.37660685859, 69.1566855701, 7., 7., 0.],
            [-58.41322208604, 49.94501071143, 61.14714317585, 7., 7., 0.],
            [-56.249223595, 46.57122022001, 53.79872865948, 7., 7., 0.],
            [-57.17621433312, 39.67682989415, 49.11272650855, 7., 7., 0.],
            [-62.35382907248, 34., 47., 7., 7., 0.],
            [-69.9191851029, 33.45955007104, 45.61339521211, 7., 7., 0.],
            [-76.10597720627, 38.5612793311, 42.83277032334, 7., 7., 0.],
            [-77.77505767755, 46.06285362616, 37.73914235521, 7., 7., 0.],
            [-74.6314362476, 51.11901729331, 31.04759747125, 7., 7., 0.],
            [-69.54665949281, 50.48756107066, 24.32899023964, 7., 7., 0.],
            [-66.6850358252, 44.67453362396, 18.74839912784, 7., 7., 0.],
            [-68.67186066373, 37.59912779472, 14.31811244815, 7., 7., 0.],
            [-74.75201728472, 34., 10.15637980317, 7., 7., 0.],
            [-81.24155333029, 36.29936238349, 5.40908043289, 7., 7., 0.],
            [-84., 43., 1.298125607096e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xd39144, CLOTH) },
        &[
            [-84., 43., 1.298125607096e-14, 7., 7., 0.],
            [-81.24155333029, 49.67596924209, -5.40908043289, 7., 7., 0.],
            [-74.75201728472, 51.90139411663, -10.15637980317, 7., 7., 0.],
            [-68.67186066373, 48.17926233599, -14.31811244815, 7., 7., 0.],
            [-66.6850358252, 40.93212318924, -18.74839912784, 7., 7., 0.],
            [-69.54665949281, 34.89910380254, -24.32899023964, 7., 7., 0.],
            [-74.6314362476, 34., -31.04759747125, 7., 7., 0.],
            [-77.77505767755, 38.74159405079, -37.73914235521, 7., 7., 0.],
            [-76.10597720627, 45.88253890647, -42.83277032334, 7., 7., 0.],
            [-69.9191851029, 50.57856736435, -45.61339521211, 7., 7., 0.],
            [-62.35382907248, 49.58845726812, -47., 7., 7., 0.],
            [-57.17621433312, 43.41924032887, -49.11272650855, 7., 7., 0.],
            [-56.249223595, 35.99108567874, -53.79872865948, 7., 7., 0.],
            [-58.41322208604, 32.0436165948, -61.14714317585, 7., 7., 0.],
            [-60.45709431776, 34., -69.1566855701, 7., 7., 0.],
            [-59.39696961967, 40.36396103068, -74.95331880577, 7., 7., 0.],
            [-54.4358122302, 46.71047888653, -76.80628047826, 7., 7., 0.],
            [-47.30209457275, 48.61458057776, -75.5104332381, 7., 7., 0.],
            [-40.86745310905, 44.58013454126, -74.04759747125, 7., 7., 0.],
            [-37.13066773821, 37.03054609778, -75.62696682792, 7., 7., 0.],
            [-36., 30.70577136594, -81.40638795574, 7., 7., 0.],
            [-35.62560421784, 29.526405851, -89.52132863505, 7., 7., 0.],
            [-33.88456417567, 34., -96.20397727441, 7., 7., 0.],
            [-29.85504746522, 40.88594133359, -98.31382706049, 7., 7., 0.],
            [-24.249223595, 45.34066159603, -95.55467960609, 7., 7., 0.],
            [-18.63497124738, 44.12360003998, -90.79702767117, 7., 7., 0.],
            [-14.17434192985, 37.74241043472, -88.20428304134, 7., 7., 0.],
            [-10.87655421727, 30.11784291473, -90.40100415682, 7., 7., 0.],
            [-7.856753611277, 25.99005911109, -96.63149898282, 7., 7., 0.],
            [-4.257689395545, 27.78272017689, -103.2114030949, 7., 7., 0.],
            [-1.543054966926e-14, 34., -106., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xd39144, CLOTH) },
        &[
            [-1.543054966926e-14, 34., -106., 7., 7., 0.],
            [4.257689395545, 40.21727982311, -103.2114030949, 7., 7., 0.],
            [7.856753611277, 42.00994088891, -96.63149898282, 7., 7., 0.],
            [10.87655421727, 37.88215708527, -90.40100415682, 7., 7., 0.],
            [14.17434192985, 30.25758956528, -88.20428304134, 7., 7., 0.],
            [18.63497124738, 23.87639996002, -90.79702767117, 7., 7., 0.],
            [24.249223595, 22.65933840397, -95.55467960609, 7., 7., 0.],
            [29.85504746522, 27.11405866641, -98.31382706049, 7., 7., 0.],
            [33.88456417567, 34., -96.20397727441, 7., 7., 0.],
            [35.62560421784, 38.473594149, -89.52132863505, 7., 7., 0.],
            [36., 37.29422863406, -81.40638795574, 7., 7., 0.],
            [37.13066773821, 30.96945390222, -75.62696682792, 7., 7., 0.],
            [40.86745310905, 23.41986545874, -74.04759747125, 7., 7., 0.],
            [47.30209457275, 19.38541942224, -75.5104332381, 7., 7., 0.],
            [54.4358122302, 21.28952111347, -76.80628047826, 7., 7., 0.],
            [59.39696961967, 27.63603896932, -74.95331880577, 7., 7., 0.],
            [60.45709431776, 34., -69.1566855701, 7., 7., 0.],
            [58.41322208604, 35.9563834052, -61.14714317585, 7., 7., 0.],
            [56.249223595, 32.00891432126, -53.79872865948, 7., 7., 0.],
            [57.17621433312, 24.58075967113, -49.11272650855, 7., 7., 0.],
            [62.35382907248, 18.41154273188, -47., 7., 7., 0.],
            [69.9191851029, 17.42143263565, -45.61339521211, 7., 7., 0.],
            [76.10597720627, 22.11746109353, -42.83277032334, 7., 7., 0.],
            [77.77505767755, 29.25840594921, -37.73914235521, 7., 7., 0.],
            [74.6314362476, 34., -31.04759747125, 7., 7., 0.],
            [69.54665949281, 33.10089619746, -24.32899023964, 7., 7., 0.],
            [66.6850358252, 27.06787681076, -18.74839912784, 7., 7., 0.],
            [68.67186066373, 19.82073766401, -14.31811244815, 7., 7., 0.],
            [74.75201728472, 16.09860588337, -10.15637980317, 7., 7., 0.],
            [81.24155333029, 18.32403075791, -5.40908043289, 7., 7., 0.],
            [84., 25., -2.596251214192e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xffd584, CLOTH) },
        &[
            [72., 32.79422863406, 0., 7., 7., 0.],
            [68.08138797381, 26.88353940457, 4.719385391559, 7., 7., 0.],
            [69.14698313094, 19.75923567105, 9.567266974795, 7., 7., 0.],
            [74.23838152979, 16.16010787633, 15.19976274008, 7., 7., 0.],
            [79.57528563327, 18.5083681641, 21.48830630611, 7., 7., 0.],
            [81.13776940828, 25.3066675634, 27.43481878087, 7., 7., 0.],
            [77.37134342587, 32.12879478264, 31.93784727932, 7., 7., 0.],
            [70.17142659524, 34.54847321984, 34.82038184704, 7., 7., 0.],
            [63.5168643779, 31.06815815185, 37.22773616956, 7., 7., 0.],
            [60.74420868733, 24.10973606494, 40.93851122987, 7., 7., 0.],
            [62.35382907248, 18.41154273188, 47., 7., 7., 0.],
            [65.81227082927, 17.89245624183, 54.72104717243, 7., 7., 0.],
            [67.39788197543, 23.05821726294, 61.89870310307, 7., 7., 0.],
            [64.74275837484, 30.66631613457, 66.27270060005, 7., 7., 0.],
            [58.31616177912, 35.87120521736, 67.22898125374, 7., 7., 0.],
            [50.91168824543, 35.43026760338, 66.46803743154, 7., 7., 0.],
            [45.61785810577, 29.84902976013, 67.01295027248, 7., 7., 0.],
            [43.75530258966, 23.04604920992, 71.13050990335, 7., 7., 0.],
            [44.180156861, 19.75923567105, 78.60714302331, 7., 7., 0.],
            [44.30804384311, 22.40994525557, 86.67915682397, 7., 7., 0.],
            [42., 29.5, 91.79869280115, 7., 7., 0.],
            [36.93350948718, 36.60238893164, 92.08823725686, 7., 7., 0.],
            [30.57186042372, 39.29006727063, 88.76352282647, 7., 7., 0.],
            [24.91655807407, 36.06475572472, 85.44862235151, 7., 7., 0.],
            [21.06717771943, 29.34764183327, 85.76134940031, 7., 7., 0.],
            [18.63497124738, 23.87639996002, 90.79702767117, 7., 7., 0.],
            [16.31527446849, 23.56928613598, 98.27657872498, 7., 7., 0.],
            [13.03229930271, 28.93146002696, 104.0118429553, 7., 7., 0.],
            [8.708095230842, 36.71987361827, 104.7314734264, 7., 7., 0.],
            [4.106914273631, 42.08848504047, 100.3344423845, 7., 7., 0.],
            [4.40872847693e-15, 41.79422863406, 94., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xffd584, CLOTH) },
        &[
            [4.40872847693e-15, 41.79422863406, 94., 7., 7., 0.],
            [-3.567994354215, 36.34222882355, 90.05123773841, 7., 7., 0.],
            [-7.267640782906, 29.65068889878, 91.02646482904, 7., 7., 0.],
            [-11.7582045092, 26.45721312705, 95.96752502289, 7., 7., 0.],
            [-16.91424910812, 29.18290178806, 101.0945328494, 7., 7., 0.],
            [-21.74079978861, 36.32937140592, 102.3881375866, 7., 7., 0.],
            [-25.13947340307, 43.46945637867, 98.29458678437, 7., 7., 0.],
            [-26.93628695704, 46.17600860422, 90.71019597818, 7., 7., 0.],
            [-28.27953002189, 42.95069705831, 83.61486444604, 7., 7., 0.],
            [-30.9507202356, 36.2147092803, 80.34635221948, 7., 7., 0.],
            [-36., 30.70577136594, 81.40638795574, 7., 7., 0.],
            [-42.7389884021, 30.34224266848, 84.26302332407, 7., 7., 0.],
            [-48.96742755264, 35.62943748295, 85.19625585168, 7., 7., 0.],
            [-52.42765199695, 43.32451330713, 81.8399695269, 7., 7., 0.],
            [-52.50810791384, 48.58168410389, 74.66534793962, 7., 7., 0.],
            [-50.91168824543, 48.15818966474, 66.46803743154, 7., 7., 0.],
            [-50.66376411197, 42.55950864666, 60.33873144567, 7., 7., 0.],
            [-54.0332987513, 35.70424638248, 57.60035119276, 7., 7., 0.],
            [-60.80876914706, 32.33045589106, 57.11143241143, 7., 7., 0.],
            [-68.22840432917, 34.85973168221, 56.29010261344, 7., 7., 0.],
            [-72.74613391789, 41.79422863406, 53., 7., 7., 0.],
            [-72.48609372471, 48.70736214699, 46.92130048145, 7., 7., 0.],
            [-68.66552275834, 51.1726061771, 39.52006657139, 7., 7., 0.],
            [-64.90985296857, 47.69229110911, 32.80065296407, 7., 7., 0.],
            [-64.83810604182, 40.6883034293, 27.86555159567, 7., 7., 0.],
            [-69.54665949281, 34.89910380254, 24.32899023964, 7., 7., 0.],
            [-76.75733150884, 34.24381975995, 20.88933166648, 7., 7., 0.],
            [-82.28269946217, 39.22856527767, 16.47385753359, 7., 7., 0.],
            [-82.85199172831, 46.611326846, 11.00772142273, 7., 7., 0.],
            [-78.36459261994, 51.54717445945, 5.258305310976, 7., 7., 0.],
            [-72., 50.79422863406, 1.151167991199e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xffd584, CLOTH) },
        &[
            [-72., 50.79422863406, 1.151167991199e-14, 7., 7., 0.],
            [-68.08138797381, 44.85887103015, -4.719385391559, 7., 7., 0.],
            [-69.14698313094, 37.66062978768, -9.567266974795, 7., 7., 0.],
            [-74.23838152979, 33.93849800704, -15.19976274008, 7., 7., 0.],
            [-79.57528563327, 36.11502497731, -21.48830630611, 7., 7., 0.],
            [-81.13776940828, 42.6933324366, -27.43481878087, 7., 7., 0.],
            [-77.37134342587, 49.24781207595, -31.93784727932, 7., 7., 0.],
            [-70.17142659524, 51.35292089679, -34.82038184704, 7., 7., 0.],
            [-63.5168643779, 47.51197638942, -37.22773616956, 7., 7., 0.],
            [-60.74420868733, 40.14785350034, -40.93851122987, 7., 7., 0.],
            [-62.35382907248, 34., -47., 7., 7., 0.],
            [-65.81227082927, 32.98852646485, -54.72104717243, 7., 7., 0.],
            [-67.39788197543, 37.62052316169, -61.89870310307, 7., 7., 0.],
            [-64.74275837484, 44.65494344079, -66.27270060005, 7., 7., 0.],
            [-58.31616177912, 49.24781207595, -67.22898125374, 7., 7., 0.],
            [-50.91168824543, 48.15818966474, -66.46803743154, 7., 7., 0.],
            [-45.61785810577, 41.89338067459, -67.01295027248, 7., 7., 0.],
            [-43.75530258966, 34.37381624882, -71.13050990335, 7., 7., 0.],
            [-44.180156861, 30.33937021232, -78.60714302331, 7., 7., 0.],
            [-44.30804384311, 32.21344788584, -86.67915682397, 7., 7., 0.],
            [-42., 38.5, -91.79869280115, 7., 7., 0.],
            [-36.93350948718, 44.77421792695, -92.08823725686, 7., 7., 0.],
            [-30.57186042372, 46.611326846, -88.76352282647, 7., 7., 0.],
            [-24.91655807407, 42.51537881654, -85.44862235151, 7., 7., 0.],
            [-21.06717771943, 34.90994773201, -85.76134940031, 7., 7., 0.],
            [-18.63497124738, 28.53514277186, -90.79702767117, 7., 7., 0.],
            [-16.31527446849, 27.3116965707, -98.27657872498, 7., 7., 0.],
            [-13.03229930271, 31.74728039768, -104.0118429553, 7., 7., 0.],
            [-8.708095230842, 38.60138595709, -104.7314734264, 7., 7., 0.],
            [-4.106914273631, 43.03053225284, -100.3344423845, 7., 7., 0.],
            [-1.322618543079e-14, 41.79422863406, -94., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xffd584, CLOTH) },
        &[
            [-1.322618543079e-14, 41.79422863406, -94., 7., 7., 0.],
            [3.567994354215, 35.40018161117, -90.05123773841, 7., 7., 0.],
            [7.267640782906, 27.76917655996, -91.02646482904, 7., 7., 0.],
            [11.7582045092, 23.64139275632, -95.96752502289, 7., 7., 0.],
            [16.91424910812, 25.44049135334, -101.0945328494, 7., 7., 0.],
            [21.74079978861, 31.67062859408, -102.3881375866, 7., 7., 0.],
            [25.13947340307, 37.90715047992, -98.29458678437, 7., 7., 0.],
            [26.93628695704, 39.72538551241, -90.71019597818, 7., 7., 0.],
            [28.27953002189, 35.62943748295, -83.61486444604, 7., 7., 0.],
            [30.9507202356, 28.04288028498, -80.34635221948, 7., 7., 0.],
            [36., 21.70577136594, -81.40638795574, 7., 7., 0.],
            [42.7389884021, 20.53874003821, -84.26302332407, 7., 7., 0.],
            [48.96742755264, 25.04930294169, -85.19625585168, 7., 7., 0.],
            [52.42765199695, 31.99674626823, -81.8399695269, 7., 7., 0.],
            [52.50810791384, 36.53733318943, -74.66534793962, 7., 7., 0.],
            [50.91168824543, 35.43026760338, -66.46803743154, 7., 7., 0.],
            [50.66376411197, 29.18290178806, -60.33873144567, 7., 7., 0.],
            [54.0332987513, 21.71561907626, -57.60035119276, 7., 7., 0.],
            [60.80876914706, 17.76814999231, -57.11143241143, 7., 7., 0.],
            [68.22840432917, 19.76366145919, -56.29010261344, 7., 7., 0.],
            [72.74613391789, 26.20577136594, -53., 7., 7., 0.],
            [72.48609372471, 32.6692447116, -46.92130048145, 7., 7., 0.],
            [68.66552275834, 34.72878793953, -39.52006657139, 7., 7., 0.],
            [64.90985296857, 30.88784343216, -32.80065296407, 7., 7., 0.],
            [64.83810604182, 23.56928613598, -27.86555159567, 7., 7., 0.],
            [69.54665949281, 17.51243892934, -24.32899023964, 7., 7., 0.],
            [76.75733150884, 16.63716294674, -20.88933166648, 7., 7., 0.],
            [82.28269946217, 21.45017514696, -16.47385753359, 7., 7., 0.],
            [82.85199172831, 28.70993272937, -11.00772142273, 7., 7., 0.],
            [78.36459261994, 33.57184283387, -5.258305310976, 7., 7., 0.],
            [72., 32.79422863406, -2.302335982397e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xaa622f, CLOTH) },
        &[
            [72., 17.20577136594, 0., 7., 7., 0.],
            [78.36459261994, 16.45282554055, 5.258305310976, 7., 7., 0.],
            [82.85199172831, 21.388673154, 11.00772142273, 7., 7., 0.],
            [82.28269946217, 28.77143472233, 16.47385753359, 7., 7., 0.],
            [76.75733150884, 33.75618024005, 20.88933166648, 7., 7., 0.],
            [69.54665949281, 33.10089619746, 24.32899023964, 7., 7., 0.],
            [64.83810604182, 27.3116965707, 27.86555159567, 7., 7., 0.],
            [64.90985296857, 20.30770889089, 32.80065296407, 7., 7., 0.],
            [68.66552275834, 16.8273938229, 39.52006657139, 7., 7., 0.],
            [72.48609372471, 19.29263785301, 46.92130048145, 7., 7., 0.],
            [72.74613391789, 26.20577136594, 53., 7., 7., 0.],
            [68.22840432917, 33.14026831779, 56.29010261344, 7., 7., 0.],
            [60.80876914706, 35.66954410894, 57.11143241143, 7., 7., 0.],
            [54.0332987513, 32.29575361752, 57.60035119276, 7., 7., 0.],
            [50.66376411197, 25.44049135334, 60.33873144567, 7., 7., 0.],
            [50.91168824543, 19.84181033526, 66.46803743154, 7., 7., 0.],
            [52.50810791384, 19.41831589611, 74.66534793962, 7., 7., 0.],
            [52.42765199695, 24.67548669287, 81.8399695269, 7., 7., 0.],
            [48.96742755264, 32.37056251705, 85.19625585168, 7., 7., 0.],
            [42.7389884021, 37.65775733152, 84.26302332407, 7., 7., 0.],
            [36., 37.29422863406, 81.40638795574, 7., 7., 0.],
            [30.9507202356, 31.7852907197, 80.34635221948, 7., 7., 0.],
            [28.27953002189, 25.04930294169, 83.61486444604, 7., 7., 0.],
            [26.93628695704, 21.82399139578, 90.71019597818, 7., 7., 0.],
            [25.13947340307, 24.53054362133, 98.29458678437, 7., 7., 0.],
            [21.74079978861, 31.67062859408, 102.3881375866, 7., 7., 0.],
            [16.91424910812, 38.81709821194, 101.0945328494, 7., 7., 0.],
            [11.7582045092, 41.54278687295, 95.96752502289, 7., 7., 0.],
            [7.267640782906, 38.34931110122, 91.02646482904, 7., 7., 0.],
            [3.567994354215, 31.65777117645, 90.05123773841, 7., 7., 0.],
            [4.40872847693e-15, 26.20577136594, 94., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xaa622f, CLOTH) },
        &[
            [4.40872847693e-15, 26.20577136594, 94., 7., 7., 0.],
            [-4.106914273631, 25.91151495953, 100.3344423845, 7., 7., 0.],
            [-8.708095230842, 31.28012638173, 104.7314734264, 7., 7., 0.],
            [-13.03229930271, 39.06853997304, 104.0118429553, 7., 7., 0.],
            [-16.31527446849, 44.43071386402, 98.27657872498, 7., 7., 0.],
            [-18.63497124738, 44.12360003998, 90.79702767117, 7., 7., 0.],
            [-21.06717771943, 38.65235816673, 85.76134940031, 7., 7., 0.],
            [-24.91655807407, 31.93524427528, 85.44862235151, 7., 7., 0.],
            [-30.57186042372, 28.70993272937, 88.76352282647, 7., 7., 0.],
            [-36.93350948718, 31.39761106836, 92.08823725686, 7., 7., 0.],
            [-42., 38.5, 91.79869280115, 7., 7., 0.],
            [-44.30804384311, 45.59005474443, 86.67915682397, 7., 7., 0.],
            [-44.180156861, 48.24076432895, 78.60714302331, 7., 7., 0.],
            [-43.75530258966, 44.95395079008, 71.13050990335, 7., 7., 0.],
            [-45.61785810577, 38.15097023987, 67.01295027248, 7., 7., 0.],
            [-50.91168824543, 32.56973239662, 66.46803743154, 7., 7., 0.],
            [-58.31616177912, 32.12879478264, 67.22898125374, 7., 7., 0.],
            [-64.74275837484, 37.33368386543, 66.27270060005, 7., 7., 0.],
            [-67.39788197543, 44.94178273706, 61.89870310307, 7., 7., 0.],
            [-65.81227082927, 50.10754375817, 54.72104717243, 7., 7., 0.],
            [-62.35382907248, 49.58845726812, 47., 7., 7., 0.],
            [-60.74420868733, 43.89026393506, 40.93851122987, 7., 7., 0.],
            [-63.5168643779, 36.93184184815, 37.22773616956, 7., 7., 0.],
            [-70.17142659524, 33.45152678016, 34.82038184704, 7., 7., 0.],
            [-77.37134342587, 35.87120521736, 31.93784727932, 7., 7., 0.],
            [-81.13776940828, 42.6933324366, 27.43481878087, 7., 7., 0.],
            [-79.57528563327, 49.4916318359, 21.48830630611, 7., 7., 0.],
            [-74.23838152979, 51.83989212367, 15.19976274008, 7., 7., 0.],
            [-69.14698313094, 48.24076432895, 9.567266974795, 7., 7., 0.],
            [-68.08138797381, 41.11646059543, 4.719385391559, 7., 7., 0.],
            [-72., 35.20577136594, 1.151167991199e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xaa622f, CLOTH) },
        &[
            [-72., 35.20577136594, 1.151167991199e-14, 7., 7., 0.],
            [-78.36459261994, 34.42815716613, -5.258305310976, 7., 7., 0.],
            [-82.85199172831, 39.29006727063, -11.00772142273, 7., 7., 0.],
            [-82.28269946217, 46.54982485304, -16.47385753359, 7., 7., 0.],
            [-76.75733150884, 51.36283705326, -20.88933166648, 7., 7., 0.],
            [-69.54665949281, 50.48756107066, -24.32899023964, 7., 7., 0.],
            [-64.83810604182, 44.43071386402, -27.86555159567, 7., 7., 0.],
            [-64.90985296857, 37.11215656784, -32.80065296407, 7., 7., 0.],
            [-68.66552275834, 33.27121206047, -39.52006657139, 7., 7., 0.],
            [-72.48609372471, 35.3307552884, -46.92130048145, 7., 7., 0.],
            [-72.74613391789, 41.79422863406, -53., 7., 7., 0.],
            [-68.22840432917, 48.23633854081, -56.29010261344, 7., 7., 0.],
            [-60.80876914706, 50.23185000769, -57.11143241143, 7., 7., 0.],
            [-54.0332987513, 46.28438092375, -57.60035119276, 7., 7., 0.],
            [-50.66376411197, 38.81709821194, -60.33873144567, 7., 7., 0.],
            [-50.91168824543, 32.56973239662, -66.46803743154, 7., 7., 0.],
            [-52.50810791384, 31.46266681057, -74.66534793962, 7., 7., 0.],
            [-52.42765199695, 36.00325373177, -81.8399695269, 7., 7., 0.],
            [-48.96742755264, 42.95069705831, -85.19625585168, 7., 7., 0.],
            [-42.7389884021, 47.46125996179, -84.26302332407, 7., 7., 0.],
            [-36., 46.29422863406, -81.40638795574, 7., 7., 0.],
            [-30.9507202356, 39.95711971502, -80.34635221948, 7., 7., 0.],
            [-28.27953002189, 32.37056251705, -83.61486444604, 7., 7., 0.],
            [-26.93628695704, 28.27461448759, -90.71019597818, 7., 7., 0.],
            [-25.13947340307, 30.09284952008, -98.29458678437, 7., 7., 0.],
            [-21.74079978861, 36.32937140592, -102.3881375866, 7., 7., 0.],
            [-16.91424910812, 42.55950864666, -101.0945328494, 7., 7., 0.],
            [-11.7582045092, 44.35860724368, -95.96752502289, 7., 7., 0.],
            [-7.267640782906, 40.23082344004, -91.02646482904, 7., 7., 0.],
            [-3.567994354215, 32.59981838883, -90.05123773841, 7., 7., 0.],
            [-1.322618543079e-14, 26.20577136594, -94., 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 7, steps: 2, gloss: 0.14, ..Profile::new(0, 0xaa622f, CLOTH) },
        &[
            [-1.322618543079e-14, 26.20577136594, -94., 7., 7., 0.],
            [4.106914273631, 24.96946774716, -100.3344423845, 7., 7., 0.],
            [8.708095230842, 29.39861404291, -104.7314734264, 7., 7., 0.],
            [13.03229930271, 36.25271960232, -104.0118429553, 7., 7., 0.],
            [16.31527446849, 40.6883034293, -98.27657872498, 7., 7., 0.],
            [18.63497124738, 39.46485722814, -90.79702767117, 7., 7., 0.],
            [21.06717771943, 33.09005226799, -85.76134940031, 7., 7., 0.],
            [24.91655807407, 25.48462118346, -85.44862235151, 7., 7., 0.],
            [30.57186042372, 21.388673154, -88.76352282647, 7., 7., 0.],
            [36.93350948718, 23.22578207305, -92.08823725686, 7., 7., 0.],
            [42., 29.5, -91.79869280115, 7., 7., 0.],
            [44.30804384311, 35.78655211416, -86.67915682397, 7., 7., 0.],
            [44.180156861, 37.66062978768, -78.60714302331, 7., 7., 0.],
            [43.75530258966, 33.62618375118, -71.13050990335, 7., 7., 0.],
            [45.61785810577, 26.10661932541, -67.01295027248, 7., 7., 0.],
            [50.91168824543, 19.84181033526, -66.46803743154, 7., 7., 0.],
            [58.31616177912, 18.75218792405, -67.22898125374, 7., 7., 0.],
            [64.74275837484, 23.3450565592, -66.27270060005, 7., 7., 0.],
            [67.39788197543, 30.37947683831, -61.89870310307, 7., 7., 0.],
            [65.81227082927, 35.01147353515, -54.72104717243, 7., 7., 0.],
            [62.35382907248, 34., -47., 7., 7., 0.],
            [60.74420868733, 27.85214649966, -40.93851122987, 7., 7., 0.],
            [63.5168643779, 20.48802361058, -37.22773616956, 7., 7., 0.],
            [70.17142659524, 16.64707910321, -34.82038184704, 7., 7., 0.],
            [77.37134342587, 18.75218792405, -31.93784727932, 7., 7., 0.],
            [81.13776940828, 25.3066675634, -27.43481878087, 7., 7., 0.],
            [79.57528563327, 31.88497502269, -21.48830630611, 7., 7., 0.],
            [74.23838152979, 34.06150199296, -15.19976274008, 7., 7., 0.],
            [69.14698313094, 30.33937021232, -9.567266974795, 7., 7., 0.],
            [68.08138797381, 23.14112896985, -4.719385391559, 7., 7., 0.],
            [72., 17.20577136594, -2.302335982397e-14, 7., 7., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0, 17],
        Loft,
        Profile {
            sides: 16,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.2, 0.94, 1.]],
            pleats: 5.,
            amplitude: 0.095,
            ..Profile::new(0, 0xa66a32, CLOTH)
        },
        &[
            [84., 27., 0., 12., 13., 0.],
            [94., 11., -15., 15., 13., 0.],
            [106., -37., -28., 8., 9., 0.],
            [104., -79., -46., 16., 13., 0.],
        ],
    );
    surface(
        m,
        0,
        &[0, 14],
        Loft,
        Profile {
            sides: 16,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.2, 0.94, 1.]],
            pleats: 5.,
            amplitude: 0.095,
            ..Profile::new(0, 0xa66a32, CLOTH)
        },
        &[[84., 27., 0., 12., 13., 0.], [94., 11., 15., 15., 13., 0.], [106., -37., 28., 8., 9., 0.], [104., -79., 46., 16., 13., 0.]],
    );

    // elbow
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.43, bevel: 0.18, ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., -102., 0., 31., 31., 0.], [0., -106., 0., 35., 35., 0.], [0., -133., 0., 31., 31., 0.], [0., -137., 0., 28., 28., 0.]],
    );
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -104., 0., 37., 37., 0.], [0., -110., 0., 37., 37., 0.]],
    );
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xebb24e, BRASS) },
        &[[0., -129., 0., 33., 33., 0.], [0., -135., 0., 33., 33., 0.]],
    );

    // kanaboGrip
    surface(
        m,
        41,
        &[41],
        Loft,
        Profile { steps: 4, gloss: 0.29, ..Profile::new(0, 0x572b25, CLOTH) },
        &[[-138., 0., 0., 25., 25., 0.], [20., 0., 0., 25., 25., 0.], [214., 0., 0., 27., 27., 0.], [276., 0., 0., 41., 41., 0.]],
    );
    surface(
        m,
        41,
        &[41],
        Loft,
        Profile { sides: 10, gloss: 0.54, crease: 28., ..Profile::new(0, 0x242437, STEEL) },
        &[
            [237., 0., 0., 34., 34., 0.],
            [284., 0., 0., 48., 48., 0.],
            [473., 0., 0., 59., 59., 0.],
            [720., 0., 0., 76., 76., 0.],
            [773., 0., 0., 77., 77., 0.],
            [801., 0., 0., 63., 63., 0.],
        ],
    );

    // oniSode
    surface(
        m,
        23,
        &[23],
        Loft,
        Profile { sides: 10, steps: 2, gloss: 0.73, bevel: 0.4, ..Profile::new(0, 0x312b41, STEEL) },
        &[[0., 68., 11., 26., 35., 0.], [0., 55., 13., 57., 68., 0.], [0., 26., 11., 79., 84., 0.], [0., 6., 9., 79., 89., 0.]],
    );
    let course = Course {
        angle: 1.52,
        arc: 3.14,
        top: [0.047, 0.08, 0.064, 0.019],
        bottom: [-0.0030000000000000027, 0.096, 0.087, 0.022],
        point: 0.013,
        thickness: 0.005,
    };
    course.mount(m, 23, 0x202237, 0x38445b, 3, 0xa66a32);
    let course = Course {
        angle: 1.52,
        arc: 3.14,
        top: [0.005999999999999998, 0.09, 0.084, 0.019],
        bottom: [-0.044000000000000004, 0.101, 0.09699999999999999, 0.022],
        point: 0.013,
        thickness: 0.005,
    };
    course.mount(m, 23, 0x3a3a4c, 0xa66a32, 3, 0xc33c30);

    // offElbow
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.43, bevel: 0.18, ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., -102., 0., 31., 31., 0.], [0., -106., 0., 35., 35., 0.], [0., -133., 0., 31., 31., 0.], [0., -137., 0., 28., 28., 0.]],
    );
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -104., 0., 37., 37., 0.], [0., -110., 0., 37., 37., 0.]],
    );
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xebb24e, BRASS) },
        &[[0., -129., 0., 33., 33., 0.], [0., -135., 0., 33., 33., 0.]],
    );

    // thigh
    surface(
        m,
        14,
        &[0, 14],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.01, 0.57, 1.]],
            pleats: 8.,
            amplitude: 0.048,
            ..Profile::new(0, 0x452337, CLOTH)
        },
        &[[0., 28., -27., 55., 68., 0.], [0., -8., -12., 75., 86., 0.], [0., -36., 0., 83., 92., 0.], [0., -59., 3., 82., 92., 0.]],
    );

    // foot
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0x180f21, CLOTH) },
        &[
            [-53.41, -32., 0., 23.98, 8., 0.],
            [-39.24, -32., 0., 41.42, 8., 0.],
            [2.18, -32., 0., 43.6, 8., 0.],
            [43.6, -32., 0., 37.06, 8., 0.],
            [90.47, -32., 0., 52.32, 8., 0.],
            [122.08, -32., 0., 52.32, 8., 0.],
            [143.88, -32., 0., 35.97, 8., 0.],
            [150.42, -32., 0., 13.08, 8., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0xbc8145, CLOTH) },
        &[
            [-53.41, -22., 0., 23.98, 4., 0.],
            [-39.24, -22., 0., 41.42, 4., 0.],
            [2.18, -22., 0., 43.6, 4., 0.],
            [43.6, -22., 0., 37.06, 4., 0.],
            [90.47, -22., 0., 52.32, 4., 0.],
            [122.08, -22., 0., 52.32, 4., 0.],
            [143.88, -22., 0., 35.97, 4., 0.],
            [150.42, -22., 0., 13.08, 4., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { steps: 4, gloss: 0.24, bevel: 0.52, ..Profile::new(0, 0x492032, CLOTH) },
        &[[-50., -9., 0., 27., 13., 0.], [-40., 6., 0., 38., 26., 0.], [-21., 17., 0., 39., 25., 0.], [-11., 22., 0., 34., 16., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., -34.88, 15.26, 12., 0.],
            [117.52, -1., -34.88, 15.26, 15., 0.],
            [132.52, -6., -34.88, 15.26, 11., 0.],
            [139.52, -9., -34.88, 9.1, 6., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., -9.047, 10.573, 12., 0.],
            [114.25, -2., -9.047, 10.573, 14., 0.],
            [129.25, -6., -9.047, 10.573, 11., 0.],
            [136.25, -9., -9.047, 6.305, 6., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., 10.791, 9.265, 12., 0.],
            [108.8, -3., 10.791, 9.265, 13., 0.],
            [123.8, -6., 10.791, 9.265, 11., 0.],
            [130.8, -9., 10.791, 5.525, 6., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., 28.34, 8.284, 12., 0.],
            [101.17, -4., 28.34, 8.284, 12., 0.],
            [116.17, -6., 28.34, 8.284, 11., 0.],
            [123.17, -9., 28.34, 4.94, 6., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., 43.927, 7.303, 12., 0.],
            [91.36, -5., 43.927, 7.303, 11., 0.],
            [106.36, -6., 43.927, 7.303, 11., 0.],
            [113.36, -9., 43.927, 4.355, 6., 0.],
        ],
    );

    // offThigh
    surface(
        m,
        17,
        &[0, 17],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.01, 0.57, 1.]],
            pleats: 8.,
            amplitude: 0.048,
            ..Profile::new(0, 0x452337, CLOTH)
        },
        &[[0., 28., 27., 55., 68., 0.], [0., -8., 12., 75., 86., 0.], [0., -36., 0., 83., 92., 0.], [0., -59., -3., 82., 92., 0.]],
    );

    // offFoot
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0x180f21, CLOTH) },
        &[
            [-53.41, -32., 0., 23.98, 8., 0.],
            [-39.24, -32., 0., 41.42, 8., 0.],
            [2.18, -32., 0., 43.6, 8., 0.],
            [43.6, -32., 0., 37.06, 8., 0.],
            [90.47, -32., 0., 52.32, 8., 0.],
            [122.08, -32., 0., 52.32, 8., 0.],
            [143.88, -32., 0., 35.97, 8., 0.],
            [150.42, -32., 0., 13.08, 8., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0xbc8145, CLOTH) },
        &[
            [-53.41, -22., 0., 23.98, 4., 0.],
            [-39.24, -22., 0., 41.42, 4., 0.],
            [2.18, -22., 0., 43.6, 4., 0.],
            [43.6, -22., 0., 37.06, 4., 0.],
            [90.47, -22., 0., 52.32, 4., 0.],
            [122.08, -22., 0., 52.32, 4., 0.],
            [143.88, -22., 0., 35.97, 4., 0.],
            [150.42, -22., 0., 13.08, 4., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { steps: 4, gloss: 0.24, bevel: 0.52, ..Profile::new(0, 0x492032, CLOTH) },
        &[[-50., -9., 0., 27., 13., 0.], [-40., 6., 0., 38., 26., 0.], [-21., 17., 0., 39., 25., 0.], [-11., 22., 0., 34., 16., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., 34.88, 15.26, 12., 0.],
            [117.52, -1., 34.88, 15.26, 15., 0.],
            [132.52, -6., 34.88, 15.26, 11., 0.],
            [139.52, -9., 34.88, 9.1, 6., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., 9.047, 10.573, 12., 0.],
            [114.25, -2., 9.047, 10.573, 14., 0.],
            [129.25, -6., 9.047, 10.573, 11., 0.],
            [136.25, -9., 9.047, 6.305, 6., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., -10.791, 9.265, 12., 0.],
            [108.8, -3., -10.791, 9.265, 13., 0.],
            [123.8, -6., -10.791, 9.265, 11., 0.],
            [130.8, -9., -10.791, 5.525, 6., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., -28.34, 8.284, 12., 0.],
            [101.17, -4., -28.34, 8.284, 12., 0.],
            [116.17, -6., -28.34, 8.284, 11., 0.],
            [123.17, -9., -28.34, 4.94, 6., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.14, bevel: 0.36, ..Profile::new(0, 0xb6392c, SKIN) },
        &[
            [77.39, -5., -43.927, 7.303, 12., 0.],
            [91.36, -5., -43.927, 7.303, 11., 0.],
            [106.36, -6., -43.927, 7.303, 11., 0.],
            [113.36, -9., -43.927, 4.355, 6., 0.],
        ],
    );
    oni_fittings(m);
}

#[rustfmt::skip]
fn oni_fittings(m: &mut Model) {
    // Oni Shoulder
    round_sweep(m, 23, &[[-0.056, 0.03188, 0.04, 0.02], [-0.056, 0.04288, 0.058, 0.017]], 7, paint(0xa66a32, 0.89, false));
    round_sweep(
        m,
        23,
        &[[-0.056, 0.03788, 0.047, 0.018], [-0.056, 0.052879999999999996, 0.063, 0.014], [-0.07, 0.07988, 0.1094, 0.002]],
        5,
        Paint { material: Some(STEEL), crease: true, ..paint(0x8b8993, 0.86, false) },
    );
    round_sweep(m, 23, &[[-0.014, 0.04322, 0.04, 0.02], [-0.014, 0.054220000000000004, 0.058, 0.017]], 7, paint(0xa66a32, 0.89, false));
    round_sweep(
        m,
        23,
        &[[-0.014, 0.04922, 0.047, 0.018], [-0.014, 0.06422, 0.063, 0.014], [-0.028, 0.09122, 0.09259999999999999, 0.002]],
        5,
        Paint { material: Some(STEEL), crease: true, ..paint(0x8b8993, 0.86, false) },
    );
    round_sweep(m, 23, &[[0.031, 0.03863, 0.04, 0.02], [0.031, 0.049629999999999994, 0.058, 0.017]], 7, paint(0xa66a32, 0.89, false));
    round_sweep(
        m,
        23,
        &[[0.031, 0.044629999999999996, 0.047, 0.018], [0.031, 0.05963, 0.063, 0.014], [0.017, 0.08663, 0.0746, 0.002]],
        5,
        Paint { material: Some(STEEL), crease: true, ..paint(0x8b8993, 0.86, false) },
    );

    // War Foot
    m.sweep(
        16,
        &[
            [0.12452, 0.006, -0.03488, 0.002, 0.01036],
            [0.13352, 0.005, -0.03488, 0.003, 0.01078],
            [0.14152, -0.001, -0.03488, 0., 0.00336],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        16,
        &[
            [0.12125000000000001, 0.0051, -0.009047, 0.002, 0.007178],
            [0.13025, 0.0041, -0.009047, 0.003, 0.007469000000000001],
            [0.13825, -0.001, -0.009047, 0., 0.0023279999999999998],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        16,
        &[
            [0.1158, 0.004200000000000001, 0.010791000000000004, 0.002, 0.0062900000000000005],
            [0.1248, 0.0032, 0.010791000000000004, 0.003, 0.0065450000000000005],
            [0.1328, -0.001, 0.010791000000000004, 0., 0.00204],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        16,
        &[
            [0.10817, 0.0033, 0.028340000000000004, 0.002, 0.005624],
            [0.11717, 0.0023, 0.028340000000000004, 0.003, 0.005852],
            [0.12517, -0.001, 0.028340000000000004, 0., 0.0018239999999999999],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        16,
        &[
            [0.09836, 0.0024000000000000002, 0.04392700000000001, 0.002, 0.004958],
            [0.10736, 0.0014000000000000002, 0.04392700000000001, 0.003, 0.005159],
            [0.11536, -0.001, 0.04392700000000001, 0., 0.001608],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    round_sweep(
        m,
        16,
        &[
            [-0.019, 0.023, -0.03706, 0.009],
            [0.024, 0.036, -0.02398, 0.009],
            [0.05668, 0.029, 0., 0.01],
            [0.07739, 0.017, 0.03488, 0.009],
            [0.08829000000000001, -0.021, 0.04796, 0.01],
        ],
        7,
        paint(0x482438, 0.24, false),
    );
    line(
        m,
        16,
        0xeab86f,
        0.0027,
        &[
            [-0.013, 0.028, -0.03706],
            [0.03, 0.040999999999999995, -0.02398],
            [0.06268, 0.034, 0.],
            [0.08339, 0.022000000000000002, 0.03488],
            [0.09429000000000001, -0.016, 0.04796],
        ],
        0.48,
        6,
    );
    round_sweep(
        m,
        16,
        &[
            [-0.019, 0.023, 0.03706, 0.009],
            [0.024, 0.036, 0.02398, 0.009],
            [0.05668, 0.029, 0., 0.01],
            [0.07739, 0.017, -0.03488, 0.009],
            [0.08829000000000001, -0.021, -0.04796, 0.01],
        ],
        7,
        paint(0x482438, 0.24, false),
    );
    line(
        m,
        16,
        0xeab86f,
        0.0027,
        &[
            [-0.013, 0.028, 0.03706],
            [0.03, 0.040999999999999995, 0.02398],
            [0.06268, 0.034, 0.],
            [0.08339, 0.022000000000000002, -0.03488],
            [0.09429000000000001, -0.016, -0.04796],
        ],
        0.48,
        6,
    );
    line(
        m,
        16,
        0x492032,
        0.007,
        &[[-0.044, 0.004, -0.023], [-0.028, 0.016, -0.035], [-0.019, 0.022, -0.035], [0.003, 0.017, -0.034]],
        0.,
        6,
    );
    m.orb(16, [-0.019, 0.019, -0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));
    line(
        m,
        16,
        0x492032,
        0.007,
        &[[-0.044, 0.004, 0.023], [-0.028, 0.016, 0.035], [-0.019, 0.022, 0.035], [0.003, 0.017, 0.034]],
        0.,
        6,
    );
    m.orb(16, [-0.019, 0.019, 0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));
    m.sweep(
        19,
        &[
            [0.12452, 0.006, 0.03488, 0.002, 0.01036],
            [0.13352, 0.005, 0.03488, 0.003, 0.01078],
            [0.14152, -0.001, 0.03488, 0., 0.00336],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        19,
        &[
            [0.12125000000000001, 0.0051, 0.009047, 0.002, 0.007178],
            [0.13025, 0.0041, 0.009047, 0.003, 0.007469000000000001],
            [0.13825, -0.001, 0.009047, 0., 0.0023279999999999998],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        19,
        &[
            [0.1158, 0.004200000000000001, -0.010791000000000004, 0.002, 0.0062900000000000005],
            [0.1248, 0.0032, -0.010791000000000004, 0.003, 0.0065450000000000005],
            [0.1328, -0.001, -0.010791000000000004, 0., 0.00204],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        19,
        &[
            [0.10817, 0.0033, -0.028340000000000004, 0.002, 0.005624],
            [0.11717, 0.0023, -0.028340000000000004, 0.003, 0.005852],
            [0.12517, -0.001, -0.028340000000000004, 0., 0.0018239999999999999],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    m.sweep(
        19,
        &[
            [0.09836, 0.0024000000000000002, -0.04392700000000001, 0.002, 0.004958],
            [0.10736, 0.0014000000000000002, -0.04392700000000001, 0.003, 0.005159],
            [0.11536, -0.001, -0.04392700000000001, 0., 0.001608],
        ],
        5,
        paint(0x522437, 0.48, false),
    );
    round_sweep(
        m,
        19,
        &[
            [-0.019, 0.023, -0.03706, 0.009],
            [0.024, 0.036, -0.02398, 0.009],
            [0.05668, 0.029, 0., 0.01],
            [0.07739, 0.017, 0.03488, 0.009],
            [0.08829000000000001, -0.021, 0.04796, 0.01],
        ],
        7,
        paint(0x482438, 0.24, false),
    );
    line(
        m,
        19,
        0xeab86f,
        0.0027,
        &[
            [-0.013, 0.028, -0.03706],
            [0.03, 0.040999999999999995, -0.02398],
            [0.06268, 0.034, 0.],
            [0.08339, 0.022000000000000002, 0.03488],
            [0.09429000000000001, -0.016, 0.04796],
        ],
        0.48,
        6,
    );
    round_sweep(
        m,
        19,
        &[
            [-0.019, 0.023, 0.03706, 0.009],
            [0.024, 0.036, 0.02398, 0.009],
            [0.05668, 0.029, 0., 0.01],
            [0.07739, 0.017, -0.03488, 0.009],
            [0.08829000000000001, -0.021, -0.04796, 0.01],
        ],
        7,
        paint(0x482438, 0.24, false),
    );
    line(
        m,
        19,
        0xeab86f,
        0.0027,
        &[
            [-0.013, 0.028, 0.03706],
            [0.03, 0.040999999999999995, 0.02398],
            [0.06268, 0.034, 0.],
            [0.08339, 0.022000000000000002, -0.03488],
            [0.09429000000000001, -0.016, -0.04796],
        ],
        0.48,
        6,
    );
    line(
        m,
        19,
        0x492032,
        0.007,
        &[[-0.044, 0.004, -0.023], [-0.028, 0.016, -0.035], [-0.019, 0.022, -0.035], [0.003, 0.017, -0.034]],
        0.,
        6,
    );
    m.orb(19, [-0.019, 0.019, -0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));
    line(
        m,
        19,
        0x492032,
        0.007,
        &[[-0.044, 0.004, 0.023], [-0.028, 0.016, 0.035], [-0.019, 0.022, 0.035], [0.003, 0.017, 0.034]],
        0.,
        6,
    );
    m.orb(19, [-0.019, 0.019, 0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));

    // Shimenawa
    m.sweep(
        14,
        &[[0., -0.052000000000000005, 0.003, 0.097, 0.086], [0., -0.062, 0.003, 0.097, 0.086]],
        20,
        Paint { crease: true, ..paint(0x171526, 0.49, false) },
    );
    m.sweep(
        14,
        &[[0., -0.0465, 0.003, 0.097, 0.086], [0., -0.051500000000000004, 0.003, 0.097, 0.086]],
        20,
        Paint { crease: true, ..paint(0xa66a32, 0.49, false) },
    );
    m.sweep(
        17,
        &[[0., -0.052000000000000005, -0.003, 0.097, 0.086], [0., -0.062, -0.003, 0.097, 0.086]],
        20,
        Paint { crease: true, ..paint(0x171526, 0.49, false) },
    );
    m.sweep(
        17,
        &[[0., -0.0465, -0.003, 0.097, 0.086], [0., -0.051500000000000004, -0.003, 0.097, 0.086]],
        20,
        Paint { crease: true, ..paint(0xa66a32, 0.49, false) },
    );

    // Oni Details
    m.sweep(
        2,
        &[
            [0.028, 0.173, -0.079, 0.015, f64::NAN],
            [0.009375000000000001, 0.17456249999999998, -0.09843750000000001, 0.019999999999999997, 0.019999999999999997],
            [-0.018, 0.179, -0.121, 0.024, f64::NAN],
            [-0.05275, 0.18762500000000001, -0.13499999999999998, 0.0215625, 0.0215625],
            [-0.088, 0.202, -0.146, 0.016, f64::NAN],
            [-0.11737500000000003, 0.22943750000000002, -0.1565625, 0.0075000000000000015, 0.0075000000000000015],
            [-0.138, 0.254, -0.164, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0xfff2d2, 0.18, true) },
    );
    m.sweep(
        2,
        &[
            [0.028, 0.143, -0.079, 0.015, f64::NAN],
            [0.009375000000000001, 0.14049999999999999, -0.09843750000000001, 0.019999999999999997, 0.019999999999999997],
            [-0.018, 0.13999999999999999, -0.121, 0.024, f64::NAN],
            [-0.049625, 0.14775000000000005, -0.13499999999999998, 0.0215625, 0.0215625],
            [-0.088, 0.15600000000000003, -0.146, 0.016, f64::NAN],
            [-0.142375, 0.15750000000000003, -0.1565625, 0.0075000000000000015, 0.0075000000000000015],
            [-0.188, 0.157, -0.164, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0xdac8d1, 0.18, true) },
    );
    m.sweep(
        2,
        &[
            [0.053, 0.137, -0.122, 0.001, f64::NAN],
            [0.0684375, 0.13043749999999998, -0.11918749999999999, 0.006875, 0.006875],
            [0.088, 0.122, -0.113, 0.013, f64::NAN],
            [0.10500000000000001, 0.1140625, -0.10212500000000001, 0.015625, 0.015625],
            [0.121, 0.107, -0.086, 0.015, f64::NAN],
            [0.1365625, 0.10206250000000001, -0.0588125, 0.008125, 0.008125],
            [0.148, 0.099, -0.035, 0.001, f64::NAN],
        ],
        7,
        paint(0xff750e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.05347, 0.137, -0.12257, 0.0005600000000000001],
            [0.07166875, 0.13043749999999998, -0.12310624999999999, 0.0038500000000000006],
            [0.09411, 0.122, -0.12041, 0.00728],
            [0.11234375, 0.1140625, -0.11103125000000001, 0.00875],
            [0.12805, 0.107, -0.09455, 0.008400000000000001],
            [0.14038125, 0.10206250000000001, -0.06344375, 0.00455],
            [0.14847, 0.099, -0.035570000000000004, 0.0005600000000000001],
        ],
        6,
        paint(0xfff8a3, 2., false),
    );
    m.orb(2, [0.177, 0.064, -0.041], [0.013, 0.007, 0.009], paint(0x361329, 0.17, false));
    round_sweep(
        m,
        2,
        &[[0.16699999999999998, 0.058, -0.012, 0.011], [0.174, 0.043, -0.012, 0.01], [0.181, 0.023, -0.012, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.174, -0.032, -0.012, 0.012], [0.178, -0.014, -0.012, 0.009], [0.18, 0.002, -0.012, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.16199999999999998, 0.058, -0.034, 0.011], [0.16899999999999998, 0.043, -0.034, 0.01], [0.176, 0.023, -0.034, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.16899999999999998, -0.032, -0.034, 0.012], [0.173, -0.014, -0.034, 0.009], [0.175, 0.002, -0.034, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.147, 0.058, -0.055999999999999994, 0.011],
            [0.154, 0.043, -0.055999999999999994, 0.01],
            [0.161, -0.009000000000000001, -0.055999999999999994, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[
            [0.154, -0.032, -0.055999999999999994, 0.012],
            [0.158, -0.014, -0.055999999999999994, 0.009],
            [0.16, 0.002, -0.055999999999999994, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.122, 0.058, -0.078, 0.011], [0.129, 0.043, -0.078, 0.01], [0.136, 0.023, -0.078, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.129, -0.032, -0.078, 0.012], [0.133, -0.014, -0.078, 0.009], [0.135, 0.002, -0.078, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    m.sweep(
        24,
        &[
            [0.115, -0.047, -0.071, 0.021, f64::NAN],
            [0.134125, -0.035375000000000004, -0.08012499999999999, 0.020874999999999998, 0.020874999999999998],
            [0.158, -0.019, -0.091, 0.02, f64::NAN],
            [0.17875, -0.0016874999999999998, -0.100375, 0.017812500000000002, 0.017812500000000002],
            [0.196, 0.019, -0.105, 0.014, f64::NAN],
            [0.20587500000000003, 0.048875, -0.096875, 0.006625, 0.006625],
            [0.211, 0.074, -0.087, 0., f64::NAN],
        ],
        9,
        Paint { material: Some(BONE), ..paint(0xffe1ad, 0.36, true) },
    );
    round_sweep(
        m,
        2,
        &[[0.012, 0.095, -0.104, 0.018], [-0.042, 0.12, -0.143, 0.011], [-0.086, 0.173, -0.176, 0.]],
        6,
        paint(0x832031, 0.19, false),
    );
    m.sweep(
        2,
        &[
            [0.042, 0.156, -0.071, 0.046, f64::NAN],
            [0.05475000000000001, 0.1808125, -0.0806875, 0.04206249999999999, 0.04206249999999999],
            [0.069, 0.213, -0.095, 0.037, f64::NAN],
            [0.0774375, 0.24281250000000004, -0.11343750000000001, 0.032624999999999994, 0.032624999999999994],
            [0.081, 0.272, -0.132, 0.028, f64::NAN],
            [0.07818750000000001, 0.2979375, -0.14643750000000003, 0.023, 0.023],
            [0.069, 0.324, -0.157, 0.017, f64::NAN],
            [0.04875, 0.35724999999999996, -0.1615625, 0.007812500000000002, 0.007812500000000002],
            [0.03, 0.384, -0.163, 0., f64::NAN],
        ],
        9,
        Paint { material: Some(HORN), ..paint(0xbb7838, 0.63, true) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.0673, 0.156, -0.09721999999999999, 0.01104],
            [0.077884375, 0.1808125, -0.10466312499999998, 0.010094999999999996],
            [0.08935000000000001, 0.213, -0.11609, 0.008879999999999999],
            [0.09538125, 0.24281250000000004, -0.13203375, 0.007829999999999998],
            [0.0964, 0.272, -0.14796, 0.00672],
            [0.09083750000000002, 0.2979375, -0.15954750000000004, 0.00552],
            [0.07835, 0.324, -0.16669, 0.00408],
            [0.053046875, 0.35724999999999996, -0.166015625, 0.0018750000000000004],
            [0.03, 0.384, -0.163, 0.],
        ],
        5,
        Paint { material: Some(HORN), ..paint(0xf6cf84, 0.58, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.05475000000000001, 0.1808125, -0.0806875, 0.04626874999999999], [0.069, 0.213, -0.095, 0.037]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.069, 0.213, -0.095, 0.0407], [0.0774375, 0.24281250000000004, -0.11343750000000001, 0.032624999999999994]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.0774375, 0.24281250000000004, -0.11343750000000001, 0.035887499999999996], [0.081, 0.272, -0.132, 0.028]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    m.sweep(
        2,
        &[
            [0.028, 0.173, 0.079, 0.015, f64::NAN],
            [0.009375000000000001, 0.17456249999999998, 0.09843750000000001, 0.019999999999999997, 0.019999999999999997],
            [-0.018, 0.179, 0.121, 0.024, f64::NAN],
            [-0.05275, 0.18762500000000001, 0.13499999999999998, 0.0215625, 0.0215625],
            [-0.088, 0.202, 0.146, 0.016, f64::NAN],
            [-0.11737500000000003, 0.22943750000000002, 0.1565625, 0.0075000000000000015, 0.0075000000000000015],
            [-0.138, 0.254, 0.164, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0xfff2d2, 0.18, true) },
    );
    m.sweep(
        2,
        &[
            [0.028, 0.143, 0.079, 0.015, f64::NAN],
            [0.009375000000000001, 0.14049999999999999, 0.09843750000000001, 0.019999999999999997, 0.019999999999999997],
            [-0.018, 0.13999999999999999, 0.121, 0.024, f64::NAN],
            [-0.049625, 0.14775000000000005, 0.13499999999999998, 0.0215625, 0.0215625],
            [-0.088, 0.15600000000000003, 0.146, 0.016, f64::NAN],
            [-0.142375, 0.15750000000000003, 0.1565625, 0.0075000000000000015, 0.0075000000000000015],
            [-0.188, 0.157, 0.164, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0xdac8d1, 0.18, true) },
    );
    m.sweep(
        2,
        &[
            [0.053, 0.137, 0.122, 0.001, f64::NAN],
            [0.0684375, 0.13043749999999998, 0.11918749999999999, 0.006875, 0.006875],
            [0.088, 0.122, 0.113, 0.013, f64::NAN],
            [0.10500000000000001, 0.1140625, 0.10212500000000001, 0.015625, 0.015625],
            [0.121, 0.107, 0.086, 0.015, f64::NAN],
            [0.1365625, 0.10206250000000001, 0.0588125, 0.008125, 0.008125],
            [0.148, 0.099, 0.035, 0.001, f64::NAN],
        ],
        7,
        paint(0xff750e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.05347, 0.137, 0.12257, 0.0005600000000000001],
            [0.07166875, 0.13043749999999998, 0.12310624999999999, 0.0038500000000000006],
            [0.09411, 0.122, 0.12041, 0.00728],
            [0.11234375, 0.1140625, 0.11103125000000001, 0.00875],
            [0.12805, 0.107, 0.09455, 0.008400000000000001],
            [0.14038125, 0.10206250000000001, 0.06344375, 0.00455],
            [0.14847, 0.099, 0.035570000000000004, 0.0005600000000000001],
        ],
        6,
        paint(0xfff8a3, 2., false),
    );
    m.orb(2, [0.177, 0.064, 0.041], [0.013, 0.007, 0.009], paint(0x361329, 0.17, false));
    round_sweep(
        m,
        2,
        &[[0.16699999999999998, 0.058, 0.012, 0.011], [0.174, 0.043, 0.012, 0.01], [0.181, 0.023, 0.012, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.174, -0.032, 0.012, 0.012], [0.178, -0.014, 0.012, 0.009], [0.18, 0.002, 0.012, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.16199999999999998, 0.058, 0.034, 0.011], [0.16899999999999998, 0.043, 0.034, 0.01], [0.176, 0.023, 0.034, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.16899999999999998, -0.032, 0.034, 0.012], [0.173, -0.014, 0.034, 0.009], [0.175, 0.002, 0.034, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.147, 0.058, 0.055999999999999994, 0.011],
            [0.154, 0.043, 0.055999999999999994, 0.01],
            [0.161, -0.009000000000000001, 0.055999999999999994, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[
            [0.154, -0.032, 0.055999999999999994, 0.012],
            [0.158, -0.014, 0.055999999999999994, 0.009],
            [0.16, 0.002, 0.055999999999999994, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.122, 0.058, 0.078, 0.011], [0.129, 0.043, 0.078, 0.01], [0.136, 0.023, 0.078, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        24,
        &[[0.129, -0.032, 0.078, 0.012], [0.133, -0.014, 0.078, 0.009], [0.135, 0.002, 0.078, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.31, false) },
    );
    m.sweep(
        24,
        &[
            [0.115, -0.047, 0.071, 0.021, f64::NAN],
            [0.134125, -0.035375000000000004, 0.08012499999999999, 0.020874999999999998, 0.020874999999999998],
            [0.158, -0.019, 0.091, 0.02, f64::NAN],
            [0.17875, -0.0016874999999999998, 0.100375, 0.017812500000000002, 0.017812500000000002],
            [0.196, 0.019, 0.105, 0.014, f64::NAN],
            [0.20587500000000003, 0.048875, 0.096875, 0.006625, 0.006625],
            [0.211, 0.074, 0.087, 0., f64::NAN],
        ],
        9,
        Paint { material: Some(BONE), ..paint(0xffe1ad, 0.36, true) },
    );
    round_sweep(
        m,
        2,
        &[[0.012, 0.095, 0.104, 0.018], [-0.042, 0.12, 0.143, 0.011], [-0.086, 0.173, 0.176, 0.]],
        6,
        paint(0x832031, 0.19, false),
    );
    m.sweep(
        2,
        &[
            [0.042, 0.156, 0.071, 0.046, f64::NAN],
            [0.05475000000000001, 0.1808125, 0.0806875, 0.04206249999999999, 0.04206249999999999],
            [0.069, 0.213, 0.095, 0.037, f64::NAN],
            [0.0774375, 0.24281250000000004, 0.11343750000000001, 0.032624999999999994, 0.032624999999999994],
            [0.081, 0.272, 0.132, 0.028, f64::NAN],
            [0.07818750000000001, 0.2979375, 0.14643750000000003, 0.023, 0.023],
            [0.069, 0.324, 0.157, 0.017, f64::NAN],
            [0.04875, 0.35724999999999996, 0.1615625, 0.007812500000000002, 0.007812500000000002],
            [0.03, 0.384, 0.163, 0., f64::NAN],
        ],
        9,
        Paint { material: Some(HORN), ..paint(0xbb7838, 0.63, true) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.0673, 0.156, 0.09721999999999999, 0.01104],
            [0.077884375, 0.1808125, 0.10466312499999998, 0.010094999999999996],
            [0.08935000000000001, 0.213, 0.11609, 0.008879999999999999],
            [0.09538125, 0.24281250000000004, 0.13203375, 0.007829999999999998],
            [0.0964, 0.272, 0.14796, 0.00672],
            [0.09083750000000002, 0.2979375, 0.15954750000000004, 0.00552],
            [0.07835, 0.324, 0.16669, 0.00408],
            [0.053046875, 0.35724999999999996, 0.166015625, 0.0018750000000000004],
            [0.03, 0.384, 0.163, 0.],
        ],
        5,
        Paint { material: Some(HORN), ..paint(0xf6cf84, 0.58, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.05475000000000001, 0.1808125, 0.0806875, 0.04626874999999999], [0.069, 0.213, 0.095, 0.037]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.069, 0.213, 0.095, 0.0407], [0.0774375, 0.24281250000000004, 0.11343750000000001, 0.032624999999999994]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.0774375, 0.24281250000000004, 0.11343750000000001, 0.035887499999999996], [0.081, 0.272, 0.132, 0.028]],
        9,
        Paint { material: Some(HORN), ..paint(0x74402a, 0.51, false) },
    );
    mane(m, true, 25);

    // Oni
    round_sweep(
        m,
        41,
        &[[-0.10900000000000001, 0., 0., 0.027], [-0.095, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0xa66a32, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[-0.08700000000000002, 0., 0., 0.027], [-0.07300000000000001, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[-0.065, 0., 0., 0.027], [-0.05100000000000001, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.04499999999999999, 0., 0., 0.027], [0.05899999999999999, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.06699999999999998, 0., 0., 0.027], [0.08099999999999999, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.08899999999999997, 0., 0., 0.027], [0.10299999999999998, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0xa66a32, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.11099999999999996, 0., 0., 0.027], [0.12499999999999997, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.13299999999999998, 0., 0., 0.027], [0.147, 0., 0., 0.028]],
        9,
        Paint { crease: true, ..paint(0x9b5032, 0.44, false) },
    );
    round_sweep(m, 41, &[[0.155, 0., 0., 0.027], [0.169, 0., 0., 0.028]], 9, Paint { crease: true, ..paint(0xa66a32, 0.44, false) });
    round_sweep(
        m,
        41,
        &[
            [-0.14500000000000002, 0., 0., 0.030959999999999998],
            [-0.139, 0., 0., 0.036],
            [-0.117, 0., 0., 0.036],
            [-0.111, 0., 0., 0.03168],
        ],
        10,
        Paint { crease: true, ..paint(0xa66a32, 0.61, false) },
    );
    round_sweep(m, 41, &[[-0.139, 0., 0., 0.037], [-0.134, 0., 0., 0.037]], 10, paint(0xebb24e, 0.68, false));
    round_sweep(
        m,
        41,
        &[
            [0.188, 0., 0., 0.02752],
            [0.19399999999999998, 0., 0., 0.032],
            [0.216, 0., 0., 0.032],
            [0.22199999999999998, 0., 0., 0.02816],
        ],
        10,
        Paint { crease: true, ..paint(0xa66a32, 0.61, false) },
    );
    round_sweep(m, 41, &[[0.19399999999999998, 0., 0., 0.033], [0.19899999999999998, 0., 0., 0.033]], 10, paint(0xebb24e, 0.68, false));
    round_sweep(
        m,
        41,
        &[
            [0.25, 0., 0., 0.043000000000000003],
            [0.256, 0., 0., 0.05],
            [0.278, 0., 0., 0.05],
            [0.28400000000000003, 0., 0., 0.044000000000000004],
        ],
        10,
        Paint { crease: true, ..paint(0xa66a32, 0.61, false) },
    );
    round_sweep(
        m,
        41,
        &[[0.256, 0., 0., 0.051000000000000004], [0.261, 0., 0., 0.051000000000000004]],
        10,
        paint(0xebb24e, 0.68, false),
    );
    round_sweep(
        m,
        41,
        &[[0.494, 0., 0., 0.056760000000000005], [0.5, 0., 0., 0.066], [0.522, 0., 0., 0.066], [0.528, 0., 0., 0.05808]],
        10,
        Paint { crease: true, ..paint(0x38445b, 0.61, false) },
    );
    round_sweep(m, 41, &[[0.5, 0., 0., 0.067], [0.505, 0., 0., 0.067]], 10, paint(0xa49b94, 0.68, false));
    round_sweep(
        m,
        41,
        &[[0.73, 0., 0., 0.07224], [0.736, 0., 0., 0.084], [0.758, 0., 0., 0.084], [0.764, 0., 0., 0.07392]],
        10,
        Paint { crease: true, ..paint(0x38445b, 0.61, false) },
    );
    round_sweep(m, 41, &[[0.736, 0., 0., 0.085], [0.741, 0., 0., 0.085]], 10, paint(0xa49b94, 0.68, false));
    round_sweep(
        m,
        41,
        &[[0.766, 0., 0., 0.06708], [0.772, 0., 0., 0.078], [0.794, 0., 0., 0.078], [0.8, 0., 0., 0.06864]],
        10,
        Paint { crease: true, ..paint(0x38445b, 0.61, false) },
    );
    round_sweep(m, 41, &[[0.772, 0., 0., 0.079], [0.777, 0., 0., 0.079]], 10, paint(0xa49b94, 0.68, false));
    kanabo_studs(m, 41);
    round_sweep(
        m,
        41,
        &[[0.793, 0., 0., 0.058], [0.802, 0., 0., 0.050460000000000005]],
        8,
        Paint { crease: true, ..paint(0x131322, 0.87, false) },
    );
    round_sweep(m, 41, &[[0.797, 0., 0., 0.043], [0.806, 0., 0., 0.03741]], 8, Paint { crease: true, ..paint(0xa66a32, 0.87, false) });
    round_sweep(m, 41, &[[0.802, 0., 0., 0.036], [0.811, 0., 0., 0.03132]], 8, Paint { crease: true, ..paint(0x38445b, 0.87, false) });
}

#[rustfmt::skip]
fn spirit(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.749, 0.089, 0.];
    r.joint("knuckles1", 9, [0., 0., 0.]);
    r.bones[22].scale = 0.8;
    r.joint("knuckle1_0", 22, [0.031, 0.018, 0.029]);
    r.joint("middle1_0", 23, [0., -0.033, 0.002]);
    r.joint("distal1_0", 24, [0., -0.016, -0.025]);
    r.joint("knuckle1_1", 22, [0.009999999999999998, 0.018, 0.029]);
    r.joint("middle1_1", 26, [0., -0.033, 0.002]);
    r.joint("distal1_1", 27, [0., -0.016, -0.025]);
    r.joint("knuckle1_2", 22, [-0.011000000000000003, 0.018, 0.029]);
    r.joint("middle1_2", 29, [0., -0.033, 0.002]);
    r.joint("distal1_2", 30, [0., -0.016, -0.025]);
    r.joint("knuckle1_3", 22, [-0.032, 0.018, 0.029]);
    r.joint("middle1_3", 32, [0., -0.033, 0.002]);
    r.joint("distal1_3", 33, [0., -0.016, -0.025]);
    r.joint("thumb1", 22, [0.024, 0.016, -0.014]);
    r.joint("thumbTip1", 35, [0.006, -0.022, -0.017]);
    r.joint("knuckles-1", 13, [0., 0., 0.]);
    r.bones[37].scale = 0.8;
    r.joint("knuckle-1_0", 37, [0.031, 0.018, -0.029]);
    r.joint("middle-1_0", 38, [0., -0.033, -0.002]);
    r.joint("distal-1_0", 39, [0., -0.016, 0.025]);
    r.joint("knuckle-1_1", 37, [0.009999999999999998, 0.018, -0.029]);
    r.joint("middle-1_1", 41, [0., -0.033, -0.002]);
    r.joint("distal-1_1", 42, [0., -0.016, 0.025]);
    r.joint("knuckle-1_2", 37, [-0.011000000000000003, 0.018, -0.029]);
    r.joint("middle-1_2", 44, [0., -0.033, -0.002]);
    r.joint("distal-1_2", 45, [0., -0.016, 0.025]);
    r.joint("knuckle-1_3", 37, [-0.032, 0.018, -0.029]);
    r.joint("middle-1_3", 47, [0., -0.033, -0.002]);
    r.joint("distal-1_3", 48, [0., -0.016, 0.025]);
    r.joint("thumb-1", 37, [0.024, 0.016, 0.014]);
    r.joint("thumbTip-1", 50, [0.006, -0.022, 0.017]);
    r.joint("tide0-1", 4, [0., 0.024, -0.099]);
    r.bones[52].flex = Some([2., 0.64, -1.]);
    r.joint("tide1-1", 4, [0., 0.024, -0.099]);
    r.bones[53].flex = Some([3., 0.64, -1.]);
    r.joint("tide01", 4, [0., 0.024, 0.099]);
    r.bones[54].flex = Some([2., 0.64, 1.]);
    r.joint("tide11", 4, [0., 0.024, 0.099]);
    r.bones[55].flex = Some([3., 0.64, 1.]);
    r.joint("ofuda4", 2, [0.03924448815272628, 0.097, 0.22256655218075902]);
    r.bones[56].flex = Some([2., 1.009939080863394, 1.]);
    r.joint("seal4", 56, [-0.03924448815272628, -0.097, -0.22256655218075902]);
    r.joint("ofuda7", 2, [-0.17312604414488902, 0.097, 0.14526999978915792]);
    r.bones[58].flex = Some([3., 0.7938097780826351, 1.]);
    r.joint("seal7", 58, [0.17312604414488902, -0.097, -0.14526999978915792]);
    r.joint("ofuda10", 2, [-0.21237053229761532, 0.097, -0.07729655239160112]);
    r.bones[60].flex = Some([1., 0.753870697219241, -1.]);
    r.joint("seal10", 60, [0.21237053229761532, -0.097, 0.07729655239160112]);
    r.joint("ofuda13", 2, [-0.039244488152726256, 0.097, -0.22256655218075902]);
    r.bones[62].flex = Some([2., 0.930060919136606, -1.]);
    r.joint("seal13", 62, [0.039244488152726256, -0.097, 0.22256655218075902]);
    r.joint("ofuda16", 2, [0.173126044144889, 0.097, -0.14526999978915794]);
    r.bones[64].flex = Some([3., 1.1461902219173647, -1.]);
    r.joint("seal16", 64, [-0.173126044144889, -0.097, 0.14526999978915794]);
    r.joint("lantern", 9, [0.329, 0., 0.]);

    // hips
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 64,
            steps: 6,
            gloss: 0.09,
            crease: 37.,
            joints: &[[0.12, 1., 1.]],
            pleats: 11.,
            amplitude: 0.099,
            ..Profile::new(0, 0x116a72, CLOTH)
        },
        &[
            [0., 47., 0., 82., 62., 0.],
            [0., -49., 0., 94., 76., 0.],
            [-8., -154., 0., 108., 94., 0.],
            [-58., -299., 0., 134., 124., 0.],
            [-130., -417., 0., 168., 151., 0.],
        ],
    );
    let mut p = finish();
    robe(&mut p, 0x89e3bc);
    attach(m, p, 0, &[0, 5]);
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 32, steps: 4, gloss: 0.17, crease: 37., pleats: 9., amplitude: 0.024, ..Profile::new(0, 0xa3132b, CLOTH) },
        &[[0., 10., 0., 90., 67., 0.], [0., 24., 0., 86., 64., 0.], [0., 43., 0., 82., 63., 0.], [0., 57., 0., 76., 59., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 23., 0., 88., 68., 0.], [0., 28., 0., 87., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 41., 0., 84., 68., 0.], [0., 46., 0., 83., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0, 17],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., -16., 14., 6., 0.], [91., -52., -34., 13., 4., 0.], [104., -112., -40., 18., 4., 0.]],
    );
    surface(
        m,
        0,
        &[0, 14],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., 16., 14., 6., 0.], [91., -52., 34., 13., 4., 0.], [104., -112., 40., 18., 4., 0.]],
    );

    // torso
    surface(
        m,
        1,
        &[1, 21, 2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.46, joints: &[[0.1, 0.62, 1.], [0.62, 1., 2.]], ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., 155., 0., 80., 52., 0.], [3., 201., 0., 54., 49., 0.], [15., 235., 0., 40., 41., 0.], [23., 277., 0., 43., 42., 0.]],
    );
    surface(
        m,
        1,
        &[0, 1],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.51, 1.]],
            pleats: 8.,
            amplitude: 0.039,
            ..Profile::new(0, 0x116a72, CLOTH)
        },
        &[
            [0., -65., 0., 97., 69., 0.],
            [0., 19., 0., 65., 51., 0.],
            [0., 81., 0., 74., 62., 0.],
            [5., 145., 0., 105., 78., 0.],
            [0., 179., 0., 114., 66., 0.],
            [0., 206., 0., 57., 44., 0.],
        ],
    );

    // arm
    surface(
        m,
        6,
        &[1, 6, 7],
        Loft,
        Profile {
            sides: 32,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.45, 1.], [0.72, 1., 2.]],
            pleats: 7.,
            amplitude: 0.08,
            ..Profile::new(0, 0x116a72, CLOTH)
        },
        &[
            [0., 32., -38., 31., 31., 0.],
            [0., 9., 0., 51., 54., 0.],
            [0., -61., 0., 53., 59., 0.],
            [-14., -118., 0., 66., 75., 0.],
            [-18., -162., 0., 81., 84., 0.],
        ],
    );

    // elbow
    surface(
        m,
        7,
        &[7, 8],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.53, 1., 1.]], ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 29., 0., 32., 33., 0.], [0., -46., 0., 30., 30., 0.], [0., -140., 0., 17., 17., 0.]],
    );

    // knuckles1
    surface(
        m,
        22,
        &[22],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[[-44., 14., 14., 13., 16., 0.], [-19., 23., 19., 21., 20., 0.], [23., 24., 19., 23., 21., 0.], [44., 18., 19., 13., 13., 0.]],
    );

    // knuckle1_0
    surface(
        m,
        23,
        &[23, 24, 25],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 11.5, 11.5, 0.],
            [0., 0., 4., 12.88, 11.5, 0.],
            [0., -21., 7., 11.5, 11.5, 0.],
            [0., -36., 1., 11.5, 11.5, 0.],
            [1., -47., -17., 11.5, 10.695, 0.],
            [2., -46., -34., 9.89, 8.74, 0.],
            [2., -38., -49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle1_1
    surface(
        m,
        26,
        &[26, 27, 28],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 10.7, 10.7, 0.],
            [0., 0., 4., 11.984, 10.7, 0.],
            [0., -21., 7., 10.7, 10.7, 0.],
            [0., -36., 1., 10.7, 10.7, 0.],
            [1., -47., -17., 10.7, 9.951, 0.],
            [2., -46., -34., 9.202, 8.132, 0.],
            [2., -38., -49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle1_2
    surface(
        m,
        29,
        &[29, 30, 31],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.9, 9.9, 0.],
            [0., 0., 4., 11.088, 9.9, 0.],
            [0., -21., 7., 9.9, 9.9, 0.],
            [0., -36., 1., 9.9, 9.9, 0.],
            [1., -47., -17., 9.9, 9.207, 0.],
            [2., -46., -34., 8.514, 7.524, 0.],
            [2., -38., -49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle1_3
    surface(
        m,
        32,
        &[32, 33, 34],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.1, 9.1, 0.],
            [0., 0., 4., 10.192, 9.1, 0.],
            [0., -21., 7., 9.1, 9.1, 0.],
            [0., -36., 1., 9.1, 9.1, 0.],
            [1., -47., -17., 9.1, 8.463, 0.],
            [2., -46., -34., 7.826, 6.916, 0.],
            [2., -38., -49., 4.732, 5.278, 0.],
        ],
    );

    // thumb1
    surface(
        m,
        35,
        &[35, 36],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., 18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., -11., 14., 15., 0.],
            [20., -21., -14., 12., 13., 0.],
            [8., -35., -12., 11., 10., 0.],
            [-2., -38., -10., 7., 8., 0.],
        ],
    );

    // offArm
    surface(
        m,
        11,
        &[1, 11, 12],
        Loft,
        Profile {
            sides: 32,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.45, 1.], [0.72, 1., 2.]],
            pleats: 7.,
            amplitude: 0.08,
            ..Profile::new(0, 0x116a72, CLOTH)
        },
        &[
            [0., 32., 38., 31., 31., 0.],
            [0., 9., 0., 51., 54., 0.],
            [0., -61., 0., 53., 59., 0.],
            [-14., -118., 0., 66., 75., 0.],
            [-18., -162., 0., 81., 84., 0.],
        ],
    );

    // offElbow
    surface(
        m,
        12,
        &[12, 13],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.53, 1., 1.]], ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 29., 0., 32., 33., 0.], [0., -46., 0., 30., 30., 0.], [0., -140., 0., 17., 17., 0.]],
    );

    // knuckles-1
    surface(
        m,
        37,
        &[37],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-44., 14., -14., 13., 16., 0.],
            [-19., 23., -19., 21., 20., 0.],
            [23., 24., -19., 23., 21., 0.],
            [44., 18., -19., 13., 13., 0.],
        ],
    );

    // knuckle-1_0
    surface(
        m,
        38,
        &[38, 39, 40],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 11.5, 11.5, 0.],
            [0., 0., -4., 12.88, 11.5, 0.],
            [0., -21., -7., 11.5, 11.5, 0.],
            [0., -36., -1., 11.5, 11.5, 0.],
            [1., -47., 17., 11.5, 10.695, 0.],
            [2., -46., 34., 9.89, 8.74, 0.],
            [2., -38., 49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle-1_1
    surface(
        m,
        41,
        &[41, 42, 43],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 10.7, 10.7, 0.],
            [0., 0., -4., 11.984, 10.7, 0.],
            [0., -21., -7., 10.7, 10.7, 0.],
            [0., -36., -1., 10.7, 10.7, 0.],
            [1., -47., 17., 10.7, 9.951, 0.],
            [2., -46., 34., 9.202, 8.132, 0.],
            [2., -38., 49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle-1_2
    surface(
        m,
        44,
        &[44, 45, 46],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.9, 9.9, 0.],
            [0., 0., -4., 11.088, 9.9, 0.],
            [0., -21., -7., 9.9, 9.9, 0.],
            [0., -36., -1., 9.9, 9.9, 0.],
            [1., -47., 17., 9.9, 9.207, 0.],
            [2., -46., 34., 8.514, 7.524, 0.],
            [2., -38., 49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle-1_3
    surface(
        m,
        47,
        &[47, 48, 49],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.1, 9.1, 0.],
            [0., 0., -4., 10.192, 9.1, 0.],
            [0., -21., -7., 9.1, 9.1, 0.],
            [0., -36., -1., 9.1, 9.1, 0.],
            [1., -47., 17., 9.1, 8.463, 0.],
            [2., -46., 34., 7.826, 6.916, 0.],
            [2., -38., 49., 4.732, 5.278, 0.],
        ],
    );

    // thumb-1
    surface(
        m,
        50,
        &[50, 51],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., -18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., 11., 14., 15., 0.],
            [20., -21., 14., 12., 13., 0.],
            [8., -35., 12., 11., 10., 0.],
            [-2., -38., 10., 7., 8., 0.],
        ],
    );
    spirit_fittings(m);
}

#[rustfmt::skip]
fn spirit_fittings(m: &mut Model) {
    // Robe
    line(
        m,
        1,
        0x89e3bc,
        0.004,
        &[[0., 0.201, -0.064], [0.062, 0.158, -0.07], [0.076, 0.122, -0.032], [0.066, 0.075, 0.011], [0.052, 0.024, 0.033]],
        0.6,
        6,
    );
    line(
        m,
        1,
        0x89e3bc,
        0.004,
        &[[0., 0.201, 0.064], [0.062, 0.158, 0.07], [0.076, 0.122, 0.032], [0.066, 0.075, -0.011], [0.052, 0.024, -0.033]],
        0.6,
        6,
    );
    trim(m, 7, -0.004, 0.085, 0x89e3bc, 0.009000000000000001, 0.5);
    shred(m, 6, 0x116a72, [0., -0.102, 0.049], 0.18, 0.042, 1.);
    trim(m, 12, -0.004, 0.085, 0x89e3bc, 0.009000000000000001, 0.5);
    shred(m, 11, 0x116a72, [0., -0.102, -0.049], 0.18, 0.042, -1.);

    // Obi
    m.orb(0, [0.067, 0.034, 0.], [0.009, 0.019, 0.026], paint(0xa66a32, 0.8, false));

    // Spirit
    round_sweep(
        m,
        2,
        &[[0., -0.161, 0., 0.05], [0., -0.114, 0., 0.08], [0.028, -0.019, 0., 0.119], [0., 0.082, 0., 0.115]],
        10,
        paint(0x171526, 0.06, true),
    );
    round_sweep(
        m,
        2,
        &[[0.074, -0.004, -0.091, 0.003], [0.114, -0.026, -0.088, 0.017], [0.148, -0.041, -0.024, 0.008]],
        7,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.095, -0.04, -0.087, 0.009], [0.116, -0.082, -0.047, 0.013], [0.114, -0.124, -0.028, 0.003]],
        5,
        paint(0x116a72, 0.31, false),
    );
    shred(m, 4, 0x116a72, [0., 0.003, -0.067], 0.18, 0.043, -1.);
    shred(m, 4, 0x116a72, [-0.1, 0.003, -0.067], 0.216, 0.043, -1.);
    shred(m, 4, 0x116a72, [-0.2, 0.003, -0.067], 0.252, 0.043, -1.);
    round_sweep(
        m,
        2,
        &[[0.074, -0.004, 0.091, 0.003], [0.114, -0.026, 0.088, 0.017], [0.148, -0.041, 0.024, 0.008]],
        7,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.095, -0.04, 0.087, 0.009], [0.116, -0.082, 0.047, 0.013], [0.114, -0.124, 0.028, 0.003]],
        5,
        paint(0x116a72, 0.31, false),
    );
    shred(m, 4, 0x116a72, [0., 0.003, 0.067], 0.18, 0.043, 1.);
    shred(m, 4, 0x116a72, [-0.1, 0.003, 0.067], 0.216, 0.043, 1.);
    shred(m, 4, 0x116a72, [-0.2, 0.003, 0.067], 0.252, 0.043, 1.);
    round_sweep(
        m,
        2,
        &[[0., 0.085, 0., 0.283], [0., 0.122, 0., 0.233], [0., 0.203, 0., 0.107], [0., 0.235, 0., 0.023]],
        22,
        paint(0xa27142, 0.29, true),
    );
    trim(m, 2, 0.091, 0.286, 0xa66a32, 0.014000000000000012, 0.85);
    trim(m, 2, 0.21506, 0.066, 0x40262c, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.20031000000000002, 0.091, 0xcc9259, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.18556, 0.116, 0xcc9259, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.17081000000000002, 0.14100000000000001, 0x40262c, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.15606, 0.166, 0xcc9259, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.14131, 0.191, 0xcc9259, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.12656, 0.21600000000000003, 0x40262c, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.11180999999999999, 0.24100000000000002, 0xcc9259, 0.0040000000000000036, 0.11);
    trim(m, 2, 0.09706000000000001, 0.266, 0xcc9259, 0.0040000000000000036, 0.11);
    m.sweep(
        2,
        &[
            [-0.104, 0.068, -0.072, 0.049, f64::NAN],
            [-0.07968749999999998, 0.0478125, -0.0905, 0.047437499999999994, 0.047437499999999994],
            [-0.046, 0.02, -0.11, 0.045, f64::NAN],
            [-0.009374999999999998, -0.010125, -0.11956249999999997, 0.04212499999999999, 0.04212499999999999],
            [0.029, -0.041, -0.118, 0.038, f64::NAN],
            [0.0683125, -0.07031250000000001, -0.0971875, 0.0311875, 0.0311875],
            [0.101, -0.095, -0.067, 0.024, f64::NAN],
            [0.1165, -0.110375, -0.0303125, 0.018125, 0.018125],
            [0.123, -0.119, 0., 0.014, f64::NAN],
        ],
        8,
        Paint { material: Some(CLOTH), ..paint(0x124356, 0.05, false) },
    );
    line(
        m,
        2,
        0x62bdad,
        0.005,
        &[[-0.075, 0.04, -0.134], [0.023, -0.026, -0.149], [0.109, -0.073, -0.091], [0.135, -0.102, 0.]],
        0.,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.092, -0.014, -0.105, 0.], [0.116, -0.025, -0.102, 0.006], [0.151, -0.04, -0.035, 0.001]],
        6,
        paint(0xfffff4, 2., false),
    );
    m.sweep(
        52,
        &[
            [-0.046, 0., 0., 0.023, f64::NAN],
            [-0.08982499999999999, 0.034125, -0.03318750000000001, 0.032249999999999994, 0.032249999999999994],
            [-0.142, 0.066, -0.07, 0.04, f64::NAN],
            [-0.176325, 0.0570625, -0.0881875, 0.035937500000000004, 0.035937500000000004],
            [-0.20879999999999999, 0.048, -0.099, 0.028, f64::NAN],
            [-0.25532499999999997, 0.0725625, -0.10587500000000001, 0.021125, 0.021125],
            [-0.29, 0.113, -0.11, 0.014, f64::NAN],
            [-0.28107499999999996, 0.1715625, -0.11418750000000001, 0.006125, 0.006125],
            [-0.26199999999999996, 0.222, -0.117, 0., f64::NAN],
        ],
        7,
        paint(0x116a72, 0.2, false),
    );
    round_sweep(
        m,
        52,
        &[
            [-0.046, 0.00736, 0.02047, 0.00437],
            [-0.08982499999999999, 0.044445, -0.004485000000000013, 0.006127499999999999],
            [-0.142, 0.07880000000000001, -0.03440000000000001, 0.0076],
            [-0.176325, 0.0685625, -0.056203125, 0.006828125000000001],
            [-0.20879999999999999, 0.056960000000000004, -0.07408000000000001, 0.00532],
            [-0.25532499999999997, 0.0793225, -0.08707375, 0.00401375],
            [-0.29, 0.11748, -0.09754, 0.00266],
            [-0.28107499999999996, 0.1735225, -0.10873625, 0.00116375],
            [-0.26199999999999996, 0.222, -0.117, 0.],
        ],
        5,
        paint(0x2affa5, 2., false),
    );
    m.sweep(
        53,
        &[
            [-0.046, 0., 0., 0.023, f64::NAN],
            [-0.08366, 0.034125, -0.03318750000000001, 0.032249999999999994, 0.032249999999999994],
            [-0.142, 0.066, -0.07, 0.04, f64::NAN],
            [-0.2232475, 0.051625000000000004, -0.0881875, 0.035937500000000004, 0.035937500000000004],
            [-0.30744, 0.048, -0.099, 0.028, f64::NAN],
            [-0.37931, 0.11481250000000003, -0.10587500000000001, 0.021125, 0.021125],
            [-0.427, 0.2, -0.11, 0.014, f64::NAN],
            [-0.42047249999999997, 0.274, -0.11418750000000001, 0.006125, 0.006125],
            [-0.39899999999999997, 0.329, -0.117, 0., f64::NAN],
        ],
        7,
        paint(0x116a72, 0.2, false),
    );
    round_sweep(
        m,
        53,
        &[
            [-0.046, 0.00736, 0.02047, 0.00437],
            [-0.08366, 0.044445, -0.004485000000000013, 0.006127499999999999],
            [-0.142, 0.07880000000000001, -0.03440000000000001, 0.0076],
            [-0.2232475, 0.063125, -0.056203125, 0.006828125000000001],
            [-0.30744, 0.056960000000000004, -0.07408000000000001, 0.00532],
            [-0.37931, 0.12157250000000003, -0.08707375, 0.00401375],
            [-0.427, 0.20448000000000002, -0.09754, 0.00266],
            [-0.42047249999999997, 0.27596000000000004, -0.10873625, 0.00116375],
            [-0.39899999999999997, 0.329, -0.117, 0.],
        ],
        5,
        paint(0x2affa5, 2., false),
    );
    m.sweep(
        2,
        &[
            [-0.104, 0.068, 0.072, 0.049, f64::NAN],
            [-0.07968749999999998, 0.0478125, 0.0905, 0.047437499999999994, 0.047437499999999994],
            [-0.046, 0.02, 0.11, 0.045, f64::NAN],
            [-0.009374999999999998, -0.010125, 0.11956249999999997, 0.04212499999999999, 0.04212499999999999],
            [0.029, -0.041, 0.118, 0.038, f64::NAN],
            [0.0683125, -0.07031250000000001, 0.0971875, 0.0311875, 0.0311875],
            [0.101, -0.095, 0.067, 0.024, f64::NAN],
            [0.1165, -0.110375, 0.0303125, 0.018125, 0.018125],
            [0.123, -0.119, 0., 0.014, f64::NAN],
        ],
        8,
        Paint { material: Some(CLOTH), ..paint(0x124356, 0.05, false) },
    );
    line(m, 2, 0x62bdad, 0.005, &[[-0.075, 0.04, 0.134], [0.023, -0.026, 0.149], [0.109, -0.073, 0.091], [0.135, -0.102, 0.]], 0., 6);
    round_sweep(
        m,
        2,
        &[[0.092, -0.014, 0.105, 0.], [0.116, -0.025, 0.102, 0.006], [0.151, -0.04, 0.035, 0.001]],
        6,
        paint(0xfffff4, 2., false),
    );
    m.sweep(
        54,
        &[
            [-0.046, 0., 0., 0.023, f64::NAN],
            [-0.08982499999999999, 0.034125, 0.03318750000000001, 0.032249999999999994, 0.032249999999999994],
            [-0.142, 0.066, 0.07, 0.04, f64::NAN],
            [-0.176325, 0.0570625, 0.0881875, 0.035937500000000004, 0.035937500000000004],
            [-0.20879999999999999, 0.048, 0.099, 0.028, f64::NAN],
            [-0.25532499999999997, 0.0725625, 0.10587500000000001, 0.021125, 0.021125],
            [-0.29, 0.113, 0.11, 0.014, f64::NAN],
            [-0.28107499999999996, 0.1715625, 0.11418750000000001, 0.006125, 0.006125],
            [-0.26199999999999996, 0.222, 0.117, 0., f64::NAN],
        ],
        7,
        paint(0x116a72, 0.2, false),
    );
    round_sweep(
        m,
        54,
        &[
            [-0.046, 0.00736, 0.02047, 0.00437],
            [-0.08982499999999999, 0.044445, 0.06189, 0.006127499999999999],
            [-0.142, 0.07880000000000001, 0.1056, 0.0076],
            [-0.176325, 0.0685625, 0.12017187500000001, 0.006828125000000001],
            [-0.20879999999999999, 0.056960000000000004, 0.12392, 0.00532],
            [-0.25532499999999997, 0.0793225, 0.12467625000000002, 0.00401375],
            [-0.29, 0.11748, 0.12246, 0.00266],
            [-0.28107499999999996, 0.1735225, 0.11963875000000002, 0.00116375],
            [-0.26199999999999996, 0.222, 0.117, 0.],
        ],
        5,
        paint(0x2affa5, 2., false),
    );
    m.sweep(
        55,
        &[
            [-0.046, 0., 0., 0.023, f64::NAN],
            [-0.08366, 0.034125, 0.03318750000000001, 0.032249999999999994, 0.032249999999999994],
            [-0.142, 0.066, 0.07, 0.04, f64::NAN],
            [-0.2232475, 0.051625000000000004, 0.0881875, 0.035937500000000004, 0.035937500000000004],
            [-0.30744, 0.048, 0.099, 0.028, f64::NAN],
            [-0.37931, 0.11481250000000003, 0.10587500000000001, 0.021125, 0.021125],
            [-0.427, 0.2, 0.11, 0.014, f64::NAN],
            [-0.42047249999999997, 0.274, 0.11418750000000001, 0.006125, 0.006125],
            [-0.39899999999999997, 0.329, 0.117, 0., f64::NAN],
        ],
        7,
        paint(0x116a72, 0.2, false),
    );
    round_sweep(
        m,
        55,
        &[
            [-0.046, 0.00736, 0.02047, 0.00437],
            [-0.08366, 0.044445, 0.06189, 0.006127499999999999],
            [-0.142, 0.07880000000000001, 0.1056, 0.0076],
            [-0.2232475, 0.063125, 0.12017187500000001, 0.006828125000000001],
            [-0.30744, 0.056960000000000004, 0.12392, 0.00532],
            [-0.37931, 0.12157250000000003, 0.12467625000000002, 0.00401375],
            [-0.427, 0.20448000000000002, 0.12246, 0.00266],
            [-0.42047249999999997, 0.27596000000000004, 0.11963875000000002, 0.00116375],
            [-0.39899999999999997, 0.329, 0.117, 0.],
        ],
        5,
        paint(0x2affa5, 2., false),
    );
    line(m, 2, 0x171526, 0.003, &[[0., 0.233, 0.], [0.103, 0.206, 0.], [0.281, 0.091, 0.]], 0.07, 6);
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [0.09678833994094856, 0.206, 0.03522807476254387], [0.2640536264408403, 0.091, 0.09610766027451292]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [0.07890257764125473, 0.206, 0.06620712379771354], [0.21525848851643284, 0.091, 0.18062331832191755]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [0.05150000000000001, 0.206, 0.08920061658979717], [0.14050000000000004, 0.091, 0.24335313846342727]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [0.017885762299693832, 0.206, 0.10143519856025741], [0.04879513792440745, 0.091, 0.2767309785964305]],
        0.07,
        6,
    );
    m.plate(
        57,
        vec![
            [0.0062444881527262755, 0.097, 0.22256655218075902],
            [0.061244488152726276, 0.097, 0.22256655218075902],
            [0.03524448815272628, -0.058, 0.250566552180759],
            [-0.014755511847273722, -0.048, 0.24756655218075901],
        ],
        0.009,
        0.,
        paint(0xfff2d2, 0.13, true),
    );
    line(
        m,
        57,
        0xe12e30,
        0.005,
        &[
            [0.031244488152726277, 0.054, 0.23456655218075903],
            [0.045244488152726275, 0.029, 0.243566552180759],
            [0.009244488152726278, 0.018, 0.244566552180759],
            [0.030244488152726276, -0.009, 0.250566552180759],
            [0.013244488152726278, -0.025, 0.251566552180759],
        ],
        0.24,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [-0.01788576229969382, 0.206, 0.10143519856025741], [-0.04879513792440742, 0.091, 0.2767309785964305]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [-0.051499999999999976, 0.206, 0.08920061658979718], [-0.14049999999999996, 0.091, 0.2433531384634273]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [-0.07890257764125472, 0.206, 0.06620712379771357], [-0.2152584885164328, 0.091, 0.1806233183219176]],
        0.07,
        6,
    );
    m.plate(
        59,
        vec![
            [-0.20612604414488903, 0.097, 0.14526999978915792],
            [-0.15112604414488903, 0.097, 0.14526999978915792],
            [-0.17712604414488903, -0.058, 0.1732699997891579],
            [-0.22712604414488902, -0.048, 0.1702699997891579],
        ],
        0.009,
        0.,
        paint(0xfff2d2, 0.13, true),
    );
    line(
        m,
        59,
        0xe12e30,
        0.005,
        &[
            [-0.18112604414488903, 0.054, 0.15726999978915793],
            [-0.16712604414488902, 0.029, 0.1662699997891579],
            [-0.20312604414488902, 0.018, 0.1672699997891579],
            [-0.18212604414488903, -0.009, 0.1732699997891579],
            [-0.19912604414488902, -0.025, 0.17426999978915791],
        ],
        0.24,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [-0.09678833994094856, 0.206, 0.035228074762543894], [-0.26405362644084024, 0.091, 0.09610766027451297]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [-0.103, 0.206, 1.2613862031217738e-17], [-0.281, 0.091, 3.441257505604063e-17]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [-0.09678833994094856, 0.206, -0.035228074762543866], [-0.2640536264408403, 0.091, -0.0961076602745129]],
        0.07,
        6,
    );
    m.plate(
        61,
        vec![
            [-0.24537053229761532, 0.097, -0.07729655239160112],
            [-0.19037053229761533, 0.097, -0.07729655239160112],
            [-0.21637053229761533, -0.058, -0.04929655239160112],
            [-0.2663705322976153, -0.048, -0.052296552391601116],
        ],
        0.009,
        0.,
        paint(0xfff2d2, 0.13, true),
    );
    line(
        m,
        61,
        0xe12e30,
        0.005,
        &[
            [-0.22037053229761533, 0.054, -0.06529655239160112],
            [-0.20637053229761532, 0.029, -0.05629655239160111],
            [-0.24237053229761532, 0.018, -0.05529655239160112],
            [-0.22137053229761533, -0.009, -0.04929655239160112],
            [-0.23837053229761532, -0.025, -0.04829655239160112],
        ],
        0.24,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [-0.07890257764125476, 0.206, -0.0662071237977135], [-0.21525848851643295, 0.091, -0.18062331832191744]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [-0.051500000000000046, 0.206, -0.08920061658979717], [-0.14050000000000012, 0.091, -0.24335313846342724]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [-0.017885762299693825, 0.206, -0.10143519856025741], [-0.04879513792440743, 0.091, -0.2767309785964305]],
        0.07,
        6,
    );
    m.plate(
        63,
        vec![
            [-0.07224448815272626, 0.097, -0.22256655218075902],
            [-0.017244488152726258, 0.097, -0.22256655218075902],
            [-0.04324448815272626, -0.058, -0.19456655218075902],
            [-0.09324448815272626, -0.048, -0.19756655218075903],
        ],
        0.009,
        0.,
        paint(0xfff2d2, 0.13, true),
    );
    line(
        m,
        63,
        0xe12e30,
        0.005,
        &[
            [-0.047244488152726256, 0.054, -0.210566552180759],
            [-0.03324448815272626, 0.029, -0.20156655218075903],
            [-0.06924448815272626, 0.018, -0.20056655218075903],
            [-0.04824448815272626, -0.009, -0.19456655218075902],
            [-0.06524448815272625, -0.025, -0.19356655218075902],
        ],
        0.24,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [0.017885762299693787, 0.206, -0.10143519856025743], [0.048795137924407324, 0.091, -0.27673097859643053]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [0.05149999999999993, 0.206, -0.08920061658979722], [0.14049999999999982, 0.091, -0.2433531384634274]],
        0.07,
        6,
    );
    line(
        m,
        2,
        0x171526,
        0.003,
        &[[0., 0.233, 0.], [0.0789025776412547, 0.206, -0.06620712379771357], [0.21525848851643278, 0.091, -0.18062331832191764]],
        0.07,
        6,
    );
    m.plate(
        65,
        vec![
            [0.140126044144889, 0.097, -0.14526999978915794],
            [0.195126044144889, 0.097, -0.14526999978915794],
            [0.169126044144889, -0.058, -0.11726999978915795],
            [0.119126044144889, -0.048, -0.12026999978915795],
        ],
        0.009,
        0.,
        paint(0xfff2d2, 0.13, true),
    );
    line(
        m,
        65,
        0xe12e30,
        0.005,
        &[
            [0.165126044144889, 0.054, -0.13326999978915793],
            [0.179126044144889, 0.029, -0.12426999978915794],
            [0.143126044144889, 0.018, -0.12326999978915795],
            [0.164126044144889, -0.009, -0.11726999978915795],
            [0.147126044144889, -0.025, -0.11626999978915795],
        ],
        0.24,
        6,
    );
    line(
        m,
        2,
        0xa66a32,
        0.003,
        &[[0., 0.233, 0.], [0.09678833994094856, 0.206, -0.035228074762543866], [0.2640536264408403, 0.091, -0.09610766027451288]],
        0.07,
        6,
    );
    m.orb(13, [0.043, 0.091, 0.], [0.053, 0.058, 0.053], paint(0x2affa5, 0.75, false));
    m.orb(13, [0.052, 0.102, 0.036], [0.024, 0.029, 0.025], paint(0xfffff4, 2., false));
    round_sweep(
        m,
        13,
        &[[0.052, 0.103, 0., 0.039], [0.016, 0.153, 0., 0.024], [0.041, 0.186, 0.016, 0.012], [0.023, 0.237, 0.012, 0.001]],
        6,
        paint(0xfffff4, 2., false),
    );
    round_sweep(
        m,
        13,
        &[[0.052, 0.103, 0., 0.039], [0.038, 0.153, 0.012, 0.024], [0.041, 0.209, 0.016, 0.012], [0.023, 0.269, 0.012, 0.001]],
        6,
        paint(0x2affa5, 0.46, false),
    );
    round_sweep(
        m,
        13,
        &[
            [0.052, 0.103, 0., 0.039],
            [0.06, 0.153, 0.024, 0.024],
            [0.041, 0.23199999999999998, 0.016, 0.012],
            [0.023, 0.301, 0.012, 0.001],
        ],
        6,
        paint(0x2affa5, 0.46, false),
    );
    round_sweep(
        m,
        9,
        &[[-0.44, 0., 0., 0.008], [-0.404, 0., 0., 0.02], [0.38, 0., 0., 0.016], [0.424, 0., 0., 0.032]],
        8,
        paint(0x171526, 0.58, true),
    );
    round_sweep(m, 9, &[[-0.403, 0., 0., 0.029], [-0.378, 0., 0., 0.028]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.108, 0., 0., 0.029], [0.133, 0., 0., 0.028]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.317, 0., 0., 0.029], [0.342, 0., 0., 0.028]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.409, 0., 0., 0.029], [0.434, 0., 0., 0.028]], 8, paint(0xebb24e, 0.94, false));
    m.sweep(
        9,
        &[
            [0.412, 0., 0., 0.023, f64::NAN],
            [0.515, 0.009, 0., 0.042, 0.016],
            [0.652, 0.03, 0., 0.053, 0.012],
            [0.749, 0.089, 0., 0.001, f64::NAN],
        ],
        5,
        paint(0x508998, 0.97, true),
    );
    line(m, 9, 0x73eeff, 0.007, &[[0.43, -0.02, 0.], [0.531, -0.031, 0.], [0.649, -0.018, 0.], [0.749, 0.089, 0.]], 2., 6);
    line(m, 66, 0xebb24e, 0.005, &[[0., 0., 0.], [0., -0.074, 0.]], 0., 6);
    round_sweep(
        m,
        66,
        &[[0., -0.069, 0., 0.021], [0., -0.098, 0., 0.046], [0., -0.155, 0., 0.041], [0., -0.181, 0., 0.024]],
        6,
        paint(0x73eeff, 2., true),
    );
    trim(m, 66, -0.074, 0.04, 0xa66a32, 0.013000000000000012, 0.85);
    trim(m, 66, -0.177, 0.04, 0xa66a32, 0.013000000000000012, 0.85);
    line(m, 66, 0x116a72, 0.004, &[[0., -0.072, 0.], [-0.037, -0.098, 0.024], [-0.036, -0.155, 0.023], [0., -0.183, 0.]], 0., 6);
    line(m, 66, 0x116a72, 0.004, &[[0., -0.072, 0.], [0.037, -0.098, 0.024], [0.036, -0.155, 0.023], [0., -0.183, 0.]], 0., 6);
}

#[rustfmt::skip]
fn lord_body() -> Part {
    sculpt([-110., -568., -244.], [132., 440., 244.], [36, 150, 72]);
    // Lord Trunk
    Brush::new(HIPS, 0x171526, CLOTH, 15.).oval([0., -2., 0.], [63., 63., 87.], [0., 0., 0.]);
    Brush::new(HIPS, 0x171526, CLOTH, 15.).to(LUMBAR).oval([0., 94., 0.], [53., 115., 71.], [0., 0., 0.]);
    Brush::new(LUMBAR, 0x272137, CLOTH, 19.).to(CHEST).oval([-4., 211., 0.], [66., 91., 116.], [0., 0., 0.]);
    Brush::new(CHEST, 0x171526, CLOTH, 18.).to(NECK).stroke([0., 245., 0.], [17., 368., 0.], 52., 38.);
    Brush::new(CHEST, 0x272137, CLOTH, 18.).stroke([-6., 276., -34.], [0., 251., -134.], 36., 39.);
    Brush::new(CHEST, 0x272137, CLOTH, 18.).stroke([-6., 276., 34.], [0., 251., 134.], 36., 39.);
    // Sculpt Leg
    Brush::new(THIGH, 0x271f37, CLOTH, 18.).stroke([-18., -16., 65.], [-18., -238., 73.], 54., 36.);
    Brush::new(THIGH, 0x171526, CLOTH, 14.).to(KNEE).stroke([-18., -226., 73.], [-23., -277., 73.], 35., 32.);
    Brush::new(KNEE, 0x262238, CLOTH, 15.).stroke([-25., -288., 73.], [-18., -507.9999946356, 73.], 34., 23.);
    Brush::new(KNEE, 0x171526, CLOTH, 10.).to(FOOT).stroke([-19., -469.9999946356, 73.], [-17., -518.9999946356, 73.], 26., 27.);
    Brush::new(FOOT, 0x171526, CLOTH, 9.).oval([6., -516.9999946356, 73.], [64., 22., 33.], [0., 0., -0.1]);
    Brush::new(THIGH, 0x271f37, CLOTH, 18.).oval([-24., -119., 73.], [65., 93., 61.], [0., 0., 0.]);
    Brush::new(KNEE, 0x262238, CLOTH, 15.).oval([-42., -337., 76.], [39., 64., 42.], [0., 0., 0.14]);
    Brush::new(KNEE, 0x262238, CLOTH, 15.).stroke([-50., -351., 73.], [-37., -506.9999946356, 73.], 24., 9.);
    Brush::new(KNEE, 0x262238, CLOTH, 15.).stroke([-18., -276., 73.], [-18., -494.9999946356, 73.], 36., 23.);
    Brush::new(FOOT, 0x171526, CLOTH, 10.).oval([-36., -518.9999946356, 73.], [26., 24., 32.], [0., 0., 0.]);
    Brush::cut(10.).oval([-76., -249., 73.], [29., 19., 32.], [0., 0., 0.09]);
    // Sculpt Arm
    Brush::new(CHEST, 0x171526, LACQUER, 23.).to(ARM).stroke([-13., 255., 117.], [-13., 231., 170.], 38., 42.);
    Brush::new(ARM, 0x332b40, LACQUER, 18.).oval([-13., 246., 170.], [57., 58., 51.], [0., 0., -0.15]);
    Brush::new(ARM, 0x332b40, LACQUER, 18.).stroke([-13., 198., 170.], [-16., 62., 170.], 37., 28.);
    Brush::new(ARM, 0x171526, LACQUER, 14.).to(ELBOW).stroke([-19., 77., 170.], [-13., 35., 170.], 29., 28.);
    Brush::new(ELBOW, 0x343851, LACQUER, 12.).stroke([-10., 26., 170.], [-13., -96., 170.], 32., 20.);
    Brush::new(ELBOW, 0x38445b, STEEL, 7.).block([-31., 55., 174.], [24., 26., 32.], 12., [0., 0., -0.26]);
    Brush::new(ELBOW, 0x38445b, STEEL, 7.).block([-10., -3., 173.], [37., 45., 36.], 17., [0.12, 0.22, -0.08]);
    Brush::new(ELBOW, 0x38445b, STEEL, 7.).stroke([-9., 21., 198.], [-12., -92., 187.], 16., 9.);
    Brush::new(ELBOW, 0x171526, LACQUER, 8.).to(HAND).stroke([-13., -74., 170.], [-13., -113., 170.], 21., 18.);
    // Sculpt Leg
    Brush::new(OFF_THIGH, 0x271f37, CLOTH, 18.).stroke([18., -16., -65.], [18., -238., -73.], 54., 36.);
    Brush::new(OFF_THIGH, 0x171526, CLOTH, 14.).to(OFF_KNEE).stroke([18., -226., -73.], [13., -277., -73.], 35., 32.);
    Brush::new(OFF_KNEE, 0x262238, CLOTH, 15.).stroke([11., -288., -73.], [18., -507.9999946356, -73.], 34., 23.);
    Brush::new(OFF_KNEE, 0x171526, CLOTH, 10.).to(OFF_FOOT).stroke(
        [17., -469.9999946356, -73.],
        [19., -518.9999946356, -73.],
        26.,
        27.,
    );
    Brush::new(OFF_FOOT, 0x171526, CLOTH, 9.).oval([42., -516.9999946356, -73.], [64., 22., 33.], [0., 0., -0.1]);
    Brush::new(OFF_THIGH, 0x271f37, CLOTH, 18.).oval([12., -119., -73.], [65., 93., 61.], [0., 0., 0.]);
    Brush::new(OFF_KNEE, 0x262238, CLOTH, 15.).oval([-6., -337., -76.], [39., 64., 42.], [0., 0., 0.14]);
    Brush::new(OFF_KNEE, 0x262238, CLOTH, 15.).stroke([-14., -351., -73.], [-1., -506.9999946356, -73.], 24., 9.);
    Brush::new(OFF_KNEE, 0x262238, CLOTH, 15.).stroke([18., -276., -73.], [18., -494.9999946356, -73.], 36., 23.);
    Brush::new(OFF_FOOT, 0x171526, CLOTH, 10.).oval([0., -518.9999946356, -73.], [26., 24., 32.], [0., 0., 0.]);
    Brush::cut(10.).oval([-40., -249., -73.], [29., 19., 32.], [0., 0., 0.09]);
    // Sculpt Arm
    Brush::new(CHEST, 0x171526, LACQUER, 23.).to(OFF_ARM).stroke([13., 255., -117.], [13., 231., -170.], 38., 42.);
    Brush::new(OFF_ARM, 0x332b40, LACQUER, 18.).oval([13., 246., -170.], [57., 58., 51.], [0., 0., -0.15]);
    Brush::new(OFF_ARM, 0x332b40, LACQUER, 18.).stroke([13., 198., -170.], [10., 62., -170.], 37., 28.);
    Brush::new(OFF_ARM, 0x171526, LACQUER, 14.).to(OFF_ELBOW).stroke([7., 77., -170.], [13., 35., -170.], 29., 28.);
    Brush::new(OFF_ELBOW, 0x343851, LACQUER, 12.).stroke([16., 26., -170.], [13., -96., -170.], 32., 20.);
    Brush::new(OFF_ELBOW, 0x38445b, STEEL, 7.).block([-5., 55., -174.], [24., 26., 32.], 12., [0., 0., -0.26]);
    Brush::new(OFF_ELBOW, 0x38445b, STEEL, 7.).block([16., -3., -173.], [37., 45., 36.], 17., [-0.12, -0.22, -0.08]);
    Brush::new(OFF_ELBOW, 0x38445b, STEEL, 7.).stroke([17., 21., -198.], [14., -92., -187.], 16., 9.);
    Brush::new(OFF_ELBOW, 0x171526, LACQUER, 8.).to(OFF_HAND).stroke([13., -74., -170.], [13., -113., -170.], 21., 18.);
    extract()
}

#[rustfmt::skip]
fn lord_hand() -> Part {
    sculpt([-62., -70., -66.], [70., 86., 72.], [56, 64, 56]);
    // Sculpt Fist
    Brush::new(HAND, 0x19162b, LACQUER, 5.).oval([-3., 23., -4.], [43., 26., 37.], [0.18, 0., 0.09]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).oval([-19., 1., -21.], [23., 33., 19.], [-0.38, 0., -0.24]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).oval([19., 7., -22.], [23., 34., 22.], [-0.34, 0., 0.22]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([17.5, 34., 1.], [35., 21., 31.], 13.8, 12.8);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([35., 21., 31.], [11.8, 13.8, 12.8], 8.614, [-0.47, 0., -0.14]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([35., 21., 31.], [31., -11., 35.], 11.328, 10.738);
    Brush::new(HAND, 0x667390, STEEL, 3.).oval([31., -11., 35.], [11.8, 12.8, 11.8], [0., 0., 0.]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([31., -11., 35.], [28.6, -30., 16.], 10.856, 9.558);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([28.6, -30., 16.], [29.05, -31., -13.], 9.912, 8.496);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([35., 21., 35.], [10.8, 14., 12.], 4., [-0.24, 0.152, -0.216]);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([35., 25., 45.], [9.8, 6., 3.], 2., [-0.24, 0.152, -0.216]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).block([35., 12., 47.], [9.8, 2., 3.], 1., [-0.24, 0.152, -0.216]);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([31., -7., 41.], [9.8, 10., 6.], 3., [0.28, 0., -0.18]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([5., 34., 1.], [10., 24., 34.], 14.1, 13.1);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([10., 24., 34.], [12.1, 14.1, 13.1], 8.833, [-0.47, 0., -0.035]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([10., 24., 34.], [9., -8., 38.], 11.616, 11.011);
    Brush::new(HAND, 0x667390, STEEL, 3.).oval([9., -8., 38.], [12.1, 13.1, 12.1], [0., 0., 0.]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([9., -8., 38.], [8.4, -33., 16.], 11.132, 9.801);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([8.4, -33., 16.], [8.3, -31., -13.], 10.164, 8.712);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([10., 24., 38.], [11.1, 14., 12.], 4., [-0.24, 0.038, -0.054]);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([10., 28., 48.], [10.1, 6., 3.], 2., [-0.24, 0.038, -0.054]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).block([10., 15., 50.], [10.1, 2., 3.], 1., [-0.24, 0.038, -0.054]);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([9., -4., 44.], [10.1, 10., 6.], 3., [0.28, 0., -0.045]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([-6.5, 34., 1.], [-13., 20., 32.], 13.3, 12.3);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-13., 20., 32.], [11.3, 13.3, 12.3], 8.249, [-0.47, 0., 0.07]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-13., 20., 32.], [-11., -12., 36.], 10.848, 10.283);
    Brush::new(HAND, 0x667390, STEEL, 3.).oval([-11., -12., 36.], [11.3, 12.3, 11.3], [0., 0., 0.]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-11., -12., 36.], [-9.8, -32., 16.], 10.396, 9.153);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-9.8, -32., 16.], [-10.79, -31., -13.], 9.492, 8.136);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-13., 20., 36.], [10.3, 14., 12.], 4., [-0.24, -0.076, 0.108]);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([-13., 24., 46.], [9.3, 6., 3.], 2., [-0.24, -0.076, 0.108]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).block([-13., 11., 48.], [9.3, 2., 3.], 1., [-0.24, -0.076, 0.108]);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-11., -8., 42.], [9.3, 10., 6.], 3., [0.28, 0., 0.09]);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([-17.5, 34., 1.], [-35., 13., 29.], 11.8, 10.8);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-35., 13., 29.], [9.8, 11.8, 10.8], 7.154, [-0.47, 0., 0.14]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-35., 13., 29.], [-31., -19., 33.], 9.408, 8.918);
    Brush::new(HAND, 0x667390, STEEL, 3.).oval([-31., -19., 33.], [9.8, 10.8, 9.8], [0., 0., 0.]);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-31., -19., 33.], [-28.6, -30., 16.], 9.016, 7.938);
    Brush::new(HAND, 0x667390, STEEL, 3.).stroke([-28.6, -30., 16.], [-29.05, -31., -13.], 8.232, 7.056);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-35., 13., 33.], [8.8, 14., 12.], 4., [-0.24, -0.152, 0.216]);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([-35., 17., 43.], [7.8, 6., 3.], 2., [-0.24, -0.152, 0.216]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).block([-35., 4., 45.], [7.8, 2., 3.], 1., [-0.24, -0.152, 0.216]);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([-31., -15., 39.], [7.8, 10., 6.], 3., [0.28, 0., 0.18]);
    Brush::cut(1.4).stroke([23., 30., 43.], [21.16, -14., 39.], 2., 2.);
    Brush::cut(1.4).stroke([21.16, -14., 39.], [18.86, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([23., 30., 43.], [21.16, -14., 39.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([21.16, -14., 39.], [18.86, -39., 4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-1., 30., 44.], [-0.92, -14., 40.], 2., 2.);
    Brush::cut(1.4).stroke([-0.92, -14., 40.], [-0.82, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-1., 30., 44.], [-0.92, -14., 40.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-0.92, -14., 40.], [-0.82, -39., 4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-24., 30., 41.], [-22.08, -14., 37.], 2., 2.);
    Brush::cut(1.4).stroke([-22.08, -14., 37.], [-19.68, -39., 4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-24., 30., 41.], [-22.08, -14., 37.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-22.08, -14., 37.], [-19.68, -39., 4.], 3.8, 3.8);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([26., 14., -23.], [43., -12., -26.], 17., 14.);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([43., -12., -26.], [41., -35., 4.], 15., 14.);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([41., -35., 4.], [28., -38., 30.], 15., 14.);
    Brush::new(HAND, 0x19162b, LACQUER, 5.).stroke([28., -38., 30.], [4., -21., 44.], 14., 12.);
    Brush::new(HAND, 0x667390, STEEL, 3.).block([42., -31., -4.], [13., 13., 19.], 6., [0.58, 0., 0.08]);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([34., -40., 22.], [13., 13., 15.], 5., [0.11, -0.44, 0.]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).stroke([35., -50., 23.], [25., -46., 34.], 4., 4.);
    Brush::new(HAND, 0xb2c3d3, STEEL, 1.8).block([13., -30., 45.], [17., 11., 11.], 6., [0., 0.36, -0.61]);
    Brush::new(HAND, 0xea9b45, BRASS, 1.5).stroke([12., -43., 45.], [22., -30., 54.], 3., 3.);
    Brush::new(HAND, 0x515c78, STEEL, 3.).block([-4., 10., -36.], [30., 21., 7.], 5., [0.13, 0., 0.08]);
    Brush::new(HAND, 0xa66a32, BRASS, 2.).block([-4., 24., -39.], [29., 3., 6.], 2., [0.13, 0., 0.08]);
    Brush::cut(2.).stroke([-68., 0., 0.], [68., 0., 0.], 20., 20.);
    extract()
}

#[rustfmt::skip]
fn lord_off_hand() -> Part {
    sculpt([-62., -70., -66.], [70., 86., 72.], [56, 64, 56]);
    // Sculpt Fist
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).oval([-3., 23., 4.], [43., 26., 37.], [-0.18, 0., 0.09]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).oval([-19., 1., 21.], [23., 33., 19.], [0.38, 0., -0.24]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).oval([19., 7., 22.], [23., 34., 22.], [0.34, 0., 0.22]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([17.5, 34., -1.], [35., 21., -31.], 13.8, 12.8);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([35., 21., -31.], [11.8, 13.8, 12.8], 8.614, [0.47, 0., -0.14]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([35., 21., -31.], [31., -11., -35.], 11.328, 10.738);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).oval([31., -11., -35.], [11.8, 12.8, 11.8], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([31., -11., -35.], [28.6, -30., -16.], 10.856, 9.558);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([28.6, -30., -16.], [29.05, -31., 13.], 9.912, 8.496);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([35., 21., -35.], [10.8, 14., 12.], 4., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([35., 25., -45.], [9.8, 6., 3.], 2., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([35., 12., -47.], [9.8, 2., 3.], 1., [0.24, -0.152, -0.216]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([31., -7., -41.], [9.8, 10., 6.], 3., [-0.28, 0., -0.18]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([5., 34., -1.], [10., 24., -34.], 14.1, 13.1);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([10., 24., -34.], [12.1, 14.1, 13.1], 8.833, [0.47, 0., -0.035]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([10., 24., -34.], [9., -8., -38.], 11.616, 11.011);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).oval([9., -8., -38.], [12.1, 13.1, 12.1], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([9., -8., -38.], [8.4, -33., -16.], 11.132, 9.801);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([8.4, -33., -16.], [8.3, -31., 13.], 10.164, 8.712);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([10., 24., -38.], [11.1, 14., 12.], 4., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([10., 28., -48.], [10.1, 6., 3.], 2., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([10., 15., -50.], [10.1, 2., 3.], 1., [0.24, -0.038, -0.054]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([9., -4., -44.], [10.1, 10., 6.], 3., [-0.28, 0., -0.045]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([-6.5, 34., -1.], [-13., 20., -32.], 13.3, 12.3);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-13., 20., -32.], [11.3, 13.3, 12.3], 8.249, [0.47, 0., 0.07]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-13., 20., -32.], [-11., -12., -36.], 10.848, 10.283);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).oval([-11., -12., -36.], [11.3, 12.3, 11.3], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-11., -12., -36.], [-9.8, -32., -16.], 10.396, 9.153);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-9.8, -32., -16.], [-10.79, -31., 13.], 9.492, 8.136);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-13., 20., -36.], [10.3, 14., 12.], 4., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([-13., 24., -46.], [9.3, 6., 3.], 2., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-13., 11., -48.], [9.3, 2., 3.], 1., [0.24, 0.076, 0.108]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-11., -8., -42.], [9.3, 10., 6.], 3., [-0.28, 0., 0.09]);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([-17.5, 34., -1.], [-35., 13., -29.], 11.8, 10.8);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-35., 13., -29.], [9.8, 11.8, 10.8], 7.154, [0.47, 0., 0.14]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-35., 13., -29.], [-31., -19., -33.], 9.408, 8.918);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).oval([-31., -19., -33.], [9.8, 10.8, 9.8], [0., 0., 0.]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-31., -19., -33.], [-28.6, -30., -16.], 9.016, 7.938);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).stroke([-28.6, -30., -16.], [-29.05, -31., 13.], 8.232, 7.056);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-35., 13., -33.], [8.8, 14., 12.], 4., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([-35., 17., -43.], [7.8, 6., 3.], 2., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).block([-35., 4., -45.], [7.8, 2., 3.], 1., [0.24, 0.152, 0.216]);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([-31., -15., -39.], [7.8, 10., 6.], 3., [-0.28, 0., 0.18]);
    Brush::cut(1.4).stroke([23., 30., -43.], [21.16, -14., -39.], 2., 2.);
    Brush::cut(1.4).stroke([21.16, -14., -39.], [18.86, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([23., 30., -43.], [21.16, -14., -39.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([21.16, -14., -39.], [18.86, -39., -4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-1., 30., -44.], [-0.92, -14., -40.], 2., 2.);
    Brush::cut(1.4).stroke([-0.92, -14., -40.], [-0.82, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-1., 30., -44.], [-0.92, -14., -40.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-0.92, -14., -40.], [-0.82, -39., -4.], 3.8, 3.8);
    Brush::cut(1.4).stroke([-24., 30., -41.], [-22.08, -14., -37.], 2., 2.);
    Brush::cut(1.4).stroke([-22.08, -14., -37.], [-19.68, -39., -4.], 2., 2.);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-24., 30., -41.], [-22.08, -14., -37.], 3.8, 3.8);
    Brush::paint(0x2b1021, CLOTH, 1.7).stroke([-22.08, -14., -37.], [-19.68, -39., -4.], 3.8, 3.8);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([26., 14., 23.], [43., -12., 26.], 17., 14.);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([43., -12., 26.], [41., -35., -4.], 15., 14.);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([41., -35., -4.], [28., -38., -30.], 15., 14.);
    Brush::new(OFF_HAND, 0x19162b, LACQUER, 5.).stroke([28., -38., -30.], [4., -21., -44.], 14., 12.);
    Brush::new(OFF_HAND, 0x667390, STEEL, 3.).block([42., -31., 4.], [13., 13., 19.], 6., [-0.58, 0., 0.08]);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([34., -40., -22.], [13., 13., 15.], 5., [-0.11, 0.44, 0.]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).stroke([35., -50., -23.], [25., -46., -34.], 4., 4.);
    Brush::new(OFF_HAND, 0xb2c3d3, STEEL, 1.8).block([13., -30., -45.], [17., 11., 11.], 6., [0., -0.36, -0.61]);
    Brush::new(OFF_HAND, 0xea9b45, BRASS, 1.5).stroke([12., -43., -45.], [22., -30., -54.], 3., 3.);
    Brush::new(OFF_HAND, 0x515c78, STEEL, 3.).block([-4., 10., 36.], [30., 21., 7.], 5., [-0.13, 0., 0.08]);
    Brush::new(OFF_HAND, 0xa66a32, BRASS, 2.).block([-4., 24., 39.], [29., 3., 6.], 2., [-0.13, 0., 0.08]);
    Brush::cut(2.).stroke([-68., 0., 0.], [68., 0., 0.], 20., 20.);
    extract()
}

#[rustfmt::skip]
fn lord_mask() -> Part {
    sculpt([-133., -96., -168.], [245., 192., 168.], [52, 44, 50]);
    // Menpo
    Brush::new(HEAD, 0x100e1d, LACQUER, 8.).oval([16., 83., 0.], [136., 102., 124.], [0., 0., 0.]);
    Brush::new(HEAD, 0x100e1d, LACQUER, 8.).block([105., 19., 0.], [70., 61., 86.], 38., [0., 0., 0.]);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).block([160., -28., 0.], [54., 36., 71.], 23., [0., 0., -0.09]);
    Brush::new(HEAD, 0xb8a18b, STEEL, 5.).stroke([115., 115., 0.], [195., 55., 0.], 17., 22.);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).block([90., 51., -94.], [74., 24., 33.], 11., [-0.16, -0.48, -0.15]);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).block([106., 5., -87.], [93., 26., 28.], 12., [-0.17, -0.42, -0.51]);
    Brush::new(HEAD, 0x100e1d, LACQUER, 8.).stroke([68., 123., -103.], [152., 113., -29.], 25., 17.);
    Brush::cut(4.).oval([130., 100., -83.], [84., 29., 58.], [0.13, -0.6, -0.13]);
    Brush::paint(0x080617, CLOTH, 5.).oval([130., 100., -83.], [90., 33., 62.], [0.13, -0.6, -0.13]);
    Brush::cut(3.).block([104., 16., -107.], [59., 5., 27.], 4., [-0.17, -0.42, -0.51]);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).stroke([171., 56., -7.], [185., 52., -35.], 22., 14.);
    Brush::cut(3.).stroke([197., 44., -22.], [189., 46., -36.], 7., 5.);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).block([90., 51., 94.], [74., 24., 33.], 11., [0.16, 0.48, -0.15]);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).block([106., 5., 87.], [93., 26., 28.], 12., [0.17, 0.42, -0.51]);
    Brush::new(HEAD, 0x100e1d, LACQUER, 8.).stroke([68., 123., 103.], [152., 113., 29.], 25., 17.);
    Brush::cut(4.).oval([130., 100., 83.], [84., 29., 58.], [-0.13, 0.6, -0.13]);
    Brush::paint(0x080617, CLOTH, 5.).oval([130., 100., 83.], [90., 33., 62.], [-0.13, 0.6, -0.13]);
    Brush::cut(3.).block([104., 16., 107.], [59., 5., 27.], 4., [0.17, 0.42, -0.51]);
    Brush::new(HEAD, 0x8290a5, STEEL, 6.).stroke([171., 56., 7.], [185., 52., 35.], 22., 14.);
    Brush::cut(3.).stroke([197., 44., 22.], [189., 46., 36.], 7., 5.);
    Brush::cut(3.).oval([190., 18., 0.], [44., 17., 92.], [0., 0., 0.]);
    Brush::paint(0x210e21, LACQUER, 5.).oval([190., 18., 0.], [48., 21., 98.], [0., 0., 0.]);
    Brush::cut(3.).stroke([216., 0., -31.], [209., -57., -19.], 7., 4.);
    Brush::cut(3.).stroke([216., 0., 0.], [209., -57., 0.], 7., 4.);
    Brush::cut(3.).stroke([216., 0., 31.], [209., -57., 19.], 7., 4.);
    extract()
}

#[rustfmt::skip]
fn lord(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.955, 0.105, 0.];
    r.joint("lock-1_0", 3, [0., 0., 0.]);
    r.bones[22].flex = Some([1., 0.55, -1.]);
    r.joint("lock-1_1", 3, [0., 0., 0.]);
    r.bones[23].flex = Some([2., 0.7098794871135004, -1.]);
    r.joint("lock-1_2", 3, [0., 0., 0.]);
    r.bones[24].flex = Some([3., 0.7227665110968795, -1.]);
    r.joint("lock-1_3", 3, [0., 0., 0.]);
    r.bones[25].flex = Some([1., 0.5768128015313748, -1.]);
    r.joint("lock-1_4", 3, [0., 0., 0.]);
    r.bones[26].flex = Some([2., 0.40620752589149367, -1.]);
    r.joint("lock-1_5", 3, [0., 0., 0.]);
    r.bones[27].flex = Some([3., 0.3678043878140037, -1.]);
    r.joint("lock-1_6", 3, [0., 0., 0.]);
    r.bones[28].flex = Some([1., 0.49691105534220414, -1.]);
    r.joint("lock-1_7", 3, [0., 0., 0.]);
    r.bones[29].flex = Some([2., 0.6748274537565699, -1.]);
    r.joint("lock1_0", 3, [0., 0., 0.]);
    r.bones[30].flex = Some([1., 0.55, 1.]);
    r.joint("lock1_1", 3, [0., 0., 0.]);
    r.bones[31].flex = Some([2., 0.7098794871135004, 1.]);
    r.joint("lock1_2", 3, [0., 0., 0.]);
    r.bones[32].flex = Some([3., 0.7227665110968795, 1.]);
    r.joint("lock1_3", 3, [0., 0., 0.]);
    r.bones[33].flex = Some([1., 0.5768128015313748, 1.]);
    r.joint("lock1_4", 3, [0., 0., 0.]);
    r.bones[34].flex = Some([2., 0.40620752589149367, 1.]);
    r.joint("lock1_5", 3, [0., 0., 0.]);
    r.bones[35].flex = Some([3., 0.3678043878140037, 1.]);
    r.joint("lock1_6", 3, [0., 0., 0.]);
    r.bones[36].flex = Some([1., 0.49691105534220414, 1.]);
    r.joint("lock1_7", 3, [0., 0., 0.]);
    r.bones[37].flex = Some([2., 0.6748274537565699, 1.]);
    r.joint("primaryGrip", 9, [0., 0., 0.]);
    r.joint("supportGrip", 9, [-0.178, 0., 0.]);
    r.joint("ember0", 9, [0.132, 0.030632368053902778, 0.]);
    r.bones[40].ember = 1;
    r.joint("ember1", 9, [0.149, 0.03054003968626796, 0.]);
    r.bones[41].ember = 2;
    r.joint("tongue1", 41, [0.08897, 0.021179768867875256, -0.0017969320212510489]);
    r.bones[42].ember = 11;
    r.joint("ember2", 9, [0.269, 0.031379890718805196, 0.]);
    r.bones[43].ember = 3;
    r.joint("ember3", 9, [0.304, 0.032085552118276336, 0.]);
    r.bones[44].ember = 4;
    r.joint("tongue3", 44, [0.09634999999999999, 0.054512462820377056, -0.004209229253715068]);
    r.bones[45].ember = 13;
    r.joint("ember4", 9, [0.371, 0.03401930274485513, 0.]);
    r.bones[46].ember = 5;
    r.joint("ember5", 9, [0.475, 0.03874251543371462, 0.]);
    r.bones[47].ember = 6;
    r.joint("tongue5", 47, [0.08036, 0.017280216789982844, 0.0053002468977214785]);
    r.bones[48].ember = 15;
    r.joint("ember6", 9, [0.584, 0.04649591950498999, 0.]);
    r.bones[49].ember = 7;
    r.joint("tongue6", 49, [0.09183999999999999, 0.05279303912383983, 0.004717834939121597]);
    r.bones[50].ember = 16;
    r.joint("ember7", 9, [0.708, 0.06075366203016197, 0.]);
    r.bones[51].ember = 8;
    r.joint("ember8", 9, [0.767, 0.07066399654400476, 0.]);
    r.bones[52].ember = 9;
    r.joint("tongue8", 52, [0.07011, 0.02591518044615297, -0.0049362604724312075]);
    r.bones[53].ember = 18;
    r.joint("mantle1", 4, [-0.1386, -0.11, 0.145]);
    r.bones[54].flex = Some([1., 0.41300000000000003, 1.]);
    r.joint("mantle2", 54, [-0.1386, -0.11, 0.037]);
    r.bones[55].flex = Some([2., 0.486, 1.]);
    r.joint("mantle3", 55, [-0.1386, -0.11, 0.037]);
    r.bones[56].flex = Some([3., 0.5589999999999999, 1.]);
    r.joint("farMantle1", 4, [-0.1386, -0.11, -0.145]);
    r.bones[57].flex = Some([1., 0.5429999999999999, -1.]);
    r.joint("farMantle2", 57, [-0.1386, -0.11, -0.037]);
    r.bones[58].flex = Some([2., 0.616, -1.]);
    r.joint("farMantle3", 58, [-0.1386, -0.11, -0.037]);
    r.bones[59].flex = Some([3., 0.689, -1.]);
    body(m, lord_body(), false);
    fist(m, lord_hand(), 8, 0.00082, true);
    fist(m, lord_off_hand(), 13, 0.00082, true);
    let mut mask = lord_mask();
    resize(&mut mask, 0.001);
    place(&mut mask, &m.rig, 2);
    m.append(mask);
    let mut cape = mantle(&m.rig);
    place(&mut cape, &m.rig, 4);
    let mut pins = m.rig.palette.clone();
    pins.extend([4, 54, 55, 56, 57, 58, 59]);
    m.mesh.part(cape, &m.rig, &pins, true, false);

    // hips
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 32, steps: 4, gloss: 0.17, crease: 37., pleats: 9., amplitude: 0.024, ..Profile::new(0, 0xa3132b, CLOTH) },
        &[[0., 10., 0., 90., 67., 0.], [0., 24., 0., 86., 64., 0.], [0., 43., 0., 82., 63., 0.], [0., 57., 0., 76., 59., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 23., 0., 88., 68., 0.], [0., 28., 0., 87., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 41., 0., 84., 68., 0.], [0., 46., 0., 83., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0, 17],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., -16., 14., 6., 0.], [91., -52., -34., 13., 4., 0.], [104., -112., -40., 18., 4., 0.]],
    );
    surface(
        m,
        0,
        &[0, 14],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., 16., 14., 6., 0.], [91., -52., 34., 13., 4., 0.], [104., -112., 40., 18., 4., 0.]],
    );

    // torso
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 248., 0., 44., 44., 0.], [11., 231., 0., 51., 50., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 232., 0., 50., 50., 0.], [11., 215., 0., 57., 56., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0xa66a32, STEEL)
        },
        &[[12., 216., 0., 56., 56., 0.], [11., 199., 0., 63., 62., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x211e34, LACQUER) },
        &[[0., 44., 0., 80., 61., 0.], [2., 18., 0., 84., 65., 0.], [0., -6., 0., 81., 64., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x211e34, LACQUER) },
        &[[0., 74., 0., 89., 67., 0.], [2., 48., 0., 93., 71., 0.], [0., 24., 0., 90., 70., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x211e34, LACQUER) },
        &[[0., 104., 0., 98., 73., 0.], [2., 78., 0., 102., 77., 0.], [0., 54., 0., 99., 76., 0.]],
    );
    rig::begin_mesh();
    profile(
        Loft,
        Profile { sides: 40, gloss: 0.65, axis: [0., 0., -1.], bevel: 0.32, ..Profile::new(0, 0x33354c, LACQUER) },
        &[
            [0., 207., 0., 63., 52., 0.],
            [0., 193., 0., 112., 70., 0.],
            [3., 170., 0., 131., 84., 0.],
            [6., 140., 0., 129., 90., 0.],
            [7., 111., 0., 116., 87., 0.],
            [7., 91., 0., 102., 81., 0.],
            [3., 84., 0., 96., 79., 0.],
        ],
    );
    let mut p = finish();
    breastplate(&mut p);
    attach(m, p, 1, &[1]);

    // head
    surface(
        m,
        2,
        &[2],
        Loft,
        Profile { sides: 32, steps: 4, gloss: 0.68, pleats: 12., amplitude: 0.021, ..Profile::new(0, 0x171526, LACQUER) },
        &[
            [0., 128., 0., 129., 133., 0.],
            [0., 164., 0., 127., 126., 0.],
            [-6., 200., 0., 102., 101., 0.],
            [-8., 229., 0., 66., 68., 0.],
            [-7., 239., 0., 32., 34., 0.],
        ],
    );
    round_sweep(
        m,
        6,
        &[[-0.046, 0.016, -0.061, 0.009], [-0.043, 0.044, -0.031, 0.011], [-0.036, 0.052, 0.006, 0.01], [-0.039, 0.041, 0.043, 0.008]],
        8,
        Paint { material: Some(CLOTH), blend: Some((1, &[1., 0.82, 0.31, 0.])), ..paint(0x802132, 0.24, false) },
    );
    m.orb(6, [-0.039, 0.041, 0.043], [0.009, 0.008, 0.009], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        6,
        &[[0.046, 0.016, -0.061, 0.009], [0.043, 0.044, -0.031, 0.011], [0.036, 0.052, 0.006, 0.01], [0.039, 0.041, 0.043, 0.008]],
        8,
        Paint { material: Some(CLOTH), blend: Some((1, &[1., 0.82, 0.31, 0.])), ..paint(0x802132, 0.24, false) },
    );
    m.orb(6, [0.039, 0.041, 0.043], [0.009, 0.008, 0.009], paint(0xa66a32, 0.73, false));
    let upper = Course {
        angle: 1.43,
        arc: 3.13,
        top: [0.043, 0.058, 0.044, 0.011],
        bottom: [-0.012000000000000004, 0.07400000000000001, 0.063, 0.02],
        point: 0.007,
        thickness: 0.009,
    };
    upper.mount(m, 6, 0x25263c, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: 1.43,
        arc: 3.13,
        top: [-0.0010000000000000009, 0.067, 0.057999999999999996, 0.019999999999999997],
        bottom: [-0.056, 0.083, 0.077, 0.028999999999999998],
        point: 0.007,
        thickness: 0.009,
    };
    lower.mount(m, 6, 0x31374d, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 6, lower);
    let course = Course {
        angle: 1.43,
        arc: 2.85,
        top: [-0.041, 0.061, 0.050019999999999995, 0.011],
        bottom: [-0.08399999999999999, 0.066, 0.057339999999999995, 0.013999999999999999],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 6, 0x29283f, 0x596681, 2, 0xa3132b);
    let course = Course {
        angle: 1.67,
        arc: 2.69,
        top: [-0.076, 0.053, 0.04346, 0.007],
        bottom: [-0.119, 0.057999999999999996, 0.049819999999999996, 0.01],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 6, 0x3c445f, 0x596681, 0, 0xebb24e);
    let course = Course {
        angle: 1.91,
        arc: 2.5300000000000002,
        top: [-0.11, 0.046, 0.03772, 0.003],
        bottom: [-0.153, 0.051, 0.043239999999999994, 0.006],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 6, 0x29283f, 0xa66a32, 0, 0xebb24e);

    // elbow
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.43, bevel: 0.18, ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., -111., 0., 29., 29., 0.], [0., -115., 0., 33., 33., 0.], [0., -142., 0., 29., 29., 0.], [0., -146., 0., 26., 26., 0.]],
    );
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -113., 0., 35., 35., 0.], [0., -119., 0., 35., 35., 0.]],
    );
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -138., 0., 31., 31., 0.], [0., -144., 0., 31., 31., 0.]],
    );
    let course = Course {
        angle: 2.,
        arc: 3.85,
        top: [0.033, 0.04, 0.038, 0.],
        bottom: [-0.026, 0.047, 0.048, 0.],
        point: 0.016,
        thickness: 0.005,
    };
    course.mount(m, 7, 0x38445b, 0xa66a32, 0, 0xebb24e);

    // weapon
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 4, gloss: 0.28, bevel: 0.21, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-245., 0., 0., 14., 14., 0.], [-178., 0., 0., 17., 17., 0.], [86., 0., 0., 17., 17., 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 2, gloss: 0.88, ..Profile::new(0, 0xa66a32, BRASS) },
        &[
            [-247., 0., 0., 18.4, 18.4, 0.],
            [-244., 0., 0., 23., 23., 0.],
            [-232., 0., 0., 23., 23., 0.],
            [-229., 0., 0., 18.4, 18.4, 0.],
        ],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 2, gloss: 0.88, ..Profile::new(0, 0xebb24e, BRASS) },
        &[[69., 0., 0., 27.2, 27.2, 0.], [72., 0., 0., 34., 34., 0.], [84., 0., 0., 34., 34., 0.], [87., 0., 0., 27.2, 27.2, 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 2, gloss: 0.88, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[92., 0., 0., 25.6, 25.6, 0.], [95., 0., 0., 32., 32., 0.], [107., 0., 0., 32., 32., 0.], [110., 0., 0., 25.6, 25.6, 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 1, gloss: 0.91, axis: [0., 1., 0.], bevel: 0.72, ..Profile::new(0, 0x171121, LACQUER) },
        &[[63., 0., 0., 23., 17., 0.], [71., 0., 0., 21.85, 12., 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 1, gloss: 0.91, axis: [0., 1., 0.], bevel: 0.72, ..Profile::new(0, 0x301e23, LACQUER) },
        &[[91., 0., 0., 33., 17., 0.], [99., 0., 0., 31.35, 12., 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 10, steps: 1, gloss: 0.91, axis: [0., 1., 0.], bevel: 0.72, ..Profile::new(0, 0xffcb67, BRASS) },
        &[[94., 0., 0., 34., 17., 0.], [126., 0., 0., 32.3, 12., 0.]],
    );
    rig::begin_mesh();
    profile(
        Blade,
        Profile { sides: 20, steps: 1, gloss: 0.94, crease: 6., axis: [0., 1., 0.], ..Profile::new(0, 0x373649, STEEL) },
        &bevel().map(|[x, y, _, _, w, d]| [x * 1000., y * 1000., 0., w * 1000., d * 1000., 0.]),
    );
    let mut p = finish();
    blade(&mut p);
    attach(m, p, 9, &[9]);
    round_sweep(
        m,
        11,
        &[[-0.046, 0.016, 0.061, 0.009], [-0.043, 0.044, 0.031, 0.011], [-0.036, 0.052, -0.006, 0.01], [-0.039, 0.041, -0.043, 0.008]],
        8,
        Paint { material: Some(CLOTH), blend: Some((1, &[1., 0.82, 0.31, 0.])), ..paint(0x802132, 0.24, false) },
    );
    m.orb(11, [-0.039, 0.041, -0.043], [0.009, 0.008, 0.009], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        11,
        &[[0.046, 0.016, 0.061, 0.009], [0.043, 0.044, 0.031, 0.011], [0.036, 0.052, -0.006, 0.01], [0.039, 0.041, -0.043, 0.008]],
        8,
        Paint { material: Some(CLOTH), blend: Some((1, &[1., 0.82, 0.31, 0.])), ..paint(0x802132, 0.24, false) },
    );
    m.orb(11, [0.039, 0.041, -0.043], [0.009, 0.008, 0.009], paint(0xa66a32, 0.73, false));
    let upper = Course {
        angle: -1.43,
        arc: 3.13,
        top: [0.043, 0.058, 0.044, 0.011],
        bottom: [-0.012000000000000004, 0.07400000000000001, 0.063, 0.02],
        point: 0.007,
        thickness: 0.009,
    };
    upper.mount(m, 11, 0x25263c, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: -1.43,
        arc: 3.13,
        top: [-0.0010000000000000009, 0.067, 0.057999999999999996, 0.019999999999999997],
        bottom: [-0.056, 0.083, 0.077, 0.028999999999999998],
        point: 0.007,
        thickness: 0.009,
    };
    lower.mount(m, 11, 0x31374d, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 11, lower);
    let course = Course {
        angle: -1.43,
        arc: 2.85,
        top: [-0.041, 0.061, 0.050019999999999995, 0.011],
        bottom: [-0.08399999999999999, 0.066, 0.057339999999999995, 0.013999999999999999],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 11, 0x29283f, 0x596681, 2, 0xa3132b);
    let course = Course {
        angle: -1.67,
        arc: 2.69,
        top: [-0.076, 0.053, 0.04346, 0.007],
        bottom: [-0.119, 0.057999999999999996, 0.049819999999999996, 0.01],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 11, 0x3c445f, 0x596681, 0, 0xebb24e);
    let course = Course {
        angle: -1.91,
        arc: 2.5300000000000002,
        top: [-0.11, 0.046, 0.03772, 0.003],
        bottom: [-0.153, 0.051, 0.043239999999999994, 0.006],
        point: 0.012,
        thickness: 0.006,
    };
    course.mount(m, 11, 0x29283f, 0xa66a32, 0, 0xebb24e);

    // offElbow
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.43, bevel: 0.18, ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., -111., 0., 29., 29., 0.], [0., -115., 0., 33., 33., 0.], [0., -142., 0., 29., 29., 0.], [0., -146., 0., 26., 26., 0.]],
    );
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -113., 0., 35., 35., 0.], [0., -119., 0., 35., 35., 0.]],
    );
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 1, gloss: 0.78, bevel: 0.18, ..Profile::new(0, 0xa66a32, BRASS) },
        &[[0., -138., 0., 31., 31., 0.], [0., -144., 0., 31., 31., 0.]],
    );
    let course = Course {
        angle: -2.,
        arc: 3.85,
        top: [0.033, 0.04, 0.038, 0.],
        bottom: [-0.026, 0.047, 0.048, 0.],
        point: 0.016,
        thickness: 0.005,
    };
    course.mount(m, 12, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let course = Course {
        angle: 0.57,
        arc: 2.48,
        top: [-0.108, 0.07, 0.07, 0.],
        bottom: [-0.148, 0.07200000000000001, 0.07100000000000001, 0.005],
        point: 0.008,
        thickness: 0.005,
    };
    course.mount(m, 14, 0x253049, 0x171526, 0, 0xebb24e);
    let course = Course {
        angle: 0.57,
        arc: 2.48,
        top: [-0.147, 0.064, 0.064, 0.],
        bottom: [-0.187, 0.066, 0.065, 0.005],
        point: 0.008,
        thickness: 0.005,
    };
    course.mount(m, 14, 0x302c44, 0xa66a32, 0, 0xebb24e);
    let upper = Course {
        angle: -0.03,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 14, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: -0.03,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 14, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 14, lower);
    let upper = Course {
        angle: 1.53,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 14, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: 1.53,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 14, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 14, lower);
    let upper = Course {
        angle: 3.08,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 14, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: 3.08,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 14, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 14, lower);

    // knee
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x30374e, STEEL)
        },
        &[[0., 44., 0., 38., 32., 0.], [0., 39., 0., 43., 36., 0.], [0., 15., 0., 42., 34., 0.]],
    );
    let mut p = finish();
    poleyn(&mut p, 0.68, &[[0.044, 0.038, 0.032, 0.009], [0.039, 0.043, 0.036, 0.009], [0.015, 0.042, 0.034, 0.008]]);
    attach(m, p, 15, &[15, 14]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x333d54, STEEL)
        },
        &[[0., -16., 0., 45., 40., 0.], [0., -22., 0., 46., 42., 0.], [0., -43., 0., 41., 38., 0.]],
    );
    let mut p = finish();
    poleyn(&mut p, 0.22, &[[-0.016, 0.045, 0.04, 0.008], [-0.022, 0.046, 0.042, 0.008], [-0.043, 0.041, 0.038, 0.008]]);
    attach(m, p, 15, &[15, 14]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x56617b, STEEL)
        },
        &[
            [0., 35., 0., 40., 45., 0.],
            [0., 28., 0., 46., 48., 0.],
            [0., 9., 0., 50., 49., 0.],
            [0., -9., 0., 48., 47., 0.],
            [0., -28., 0., 32., 38., 0.],
            [0., -33., 0., 22., 33., 0.],
        ],
    );
    let mut p = finish();
    poleyn(
        &mut p,
        0.44,
        &[
            [0.035, 0.04, 0.045, 0.018],
            [0.028, 0.046, 0.048, 0.017],
            [0.009, 0.05, 0.049, 0.014],
            [-0.009, 0.048, 0.047, 0.014],
            [-0.028, 0.032, 0.038, 0.021],
            [-0.033, 0.022, 0.033, 0.025],
        ],
    );
    attach(m, p, 15, &[15, 14]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            sides: 16,
            gloss: 0.69,
            crease: 24.,
            axis: [0., 0., -1.],
            thickness: 0.006,
            arc: 3.58,
            ..Profile::new(0, 0x424d68, STEEL)
        },
        &[
            [0., -39., 0., 43., 41., 0.],
            [0., -47., 0., 48., 46., 0.],
            [-9., -78., 0., 54., 54., 0.],
            [-9., -108., 0., 51., 52., 0.],
            [-6., -144., 0., 40., 44., 0.],
            [-1., -185., 0., 32., 36., 0.],
            [0., -205.9999946356, 0., 32., 33., 0.],
            [0., -224.9999946356, 0., 33., 34., 0.],
            [0., -230.9999946356, 0., 30., 31., 0.],
        ],
    );
    let mut p = finish();
    greave(&mut p, -0.271999994635582);
    attach(m, p, 15, &[15]);

    // foot
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 10, steps: 4, gloss: 0.1, bevel: 0.63, ..Profile::new(0, 0x39344d, CLOTH) },
        &[[0., 40., 0., 26., 28., 0.], [-5., 27., 0., 35., 36., 0.], [-8., 1., 0., 39., 40., 0.], [-8., -19., 0., 37., 39., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { gloss: 0., ..Profile::new(0, 0x393449, CLOTH) },
        &[
            [-26., 9., 0., 29., 28., 0.],
            [1., 13., 0., 36., 33., 0.],
            [25., 9., 0., 35., 28., 0.],
            [57., 2., 0., 36., 22., 0.],
            [89., -3., 0., 42., 18., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0x180f21, CLOTH) },
        &[
            [-49., -32., 0., 22., 8., 0.],
            [-36., -32., 0., 38., 8., 0.],
            [2., -32., 0., 40., 8., 0.],
            [40., -32., 0., 34., 8., 0.],
            [83., -32., 0., 48., 8., 0.],
            [112., -32., 0., 48., 8., 0.],
            [132., -32., 0., 33., 8., 0.],
            [138., -32., 0., 12., 8., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0xa66a32, CLOTH) },
        &[
            [-49., -22., 0., 22., 4., 0.],
            [-36., -22., 0., 38., 4., 0.],
            [2., -22., 0., 40., 4., 0.],
            [40., -22., 0., 34., 4., 0.],
            [83., -22., 0., 48., 4., 0.],
            [112., -22., 0., 48., 4., 0.],
            [132., -22., 0., 33., 4., 0.],
            [138., -22., 0., 12., 4., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.71, bevel: 0.36, ..Profile::new(0, 0x38445b, STEEL) },
        &[
            [71., -5., -30., 16., 12., 0.],
            [106., -1., -30., 16., 15., 0.],
            [121., -6., -30., 16., 11., 0.],
            [128., -9., -30., 10.4, 6., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.71, bevel: 0.36, ..Profile::new(0, 0x38445b, STEEL) },
        &[
            [71., -5., 14., 28., 12., 0.],
            [103., -2., 14., 28., 14., 0.],
            [118., -6., 14., 28., 11., 0.],
            [125., -9., 14., 18.2, 6., 0.],
        ],
    );
    let course = Course {
        angle: -0.57,
        arc: 2.48,
        top: [-0.108, 0.07, 0.07, 0.],
        bottom: [-0.148, 0.07200000000000001, 0.07100000000000001, 0.005],
        point: 0.008,
        thickness: 0.005,
    };
    course.mount(m, 17, 0x253049, 0x171526, 0, 0xebb24e);
    let course = Course {
        angle: -0.57,
        arc: 2.48,
        top: [-0.147, 0.064, 0.064, 0.],
        bottom: [-0.187, 0.066, 0.065, 0.005],
        point: 0.008,
        thickness: 0.005,
    };
    course.mount(m, 17, 0x302c44, 0xa66a32, 0, 0xebb24e);
    let upper = Course {
        angle: 0.03,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 17, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: 0.03,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 17, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 17, lower);
    let upper = Course {
        angle: -1.53,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 17, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: -1.53,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 17, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 17, lower);
    let upper = Course {
        angle: -3.08,
        arc: 1.44,
        top: [0.017, 0.073, 0.073, 0.002],
        bottom: [-0.047, 0.086, 0.086, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    upper.mount(m, 17, 0x38445b, 0xa66a32, 0, 0xebb24e);
    let lower = Course {
        angle: -3.08,
        arc: 1.44,
        top: [-0.037, 0.079, 0.079, 0.002],
        bottom: [-0.101, 0.092, 0.092, 0.009],
        point: 0.006,
        thickness: 0.008,
    };
    lower.mount(m, 17, 0x282339, 0xebb24e, 0, 0xebb24e);
    upper.lace(m, 17, lower);

    // offKnee
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x30374e, STEEL)
        },
        &[[0., 44., 0., 38., 32., 0.], [0., 39., 0., 43., 36., 0.], [0., 15., 0., 42., 34., 0.]],
    );
    let mut p = finish();
    poleyn(&mut p, 0.68, &[[0.044, 0.038, 0.032, 0.009], [0.039, 0.043, 0.036, 0.009], [0.015, 0.042, 0.034, 0.008]]);
    attach(m, p, 18, &[18, 17]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x333d54, STEEL)
        },
        &[[0., -16., 0., 45., 40., 0.], [0., -22., 0., 46., 42., 0.], [0., -43., 0., 41., 38., 0.]],
    );
    let mut p = finish();
    poleyn(&mut p, 0.22, &[[-0.016, 0.045, 0.04, 0.008], [-0.022, 0.046, 0.042, 0.008], [-0.043, 0.041, 0.038, 0.008]]);
    attach(m, p, 18, &[18, 17]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            steps: 1,
            gloss: 0.76,
            crease: 22.,
            axis: [0., 0., -1.],
            thickness: 0.005,
            arc: 2.96,
            ..Profile::new(0, 0x56617b, STEEL)
        },
        &[
            [0., 35., 0., 40., 45., 0.],
            [0., 28., 0., 46., 48., 0.],
            [0., 9., 0., 50., 49., 0.],
            [0., -9., 0., 48., 47., 0.],
            [0., -28., 0., 32., 38., 0.],
            [0., -33., 0., 22., 33., 0.],
        ],
    );
    let mut p = finish();
    poleyn(
        &mut p,
        0.44,
        &[
            [0.035, 0.04, 0.045, 0.018],
            [0.028, 0.046, 0.048, 0.017],
            [0.009, 0.05, 0.049, 0.014],
            [-0.009, 0.048, 0.047, 0.014],
            [-0.028, 0.032, 0.038, 0.021],
            [-0.033, 0.022, 0.033, 0.025],
        ],
    );
    attach(m, p, 18, &[18, 17]);
    rig::begin_mesh();
    profile(
        Shell,
        Profile {
            sides: 16,
            gloss: 0.69,
            crease: 24.,
            axis: [0., 0., -1.],
            thickness: 0.006,
            arc: 3.58,
            ..Profile::new(0, 0x424d68, STEEL)
        },
        &[
            [0., -39., 0., 43., 41., 0.],
            [0., -47., 0., 48., 46., 0.],
            [-9., -78., 0., 54., 54., 0.],
            [-9., -108., 0., 51., 52., 0.],
            [-6., -144., 0., 40., 44., 0.],
            [-1., -185., 0., 32., 36., 0.],
            [0., -205.9999946356, 0., 32., 33., 0.],
            [0., -224.9999946356, 0., 33., 34., 0.],
            [0., -230.9999946356, 0., 30., 31., 0.],
        ],
    );
    let mut p = finish();
    greave(&mut p, -0.271999994635582);
    attach(m, p, 18, &[18]);

    // offFoot
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 10, steps: 4, gloss: 0.1, bevel: 0.63, ..Profile::new(0, 0x39344d, CLOTH) },
        &[[0., 40., 0., 26., 28., 0.], [-5., 27., 0., 35., 36., 0.], [-8., 1., 0., 39., 40., 0.], [-8., -19., 0., 37., 39., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { gloss: 0., ..Profile::new(0, 0x393449, CLOTH) },
        &[
            [-26., 9., 0., 29., 28., 0.],
            [1., 13., 0., 36., 33., 0.],
            [25., 9., 0., 35., 28., 0.],
            [57., 2., 0., 36., 22., 0.],
            [89., -3., 0., 42., 18., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0x180f21, CLOTH) },
        &[
            [-49., -32., 0., 22., 8., 0.],
            [-36., -32., 0., 38., 8., 0.],
            [2., -32., 0., 40., 8., 0.],
            [40., -32., 0., 34., 8., 0.],
            [83., -32., 0., 48., 8., 0.],
            [112., -32., 0., 48., 8., 0.],
            [132., -32., 0., 33., 8., 0.],
            [138., -32., 0., 12., 8., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { steps: 2, gloss: 0.24, bevel: 0.85, ..Profile::new(0, 0xa66a32, CLOTH) },
        &[
            [-49., -22., 0., 22., 4., 0.],
            [-36., -22., 0., 38., 4., 0.],
            [2., -22., 0., 40., 4., 0.],
            [40., -22., 0., 34., 4., 0.],
            [83., -22., 0., 48., 4., 0.],
            [112., -22., 0., 48., 4., 0.],
            [132., -22., 0., 33., 4., 0.],
            [138., -22., 0., 12., 4., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.71, bevel: 0.36, ..Profile::new(0, 0x38445b, STEEL) },
        &[
            [71., -5., 30., 16., 12., 0.],
            [106., -1., 30., 16., 15., 0.],
            [121., -6., 30., 16., 11., 0.],
            [128., -9., 30., 10.4, 6., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.71, bevel: 0.36, ..Profile::new(0, 0x38445b, STEEL) },
        &[
            [71., -5., -14., 28., 12., 0.],
            [103., -2., -14., 28., 14., 0.],
            [118., -6., -14., 28., 11., 0.],
            [125., -9., -14., 18.2, 6., 0.],
        ],
    );
    lord_fittings(m);
}

#[rustfmt::skip]
fn lord_fittings(m: &mut Model) {
    // Lord Leg
    m.sweep(
        15,
        &[
            [-0.047, -0.058, -0.017, 0.008, 0.004],
            [-0.024, -0.058, -0.047, 0.009, 0.004],
            [-0.004, -0.03712, -0.051, 0.008, 0.004],
            [0.014, 0., -0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((14, &[0., 0., 0.12, 0.44])), ..paint(0xa3132b, 0.17, false) },
    );
    m.sweep(
        15,
        &[
            [-0.047, 0.059, -0.017, 0.008, 0.004],
            [-0.024, 0.059, -0.047, 0.009, 0.004],
            [-0.004, 0.03776, -0.051, 0.008, 0.004],
            [0.014, 0., -0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((14, &[1., 1., 0.86, 0.44])), ..paint(0xd11d32, 0.17, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., -0.04, 0.019], [0.014, 0., -0.045, 0.01672]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0x171526, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., -0.051, 0.016], [0.014, 0., -0.055999999999999994, 0.01408]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0xebb24e, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., -0.057, 0.01], [0.014, 0., -0.062, 0.0088]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0x38445b, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., -0.061, 0.004], [0.014, 0., -0.066, 0.00352]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0xfff2d2, 0.72, false) },
    );
    m.sweep(
        15,
        &[
            [-0.047, -0.058, 0.017, 0.008, 0.004],
            [-0.024, -0.058, 0.047, 0.009, 0.004],
            [-0.004, -0.03712, 0.051, 0.008, 0.004],
            [0.014, 0., 0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((14, &[0., 0., 0.12, 0.44])), ..paint(0xa3132b, 0.17, false) },
    );
    m.sweep(
        15,
        &[
            [-0.047, 0.059, 0.017, 0.008, 0.004],
            [-0.024, 0.059, 0.047, 0.009, 0.004],
            [-0.004, 0.03776, 0.051, 0.008, 0.004],
            [0.014, 0., 0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((14, &[1., 1., 0.86, 0.44])), ..paint(0xd11d32, 0.17, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., 0.04, 0.019], [0.014, 0., 0.045, 0.01672]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0x171526, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., 0.051, 0.016], [0.014, 0., 0.055999999999999994, 0.01408]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0xebb24e, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., 0.057, 0.01], [0.014, 0., 0.062, 0.0088]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0x38445b, 0.72, false) },
    );
    round_sweep(
        m,
        15,
        &[[0.014, 0., 0.061, 0.004], [0.014, 0., 0.066, 0.00352]],
        8,
        Paint { material: Some(STEEL), blend: Some((14, &[0.44, 0.44])), ..paint(0xfff2d2, 0.72, false) },
    );
    line(
        m,
        15,
        0x788299,
        0.0025,
        &[[0.024, -0.05, -0.04], [0.021, -0.083, -0.044], [0.019, -0.12, -0.04], [0.017, -0.222999994635582, -0.028]],
        0.84,
        6,
    );
    line(
        m,
        15,
        0x788299,
        0.0025,
        &[[0.024, -0.05, 0.04], [0.021, -0.083, 0.044], [0.019, -0.12, 0.04], [0.017, -0.222999994635582, 0.028]],
        0.84,
        6,
    );
    line(
        m,
        15,
        0x66182a,
        0.006,
        &[
            [0.054, -0.073, 0.],
            [0.048544859231986454, -0.07039638968603175, 0.01668691769624716],
            [0.037776626823248984, -0.06716665618332722, 0.03174040362379355],
            [0.02492617824642064, -0.06362694831000763, 0.04368691769624716],
            [0.009304956234245126, -0.060123757335308455, 0.05135705187993829],
            [-0.007999999999999997, -0.057, 0.054],
            [-0.02530495168499705, -0.054561451436559404, 0.0513570518799383],
            [-0.04091597412837849, -0.053046813768743116, 0.04368691769624716],
            [-0.053304951684997055, -0.05260435028457817, 0.03174040362379355],
            [-0.0612591649125286, -0.053277372392718986, 0.016686917696247167],
            [-0.064, -0.055, 6.613092715395707e-18],
            [-0.06125916491252861, -0.05760361031396825, -0.016686917696247132],
            [-0.053304951684997055, -0.060833343816672776, -0.031740403623793545],
            [-0.0409159741283785, -0.06437305168999237, -0.043686917696247156],
            [-0.025304951684997065, -0.06787624266469154, -0.05135705187993829],
            [-0.00800000000000001, -0.07100000000000001, -0.054],
            [0.009304956234245113, -0.07343854856344059, -0.0513570518799383],
            [0.024926178246420627, -0.0749531862312569, -0.04368691769624717],
            [0.037776626823248984, -0.07539564971542184, -0.03174040362379356],
            [0.048544859231986454, -0.07472262760728102, -0.01668691769624717],
            [0.054, -0.073, -1.3226185430791415e-17],
        ],
        0.2,
        6,
    );
    line(
        m,
        15,
        0xe12e30,
        0.003,
        &[
            [0.054, -0.06899999999999999, 0.],
            [0.048544859231986454, -0.06639638968603175, 0.01668691769624716],
            [0.037776626823248984, -0.06316665618332722, 0.03174040362379355],
            [0.02492617824642064, -0.05962694831000763, 0.04368691769624716],
            [0.009304956234245126, -0.05612375733530846, 0.05135705187993829],
            [-0.007999999999999997, -0.053000000000000005, 0.054],
            [-0.02530495168499705, -0.05056145143655941, 0.0513570518799383],
            [-0.04091597412837849, -0.04904681376874312, 0.04368691769624716],
            [-0.053304951684997055, -0.04860435028457817, 0.03174040362379355],
            [-0.0612591649125286, -0.04927737239271898, 0.016686917696247167],
            [-0.064, -0.051000000000000004, 6.613092715395707e-18],
            [-0.06125916491252861, -0.05360361031396825, -0.016686917696247132],
            [-0.053304951684997055, -0.05683334381667278, -0.031740403623793545],
            [-0.0409159741283785, -0.060373051689992366, -0.043686917696247156],
            [-0.025304951684997065, -0.06387624266469154, -0.05135705187993829],
            [-0.00800000000000001, -0.067, -0.054],
            [0.009304956234245113, -0.06943854856344059, -0.0513570518799383],
            [0.024926178246420627, -0.07095318623125689, -0.04368691769624717],
            [0.037776626823248984, -0.07139564971542184, -0.03174040362379356],
            [0.048544859231986454, -0.07072262760728101, -0.01668691769624717],
            [0.054, -0.06899999999999999, -1.3226185430791415e-17],
        ],
        0.26,
        6,
    );
    m.orb(15, [-0.008, -0.057, 0.054], [0.009, 0.008, 0.005], paint(0xebb24e, 0.81, false));
    line(
        m,
        15,
        0x66182a,
        0.006,
        &[
            [0.041, -0.189, 0.],
            [0.036376898454968845, -0.18639638968603175, 0.010506577808748212],
            [0.02802333791887488, -0.18316665618332723, 0.019984698577944087],
            [0.018933828957448596, -0.1796269483100076, 0.027506577808748215],
            [0.00805166732987102, -0.17612375733530844, 0.032335921554035224],
            [-0.0039999999999999975, -0.173, 0.034],
            [-0.016051662780622946, -0.17056145143655937, 0.032335921554035224],
            [-0.026923624839406447, -0.16904681376874311, 0.027506577808748215],
            [-0.03555166278062295, -0.16860435028457815, 0.01998469857794409],
            [-0.041091204135510984, -0.16927737239271898, 0.010506577808748216],
            [-0.043, -0.17099999999999999, 4.163799117101001e-18],
            [-0.041091204135511, -0.17360361031396823, -0.010506577808748195],
            [-0.03555166278062295, -0.17683334381667276, -0.019984698577944084],
            [-0.026923624839406458, -0.18037305168999238, -0.02750657780874821],
            [-0.016051662780622956, -0.18387624266469155, -0.032335921554035224],
            [-0.004000000000000007, -0.187, -0.034],
            [0.008051667329871011, -0.1894385485634406, -0.032335921554035224],
            [0.01893382895744859, -0.19095318623125687, -0.02750657780874822],
            [0.02802333791887488, -0.19139564971542183, -0.019984698577944094],
            [0.036376898454968845, -0.190722627607281, -0.010506577808748219],
            [0.041, -0.189, -8.327598234202002e-18],
        ],
        0.2,
        6,
    );
    line(
        m,
        15,
        0xe12e30,
        0.003,
        &[
            [0.041, -0.185, 0.],
            [0.036376898454968845, -0.18239638968603175, 0.010506577808748212],
            [0.02802333791887488, -0.17916665618332722, 0.019984698577944087],
            [0.018933828957448596, -0.1756269483100076, 0.027506577808748215],
            [0.00805166732987102, -0.17212375733530844, 0.032335921554035224],
            [-0.0039999999999999975, -0.16899999999999998, 0.034],
            [-0.016051662780622946, -0.16656145143655937, 0.032335921554035224],
            [-0.026923624839406447, -0.1650468137687431, 0.027506577808748215],
            [-0.03555166278062295, -0.16460435028457815, 0.01998469857794409],
            [-0.041091204135510984, -0.16527737239271897, 0.010506577808748216],
            [-0.043, -0.16699999999999998, 4.163799117101001e-18],
            [-0.041091204135511, -0.16960361031396823, -0.010506577808748195],
            [-0.03555166278062295, -0.17283334381667276, -0.019984698577944084],
            [-0.026923624839406458, -0.17637305168999237, -0.02750657780874821],
            [-0.016051662780622956, -0.17987624266469154, -0.032335921554035224],
            [-0.004000000000000007, -0.183, -0.034],
            [0.008051667329871011, -0.1854385485634406, -0.032335921554035224],
            [0.01893382895744859, -0.18695318623125687, -0.02750657780874822],
            [0.02802333791887488, -0.18739564971542183, -0.019984698577944094],
            [0.036376898454968845, -0.186722627607281, -0.010506577808748219],
            [0.041, -0.185, -8.327598234202002e-18],
        ],
        0.26,
        6,
    );
    m.orb(15, [-0.004, -0.173, 0.034], [0.009, 0.008, 0.005], paint(0xebb24e, 0.81, false));

    // War Foot
    round_sweep(
        m,
        16,
        &[
            [-0.019, 0.023, -0.034, 0.009],
            [0.024, 0.036, -0.022, 0.009],
            [0.052, 0.029, 0., 0.01],
            [0.071, 0.017, 0.032, 0.009],
            [0.081, -0.021, 0.044, 0.01],
        ],
        7,
        paint(0x171526, 0.24, false),
    );
    line(
        m,
        16,
        0xa66a32,
        0.0027,
        &[
            [-0.013, 0.028, -0.034],
            [0.03, 0.040999999999999995, -0.022],
            [0.057999999999999996, 0.034, 0.],
            [0.077, 0.022000000000000002, 0.032],
            [0.08700000000000001, -0.016, 0.044],
        ],
        0.48,
        6,
    );
    round_sweep(
        m,
        16,
        &[
            [-0.019, 0.023, 0.034, 0.009],
            [0.024, 0.036, 0.022, 0.009],
            [0.052, 0.029, 0., 0.01],
            [0.071, 0.017, -0.032, 0.009],
            [0.081, -0.021, -0.044, 0.01],
        ],
        7,
        paint(0x171526, 0.24, false),
    );
    line(
        m,
        16,
        0xa66a32,
        0.0027,
        &[
            [-0.013, 0.028, 0.034],
            [0.03, 0.040999999999999995, 0.022],
            [0.057999999999999996, 0.034, 0.],
            [0.077, 0.022000000000000002, -0.032],
            [0.08700000000000001, -0.016, -0.044],
        ],
        0.48,
        6,
    );
    line(
        m,
        16,
        0x171526,
        0.007,
        &[[-0.044, 0.004, -0.023], [-0.028, 0.016, -0.035], [-0.019, 0.022, -0.035], [0.003, 0.017, -0.034]],
        0.,
        6,
    );
    m.orb(16, [-0.019, 0.019, -0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));
    line(
        m,
        16,
        0x171526,
        0.007,
        &[[-0.044, 0.004, 0.023], [-0.028, 0.016, 0.035], [-0.019, 0.022, 0.035], [0.003, 0.017, 0.034]],
        0.,
        6,
    );
    m.orb(16, [-0.019, 0.019, 0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));

    // Lord Leg
    line(
        m,
        16,
        0xc5302b,
        0.0046,
        &[[-0.031, 0.026, -0.021], [-0.008, 0.036, -0.033], [0.015, 0.022, -0.035], [0.032, 0.007, -0.034], [0.053, -0.013, -0.036]],
        0.2,
        6,
    );
    line(
        m,
        16,
        0xf6bd6b,
        0.0032,
        &[[-0.032, 0.004, -0.035], [-0.01, 0.011, -0.04], [0.012, 0.025, -0.036], [0.026, 0.033, -0.024], [0.036, 0.035, 0.]],
        0.17,
        6,
    );
    line(
        m,
        16,
        0xc5302b,
        0.0046,
        &[[-0.031, 0.026, 0.021], [-0.008, 0.036, 0.033], [0.015, 0.022, 0.035], [0.032, 0.007, 0.034], [0.053, -0.013, 0.036]],
        0.2,
        6,
    );
    line(
        m,
        16,
        0xf6bd6b,
        0.0032,
        &[[-0.032, 0.004, 0.035], [-0.01, 0.011, 0.04], [0.012, 0.025, 0.036], [0.026, 0.033, 0.024], [0.036, 0.035, 0.]],
        0.17,
        6,
    );
    line(
        m,
        16,
        0xf3b86b,
        0.0036,
        &[
            [-0.025, 0.038, -0.024],
            [0.001, 0.026, -0.037],
            [0.028, 0.039, 0.],
            [0.042, 0.024, 0.032],
            [0.067, 0.03, 0.],
            [0.084, 0.01, -0.036],
        ],
        0.25,
        6,
    );
    line(
        m,
        16,
        0xf3b86b,
        0.0036,
        &[
            [-0.025, 0.038, 0.024],
            [0.001, 0.026, 0.037],
            [0.028, 0.039, 0.],
            [0.042, 0.024, -0.032],
            [0.067, 0.03, 0.],
            [0.084, 0.01, 0.036],
        ],
        0.25,
        6,
    );

    // Kote
    round_sweep(
        m,
        7,
        &[
            [0.03007859458488716, -0.018, 0.024824950106656748, 0.002],
            [0.040104792779849546, -0.044, 0.033099933475542326, 0.004],
            [0.0347060706748698, -0.094, 0.028644173199988552, 0.004],
            [0.023908626464910307, -0.125, 0.019732652648881004, 0.002],
        ],
        5,
        paint(0x596277, 0.86, false),
    );
    round_sweep(
        m,
        7,
        &[
            [-0.0023075946548517775, -0.018, 0.03893167100072767, 0.002],
            [-0.003076792873135703, -0.044, 0.05190889466763689, 0.004],
            [-0.002662609217136666, -0.094, 0.04492115884699346, 0.004],
            [-0.0018342419051385925, -0.125, 0.030945687205706607, 0.002],
        ],
        5,
        paint(0x596277, 0.86, false),
    );

    // Lord Leg
    m.sweep(
        18,
        &[
            [-0.047, -0.058, -0.017, 0.008, 0.004],
            [-0.024, -0.058, -0.047, 0.009, 0.004],
            [-0.004, -0.03712, -0.051, 0.008, 0.004],
            [0.014, 0., -0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((17, &[0., 0., 0.12, 0.44])), ..paint(0xa3132b, 0.17, false) },
    );
    m.sweep(
        18,
        &[
            [-0.047, 0.059, -0.017, 0.008, 0.004],
            [-0.024, 0.059, -0.047, 0.009, 0.004],
            [-0.004, 0.03776, -0.051, 0.008, 0.004],
            [0.014, 0., -0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((17, &[1., 1., 0.86, 0.44])), ..paint(0xd11d32, 0.17, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., -0.04, 0.019], [0.014, 0., -0.045, 0.01672]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0x171526, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., -0.051, 0.016], [0.014, 0., -0.055999999999999994, 0.01408]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0xebb24e, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., -0.057, 0.01], [0.014, 0., -0.062, 0.0088]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0x38445b, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., -0.061, 0.004], [0.014, 0., -0.066, 0.00352]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0xfff2d2, 0.72, false) },
    );
    m.sweep(
        18,
        &[
            [-0.047, -0.058, 0.017, 0.008, 0.004],
            [-0.024, -0.058, 0.047, 0.009, 0.004],
            [-0.004, -0.03712, 0.051, 0.008, 0.004],
            [0.014, 0., 0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((17, &[0., 0., 0.12, 0.44])), ..paint(0xa3132b, 0.17, false) },
    );
    m.sweep(
        18,
        &[
            [-0.047, 0.059, 0.017, 0.008, 0.004],
            [-0.024, 0.059, 0.047, 0.009, 0.004],
            [-0.004, 0.03776, 0.051, 0.008, 0.004],
            [0.014, 0., 0.051, 0.007, 0.004],
        ],
        8,
        Paint { material: Some(CLOTH), blend: Some((17, &[1., 1., 0.86, 0.44])), ..paint(0xd11d32, 0.17, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., 0.04, 0.019], [0.014, 0., 0.045, 0.01672]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0x171526, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., 0.051, 0.016], [0.014, 0., 0.055999999999999994, 0.01408]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0xebb24e, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., 0.057, 0.01], [0.014, 0., 0.062, 0.0088]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0x38445b, 0.72, false) },
    );
    round_sweep(
        m,
        18,
        &[[0.014, 0., 0.061, 0.004], [0.014, 0., 0.066, 0.00352]],
        8,
        Paint { material: Some(STEEL), blend: Some((17, &[0.44, 0.44])), ..paint(0xfff2d2, 0.72, false) },
    );
    line(
        m,
        18,
        0x788299,
        0.0025,
        &[[0.024, -0.05, -0.04], [0.021, -0.083, -0.044], [0.019, -0.12, -0.04], [0.017, -0.222999994635582, -0.028]],
        0.84,
        6,
    );
    line(
        m,
        18,
        0x788299,
        0.0025,
        &[[0.024, -0.05, 0.04], [0.021, -0.083, 0.044], [0.019, -0.12, 0.04], [0.017, -0.222999994635582, 0.028]],
        0.84,
        6,
    );
    line(
        m,
        18,
        0x66182a,
        0.006,
        &[
            [0.054, -0.073, 0.],
            [0.048544859231986454, -0.07039638968603175, 0.01668691769624716],
            [0.037776626823248984, -0.06716665618332722, 0.03174040362379355],
            [0.02492617824642064, -0.06362694831000763, 0.04368691769624716],
            [0.009304956234245126, -0.060123757335308455, 0.05135705187993829],
            [-0.007999999999999997, -0.057, 0.054],
            [-0.02530495168499705, -0.054561451436559404, 0.0513570518799383],
            [-0.04091597412837849, -0.053046813768743116, 0.04368691769624716],
            [-0.053304951684997055, -0.05260435028457817, 0.03174040362379355],
            [-0.0612591649125286, -0.053277372392718986, 0.016686917696247167],
            [-0.064, -0.055, 6.613092715395707e-18],
            [-0.06125916491252861, -0.05760361031396825, -0.016686917696247132],
            [-0.053304951684997055, -0.060833343816672776, -0.031740403623793545],
            [-0.0409159741283785, -0.06437305168999237, -0.043686917696247156],
            [-0.025304951684997065, -0.06787624266469154, -0.05135705187993829],
            [-0.00800000000000001, -0.07100000000000001, -0.054],
            [0.009304956234245113, -0.07343854856344059, -0.0513570518799383],
            [0.024926178246420627, -0.0749531862312569, -0.04368691769624717],
            [0.037776626823248984, -0.07539564971542184, -0.03174040362379356],
            [0.048544859231986454, -0.07472262760728102, -0.01668691769624717],
            [0.054, -0.073, -1.3226185430791415e-17],
        ],
        0.2,
        6,
    );
    line(
        m,
        18,
        0xe12e30,
        0.003,
        &[
            [0.054, -0.06899999999999999, 0.],
            [0.048544859231986454, -0.06639638968603175, 0.01668691769624716],
            [0.037776626823248984, -0.06316665618332722, 0.03174040362379355],
            [0.02492617824642064, -0.05962694831000763, 0.04368691769624716],
            [0.009304956234245126, -0.05612375733530846, 0.05135705187993829],
            [-0.007999999999999997, -0.053000000000000005, 0.054],
            [-0.02530495168499705, -0.05056145143655941, 0.0513570518799383],
            [-0.04091597412837849, -0.04904681376874312, 0.04368691769624716],
            [-0.053304951684997055, -0.04860435028457817, 0.03174040362379355],
            [-0.0612591649125286, -0.04927737239271898, 0.016686917696247167],
            [-0.064, -0.051000000000000004, 6.613092715395707e-18],
            [-0.06125916491252861, -0.05360361031396825, -0.016686917696247132],
            [-0.053304951684997055, -0.05683334381667278, -0.031740403623793545],
            [-0.0409159741283785, -0.060373051689992366, -0.043686917696247156],
            [-0.025304951684997065, -0.06387624266469154, -0.05135705187993829],
            [-0.00800000000000001, -0.067, -0.054],
            [0.009304956234245113, -0.06943854856344059, -0.0513570518799383],
            [0.024926178246420627, -0.07095318623125689, -0.04368691769624717],
            [0.037776626823248984, -0.07139564971542184, -0.03174040362379356],
            [0.048544859231986454, -0.07072262760728101, -0.01668691769624717],
            [0.054, -0.06899999999999999, -1.3226185430791415e-17],
        ],
        0.26,
        6,
    );
    m.orb(18, [-0.008, -0.07100000000000001, -0.054], [0.009, 0.008, 0.005], paint(0xebb24e, 0.81, false));
    line(
        m,
        18,
        0x66182a,
        0.006,
        &[
            [0.041, -0.189, 0.],
            [0.036376898454968845, -0.18639638968603175, 0.010506577808748212],
            [0.02802333791887488, -0.18316665618332723, 0.019984698577944087],
            [0.018933828957448596, -0.1796269483100076, 0.027506577808748215],
            [0.00805166732987102, -0.17612375733530844, 0.032335921554035224],
            [-0.0039999999999999975, -0.173, 0.034],
            [-0.016051662780622946, -0.17056145143655937, 0.032335921554035224],
            [-0.026923624839406447, -0.16904681376874311, 0.027506577808748215],
            [-0.03555166278062295, -0.16860435028457815, 0.01998469857794409],
            [-0.041091204135510984, -0.16927737239271898, 0.010506577808748216],
            [-0.043, -0.17099999999999999, 4.163799117101001e-18],
            [-0.041091204135511, -0.17360361031396823, -0.010506577808748195],
            [-0.03555166278062295, -0.17683334381667276, -0.019984698577944084],
            [-0.026923624839406458, -0.18037305168999238, -0.02750657780874821],
            [-0.016051662780622956, -0.18387624266469155, -0.032335921554035224],
            [-0.004000000000000007, -0.187, -0.034],
            [0.008051667329871011, -0.1894385485634406, -0.032335921554035224],
            [0.01893382895744859, -0.19095318623125687, -0.02750657780874822],
            [0.02802333791887488, -0.19139564971542183, -0.019984698577944094],
            [0.036376898454968845, -0.190722627607281, -0.010506577808748219],
            [0.041, -0.189, -8.327598234202002e-18],
        ],
        0.2,
        6,
    );
    line(
        m,
        18,
        0xe12e30,
        0.003,
        &[
            [0.041, -0.185, 0.],
            [0.036376898454968845, -0.18239638968603175, 0.010506577808748212],
            [0.02802333791887488, -0.17916665618332722, 0.019984698577944087],
            [0.018933828957448596, -0.1756269483100076, 0.027506577808748215],
            [0.00805166732987102, -0.17212375733530844, 0.032335921554035224],
            [-0.0039999999999999975, -0.16899999999999998, 0.034],
            [-0.016051662780622946, -0.16656145143655937, 0.032335921554035224],
            [-0.026923624839406447, -0.1650468137687431, 0.027506577808748215],
            [-0.03555166278062295, -0.16460435028457815, 0.01998469857794409],
            [-0.041091204135510984, -0.16527737239271897, 0.010506577808748216],
            [-0.043, -0.16699999999999998, 4.163799117101001e-18],
            [-0.041091204135511, -0.16960361031396823, -0.010506577808748195],
            [-0.03555166278062295, -0.17283334381667276, -0.019984698577944084],
            [-0.026923624839406458, -0.17637305168999237, -0.02750657780874821],
            [-0.016051662780622956, -0.17987624266469154, -0.032335921554035224],
            [-0.004000000000000007, -0.183, -0.034],
            [0.008051667329871011, -0.1854385485634406, -0.032335921554035224],
            [0.01893382895744859, -0.18695318623125687, -0.02750657780874822],
            [0.02802333791887488, -0.18739564971542183, -0.019984698577944094],
            [0.036376898454968845, -0.186722627607281, -0.010506577808748219],
            [0.041, -0.185, -8.327598234202002e-18],
        ],
        0.26,
        6,
    );
    m.orb(18, [-0.004, -0.187, -0.034], [0.009, 0.008, 0.005], paint(0xebb24e, 0.81, false));

    // War Foot
    round_sweep(
        m,
        19,
        &[
            [-0.019, 0.023, -0.034, 0.009],
            [0.024, 0.036, -0.022, 0.009],
            [0.052, 0.029, 0., 0.01],
            [0.071, 0.017, 0.032, 0.009],
            [0.081, -0.021, 0.044, 0.01],
        ],
        7,
        paint(0x171526, 0.24, false),
    );
    line(
        m,
        19,
        0xa66a32,
        0.0027,
        &[
            [-0.013, 0.028, -0.034],
            [0.03, 0.040999999999999995, -0.022],
            [0.057999999999999996, 0.034, 0.],
            [0.077, 0.022000000000000002, 0.032],
            [0.08700000000000001, -0.016, 0.044],
        ],
        0.48,
        6,
    );
    round_sweep(
        m,
        19,
        &[
            [-0.019, 0.023, 0.034, 0.009],
            [0.024, 0.036, 0.022, 0.009],
            [0.052, 0.029, 0., 0.01],
            [0.071, 0.017, -0.032, 0.009],
            [0.081, -0.021, -0.044, 0.01],
        ],
        7,
        paint(0x171526, 0.24, false),
    );
    line(
        m,
        19,
        0xa66a32,
        0.0027,
        &[
            [-0.013, 0.028, 0.034],
            [0.03, 0.040999999999999995, 0.022],
            [0.057999999999999996, 0.034, 0.],
            [0.077, 0.022000000000000002, -0.032],
            [0.08700000000000001, -0.016, -0.044],
        ],
        0.48,
        6,
    );
    line(
        m,
        19,
        0x171526,
        0.007,
        &[[-0.044, 0.004, -0.023], [-0.028, 0.016, -0.035], [-0.019, 0.022, -0.035], [0.003, 0.017, -0.034]],
        0.,
        6,
    );
    m.orb(19, [-0.019, 0.019, -0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));
    line(
        m,
        19,
        0x171526,
        0.007,
        &[[-0.044, 0.004, 0.023], [-0.028, 0.016, 0.035], [-0.019, 0.022, 0.035], [0.003, 0.017, 0.034]],
        0.,
        6,
    );
    m.orb(19, [-0.019, 0.019, 0.04], [0.006, 0.006, 0.003], paint(0xa66a32, 0.76, false));

    // Lord Leg
    line(
        m,
        19,
        0xc5302b,
        0.0046,
        &[[-0.031, 0.026, -0.021], [-0.008, 0.036, -0.033], [0.015, 0.022, -0.035], [0.032, 0.007, -0.034], [0.053, -0.013, -0.036]],
        0.2,
        6,
    );
    line(
        m,
        19,
        0xf6bd6b,
        0.0032,
        &[[-0.032, 0.004, -0.035], [-0.01, 0.011, -0.04], [0.012, 0.025, -0.036], [0.026, 0.033, -0.024], [0.036, 0.035, 0.]],
        0.17,
        6,
    );
    line(
        m,
        19,
        0xc5302b,
        0.0046,
        &[[-0.031, 0.026, 0.021], [-0.008, 0.036, 0.033], [0.015, 0.022, 0.035], [0.032, 0.007, 0.034], [0.053, -0.013, 0.036]],
        0.2,
        6,
    );
    line(
        m,
        19,
        0xf6bd6b,
        0.0032,
        &[[-0.032, 0.004, 0.035], [-0.01, 0.011, 0.04], [0.012, 0.025, 0.036], [0.026, 0.033, 0.024], [0.036, 0.035, 0.]],
        0.17,
        6,
    );
    line(
        m,
        19,
        0xf3b86b,
        0.0036,
        &[
            [-0.025, 0.038, -0.024],
            [0.001, 0.026, -0.037],
            [0.028, 0.039, 0.],
            [0.042, 0.024, 0.032],
            [0.067, 0.03, 0.],
            [0.084, 0.01, -0.036],
        ],
        0.25,
        6,
    );
    line(
        m,
        19,
        0xf3b86b,
        0.0036,
        &[
            [-0.025, 0.038, 0.024],
            [0.001, 0.026, 0.037],
            [0.028, 0.039, 0.],
            [0.042, 0.024, -0.032],
            [0.067, 0.03, 0.],
            [0.084, 0.01, 0.036],
        ],
        0.25,
        6,
    );

    // Kote
    round_sweep(
        m,
        12,
        &[
            [0.03007859458488716, -0.018, -0.024824950106656748, 0.002],
            [0.040104792779849546, -0.044, -0.033099933475542326, 0.004],
            [0.0347060706748698, -0.094, -0.028644173199988552, 0.004],
            [0.023908626464910307, -0.125, -0.019732652648881004, 0.002],
        ],
        5,
        paint(0x596277, 0.86, false),
    );
    round_sweep(
        m,
        12,
        &[
            [-0.0023075946548517775, -0.018, -0.03893167100072767, 0.002],
            [-0.003076792873135703, -0.044, -0.05190889466763689, 0.004],
            [-0.002662609217136666, -0.094, -0.04492115884699346, 0.004],
            [-0.0018342419051385925, -0.125, -0.030945687205706607, 0.002],
        ],
        5,
        paint(0x596277, 0.86, false),
    );

    // Breastplate
    line(m, 1, 0xa66a32, 0.004, &[[0.048, 0.203, -0.079], [0.077, 0.187, -0.054], [0.097, 0.171, -0.022], [0.112, 0.157, 0.]], 0.84, 6);
    line(m, 1, 0xa66a32, 0.004, &[[0.048, 0.203, 0.079], [0.077, 0.187, 0.054], [0.097, 0.171, 0.022], [0.112, 0.157, 0.]], 0.84, 6);

    // Cuirass
    m.orb(1, [0.113, 0.153, 0.], [0.009, 0.013, 0.01], paint(0xff680e, 2., false));

    // Kabuto
    line(m, 2, 0x38445b, 0.007, &[[0.129, 0.132, 0.], [0.109, 0.187, 0.], [0., 0.24, 0.]], 0.79, 6);
    line(
        m,
        2,
        0x38445b,
        0.007,
        &[[7.898971854500428e-18, 0.132, 0.131], [6.674325055353075e-18, 0.187, 0.112], [0., 0.24, 0.]],
        0.79,
        6,
    );
    line(
        m,
        2,
        0x38445b,
        0.007,
        &[[-0.129, 0.132, 1.604287306883033e-17], [-0.109, 0.187, 1.3716044150450356e-17], [0., 0.24, 0.]],
        0.79,
        6,
    );
    line(
        m,
        2,
        0x38445b,
        0.007,
        &[[-2.3696915563501284e-17, 0.132, -0.131], [-2.0022975166059224e-17, 0.187, -0.112], [0., 0.24, 0.]],
        0.79,
        6,
    );
    m.sweep(2, &[[-0.051, 0.141, 0., 0.092, 0.128], [-0.078, 0.087, 0., 0.107, 0.149]], 9, paint(0x171526, 0.51, true));
    m.sweep(2, &[[-0.069, 0.09899999999999998, 0., 0.11, 0.15], [-0.076, 0.088, 0., 0.111, 0.153]], 9, paint(0x38445b, 0.89, false));
    m.sweep(
        2,
        &[[-0.051, 0.09799999999999999, 0., 0.092, 0.128], [-0.078, 0.04399999999999999, 0., 0.107, 0.149]],
        9,
        paint(0x171526, 0.51, true),
    );
    m.sweep(
        2,
        &[[-0.069, 0.05599999999999999, 0., 0.11, 0.15], [-0.076, 0.04499999999999999, 0., 0.111, 0.153]],
        9,
        paint(0x38445b, 0.89, false),
    );
    m.sweep(
        2,
        &[[-0.051, 0.05499999999999999, 0., 0.092, 0.128], [-0.078, 0.000999999999999994, 0., 0.107, 0.149]],
        9,
        paint(0x171526, 0.51, true),
    );
    m.sweep(
        2,
        &[[-0.069, 0.01299999999999999, 0., 0.11, 0.15], [-0.076, 0.001999999999999995, 0., 0.111, 0.153]],
        9,
        paint(0xa66a32, 0.89, false),
    );
    m.sweep(
        2,
        &[
            [0.018, 0.134, -0.139, 0.006, f64::NAN],
            [0.058374999999999996, 0.13762500000000003, -0.13881249999999998, 0.0085625, 0.0085625],
            [0.108, 0.14, -0.132, 0.011, f64::NAN],
            [0.14906250000000001, 0.13568750000000002, -0.11000000000000001, 0.010874999999999998, 0.010874999999999998],
            [0.182, 0.13, -0.079, 0.01, f64::NAN],
            [0.20068750000000002, 0.1265625, -0.041124999999999995, 0.009374999999999998, 0.009374999999999998],
            [0.207, 0.125, 0., 0.009, f64::NAN],
            [0.20068750000000002, 0.1265625, 0.041124999999999995, 0.009374999999999998, 0.009374999999999998],
            [0.182, 0.13, 0.079, 0.01, f64::NAN],
            [0.14906250000000001, 0.13568750000000002, 0.11000000000000001, 0.010874999999999998, 0.010874999999999998],
            [0.108, 0.14, 0.132, 0.011, f64::NAN],
            [0.058374999999999996, 0.13762500000000003, 0.1388125, 0.0085625, 0.0085625],
            [0.018, 0.134, 0.139, 0.006, f64::NAN],
        ],
        7,
        paint(0x171526, 0.68, false),
    );
    line(
        m,
        2,
        0xe5a54d,
        0.0048,
        &[
            [0.022, 0.129, -0.14483800000000002],
            [0.062375, 0.13262500000000002, -0.14464262499999997],
            [0.112, 0.135, -0.137544],
            [0.15306250000000002, 0.1306875, -0.11462000000000001],
            [0.186, 0.125, -0.082318],
            [0.20468750000000002, 0.12156249999999999, -0.042852249999999995],
            [0.211, 0.12, 0.],
            [0.20468750000000002, 0.12156249999999999, 0.042852249999999995],
            [0.186, 0.125, 0.082318],
            [0.15306250000000002, 0.1306875, 0.11462000000000001],
            [0.112, 0.135, 0.137544],
            [0.062375, 0.13262500000000002, 0.144642625],
            [0.022, 0.129, 0.14483800000000002],
        ],
        0.91,
        6,
    );
    m.sweep(
        2,
        &[[0.005, 0.151, -0.123, 0.024, f64::NAN], [0.109, 0.158, -0.108, 0.024, f64::NAN], [0.187, 0.151, -0.047, 0.015, 0.052]],
        8,
        paint(0x171526, 0.54, true),
    );
    m.sweep(
        2,
        &[
            [0.17, 0.175, 0., 0.033, 0.025],
            [0.1715625, 0.177625, -0.042499999999999996, 0.03806249999999999, 0.0258125],
            [0.17, 0.184, -0.096, 0.043, 0.026],
            [0.1605625, 0.19587500000000002, -0.14162500000000003, 0.04362499999999999, 0.023999999999999997],
            [0.145, 0.214, -0.184, 0.042, 0.021],
            [0.1213125, 0.240375, -0.2218125, 0.03893750000000001, 0.0175625],
            [0.096, 0.273, -0.254, 0.034, 0.014],
            [0.0745, 0.3126875, -0.27843749999999995, 0.026562500000000003, 0.011],
            [0.058, 0.353, -0.297, 0.018, 0.008],
            [0.051125000000000004, 0.39, -0.31118749999999995, 0.008499999999999999, 0.004125000000000001],
            [0.049, 0.417, -0.32, 0.001, f64::NAN],
        ],
        6,
        Paint { material: Some(BRASS), ..paint(0xbf7834, 0.85, true) },
    );
    m.sweep(
        2,
        &[
            [0.18716000000000002, 0.18424, 0., 0.017820000000000003, 0.01617],
            [0.191355, 0.1882825, -0.042499999999999996, 0.020553749999999996, 0.018650624999999997],
            [0.19236, 0.19604, -0.096, 0.02322, 0.02107],
            [0.1832475, 0.20809000000000002, -0.14162500000000003, 0.023557499999999995, 0.021376249999999996],
            [0.16684, 0.22576, -0.184, 0.022680000000000002, 0.02058],
            [0.14156000000000002, 0.2512775, -0.2218125, 0.021026250000000007, 0.019079375000000003],
            [0.11368, 0.28252000000000005, -0.254, 0.01836, 0.01666],
            [0.0883125, 0.320125, -0.27843749999999995, 0.014343750000000002, 0.013015625000000001],
            [0.06736, 0.35803999999999997, -0.297, 0.00972, 0.00882],
            [0.055545000000000004, 0.39238, -0.31118749999999995, 0.0045899999999999995, 0.004164999999999999],
            [0.04952, 0.41728, -0.32, 0.00054, 0.00049],
        ],
        5,
        Paint { material: Some(BRASS), ..paint(0xe5a54d, 0.94, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.19805, 0.18819999999999998, 0., 0.003003],
            [0.203915625, 0.19285, -0.042499999999999996, 0.0034636874999999993],
            [0.20655, 0.2012, -0.096, 0.003913],
            [0.19764374999999998, 0.21332500000000001, -0.14162500000000003, 0.003969874999999999],
            [0.1807, 0.2308, -0.184, 0.0038220000000000003],
            [0.15440937500000002, 0.25595, -0.2218125, 0.0035433125000000005],
            [0.12490000000000001, 0.2866, -0.254, 0.003094],
            [0.097078125, 0.3233125, -0.27843749999999995, 0.0024171875],
            [0.0733, 0.36019999999999996, -0.297, 0.001638],
            [0.05835, 0.3934, -0.31118749999999995, 0.0007734999999999999],
            [0.04985, 0.4174, -0.32, 0.000091],
        ],
        5,
        paint(0xffdda0, 0.91, false),
    );
    m.plate(
        2,
        vec![
            [0.036, 0.117, -0.13],
            [-0.112, 0.14200000000000002, -0.11960000000000001],
            [-0.184, 0.08700000000000001, -0.1144],
            [-0.022, 0.054000000000000006, -0.13],
            [0.034, 0.07300000000000001, -0.13],
        ],
        0.018,
        0.007,
        paint(0x171526, 0.57, false),
    );
    m.orb(2, [-0.031, 0.094, -0.134], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.plate(
        2,
        vec![
            [0.036, 0.07600000000000001, -0.138],
            [-0.112, 0.101, -0.12696000000000002],
            [-0.184, 0.04600000000000001, -0.12144],
            [-0.022, 0.013000000000000012, -0.138],
            [0.034, 0.032000000000000015, -0.138],
        ],
        0.018,
        0.007,
        paint(0x302738, 0.57, false),
    );
    m.orb(2, [-0.031, 0.05300000000000001, -0.14200000000000002], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.plate(
        2,
        vec![
            [0.036, 0.035, -0.14600000000000002],
            [-0.112, 0.060000000000000005, -0.13432000000000002],
            [-0.184, 0.0050000000000000044, -0.12848],
            [-0.022, -0.027999999999999997, -0.14600000000000002],
            [0.034, -0.008999999999999994, -0.14600000000000002],
        ],
        0.018,
        0.007,
        paint(0x171526, 0.57, false),
    );
    m.orb(2, [-0.031, 0.012000000000000004, -0.15000000000000002], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.sweep(
        2,
        &[[0.005, 0.151, 0.123, 0.024, f64::NAN], [0.109, 0.158, 0.108, 0.024, f64::NAN], [0.187, 0.151, 0.047, 0.015, 0.052]],
        8,
        paint(0x171526, 0.54, true),
    );
    m.sweep(
        2,
        &[
            [0.17, 0.175, 0., 0.033, 0.025],
            [0.1715625, 0.177625, 0.042499999999999996, 0.03806249999999999, 0.0258125],
            [0.17, 0.184, 0.096, 0.043, 0.026],
            [0.1605625, 0.19587500000000002, 0.14162500000000003, 0.04362499999999999, 0.023999999999999997],
            [0.145, 0.214, 0.184, 0.042, 0.021],
            [0.1213125, 0.240375, 0.2218125, 0.03893750000000001, 0.0175625],
            [0.096, 0.273, 0.254, 0.034, 0.014],
            [0.0745, 0.3126875, 0.27843749999999995, 0.026562500000000003, 0.011],
            [0.058, 0.353, 0.297, 0.018, 0.008],
            [0.051125000000000004, 0.39, 0.31118749999999995, 0.008499999999999999, 0.004125000000000001],
            [0.049, 0.417, 0.32, 0.001, f64::NAN],
        ],
        6,
        Paint { material: Some(BRASS), ..paint(0xbf7834, 0.85, true) },
    );
    m.sweep(
        2,
        &[
            [0.18716000000000002, 0.18424, 0., 0.017820000000000003, 0.01617],
            [0.191355, 0.1882825, 0.042499999999999996, 0.020553749999999996, 0.018650624999999997],
            [0.19236, 0.19604, 0.096, 0.02322, 0.02107],
            [0.1832475, 0.20809000000000002, 0.14162500000000003, 0.023557499999999995, 0.021376249999999996],
            [0.16684, 0.22576, 0.184, 0.022680000000000002, 0.02058],
            [0.14156000000000002, 0.2512775, 0.2218125, 0.021026250000000007, 0.019079375000000003],
            [0.11368, 0.28252000000000005, 0.254, 0.01836, 0.01666],
            [0.0883125, 0.320125, 0.27843749999999995, 0.014343750000000002, 0.013015625000000001],
            [0.06736, 0.35803999999999997, 0.297, 0.00972, 0.00882],
            [0.055545000000000004, 0.39238, 0.31118749999999995, 0.0045899999999999995, 0.004164999999999999],
            [0.04952, 0.41728, 0.32, 0.00054, 0.00049],
        ],
        5,
        Paint { material: Some(BRASS), ..paint(0xe5a54d, 0.94, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.19805, 0.18819999999999998, 0., 0.003003],
            [0.203915625, 0.19285, 0.042499999999999996, 0.0034636874999999993],
            [0.20655, 0.2012, 0.096, 0.003913],
            [0.19764374999999998, 0.21332500000000001, 0.14162500000000003, 0.003969874999999999],
            [0.1807, 0.2308, 0.184, 0.0038220000000000003],
            [0.15440937500000002, 0.25595, 0.2218125, 0.0035433125000000005],
            [0.12490000000000001, 0.2866, 0.254, 0.003094],
            [0.097078125, 0.3233125, 0.27843749999999995, 0.0024171875],
            [0.0733, 0.36019999999999996, 0.297, 0.001638],
            [0.05835, 0.3934, 0.31118749999999995, 0.0007734999999999999],
            [0.04985, 0.4174, 0.32, 0.000091],
        ],
        5,
        paint(0xffdda0, 0.91, false),
    );
    m.plate(
        2,
        vec![
            [0.036, 0.117, 0.13],
            [-0.112, 0.14200000000000002, 0.11960000000000001],
            [-0.184, 0.08700000000000001, 0.1144],
            [-0.022, 0.054000000000000006, 0.13],
            [0.034, 0.07300000000000001, 0.13],
        ],
        0.018,
        0.007,
        paint(0x171526, 0.57, false),
    );
    m.orb(2, [-0.031, 0.094, 0.134], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.plate(
        2,
        vec![
            [0.036, 0.07600000000000001, 0.138],
            [-0.112, 0.101, 0.12696000000000002],
            [-0.184, 0.04600000000000001, 0.12144],
            [-0.022, 0.013000000000000012, 0.138],
            [0.034, 0.032000000000000015, 0.138],
        ],
        0.018,
        0.007,
        paint(0x302738, 0.57, false),
    );
    m.orb(2, [-0.031, 0.05300000000000001, 0.14200000000000002], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.plate(
        2,
        vec![
            [0.036, 0.035, 0.14600000000000002],
            [-0.112, 0.060000000000000005, 0.13432000000000002],
            [-0.184, 0.0050000000000000044, 0.12848],
            [-0.022, -0.027999999999999997, 0.14600000000000002],
            [0.034, -0.008999999999999994, 0.14600000000000002],
        ],
        0.018,
        0.007,
        paint(0x171526, 0.57, false),
    );
    m.orb(2, [-0.031, 0.012000000000000004, 0.15000000000000002], [0.006, 0.006, 0.006], paint(0xa66a32, 0.71, false));
    m.sweep(
        2,
        &[[0.193, 0.139, 0., 0.006, f64::NAN], [0.192, 0.177, 0., 0.026, 0.044], [0.173, 0.218, 0., 0.009, f64::NAN]],
        5,
        paint(0xa66a32, 0.85, false),
    );
    m.orb(2, [0.21, 0.178, 0.], [0.008, 0.014, 0.012], paint(0xa66a32, 0.8, false));

    // Menpo
    round_sweep(
        m,
        2,
        &[[0.043, 0.122, -0.13, 0.], [0.092, 0.109, -0.115, 0.014], [0.137, 0.099, -0.082, 0.015], [0.161, 0.088, -0.029, 0.002]],
        7,
        paint(0xff5909, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.043, 0.122, -0.13, 0.],
            [0.09928, 0.109, -0.12396, 0.007840000000000001],
            [0.1448, 0.099, -0.0916, 0.008400000000000001],
            [0.16204000000000002, 0.088, -0.03028, 0.0011200000000000001],
        ],
        6,
        paint(0xfff794, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.189, 0.044, -0.016, 0.014], [0.198, 0.022, -0.016, 0.009], [0.20500000000000002, 0.008, -0.016, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.18, 0.044, -0.043, 0.014], [0.189, 0.022, -0.043, 0.009], [0.196, 0.008, -0.043, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.153, 0.044, -0.07, 0.014], [0.162, 0.022, -0.07, 0.009], [0.16899999999999998, -0.019, -0.07, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.043, 0.122, 0.13, 0.], [0.092, 0.109, 0.115, 0.014], [0.137, 0.099, 0.082, 0.015], [0.161, 0.088, 0.029, 0.002]],
        7,
        paint(0xff5909, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.043, 0.122, 0.13, 0.],
            [0.09928, 0.109, 0.12396, 0.007840000000000001],
            [0.1448, 0.099, 0.0916, 0.008400000000000001],
            [0.16204000000000002, 0.088, 0.03028, 0.0011200000000000001],
        ],
        6,
        paint(0xfff794, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.189, 0.044, 0.016, 0.014], [0.198, 0.022, 0.016, 0.009], [0.20500000000000002, 0.008, 0.016, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.18, 0.044, 0.043, 0.014], [0.189, 0.022, 0.043, 0.009], [0.196, 0.008, 0.043, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.153, 0.044, 0.07, 0.014], [0.162, 0.022, 0.07, 0.009], [0.16899999999999998, -0.019, 0.07, 0.001]],
        6,
        Paint { material: Some(BRASS), ..paint(0xbb9067, 0.66, false) },
    );
    mane(m, false, 22);

    // Obi
    m.orb(0, [0.067, 0.034, 0.], [0.009, 0.019, 0.026], paint(0xa66a32, 0.8, false));

    // Lord
    line(m, 9, 0xa3132b, 0.0035, &[[-0.216, -0.016, 0.], [-0.204, 0., 0.017], [-0.216, 0.016, 0.]], 0.26, 6);
    line(m, 9, 0xa3132b, 0.0035, &[[-0.136, -0.016, 0.], [-0.12400000000000001, 0., 0.017], [-0.136, 0.016, 0.]], 0.26, 6);
    line(
        m,
        9,
        0xa3132b,
        0.0035,
        &[[-0.11599999999999999, -0.016, 0.], [-0.104, 0., 0.017], [-0.11599999999999999, 0.016, 0.]],
        0.26,
        6,
    );
    line(m, 9, 0xa3132b, 0.0035, &[[-0.096, -0.016, 0.], [-0.084, 0., 0.017], [-0.096, 0.016, 0.]], 0.26, 6);
    line(
        m,
        9,
        0xa3132b,
        0.0035,
        &[[-0.07599999999999998, -0.016, 0.], [-0.06399999999999999, 0., 0.017], [-0.07599999999999998, 0.016, 0.]],
        0.26,
        6,
    );
    line(
        m,
        9,
        0xa3132b,
        0.0035,
        &[[-0.055999999999999994, -0.016, 0.], [-0.044, 0., 0.017], [-0.055999999999999994, 0.016, 0.]],
        0.26,
        6,
    );
    line(
        m,
        9,
        0xa3132b,
        0.0035,
        &[[0.04400000000000001, -0.016, 0.], [0.05600000000000001, 0., 0.017], [0.04400000000000001, 0.016, 0.]],
        0.26,
        6,
    );
    round_sweep(
        m,
        9,
        &[[0.079, 0.019, 0., 0.012], [0.081, 0.05529896, 0., 0.008], [0.082, 0.08050878, 0., 0.013]],
        8,
        Paint { material: Some(BRASS), ..paint(0xffbf4b, 0.75, false) },
    );
    line(
        m,
        9,
        0xf9b342,
        0.009,
        &[
            [0.082, 0.081322, 0.],
            [0.082, 0.07952088086401946, 0.008031107729609358],
            [0.082, 0.07453180268229079, 0.015320016917708406],
            [0.082, 0.06744320587332393, 0.021430272212445027],
            [0.082, 0.059616322771116975, 0.026404],
            [0.082, 0.0521970460110126, 0.030724976951145924],
            [0.082, 0.04573425239358352, 0.03508381005535174],
            [0.082, 0.040052202097029505, 0.040041569542694604],
            [0.082, 0.034419500000000006, 0.04573306952304863],
            [0.082, 0.027935890562651555, 0.05173725382063206],
            [0.082, 0.019970736339155602, 0.057175081509702526],
            [0.082, 0.010469122576097924, 0.06100231956691903],
            [0.082, 4.9795363500130536e-18, 0.06238400000000001],
        ],
        0.81,
        8,
    );
    line(
        m,
        9,
        0xf3aa3d,
        0.0022,
        &[
            [0.078, 0.09075535200000001, 0.],
            [0.078, 0.08874530304424572, 0.009219711673591542],
            [0.078, 0.08317749179343653, 0.01758737942152925],
            [0.078, 0.07526661775462952, 0.02460195249988689],
            [0.078, 0.06653181621256656, 0.030311791999999997],
            [0.078, 0.058251903348290064, 0.035272273539915515],
            [0.078, 0.051039425671239216, 0.04027621394354379],
            [0.078, 0.04469825754028493, 0.0459677218350134],
            [0.078, 0.03841216200000001, 0.05250156381245983],
            [0.078, 0.03117645386791914, 0.0593943673860856],
            [0.078, 0.022287341754497654, 0.0656369935731385],
            [0.078, 0.011683540794925285, 0.07003066286282304],
            [0.078, 5.5571625666145685e-18, 0.071616832],
        ],
        2.,
        6,
    );
    round_sweep(
        m,
        9,
        &[
            [0.079, 1.1634144591899855e-18, 0.019, 0.012],
            [0.081, 3.386084718008876e-18, 0.04242112000000001, 0.008],
            [0.082, 4.929740986512922e-18, 0.06176016000000001, 0.013],
        ],
        8,
        Paint { material: Some(BRASS), ..paint(0xffbf4b, 0.75, false) },
    );
    line(
        m,
        9,
        0xf9b342,
        0.009,
        &[
            [0.082, 4.9795363500130536e-18, 0.06238400000000001],
            [0.082, -0.010469122576097915, 0.06100231956691903],
            [0.082, -0.019970736339155595, 0.05717508150970254],
            [0.082, -0.02793589056265155, 0.05173725382063206],
            [0.082, -0.034419499999999985, 0.04573306952304865],
            [0.082, -0.040052202097029505, 0.040041569542694604],
            [0.082, -0.045734252393583516, 0.035083810055351744],
            [0.082, -0.05219704601101259, 0.030724976951145937],
            [0.082, -0.05961632277111695, 0.026404000000000014],
            [0.082, -0.06744320587332393, 0.021430272212445034],
            [0.082, -0.0745318026822908, 0.0153200169177084],
            [0.082, -0.07952088086401946, 0.008031107729609358],
            [0.082, -0.081322, 7.63983659180085e-18],
        ],
        0.81,
        8,
    );
    line(
        m,
        9,
        0xf3aa3d,
        0.0022,
        &[
            [0.078, 5.5571625666145685e-18, 0.071616832],
            [0.078, -0.011683540794925274, 0.07003066286282304],
            [0.078, -0.022287341754497647, 0.06563699357313851],
            [0.078, -0.031176453867919132, 0.0593943673860856],
            [0.078, -0.038412161999999986, 0.052501563812459844],
            [0.078, -0.04469825754028493, 0.0459677218350134],
            [0.078, -0.05103942567123921, 0.0402762139435438],
            [0.078, -0.05825190334829006, 0.035272273539915536],
            [0.078, -0.06653181621256651, 0.030311792000000014],
            [0.078, -0.07526661775462952, 0.024601952499886896],
            [0.078, -0.08317749179343654, 0.017587379421529242],
            [0.078, -0.08874530304424572, 0.009219711673591542],
            [0.078, -0.09075535200000001, 8.770532407387375e-18],
        ],
        2.,
        6,
    );
    round_sweep(
        m,
        9,
        &[
            [0.079, -0.019, 2.326828918379971e-18, 0.012],
            [0.081, -0.05529896, 5.195088882424578e-18, 0.008],
            [0.082, -0.08050878, 7.56343822588284e-18, 0.013],
        ],
        8,
        Paint { material: Some(BRASS), ..paint(0xffbf4b, 0.75, false) },
    );
    line(
        m,
        9,
        0xf9b342,
        0.009,
        &[
            [0.082, -0.081322, 7.63983659180085e-18],
            [0.082, -0.07952088086401946, -0.008031107729609343],
            [0.082, -0.07453180268229079, -0.01532001691770841],
            [0.082, -0.06744320587332393, -0.02143027221244502],
            [0.082, -0.05961632277111698, -0.02640399999999999],
            [0.082, -0.0521970460110126, -0.030724976951145924],
            [0.082, -0.04573425239358353, -0.03508381005535174],
            [0.082, -0.04005220209702952, -0.04004156954269459],
            [0.082, -0.03441950000000002, -0.04573306952304862],
            [0.082, -0.027935890562651583, -0.051737253820632025],
            [0.082, -0.019970736339155592, -0.057175081509702526],
            [0.082, -0.010469122576097917, -0.06100231956691903],
            [0.082, -1.493860905003916e-17, -0.06238400000000001],
        ],
        0.81,
        8,
    );
    line(
        m,
        9,
        0xf3aa3d,
        0.0022,
        &[
            [0.078, -0.09075535200000001, 8.770532407387375e-18],
            [0.078, -0.08874530304424572, -0.009219711673591525],
            [0.078, -0.08317749179343653, -0.017587379421529253],
            [0.078, -0.07526661775462952, -0.024601952499886882],
            [0.078, -0.06653181621256656, -0.030311791999999987],
            [0.078, -0.058251903348290064, -0.035272273539915515],
            [0.078, -0.05103942567123922, -0.04027621394354379],
            [0.078, -0.04469825754028495, -0.04596772183501339],
            [0.078, -0.03841216200000003, -0.05250156381245981],
            [0.078, -0.03117645386791917, -0.05939436738608556],
            [0.078, -0.022287341754497644, -0.0656369935731385],
            [0.078, -0.011683540794925276, -0.07003066286282304],
            [0.078, -1.6671487699843703e-17, -0.071616832],
        ],
        2.,
        6,
    );
    round_sweep(
        m,
        9,
        &[
            [0.079, -3.490243377569957e-18, -0.019, 0.012],
            [0.081, -1.0158254154026628e-17, -0.04242112000000001, 0.008],
            [0.082, -1.4789222959538767e-17, -0.06176016000000001, 0.013],
        ],
        8,
        Paint { material: Some(BRASS), ..paint(0xffbf4b, 0.75, false) },
    );
    line(
        m,
        9,
        0xf9b342,
        0.009,
        &[
            [0.082, -1.493860905003916e-17, -0.06238400000000001],
            [0.082, 0.010469122576097889, -0.06100231956691904],
            [0.082, 0.01997073633915557, -0.05717508150970255],
            [0.082, 0.027935890562651562, -0.051737253820632045],
            [0.082, 0.034419500000000006, -0.04573306952304863],
            [0.082, 0.0400522020970295, -0.040041569542694604],
            [0.082, 0.04573425239358351, -0.03508381005535175],
            [0.082, 0.052197046011012584, -0.030724976951145937],
            [0.082, 0.05961632277111694, -0.02640400000000002],
            [0.082, 0.06744320587332389, -0.021430272212445055],
            [0.082, 0.07453180268229079, -0.015320016917708403],
            [0.082, 0.07952088086401946, -0.008031107729609365],
            [0.082, 0.081322, -1.52796731836017e-17],
        ],
        0.81,
        8,
    );
    line(
        m,
        9,
        0xf3aa3d,
        0.0022,
        &[
            [0.078, -1.6671487699843703e-17, -0.071616832],
            [0.078, 0.011683540794925245, -0.07003066286282306],
            [0.078, 0.02228734175449762, -0.06563699357313851],
            [0.078, 0.031176453867919146, -0.059394367386085584],
            [0.078, 0.03841216200000001, -0.05250156381245983],
            [0.078, 0.044698257540284926, -0.0459677218350134],
            [0.078, 0.0510394256712392, -0.040276213943543804],
            [0.078, 0.05825190334829005, -0.035272273539915536],
            [0.078, 0.06653181621256651, -0.03031179200000002],
            [0.078, 0.07526661775462946, -0.02460195249988692],
            [0.078, 0.08317749179343653, -0.017587379421529246],
            [0.078, 0.08874530304424572, -0.00921971167359155],
            [0.078, 0.09075535200000001, -1.754106481477475e-17],
        ],
        2.,
        6,
    );
    flaming_edge(m);

    // Crimson Mantle
    round_sweep(
        m,
        1,
        &[[0.071, 0.174, -0.093, 0.031], [0.077, 0.174, -0.093, 0.02697]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xa66a32, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.078, 0.174, -0.093, 0.027], [0.084, 0.174, -0.093, 0.02349]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xebb24e, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.084, 0.174, -0.093, 0.019], [0.09000000000000001, 0.174, -0.093, 0.01653]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xa3132b, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.09, 0.174, -0.093, 0.011], [0.096, 0.174, -0.093, 0.009569999999999999]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xffdc81, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.071, 0.174, 0.093, 0.031], [0.077, 0.174, 0.093, 0.02697]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xa66a32, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.078, 0.174, 0.093, 0.027], [0.084, 0.174, 0.093, 0.02349]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xebb24e, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.084, 0.174, 0.093, 0.019], [0.09000000000000001, 0.174, 0.093, 0.01653]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xa3132b, 0.81, false) },
    );
    round_sweep(
        m,
        1,
        &[[0.09, 0.174, 0.093, 0.011], [0.096, 0.174, 0.093, 0.009569999999999999]],
        8,
        Paint { material: Some(BRASS), crease: true, ..paint(0xffdc81, 0.81, false) },
    );
}

#[rustfmt::skip]
fn thorn(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.684, -0.026, 0.];
    r.joint("knuckles1", 9, [0., 0., 0.]);
    r.bones[22].scale = 0.8;
    r.joint("knuckle1_0", 22, [0.031, 0.018, 0.029]);
    r.joint("middle1_0", 23, [0., -0.033, 0.002]);
    r.joint("distal1_0", 24, [0., -0.016, -0.025]);
    r.joint("knuckle1_1", 22, [0.009999999999999998, 0.018, 0.029]);
    r.joint("middle1_1", 26, [0., -0.033, 0.002]);
    r.joint("distal1_1", 27, [0., -0.016, -0.025]);
    r.joint("knuckle1_2", 22, [-0.011000000000000003, 0.018, 0.029]);
    r.joint("middle1_2", 29, [0., -0.033, 0.002]);
    r.joint("distal1_2", 30, [0., -0.016, -0.025]);
    r.joint("knuckle1_3", 22, [-0.032, 0.018, 0.029]);
    r.joint("middle1_3", 32, [0., -0.033, 0.002]);
    r.joint("distal1_3", 33, [0., -0.016, -0.025]);
    r.joint("thumb1", 22, [0.024, 0.016, -0.014]);
    r.joint("thumbTip1", 35, [0.006, -0.022, -0.017]);
    r.joint("knuckles-1", 13, [0., 0., 0.]);
    r.bones[37].scale = 0.8;
    r.joint("knuckle-1_0", 37, [0.031, 0.018, -0.029]);
    r.joint("middle-1_0", 38, [0., -0.033, -0.002]);
    r.joint("distal-1_0", 39, [0., -0.016, 0.025]);
    r.joint("knuckle-1_1", 37, [0.009999999999999998, 0.018, -0.029]);
    r.joint("middle-1_1", 41, [0., -0.033, -0.002]);
    r.joint("distal-1_1", 42, [0., -0.016, 0.025]);
    r.joint("knuckle-1_2", 37, [-0.011000000000000003, 0.018, -0.029]);
    r.joint("middle-1_2", 44, [0., -0.033, -0.002]);
    r.joint("distal-1_2", 45, [0., -0.016, 0.025]);
    r.joint("knuckle-1_3", 37, [-0.032, 0.018, -0.029]);
    r.joint("middle-1_3", 47, [0., -0.033, -0.002]);
    r.joint("distal-1_3", 48, [0., -0.016, 0.025]);
    r.joint("thumb-1", 37, [0.024, 0.016, 0.014]);
    r.joint("thumbTip-1", 50, [0.006, -0.022, 0.017]);
    r.joint("vine00", 5, [-0.236, 0.13816, 0.135]);
    r.bones[52].flex = Some([1., 0.82, 1.]);
    r.joint("vine01", 52, [-0.16800000000000004, -0.0013600000000000279, -0.02800000000000001]);
    r.bones[53].flex = Some([2., 0.82, 1.]);
    r.joint("vine02", 53, [-0.20599999999999996, 0.1538, 0.]);
    r.bones[54].flex = Some([3., 0.82, 1.]);
    r.joint("vine10", 5, [-0.236, -0.02041000000000002, 0.045]);
    r.bones[55].flex = Some([1., 1.1099999999999999, 1.]);
    r.joint("vine11", 55, [-0.16800000000000004, -0.08014000000000002, -0.027999999999999997]);
    r.bones[56].flex = Some([2., 1.1099999999999999, 1.]);
    r.joint("vine12", 56, [-0.20599999999999996, 0.09319999999999999, 0.]);
    r.bones[57].flex = Some([3., 1.1099999999999999, 1.]);
    r.joint("vine20", 5, [-0.236, -0.17898000000000003, -0.045]);
    r.bones[58].flex = Some([1., 1.4, -1.]);
    r.joint("vine21", 58, [-0.16800000000000004, -0.15892, -0.027999999999999997]);
    r.bones[59].flex = Some([2., 1.4, -1.]);
    r.joint("vine22", 59, [-0.20599999999999996, 0.03259999999999991, 0.]);
    r.bones[60].flex = Some([3., 1.4, -1.]);

    // hips
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 64,
            steps: 6,
            gloss: 0.09,
            crease: 37.,
            joints: &[[0.12, 1., 1.]],
            pleats: 11.,
            amplitude: 0.099,
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., 47., 0., 82., 62., 0.],
            [0., -49., 0., 94., 76., 0.],
            [-8., -154., 0., 108., 94., 0.],
            [-58., -299., 0., 134., 124., 0.],
            [-130., -417., 0., 168., 151., 0.],
        ],
    );
    let mut p = finish();
    robe(&mut p, 0xebb24e);
    attach(m, p, 0, &[0, 5]);

    // torso
    surface(
        m,
        1,
        &[1, 21, 2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.46, joints: &[[0.1, 0.62, 1.], [0.62, 1., 2.]], ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., 155., 0., 80., 52., 0.], [3., 201., 0., 54., 49., 0.], [15., 235., 0., 40., 41., 0.], [23., 277., 0., 43., 42., 0.]],
    );
    surface(
        m,
        1,
        &[0, 1],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.51, 1.]],
            pleats: 8.,
            amplitude: 0.039,
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., -65., 0., 97., 69., 0.],
            [0., 19., 0., 65., 51., 0.],
            [0., 81., 0., 74., 62., 0.],
            [5., 145., 0., 105., 78., 0.],
            [0., 179., 0., 114., 66., 0.],
            [0., 206., 0., 57., 44., 0.],
        ],
    );

    // arm
    surface(
        m,
        6,
        &[1, 6, 7],
        Loft,
        Profile {
            sides: 32,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.45, 1.], [0.72, 1., 2.]],
            pleats: 7.,
            amplitude: 0.08,
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., 32., -38., 31., 31., 0.],
            [0., 9., 0., 51., 54., 0.],
            [0., -61., 0., 53., 59., 0.],
            [-14., -118., 0., 66., 75., 0.],
            [-18., -162., 0., 81., 84., 0.],
        ],
    );

    // elbow
    surface(
        m,
        7,
        &[7, 8],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.53, 1., 1.]], ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 29., 0., 32., 33., 0.], [0., -46., 0., 30., 30., 0.], [0., -140., 0., 17., 17., 0.]],
    );

    // knuckles1
    surface(
        m,
        22,
        &[22],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[[-44., 14., 14., 13., 16., 0.], [-19., 23., 19., 21., 20., 0.], [23., 24., 19., 23., 21., 0.], [44., 18., 19., 13., 13., 0.]],
    );

    // knuckle1_0
    surface(
        m,
        23,
        &[23, 24, 25],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 11.5, 11.5, 0.],
            [0., 0., 4., 12.88, 11.5, 0.],
            [0., -21., 7., 11.5, 11.5, 0.],
            [0., -36., 1., 11.5, 11.5, 0.],
            [1., -47., -17., 11.5, 10.695, 0.],
            [2., -46., -34., 9.89, 8.74, 0.],
            [2., -38., -49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle1_1
    surface(
        m,
        26,
        &[26, 27, 28],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 10.7, 10.7, 0.],
            [0., 0., 4., 11.984, 10.7, 0.],
            [0., -21., 7., 10.7, 10.7, 0.],
            [0., -36., 1., 10.7, 10.7, 0.],
            [1., -47., -17., 10.7, 9.951, 0.],
            [2., -46., -34., 9.202, 8.132, 0.],
            [2., -38., -49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle1_2
    surface(
        m,
        29,
        &[29, 30, 31],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.9, 9.9, 0.],
            [0., 0., 4., 11.088, 9.9, 0.],
            [0., -21., 7., 9.9, 9.9, 0.],
            [0., -36., 1., 9.9, 9.9, 0.],
            [1., -47., -17., 9.9, 9.207, 0.],
            [2., -46., -34., 8.514, 7.524, 0.],
            [2., -38., -49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle1_3
    surface(
        m,
        32,
        &[32, 33, 34],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.1, 9.1, 0.],
            [0., 0., 4., 10.192, 9.1, 0.],
            [0., -21., 7., 9.1, 9.1, 0.],
            [0., -36., 1., 9.1, 9.1, 0.],
            [1., -47., -17., 9.1, 8.463, 0.],
            [2., -46., -34., 7.826, 6.916, 0.],
            [2., -38., -49., 4.732, 5.278, 0.],
        ],
    );

    // thumb1
    surface(
        m,
        35,
        &[35, 36],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., 18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., -11., 14., 15., 0.],
            [20., -21., -14., 12., 13., 0.],
            [8., -35., -12., 11., 10., 0.],
            [-2., -38., -10., 7., 8., 0.],
        ],
    );

    // offArm
    surface(
        m,
        11,
        &[1, 11, 12],
        Loft,
        Profile {
            sides: 32,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0., 0.45, 1.], [0.72, 1., 2.]],
            pleats: 7.,
            amplitude: 0.08,
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., 32., 38., 31., 31., 0.],
            [0., 9., 0., 51., 54., 0.],
            [0., -61., 0., 53., 59., 0.],
            [-14., -118., 0., 66., 75., 0.],
            [-18., -162., 0., 81., 84., 0.],
        ],
    );

    // offElbow
    surface(
        m,
        12,
        &[12, 13],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.53, 1., 1.]], ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 29., 0., 32., 33., 0.], [0., -46., 0., 30., 30., 0.], [0., -140., 0., 17., 17., 0.]],
    );

    // knuckles-1
    surface(
        m,
        37,
        &[37],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-44., 14., -14., 13., 16., 0.],
            [-19., 23., -19., 21., 20., 0.],
            [23., 24., -19., 23., 21., 0.],
            [44., 18., -19., 13., 13., 0.],
        ],
    );

    // knuckle-1_0
    surface(
        m,
        38,
        &[38, 39, 40],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 11.5, 11.5, 0.],
            [0., 0., -4., 12.88, 11.5, 0.],
            [0., -21., -7., 11.5, 11.5, 0.],
            [0., -36., -1., 11.5, 11.5, 0.],
            [1., -47., 17., 11.5, 10.695, 0.],
            [2., -46., 34., 9.89, 8.74, 0.],
            [2., -38., 49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle-1_1
    surface(
        m,
        41,
        &[41, 42, 43],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 10.7, 10.7, 0.],
            [0., 0., -4., 11.984, 10.7, 0.],
            [0., -21., -7., 10.7, 10.7, 0.],
            [0., -36., -1., 10.7, 10.7, 0.],
            [1., -47., 17., 10.7, 9.951, 0.],
            [2., -46., 34., 9.202, 8.132, 0.],
            [2., -38., 49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle-1_2
    surface(
        m,
        44,
        &[44, 45, 46],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.9, 9.9, 0.],
            [0., 0., -4., 11.088, 9.9, 0.],
            [0., -21., -7., 9.9, 9.9, 0.],
            [0., -36., -1., 9.9, 9.9, 0.],
            [1., -47., 17., 9.9, 9.207, 0.],
            [2., -46., 34., 8.514, 7.524, 0.],
            [2., -38., 49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle-1_3
    surface(
        m,
        47,
        &[47, 48, 49],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.1, 9.1, 0.],
            [0., 0., -4., 10.192, 9.1, 0.],
            [0., -21., -7., 9.1, 9.1, 0.],
            [0., -36., -1., 9.1, 9.1, 0.],
            [1., -47., 17., 9.1, 8.463, 0.],
            [2., -46., 34., 7.826, 6.916, 0.],
            [2., -38., 49., 4.732, 5.278, 0.],
        ],
    );

    // thumb-1
    surface(
        m,
        50,
        &[50, 51],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., -18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., 11., 14., 15., 0.],
            [20., -21., 14., 12., 13., 0.],
            [8., -35., 12., 11., 10., 0.],
            [-2., -38., 10., 7., 8., 0.],
        ],
    );

    // tail
    surface(
        m,
        5,
        &[5, 52, 53, 54],
        Loft,
        Profile {
            sides: 16,
            steps: 6,
            gloss: 0.24,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x57372e, CLOTH)
        },
        &[
            [0., 0., 107., 43., 43., 0.],
            [-107., 88., 107., 41., 41., 0.],
            [-236., 138.16, 135., 35., 35., 0.],
            [-320., 123.12, 107., 27., 27., 0.],
            [-404., 136.8, 107., 19., 19., 0.],
            [-515., 169.88, 144., 11., 11., 0.],
            [-610., 290.6, 107., 1., 1., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 52, 53, 54],
        Loft,
        Profile {
            sides: 6,
            steps: 6,
            gloss: 0.59,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., -27.09, 141.4, 4., 4., 0.],
            [-107., 62.17, 139.8, 4., 4., 0.],
            [-236., 116.11, 163., 4., 4., 0.],
            [-320., 106.11, 128.6, 4., 4., 0.],
            [-404., 124.83, 122.2, 4., 4., 0.],
            [-515., 162.95, 152.8, 4., 4., 0.],
            [-610., 289.97, 107.8, 1., 4., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 55, 56, 57],
        Loft,
        Profile {
            sides: 16,
            steps: 6,
            gloss: 0.24,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x57372e, CLOTH)
        },
        &[
            [0., 0., 17., 43., 43., 0.],
            [-107., -13., 17., 41., 41., 0.],
            [-236., -20.41, 45., 35., 35., 0.],
            [-320., -77.87, 17., 27., 27., 0.],
            [-404., -100.55, 17., 19., 19., 0.],
            [-515., -83.63, 54., 11., 11., 0.],
            [-610., -7.35, 17., 1., 1., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 55, 56, 57],
        Loft,
        Profile {
            sides: 6,
            steps: 6,
            gloss: 0.59,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., -27.09, 51.4, 4., 4., 0.],
            [-107., -38.83, 49.8, 4., 4., 0.],
            [-236., -42.46, 73., 4., 4., 0.],
            [-320., -94.88, 38.6, 4., 4., 0.],
            [-404., -112.52, 32.2, 4., 4., 0.],
            [-515., -90.56, 62.8, 4., 4., 0.],
            [-610., -7.98, 17.8, 1., 4., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 58, 59, 60],
        Loft,
        Profile {
            sides: 16,
            steps: 6,
            gloss: 0.24,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x57372e, CLOTH)
        },
        &[
            [0., 0., -73., 43., 43., 0.],
            [-107., -114., -73., 41., 41., 0.],
            [-236., -178.98, -45., 35., 35., 0.],
            [-320., -278.86, -73., 27., 27., 0.],
            [-404., -337.9, -73., 19., 19., 0.],
            [-515., -337.14, -36., 11., 11., 0.],
            [-610., -305.3, -73., 1., 1., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 58, 59, 60],
        Loft,
        Profile {
            sides: 6,
            steps: 6,
            gloss: 0.59,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x326847, CLOTH)
        },
        &[
            [0., -27.09, -38.6, 4., 4., 0.],
            [-107., -139.83, -40.2, 4., 4., 0.],
            [-236., -201.03, -17., 4., 4., 0.],
            [-320., -295.87, -51.4, 4., 4., 0.],
            [-404., -349.87, -57.8, 4., 4., 0.],
            [-515., -344.07, -27.2, 4., 4., 0.],
            [-610., -305.93, -72.2, 1., 4., 0.],
        ],
    );
    thorn_fittings(m);
}

#[rustfmt::skip]
fn thorn_fittings(m: &mut Model) {
    // Robe
    line(
        m,
        1,
        0xebb24e,
        0.004,
        &[[0., 0.201, -0.064], [0.062, 0.158, -0.07], [0.076, 0.122, -0.032], [0.066, 0.075, 0.011], [0.052, 0.024, 0.033]],
        0.6,
        6,
    );
    line(
        m,
        1,
        0xebb24e,
        0.004,
        &[[0., 0.201, 0.064], [0.062, 0.158, 0.07], [0.076, 0.122, 0.032], [0.066, 0.075, -0.011], [0.052, 0.024, -0.033]],
        0.6,
        6,
    );
    trim(m, 7, -0.004, 0.085, 0xebb24e, 0.009000000000000001, 0.5);
    shred(m, 6, 0x326847, [0., -0.102, 0.049], 0.18, 0.042, 1.);
    trim(m, 12, -0.004, 0.085, 0xebb24e, 0.009000000000000001, 0.5);
    shred(m, 11, 0x326847, [0., -0.102, -0.049], 0.18, 0.042, -1.);

    // Thorn
    round_sweep(
        m,
        1,
        &[
            [0.141, -0.143, 0., 0.009],
            [0.1107475232960603, -0.014, 0.023641650364612285, 0.036],
            [0.07743845080233021, 0.07, 0.045671381081679174, 0.041],
            [0.08842999331039043, 0.161, 0.09369331653503499, 0.052],
            [0.07119450694070215, 0.242, 0.12632059835039208, 0.003],
        ],
        5,
        paint(0x381f2a, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.1080122664797759, -0.143, 0.08741911491736934, 0.009],
            [0.07040717798878122, -0.014, 0.09307753858357737, 0.036],
            [0.03527651570767218, 0.07, 0.09575991294708656, 0.041],
            [0.013716024366815268, 0.161, 0.13513776700825778, 0.052],
            [-0.004329897291650503, 0.2792816813618193, 0.15988849854085208, 0.003],
        ],
        5,
        paint(0x57372e, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.024484393051037185, -0.143, 0.1339338544096603, 0.009],
            [-0.0028774683880709324, -0.014, 0.11896141205767115, 0.036],
            [-0.023391693141406968, 0.07, 0.10104131729166632, 0.041],
            [-0.06741582481462377, 0.161, 0.11334975440933108, 0.052],
            [-0.0778282944597917, 0.29911884967470803, 0.11864279330132106, 0.003],
        ],
        5,
        paint(0x381f2a, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.07049999999999997, -0.143, 0.11777945491468367, 0.009],
            [-0.07481571532664576, -0.014, 0.08918191872115457, 0.036],
            [-0.07111466879991042, 0.07, 0.05904436632631842, 0.041],
            [-0.11700306032186537, 0.161, 0.03852413198008011, 0.052],
            [-0.11490996768505146, 0.29222947341949745, 0.021882806508328932, 0.003],
        ],
        5,
        paint(0x57372e, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.13249665953081305, -0.143, 0.04651473949229097, 0.009],
            [-0.11174685757982575, -0.014, 0.017673214468386492, 0.036],
            [-0.08556230057542892, 0.07, -0.010580099848151264, 0.041],
            [-0.11184326356033532, 0.161, -0.05432735995068612, 0.052],
            [-0.0982239899484383, 0.2618371683128888, -0.08511638865021469, 0.003],
        ],
        5,
        paint(0x381f2a, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.13249665953081308, -0.143, -0.046514739492290944, 0.009],
            [-0.09639040324342095, -0.014, -0.0621049832500398, 0.036],
            [-0.05997438099265568, 0.07, -0.07525401971895886, 0.041],
            [-0.05435076077950692, 0.161, -0.12175847637917533, 0.052],
            [-0.03557791567689962, 0.2221628316871112, -0.15228867959603334, 0.003],
        ],
        5,
        paint(0x57372e, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.07050000000000006, -0.143, -0.11777945491468364, 0.009],
            [-0.035931807969414566, -0.014, -0.11282356908576684, 0.036],
            [-0.006323782002419806, 0.07, -0.10471574740799758, 0.041],
            [0.028573067011474856, 0.161, -0.1322174485151151, 0.052],
            [0.04371546074434928, 0.19177052658050256, -0.148203404858721, 0.003],
        ],
        5,
        paint(0x381f2a, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.024484393051037123, -0.143, -0.13393385440966032, 0.009],
            [0.0413396795910445, -0.014, -0.11075075305196386, 0.036],
            [0.05028578486775673, 0.07, -0.08517981309893533, 0.041],
            [0.09812723919352002, 0.161, -0.08081040705757174, 0.052],
            [0.10255388724008879, 0.18488115032529193, -0.07477210989063741, 0.003],
        ],
        5,
        paint(0x57372e, 0.18, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.10801226647977585, -0.143, -0.0874191149173694, 0.009],
            [0.0992678716314919, -0.014, -0.05685642880763137, 0.036],
            [0.08336607413406266, 0.07, -0.025787297572707486, 0.041],
            [0.12176658559413073, 0.161, 0.008408721969844185, 0.052],
            [0.11340621013669129, 0.20471831863818069, 0.03364588629471228, 0.003],
        ],
        5,
        paint(0x381f2a, 0.18, false),
    );

    // Stream
    round_sweep(
        m,
        5,
        &[[-0.107, 0.088, 0.107, 0.03649], [-0.123, 0.041999999999999996, 0.107, 0.015], [-0.095, 0., 0.107, 0.]],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        52,
        &[
            [-0.08400000000000002, -0.015039999999999998, -0.02800000000000001, 0.02403],
            [-0.10000000000000002, 0.03096, -0.02800000000000001, 0.015],
            [-0.07200000000000002, 0.07296, -0.02800000000000001, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        53,
        &[
            [-0.11099999999999999, 0.03308, 0.03699999999999999, 0.00979],
            [-0.127, -0.012920000000000001, 0.03699999999999999, 0.015],
            [-0.09899999999999999, -0.05492, 0.03699999999999999, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        5,
        &[[-0.107, -0.013000000000000012, 0.017, 0.03649], [-0.123, -0.05900000000000001, 0.017, 0.015], [-0.095, -0.101, 0.017, 0.]],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        55,
        &[
            [-0.08400000000000002, -0.057460000000000004, -0.027999999999999997, 0.02403],
            [-0.10000000000000002, -0.011460000000000005, -0.027999999999999997, 0.015],
            [-0.07200000000000002, 0.03053999999999999, -0.027999999999999997, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        56,
        &[
            [-0.11099999999999999, 0.016920000000000004, 0.037, 0.00979],
            [-0.127, -0.029079999999999995, 0.037, 0.015],
            [-0.09899999999999999, -0.07107999999999999, 0.037, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        5,
        &[[-0.107, -0.11400000000000002, -0.073, 0.03649], [-0.123, -0.16000000000000003, -0.073, 0.015], [-0.095, -0.202, -0.073, 0.]],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        58,
        &[
            [-0.08400000000000002, -0.09988000000000002, -0.027999999999999997, 0.02403],
            [-0.10000000000000002, -0.053880000000000025, -0.027999999999999997, 0.015],
            [-0.07200000000000002, -0.01188000000000003, -0.027999999999999997, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );
    round_sweep(
        m,
        59,
        &[
            [-0.11099999999999999, 0.0007600000000000384, 0.037, 0.00979],
            [-0.127, -0.04523999999999996, 0.037, 0.015],
            [-0.09899999999999999, -0.08723999999999996, 0.037, 0.],
        ],
        5,
        paint(0xa3132b, 0.47, false),
    );

    // Thorn
    m.sweep(
        2,
        &[
            [0.076, -0.016, 0., 0.041, 0.026],
            [0.053, 0.051, 0., 0.069, 0.059],
            [0.027, 0.128, 0., 0.096, 0.088],
            [-0.009, 0.211, 0., 0.066, 0.081],
        ],
        8,
        paint(0xfff2d2, 0.39, true),
    );
    round_sweep(
        m,
        2,
        &[[0.044, 0.132, -0.086, 0.002], [0.092, 0.1, -0.068, 0.018], [0.127, 0.085, -0.023, 0.008]],
        6,
        paint(0x30122f, 0.19, false),
    );
    round_sweep(
        m,
        2,
        &[[0.063, 0.117, -0.088, 0.001], [0.102, 0.099, -0.074, 0.009], [0.13, 0.088, -0.029, 0.003]],
        6,
        paint(0xff2b6a, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.102, 0.105, 0., 0.011], [0.127, 0.07, 0., 0.012], [0.14, 0.064, 0., 0.006]],
        6,
        Paint { material: Some(MASK), ..paint(0xffebca, 0.27, false) },
    );
    line(m, 2, 0x721634, 0.004, &[[0.102, 0.04, -0.039], [0.119, 0.035, -0.019], [0.124, 0.036, 0.]], 0., 6);
    line(
        m,
        2,
        0x773754,
        0.0025,
        &[[0.086, 0.113, -0.078], [0.072, 0.149, -0.084], [0.077, 0.161, -0.073], [0.039, 0.19, -0.075]],
        0.,
        6,
    );
    m.sweep(
        2,
        &[
            [0.043, 0.209, -0.043, 0.032, f64::NAN],
            [0.040812499999999995, 0.19143749999999998, -0.063625, 0.031124999999999993, 0.031124999999999993],
            [0.033, 0.167, -0.086, 0.029, f64::NAN],
            [0.011875, 0.143375, -0.095625, 0.024125, 0.024125],
            [-0.012, 0.112, -0.1, 0.019, f64::NAN],
            [-0.033625, 0.06406250000000001, -0.09918750000000001, 0.01675, 0.01675],
            [-0.044, 0.008, -0.101, 0.014, f64::NAN],
            [-0.023499999999999997, -0.0585, -0.11856249999999999, 0.0066875, 0.0066875],
            [0.0010000000000000009, -0.112, -0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x522744, 0.14, false) },
    );
    m.sweep(
        2,
        &[
            [-0.0040000000000000036, 0.209, -0.043, 0.032, f64::NAN],
            [-0.006187500000000002, 0.19143749999999998, -0.063625, 0.031124999999999993, 0.031124999999999993],
            [-0.013999999999999999, 0.167, -0.086, 0.029, f64::NAN],
            [-0.035124999999999997, 0.143375, -0.095625, 0.024125, 0.024125],
            [-0.059, 0.112, -0.1, 0.019, f64::NAN],
            [-0.08062499999999999, 0.06406250000000001, -0.09918750000000001, 0.01675, 0.01675],
            [-0.091, 0.008, -0.101, 0.014, f64::NAN],
            [-0.07050000000000001, -0.0585, -0.11856249999999999, 0.0066875, 0.0066875],
            [-0.046, -0.112, -0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x25132e, 0.14, false) },
    );
    m.sweep(
        2,
        &[
            [-0.051000000000000004, 0.209, -0.043, 0.032, f64::NAN],
            [-0.0531875, 0.19143749999999998, -0.063625, 0.031124999999999993, 0.031124999999999993],
            [-0.061, 0.167, -0.086, 0.029, f64::NAN],
            [-0.082125, 0.143375, -0.095625, 0.024125, 0.024125],
            [-0.106, 0.112, -0.1, 0.019, f64::NAN],
            [-0.127625, 0.06406250000000001, -0.09918750000000001, 0.01675, 0.01675],
            [-0.138, 0.008, -0.101, 0.014, f64::NAN],
            [-0.11750000000000001, -0.0585, -0.11856249999999999, 0.0066875, 0.0066875],
            [-0.093, -0.112, -0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x25132e, 0.14, false) },
    );
    line(m, 2, 0xa3132b, 0.005, &[[0.099, 0.082, -0.061], [0.095, 0.048, -0.046], [0.084, 0.038, -0.036]], 0., 6);
    line(m, 2, 0xa3132b, 0.004, &[[0.074, 0.059, -0.058], [0.082, 0.039, -0.04]], 0., 6);
    shred(m, 3, 0x251a32, [-0.155, 0.062, -0.01], 0.419, 0.054, -1.);
    shred(m, 3, 0x5f254b, [-0.11499999999999999, 0.062, -0.038], 0.384, 0.054, -1.);
    shred(m, 3, 0x251a32, [-0.075, 0.062, -0.066], 0.349, 0.054, -1.);
    shred(m, 3, 0x5f254b, [-0.035, 0.062, -0.094], 0.314, 0.054, -1.);
    round_sweep(
        m,
        2,
        &[
            [0.004, 0.178, -0.043, 0.036],
            [-0.104, 0.24, -0.136, 0.036],
            [-0.13799999999999998, 0.289, -0.166, 0.026],
            [-0.19, 0.321, -0.18, 0.023],
            [-0.209, 0.41, -0.202, 0.017],
            [-0.17099999999999999, 0.472, -0.241, 0.002],
        ],
        8,
        paint(0x57372e, 0.19, true),
    );
    round_sweep(
        m,
        2,
        &[[-0.119, 0.302, -0.166, 0.024], [-0.095, 0.367, -0.204, 0.018], [-0.11699999999999999, 0.422, -0.207, 0.]],
        6,
        paint(0x57372e, 0., true),
    );
    round_sweep(
        m,
        2,
        &[[-0.177, 0.318, -0.184, 0.024], [-0.271, 0.37, -0.185, 0.018], [-0.32699999999999996, 0.447, -0.178, 0.001]],
        6,
        paint(0x57372e, 0., true),
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, -0.071, 0.051],
            [-0.17755691566172246, -0.041216712382242726, -0.16, 0.042],
            [-0.31150336081003943, -0.09585281949358773, -0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[
            [-0.014, 0.016, -0.071],
            [-0.17755691566172246, -0.041216712382242726, -0.209],
            [-0.31150336081003943, -0.09585281949358773, -0.195],
        ],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, -0.071, 0.051],
            [-0.20710469318623229, 0.019116270064041894, -0.16, 0.042],
            [-0.36334156699339, 0.04445644200939976, -0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[
            [-0.014, 0.016, -0.071],
            [-0.20710469318623229, 0.019116270064041894, -0.209],
            [-0.36334156699339, 0.04445644200939976, -0.195],
        ],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, -0.071, 0.051],
            [-0.20710469318623229, 0.0840837299359581, -0.16, 0.042],
            [-0.36334156699339, 0.19554355799060025, -0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[
            [-0.014, 0.016, -0.071],
            [-0.20710469318623229, 0.0840837299359581, -0.209],
            [-0.36334156699339, 0.19554355799060025, -0.195],
        ],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, -0.071, 0.051],
            [-0.17755691566172246, 0.1444167123822427, -0.16, 0.042],
            [-0.31150336081003943, 0.3358528194935877, -0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[
            [-0.014, 0.016, -0.071],
            [-0.17755691566172246, 0.1444167123822427, -0.209],
            [-0.31150336081003943, 0.3358528194935877, -0.195],
        ],
        0.62,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.044, 0.132, 0.086, 0.002], [0.092, 0.1, 0.068, 0.018], [0.127, 0.085, 0.023, 0.008]],
        6,
        paint(0x30122f, 0.19, false),
    );
    round_sweep(
        m,
        2,
        &[[0.063, 0.117, 0.088, 0.001], [0.102, 0.099, 0.074, 0.009], [0.13, 0.088, 0.029, 0.003]],
        6,
        paint(0xff2b6a, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.102, 0.105, 0., 0.011], [0.127, 0.07, 0., 0.012], [0.14, 0.064, 0., 0.006]],
        6,
        Paint { material: Some(MASK), ..paint(0xffebca, 0.27, false) },
    );
    line(m, 2, 0x721634, 0.004, &[[0.102, 0.04, 0.039], [0.119, 0.035, 0.019], [0.124, 0.036, 0.]], 0., 6);
    line(m, 2, 0x773754, 0.0025, &[[0.086, 0.113, 0.078], [0.072, 0.149, 0.084], [0.077, 0.161, 0.073], [0.039, 0.19, 0.075]], 0., 6);
    m.sweep(
        2,
        &[
            [0.043, 0.209, 0.043, 0.032, f64::NAN],
            [0.040812499999999995, 0.19143749999999998, 0.063625, 0.031124999999999993, 0.031124999999999993],
            [0.033, 0.167, 0.086, 0.029, f64::NAN],
            [0.011875, 0.143375, 0.095625, 0.024125, 0.024125],
            [-0.012, 0.112, 0.1, 0.019, f64::NAN],
            [-0.033625, 0.06406250000000001, 0.09918750000000001, 0.01675, 0.01675],
            [-0.044, 0.008, 0.101, 0.014, f64::NAN],
            [-0.023499999999999997, -0.0585, 0.11856249999999999, 0.0066875, 0.0066875],
            [0.0010000000000000009, -0.112, 0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x522744, 0.14, false) },
    );
    m.sweep(
        2,
        &[
            [-0.0040000000000000036, 0.209, 0.043, 0.032, f64::NAN],
            [-0.006187500000000002, 0.19143749999999998, 0.063625, 0.031124999999999993, 0.031124999999999993],
            [-0.013999999999999999, 0.167, 0.086, 0.029, f64::NAN],
            [-0.035124999999999997, 0.143375, 0.095625, 0.024125, 0.024125],
            [-0.059, 0.112, 0.1, 0.019, f64::NAN],
            [-0.08062499999999999, 0.06406250000000001, 0.09918750000000001, 0.01675, 0.01675],
            [-0.091, 0.008, 0.101, 0.014, f64::NAN],
            [-0.07050000000000001, -0.0585, 0.11856249999999999, 0.0066875, 0.0066875],
            [-0.046, -0.112, 0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x25132e, 0.14, false) },
    );
    m.sweep(
        2,
        &[
            [-0.051000000000000004, 0.209, 0.043, 0.032, f64::NAN],
            [-0.0531875, 0.19143749999999998, 0.063625, 0.031124999999999993, 0.031124999999999993],
            [-0.061, 0.167, 0.086, 0.029, f64::NAN],
            [-0.082125, 0.143375, 0.095625, 0.024125, 0.024125],
            [-0.106, 0.112, 0.1, 0.019, f64::NAN],
            [-0.127625, 0.06406250000000001, 0.09918750000000001, 0.01675, 0.01675],
            [-0.138, 0.008, 0.101, 0.014, f64::NAN],
            [-0.11750000000000001, -0.0585, 0.11856249999999999, 0.0066875, 0.0066875],
            [-0.093, -0.112, 0.136, 0., f64::NAN],
        ],
        7,
        Paint { material: Some(HAIR), ..paint(0x25132e, 0.14, false) },
    );
    line(m, 2, 0xa3132b, 0.005, &[[0.099, 0.082, 0.061], [0.095, 0.048, 0.046], [0.084, 0.038, 0.036]], 0., 6);
    line(m, 2, 0xa3132b, 0.004, &[[0.074, 0.059, 0.058], [0.082, 0.039, 0.04]], 0., 6);
    shred(m, 3, 0x251a32, [-0.155, 0.062, 0.01], 0.419, 0.054, 1.);
    shred(m, 3, 0x5f254b, [-0.11499999999999999, 0.062, 0.038], 0.384, 0.054, 1.);
    shred(m, 3, 0x251a32, [-0.075, 0.062, 0.066], 0.349, 0.054, 1.);
    shred(m, 3, 0x5f254b, [-0.035, 0.062, 0.094], 0.314, 0.054, 1.);
    round_sweep(
        m,
        2,
        &[
            [0.004, 0.178, 0.043, 0.036],
            [-0.017, 0.24, 0.136, 0.036],
            [-0.051, 0.289, 0.166, 0.026],
            [-0.103, 0.321, 0.18, 0.023],
            [-0.122, 0.41, 0.202, 0.017],
            [-0.084, 0.472, 0.241, 0.002],
        ],
        8,
        paint(0x57372e, 0.19, true),
    );
    round_sweep(
        m,
        2,
        &[[-0.032, 0.302, 0.166, 0.024], [-0.008, 0.367, 0.204, 0.018], [-0.03, 0.422, 0.207, 0.]],
        6,
        paint(0x57372e, 0., true),
    );
    round_sweep(
        m,
        2,
        &[[-0.09, 0.318, 0.184, 0.024], [-0.184, 0.37, 0.185, 0.018], [-0.24, 0.447, 0.178, 0.001]],
        6,
        paint(0x57372e, 0., true),
    );
    rosette(m, 2, [-0.162, 0.365, 0.226], 0.047, 0xeb1644);
    rosette(m, 2, [-0.221, 0.428, 0.209], 0.028, 0xff7399);
    rosette(m, 2, [-0.043, 0.225, 0.181], 0.031, 0xf75384);
    line(
        m,
        2,
        0xa66a32,
        0.006,
        &[[0.036, 0.237, 0.168], [-0.051, 0.301, 0.193], [-0.088, 0.371, 0.208], [-0.143, 0.387, 0.191]],
        0.71,
        6,
    );
    rosette(m, 2, [-0.056, 0.289, 0.21], 0.032, 0xfff2d2);
    rosette(m, 2, [-0.092, 0.403, 0.239], 0.03, 0xeb1644);
    round_sweep(
        m,
        2,
        &[
            [0.004, 0.178, 0.043, 0.036],
            [0.12399999999999999, 0.24, 0.136, 0.036],
            [0.09, 0.289, 0.166, 0.026],
            [0.03799999999999999, 0.321, 0.18, 0.023],
            [0.01899999999999999, 0.41, 0.202, 0.017],
            [0.05699999999999998, 0.472, 0.241, 0.002],
        ],
        8,
        paint(0x57372e, 0.19, true),
    );
    round_sweep(
        m,
        2,
        &[
            [0.10899999999999999, 0.302, 0.166, 0.024],
            [0.13299999999999998, 0.367, 0.204, 0.018],
            [0.11099999999999999, 0.422, 0.207, 0.],
        ],
        6,
        paint(0x57372e, 0., true),
    );
    round_sweep(
        m,
        2,
        &[[0.05099999999999999, 0.318, 0.184, 0.024], [-0.04300000000000001, 0.37, 0.185, 0.018], [-0.099, 0.447, 0.178, 0.001]],
        6,
        paint(0x57372e, 0., true),
    );
    rosette(m, 2, [-0.02100000000000002, 0.365, 0.226], 0.047, 0xeb1644);
    rosette(m, 2, [-0.08000000000000002, 0.428, 0.209], 0.028, 0xff7399);
    rosette(m, 2, [0.09799999999999999, 0.225, 0.181], 0.031, 0xf75384);
    line(
        m,
        2,
        0xa66a32,
        0.006,
        &[[0.177, 0.237, 0.168], [0.09, 0.301, 0.193], [0.05299999999999999, 0.371, 0.208], [-0.0020000000000000018, 0.387, 0.191]],
        0.71,
        6,
    );
    rosette(m, 2, [0.08499999999999999, 0.289, 0.21], 0.032, 0xfff2d2);
    rosette(m, 2, [0.04899999999999999, 0.403, 0.239], 0.03, 0xeb1644);
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, 0.071, 0.051],
            [-0.17755691566172246, -0.041216712382242726, 0.16, 0.042],
            [-0.31150336081003943, -0.09585281949358773, 0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[
            [-0.014, 0.016, 0.071],
            [-0.17755691566172246, -0.041216712382242726, 0.209],
            [-0.31150336081003943, -0.09585281949358773, 0.195],
        ],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, 0.071, 0.051],
            [-0.20710469318623229, 0.019116270064041894, 0.16, 0.042],
            [-0.36334156699339, 0.04445644200939976, 0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[[-0.014, 0.016, 0.071], [-0.20710469318623229, 0.019116270064041894, 0.209], [-0.36334156699339, 0.04445644200939976, 0.195]],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, 0.071, 0.051],
            [-0.20710469318623229, 0.0840837299359581, 0.16, 0.042],
            [-0.36334156699339, 0.19554355799060025, 0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[[-0.014, 0.016, 0.071], [-0.20710469318623229, 0.0840837299359581, 0.209], [-0.36334156699339, 0.19554355799060025, 0.195]],
        0.62,
        6,
    );
    round_sweep(
        m,
        4,
        &[
            [-0.014, 0.016, 0.071, 0.051],
            [-0.17755691566172246, 0.1444167123822427, 0.16, 0.042],
            [-0.31150336081003943, 0.3358528194935877, 0.194, 0.001],
        ],
        7,
        paint(0x326847, 0.33, true),
    );
    line(
        m,
        4,
        0xebb24e,
        0.005,
        &[[-0.014, 0.016, 0.071], [-0.17755691566172246, 0.1444167123822427, 0.209], [-0.31150336081003943, 0.3358528194935877, 0.195]],
        0.62,
        6,
    );
    round_sweep(
        m,
        9,
        &[
            [-0.184, 0., 0., 0.008],
            [0.021, 0., 0., 0.021],
            [0.24, -0.022, 0., 0.02],
            [0.467, 0.003, 0., 0.05],
            [0.521, 0.058, 0., 0.018],
        ],
        7,
        paint(0x57372e, 0.32, true),
    );
    round_sweep(
        m,
        9,
        &[
            [0.349, 0., 0., 0.033],
            [0.47, -0.025, 0., 0.059],
            [0.46, -0.145, 0., 0.041],
            [0.39, -0.246, 0., 0.025],
            [0.284, -0.298, 0., 0.001],
        ],
        7,
        paint(0x326847, 0.6, true),
    );
    round_sweep(
        m,
        9,
        &[
            [0.33, 0.018, 0.034, 0.014],
            [0.409, -0.05, 0.054, 0.013],
            [0.404, -0.136, 0.034, 0.009],
            [0.361, -0.222, 0.022, 0.006],
            [0.284, -0.298, 0., 0.001],
        ],
        6,
        paint(0xeb1644, 2., false),
    );
    round_sweep(
        m,
        9,
        &[[0.129, -0.014, 0., 0.016], [0.15, 0.044, 0., 0.01], [0.139, 0.068, 0., 0.001]],
        6,
        paint(0xebb24e, 0.52, true),
    );
    round_sweep(
        m,
        9,
        &[[0.199, -0.014, 0., 0.016], [0.22, 0.044, 0., 0.01], [0.20900000000000002, 0.068, 0., 0.001]],
        6,
        paint(0xebb24e, 0.52, true),
    );
    round_sweep(
        m,
        9,
        &[[0.269, -0.014, 0., 0.016], [0.29000000000000004, 0.044, 0., 0.01], [0.279, 0.068, 0., 0.001]],
        6,
        paint(0xebb24e, 0.52, true),
    );
    round_sweep(
        m,
        9,
        &[[0.339, -0.014, 0., 0.016], [0.36000000000000004, 0.044, 0., 0.01], [0.34900000000000003, 0.068, 0., 0.001]],
        6,
        paint(0xebb24e, 0.52, true),
    );
    round_sweep(
        m,
        9,
        &[[0.40900000000000003, -0.014, 0., 0.016], [0.43000000000000005, 0.044, 0., 0.01], [0.41900000000000004, 0.068, 0., 0.001]],
        6,
        paint(0xebb24e, 0.52, true),
    );
    rosette(m, 9, [0.456, -0.044, 0.05], 0.059, 0xeb1644);
    round_sweep(
        m,
        9,
        &[[0.431, 0., 0., 0.039], [0.507, 0.046, 0., 0.042], [0.594, 0.041, 0., 0.031], [0.684, -0.026, 0., 0.001]],
        5,
        paint(0x57372e, 0.54, true),
    );
    line(m, 9, 0xeb1644, 0.006, &[[0.507, 0.013, 0.018], [0.59, 0.014, 0.016], [0.684, -0.026, 0.]], 2., 6);
}

#[rustfmt::skip]
fn ronin(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.835, 0.057, 0.];
    r.joint("knuckles1", 9, [0., 0., 0.]);
    r.bones[22].scale = 0.8;
    r.joint("knuckle1_0", 22, [0.031, 0.018, 0.029]);
    r.joint("middle1_0", 23, [0., -0.033, 0.002]);
    r.joint("distal1_0", 24, [0., -0.016, -0.025]);
    r.joint("knuckle1_1", 22, [0.009999999999999998, 0.018, 0.029]);
    r.joint("middle1_1", 26, [0., -0.033, 0.002]);
    r.joint("distal1_1", 27, [0., -0.016, -0.025]);
    r.joint("knuckle1_2", 22, [-0.011000000000000003, 0.018, 0.029]);
    r.joint("middle1_2", 29, [0., -0.033, 0.002]);
    r.joint("distal1_2", 30, [0., -0.016, -0.025]);
    r.joint("knuckle1_3", 22, [-0.032, 0.018, 0.029]);
    r.joint("middle1_3", 32, [0., -0.033, 0.002]);
    r.joint("distal1_3", 33, [0., -0.016, -0.025]);
    r.joint("thumb1", 22, [0.024, 0.016, -0.014]);
    r.joint("thumbTip1", 35, [0.006, -0.022, -0.017]);
    r.joint("knuckles-1", 13, [0., 0., 0.]);
    r.bones[37].scale = 0.8;
    r.joint("knuckle-1_0", 37, [0.031, 0.018, -0.029]);
    r.joint("middle-1_0", 38, [0., -0.033, -0.002]);
    r.joint("distal-1_0", 39, [0., -0.016, 0.025]);
    r.joint("knuckle-1_1", 37, [0.009999999999999998, 0.018, -0.029]);
    r.joint("middle-1_1", 41, [0., -0.033, -0.002]);
    r.joint("distal-1_1", 42, [0., -0.016, 0.025]);
    r.joint("knuckle-1_2", 37, [-0.011000000000000003, 0.018, -0.029]);
    r.joint("middle-1_2", 44, [0., -0.033, -0.002]);
    r.joint("distal-1_2", 45, [0., -0.016, 0.025]);
    r.joint("knuckle-1_3", 37, [-0.032, 0.018, -0.029]);
    r.joint("middle-1_3", 47, [0., -0.033, -0.002]);
    r.joint("distal-1_3", 48, [0., -0.016, 0.025]);
    r.joint("thumb-1", 37, [0.024, 0.016, 0.014]);
    r.joint("thumbTip-1", 50, [0.006, -0.022, 0.017]);
    r.joint("mantle1", 4, [-0.1125, -0.103, 0.]);
    r.bones[52].flex = Some([1., 0.421, 1.]);
    r.joint("mantle2", 52, [-0.1125, -0.103, 0.]);
    r.bones[53].flex = Some([2., 0.482, 1.]);
    r.joint("mantle3", 53, [-0.1125, -0.103, 0.]);
    r.bones[54].flex = Some([3., 0.5429999999999999, 1.]);

    // hips
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 32, steps: 4, gloss: 0.17, crease: 37., pleats: 9., amplitude: 0.024, ..Profile::new(0, 0x5048aa, CLOTH) },
        &[[0., 10., 0., 90., 67., 0.], [0., 24., 0., 86., 64., 0.], [0., 43., 0., 82., 63., 0.], [0., 57., 0., 76., 59., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 23., 0., 88., 68., 0.], [0., 28., 0., 87., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 41., 0., 84., 68., 0.], [0., 46., 0., 83., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0, 17],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0x5048aa, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., -16., 14., 6., 0.], [91., -52., -34., 13., 4., 0.], [104., -112., -40., 18., 4., 0.]],
    );
    surface(
        m,
        0,
        &[0, 14],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0x5048aa, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., 16., 14., 6., 0.], [91., -52., 34., 13., 4., 0.], [104., -112., 40., 18., 4., 0.]],
    );

    // torso
    surface(
        m,
        1,
        &[1, 21, 2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.46, joints: &[[0.1, 0.62, 1.], [0.62, 1., 2.]], ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., 155., 0., 80., 52., 0.], [3., 201., 0., 54., 49., 0.], [15., 235., 0., 40., 41., 0.], [23., 277., 0., 43., 42., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 248., 0., 44., 44., 0.], [11., 231., 0., 51., 50., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 232., 0., 50., 50., 0.], [11., 215., 0., 57., 56., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0xa66a32, STEEL)
        },
        &[[12., 216., 0., 56., 56., 0.], [11., 199., 0., 63., 62., 0.]],
    );
    surface(
        m,
        1,
        &[0, 20, 1],
        Loft,
        Profile {
            sides: 20,
            steps: 4,
            gloss: 0.24,
            joints: &[[0.01, 0.26, 1.], [0.26, 0.62, 2.]],
            bevel: 0.21,
            ..Profile::new(0, 0x171526, CLOTH)
        },
        &[
            [0., -87., 0., 89., 66., 0.],
            [0., -25., 0., 78., 58., 0.],
            [0., 35., 0., 71., 55., 0.],
            [0., 103., 0., 96., 64., 0.],
            [0., 162., 0., 126., 72., 0.],
            [0., 191., 0., 112., 65., 0.],
            [0., 211., 0., 46., 40., 0.],
        ],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 44., 0., 80., 61., 0.], [2., 18., 0., 84., 65., 0.], [0., -6., 0., 81., 64., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 74., 0., 89., 67., 0.], [2., 48., 0., 93., 71., 0.], [0., 24., 0., 90., 70., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 104., 0., 98., 73., 0.], [2., 78., 0., 102., 77., 0.], [0., 54., 0., 99., 76., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 134., 0., 107., 79., 0.], [2., 108., 0., 111., 83., 0.], [0., 84., 0., 108., 82., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 28, steps: 4, gloss: 0.71, bevel: 0.38, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[
            [4., 92., 0., 97., 78., 0.],
            [6., 121., 0., 118., 88., 0.],
            [5., 158., 0., 132., 83., 0.],
            [0., 187., 0., 119., 69., 0.],
            [0., 204., 0., 62., 52., 0.],
        ],
    );

    // scarf
    rig::begin_mesh();
    profile(
        Ribbon,
        Profile {
            sides: 72,
            steps: 6,
            gloss: 0.08,
            crease: 85.,
            joints: &[[0.03, 0.35, 1.], [0.35, 0.67, 2.], [0.67, 1., 3.]],
            thickness: 0.004,
            pleats: 4.35,
            amplitude: 0.016,
            ..Profile::new(0, 0x473c73, CLOTH)
        },
        &[
            [31., 12., 0., 115., 49., 0.2],
            [-25., -37., 0., 145., 46., -0.5],
            [-110., -110.2, -10., 174., 43., 0.32],
            [-235., -212.8, -35., 209., 65., 1.8],
            [-365., -288.8, -46., 242., 79., 2.3],
            [-500., -380., -28., 278., 66., 1.6],
        ],
    );
    let mut p = finish();
    cloak(&mut p, 0.5, 0x473c73, 0x15112b);
    attach(m, p, 4, &[4, 52, 53, 54]);

    // arm
    surface(
        m,
        6,
        &[1, 6, 7, 8, 9],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.16,
            joints: &[[0., 0.245, 1.], [0.37, 0.62, 2.], [0.79, 0.94, 3.], [0.94, 1., 4.]],
            bevel: 0.16,
            ..Profile::new(0, 0x171526, CLOTH)
        },
        &[
            [0., 33., -66., 18.46, 25.56, 0.],
            [-6., 27., -29., 33.37, 44.73, 0.],
            [-8., 6., 0., 44.02, 48.28, 0.1],
            [-2., -38., 6., 41.89, 48.28, 0.12],
            [4., -76.5, 3., 36.21, 43.31, 0.07],
            [9., -107.1, 0., 35.5, 48.28, -0.13],
            [1., -144.5, 0., 29.11, 34.08, 0.],
            [-4., -170., 0., 27.69, 26.98, 0.],
            [3., -196.18, 5., 32.66, 35.5, 0.13],
            [10., -222.36, 6., 33.37, 37.63, 0.12],
            [9., -253.16, 0., 31.24, 34.08, 0.08],
            [2., -293.2, 0., 22.01, 24.14, 0.],
            [0., -324., 0., 19.88, 20.59, 0.],
            [0., -336., 0., 17.75, 16.33, 0.],
        ],
    );
    surface(
        m,
        6,
        &[1, 6],
        Shell,
        Profile {
            sides: 15,
            gloss: 0.63,
            axis: [1., 0., 0.],
            joints: &[[0., 0.92, 1.]],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0x1a2045, LACQUER)
        },
        &[[0., 63., 22., 58.52, 34.65, 0.], [0., 39., 22., 77., 62.37, 0.], [0., 6., 22., 84.7, 73.92, 0.]],
    );
    surface(
        m,
        6,
        &[1, 6],
        Loft,
        Profile { sides: 16, gloss: 0.56, joints: &[[0.1, 0.91, 1.]], bevel: 0.34, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[
            [0., 75., 0., 20.79, 29.26, 0.],
            [0., 59., 0., 42.35, 57.75, 0.],
            [0., 35., 0., 50.05, 69.3, 0.],
            [0., 14., 0., 43.89, 64.68, 0.],
        ],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., 11., 22., 84.7, 74.69, 0.], [0., 5., 22., 84.7, 76.23, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 27., 31., 56.24, 33.3, 0.], [0., 3., 31., 74., 59.94, 0.], [0., -30., 31., 81.4, 71.04, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., -25., 31., 81.4, 71.78, 0.], [0., -31., 31., 81.4, 73.26, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., -9., 40., 53.96, 31.95, 0.], [0., -33., 40., 71., 57.51, 0.], [0., -66., 40., 78.1, 68.16, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xb5bada, BRASS)
        },
        &[[0., -61., 40., 78.1, 68.87, 0.], [0., -67., 40., 78.1, 70.29, 0.]],
    );

    // elbow
    surface(
        m,
        7,
        &[7],
        Loft,
        Profile { steps: 4, gloss: 0.74, bevel: 0.38, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[0., -18., 0., 39., 45., 0.], [5., -49., 0., 44., 48., 0.], [0., -119., 0., 32., 35., 0.], [0., -134., 0., 29., 32., 0.]],
    );

    // weapon
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-133., 0., 0., 15., 15., 0.], [83., 0., 0., 16., 16., 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Loft,
        Profile { sides: 20, steps: 1, gloss: 0.9, ..Profile::new(0, 0xb5bada, STEEL) },
        &[[68., 0., 0., 43., 43., 0.], [78., 0., 0., 43., 43., 0.]],
    );
    surface(
        m,
        9,
        &[9],
        Blade,
        Profile { sides: 20, steps: 4, gloss: 0.94, crease: 12., axis: [0., 1., 0.], ..Profile::new(0, 0xb5bada, STEEL) },
        &[
            [77., 0., 0., 19., 6., 0.],
            [340., -2., 0., 18., 5., 0.],
            [640., 14., 0., 16., 5., 0.],
            [766., 28., 0., 13., 4., 0.],
            [835., 57., 0., 0.4, 0.3, 0.],
        ],
    );

    // knuckles1
    surface(
        m,
        22,
        &[22],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0x171526, LACQUER) },
        &[[-44., 14., 14., 13., 16., 0.], [-19., 23., 19., 21., 20., 0.], [23., 24., 19., 23., 21., 0.], [44., 18., 19., 13., 13., 0.]],
    );

    // knuckle1_0
    surface(
        m,
        23,
        &[23, 24, 25],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., -11., 11.5, 11.5, 0.],
            [0., 0., 4., 12.88, 11.5, 0.],
            [0., -21., 7., 11.5, 11.5, 0.],
            [0., -36., 1., 11.5, 11.5, 0.],
            [1., -47., -17., 11.5, 10.695, 0.],
            [2., -46., -34., 9.89, 8.74, 0.],
            [2., -38., -49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle1_1
    surface(
        m,
        26,
        &[26, 27, 28],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., -11., 10.7, 10.7, 0.],
            [0., 0., 4., 11.984, 10.7, 0.],
            [0., -21., 7., 10.7, 10.7, 0.],
            [0., -36., 1., 10.7, 10.7, 0.],
            [1., -47., -17., 10.7, 9.951, 0.],
            [2., -46., -34., 9.202, 8.132, 0.],
            [2., -38., -49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle1_2
    surface(
        m,
        29,
        &[29, 30, 31],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., -11., 9.9, 9.9, 0.],
            [0., 0., 4., 11.088, 9.9, 0.],
            [0., -21., 7., 9.9, 9.9, 0.],
            [0., -36., 1., 9.9, 9.9, 0.],
            [1., -47., -17., 9.9, 9.207, 0.],
            [2., -46., -34., 8.514, 7.524, 0.],
            [2., -38., -49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle1_3
    surface(
        m,
        32,
        &[32, 33, 34],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., -11., 9.1, 9.1, 0.],
            [0., 0., 4., 10.192, 9.1, 0.],
            [0., -21., 7., 9.1, 9.1, 0.],
            [0., -36., 1., 9.1, 9.1, 0.],
            [1., -47., -17., 9.1, 8.463, 0.],
            [2., -46., -34., 7.826, 6.916, 0.],
            [2., -38., -49., 4.732, 5.278, 0.],
        ],
    );

    // thumb1
    surface(
        m,
        35,
        &[35, 36],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0x171526, LACQUER) },
        &[
            [-27., 11., 18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., -11., 14., 15., 0.],
            [20., -21., -14., 12., 13., 0.],
            [8., -35., -12., 11., 10., 0.],
            [-2., -38., -10., 7., 8., 0.],
        ],
    );

    // offArm
    surface(
        m,
        11,
        &[1, 11, 12, 13, 13],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.16,
            joints: &[[0., 0.245, 1.], [0.37, 0.62, 2.], [0.79, 0.94, 3.], [0.94, 1., 4.]],
            bevel: 0.16,
            ..Profile::new(0, 0x171526, CLOTH)
        },
        &[
            [0., 33., 66., 18.46, 25.56, 0.],
            [-6., 27., 29., 33.37, 44.73, 0.],
            [-8., 6., 0., 44.02, 48.28, -0.1],
            [-2., -38., -6., 41.89, 48.28, -0.12],
            [4., -76.5, -3., 36.21, 43.31, -0.07],
            [9., -107.1, 0., 35.5, 48.28, 0.13],
            [1., -144.5, 0., 29.11, 34.08, 0.],
            [-4., -170., 0., 27.69, 26.98, 0.],
            [3., -196.18, -5., 32.66, 35.5, -0.13],
            [10., -222.36, -6., 33.37, 37.63, -0.12],
            [9., -253.16, 0., 31.24, 34.08, -0.08],
            [2., -293.2, 0., 22.01, 24.14, 0.],
            [0., -324., 0., 19.88, 20.59, 0.],
            [0., -336., 0., 17.75, 16.33, 0.],
        ],
    );
    surface(
        m,
        11,
        &[1, 11],
        Shell,
        Profile {
            sides: 15,
            gloss: 0.63,
            axis: [-1., 0., 0.],
            joints: &[[0., 0.92, 1.]],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0x1a2045, LACQUER)
        },
        &[[0., 63., -22., 58.52, 34.65, 0.], [0., 39., -22., 77., 62.37, 0.], [0., 6., -22., 84.7, 73.92, 0.]],
    );
    surface(
        m,
        11,
        &[1, 11],
        Loft,
        Profile { sides: 16, gloss: 0.56, joints: &[[0.1, 0.91, 1.]], bevel: 0.34, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[
            [0., 75., 0., 20.79, 29.26, 0.],
            [0., 59., 0., 42.35, 57.75, 0.],
            [0., 35., 0., 50.05, 69.3, 0.],
            [0., 14., 0., 43.89, 64.68, 0.],
        ],
    );
    surface(
        m,
        11,
        &[11],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [-1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., 11., -22., 84.7, 74.69, 0.], [0., 5., -22., 84.7, 76.23, 0.]],
    );
    surface(
        m,
        11,
        &[11],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [-1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., 27., -31., 56.24, 33.3, 0.], [0., 3., -31., 74., 59.94, 0.], [0., -30., -31., 81.4, 71.04, 0.]],
    );
    surface(
        m,
        11,
        &[11],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [-1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., -25., -31., 81.4, 71.78, 0.], [0., -31., -31., 81.4, 73.26, 0.]],
    );
    surface(
        m,
        11,
        &[11],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [-1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., -9., -40., 53.96, 31.95, 0.], [0., -33., -40., 71., 57.51, 0.], [0., -66., -40., 78.1, 68.16, 0.]],
    );
    surface(
        m,
        11,
        &[11],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [-1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xb5bada, BRASS)
        },
        &[[0., -61., -40., 78.1, 68.87, 0.], [0., -67., -40., 78.1, 70.29, 0.]],
    );

    // offElbow
    surface(
        m,
        12,
        &[12],
        Loft,
        Profile { steps: 4, gloss: 0.74, bevel: 0.38, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[0., -18., 0., 39., 45., 0.], [5., -49., 0., 44., 48., 0.], [0., -119., 0., 32., 35., 0.], [0., -134., 0., 29., 32., 0.]],
    );

    // knuckles-1
    surface(
        m,
        37,
        &[37],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0x171526, LACQUER) },
        &[
            [-44., 14., -14., 13., 16., 0.],
            [-19., 23., -19., 21., 20., 0.],
            [23., 24., -19., 23., 21., 0.],
            [44., 18., -19., 13., 13., 0.],
        ],
    );

    // knuckle-1_0
    surface(
        m,
        38,
        &[38, 39, 40],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., 11., 11.5, 11.5, 0.],
            [0., 0., -4., 12.88, 11.5, 0.],
            [0., -21., -7., 11.5, 11.5, 0.],
            [0., -36., -1., 11.5, 11.5, 0.],
            [1., -47., 17., 11.5, 10.695, 0.],
            [2., -46., 34., 9.89, 8.74, 0.],
            [2., -38., 49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle-1_1
    surface(
        m,
        41,
        &[41, 42, 43],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., 11., 10.7, 10.7, 0.],
            [0., 0., -4., 11.984, 10.7, 0.],
            [0., -21., -7., 10.7, 10.7, 0.],
            [0., -36., -1., 10.7, 10.7, 0.],
            [1., -47., 17., 10.7, 9.951, 0.],
            [2., -46., 34., 9.202, 8.132, 0.],
            [2., -38., 49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle-1_2
    surface(
        m,
        44,
        &[44, 45, 46],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., 11., 9.9, 9.9, 0.],
            [0., 0., -4., 11.088, 9.9, 0.],
            [0., -21., -7., 9.9, 9.9, 0.],
            [0., -36., -1., 9.9, 9.9, 0.],
            [1., -47., 17., 9.9, 9.207, 0.],
            [2., -46., 34., 8.514, 7.524, 0.],
            [2., -38., 49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle-1_3
    surface(
        m,
        47,
        &[47, 48, 49],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0x171526, LACQUER)
        },
        &[
            [0., 11., 11., 9.1, 9.1, 0.],
            [0., 0., -4., 10.192, 9.1, 0.],
            [0., -21., -7., 9.1, 9.1, 0.],
            [0., -36., -1., 9.1, 9.1, 0.],
            [1., -47., 17., 9.1, 8.463, 0.],
            [2., -46., 34., 7.826, 6.916, 0.],
            [2., -38., 49., 4.732, 5.278, 0.],
        ],
    );

    // thumb-1
    surface(
        m,
        50,
        &[50, 51],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0x171526, LACQUER) },
        &[
            [-27., 11., -18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., 11., 14., 15., 0.],
            [20., -21., 14., 12., 13., 0.],
            [8., -35., 12., 11., 10., 0.],
            [-2., -38., 10., 7., 8., 0.],
        ],
    );

    // thigh
    surface(
        m,
        14,
        &[0, 14, 15, 16],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x423243, CLOTH)
        },
        &[
            [-6., 30., -12., 50., 52., 0.],
            [-7., -25., 0., 57., 61., 0.],
            [3., -91., 4., 59., 66., 0.09],
            [14., -153., 2., 50., 56., 0.15],
            [12., -209., 0., 39., 42., -0.12],
            [9., -246., 0., 34., 38., 0.],
            [0., -278., 0., 32., 33., 0.],
            [-12., -325., 4., 42., 47., 0.14],
            [-12., -368., 0., 38., 44., -0.12],
            [-6., -427., 0., 26., 31., 0.],
            [0., -484., 0., 23., 25., 0.],
            [4., -501., 0., 28., 27., 0.],
        ],
    );
    surface(
        m,
        14,
        &[0, 14],
        Shell,
        Profile {
            sides: 20,
            gloss: 0.59,
            axis: [0., 0., -1.],
            joints: &[[0., 0.86, 1.]],
            thickness: 0.006,
            arc: 3.92,
            ..Profile::new(0, 0x1a2045, LACQUER)
        },
        &[[0., 12., 0., 62., 62., 0.], [4., -17., 0., 66., 72., 0.], [7., -44., 0., 73., 78., 0.]],
    );
    surface(
        m,
        14,
        &[14],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x38445b, LACQUER) },
        &[[0., -34., 0., 60., 62., 0.], [4., -63., 0., 64., 72., 0.], [7., -90., 0., 71., 78., 0.]],
    );
    surface(
        m,
        14,
        &[14],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., -80., 0., 58., 62., 0.], [4., -109., 0., 62., 72., 0.], [7., -136., 0., 69., 78., 0.]],
    );

    // knee
    surface(
        m,
        15,
        &[15],
        Shell,
        Profile { sides: 20, steps: 4, gloss: 0.76, axis: [0., 0., -1.], arc: 3.94, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[6., -25., 0., 39., 38., 0.], [0., -83., 0., 49., 46., 0.], [0., -165., 0., 35., 34., 0.], [5., -214., 0., 29., 27., 0.]],
    );
    surface(
        m,
        15,
        &[15],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // foot
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-42., -27., 0., 30., 11., 0.], [4., -27., 0., 33., 12., 0.], [71., -27., 0., 41., 13., 0.], [116., -23., 0., 33., 10., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[-33., 4., 0., 27., 21., 0.], [1., 11., 0., 33., 34., 0.], [46., -1., 0., 35., 23., 0.], [83., -7., 0., 38., 14., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[61., -7., -20., 20., 14., 0.], [109., -5., -20., 20., 14., 0.], [122., -9., -20., 15.2, 9., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[61., -7., 20., 20., 14., 0.], [103., -5., 20., 20., 14., 0.], [116., -9., 20., 15.2, 9., 0.]],
    );

    // offThigh
    surface(
        m,
        17,
        &[0, 17, 18, 19],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x423243, CLOTH)
        },
        &[
            [-6., 30., 12., 50., 52., 0.],
            [-7., -25., 0., 57., 61., 0.],
            [3., -91., -4., 59., 66., -0.09],
            [14., -153., -2., 50., 56., -0.15],
            [12., -209., 0., 39., 42., 0.12],
            [9., -246., 0., 34., 38., 0.],
            [0., -278., 0., 32., 33., 0.],
            [-12., -325., -4., 42., 47., -0.14],
            [-12., -368., 0., 38., 44., 0.12],
            [-6., -427., 0., 26., 31., 0.],
            [0., -484., 0., 23., 25., 0.],
            [4., -501., 0., 28., 27., 0.],
        ],
    );
    surface(
        m,
        17,
        &[0, 17],
        Shell,
        Profile {
            sides: 20,
            gloss: 0.59,
            axis: [0., 0., -1.],
            joints: &[[0., 0.86, 1.]],
            thickness: 0.006,
            arc: 3.92,
            ..Profile::new(0, 0x1a2045, LACQUER)
        },
        &[[0., 12., 0., 62., 62., 0.], [4., -17., 0., 66., 72., 0.], [7., -44., 0., 73., 78., 0.]],
    );
    surface(
        m,
        17,
        &[17],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x38445b, LACQUER) },
        &[[0., -34., 0., 60., 62., 0.], [4., -63., 0., 64., 72., 0.], [7., -90., 0., 71., 78., 0.]],
    );
    surface(
        m,
        17,
        &[17],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[0., -80., 0., 58., 62., 0.], [4., -109., 0., 62., 72., 0.], [7., -136., 0., 69., 78., 0.]],
    );

    // offKnee
    surface(
        m,
        18,
        &[18],
        Shell,
        Profile { sides: 20, steps: 4, gloss: 0.76, axis: [0., 0., -1.], arc: 3.94, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[6., -25., 0., 39., 38., 0.], [0., -83., 0., 49., 46., 0.], [0., -165., 0., 35., 34., 0.], [5., -214., 0., 29., 27., 0.]],
    );
    surface(
        m,
        18,
        &[18],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x1a2045, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // offFoot
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-42., -27., 0., 30., 11., 0.], [4., -27., 0., 33., 12., 0.], [71., -27., 0., 41., 13., 0.], [116., -23., 0., 33., 10., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[-33., 4., 0., 27., 21., 0.], [1., 11., 0., 33., 34., 0.], [46., -1., 0., 35., 23., 0.], [83., -7., 0., 38., 14., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[61., -7., 20., 20., 14., 0.], [109., -5., 20., 20., 14., 0.], [122., -9., 20., 15.2, 9., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x1a2045, LACQUER) },
        &[[61., -7., -20., 20., 14., 0.], [103., -5., -20., 20., 14., 0.], [116., -9., -20., 15.2, 9., 0.]],
    );
    ronin_fittings(m);
}

#[rustfmt::skip]
fn ronin_fittings(m: &mut Model) {
    // Leg Armor
    line(m, 14, 0x171526, 0.003, &[[0.017, -0.044, 0.07], [0.063, -0.044, 0.048], [0.086, -0.044, 0.]], 0.74, 6);
    line(m, 14, 0x171526, 0.003, &[[0.017, -0.09, 0.07], [0.063, -0.09, 0.048], [0.086, -0.09, 0.]], 0.74, 6);
    line(m, 14, 0xb5bada, 0.003, &[[0.017, -0.136, 0.07], [0.063, -0.136, 0.048], [0.086, -0.136, 0.]], 0.74, 6);
    line(m, 15, 0xb5bada, 0.003, &[[0.043, -0.033, 0.], [0.047, -0.082, 0.], [0.031, -0.213, 0.]], 0.85, 6);
    line(m, 15, 0xa66a32, 0.003, &[[0.044, 0.021, 0.036], [0.062, 0.009, 0.], [0.045, 0.021, -0.036]], 0.86, 6);
    trim(m, 15, -0.198, 0.035, 0x171526, 0.014000000000000012, 0.49);
    trim(m, 15, -0.18, 0.036, 0x1a2045, 0.009000000000000008, 0.73);
    line(m, 17, 0x171526, 0.003, &[[0.017, -0.044, -0.07], [0.063, -0.044, -0.048], [0.086, -0.044, 0.]], 0.74, 6);
    line(m, 17, 0x171526, 0.003, &[[0.017, -0.09, -0.07], [0.063, -0.09, -0.048], [0.086, -0.09, 0.]], 0.74, 6);
    line(m, 17, 0xb5bada, 0.003, &[[0.017, -0.136, -0.07], [0.063, -0.136, -0.048], [0.086, -0.136, 0.]], 0.74, 6);
    line(m, 18, 0xb5bada, 0.003, &[[0.043, -0.033, 0.], [0.047, -0.082, 0.], [0.031, -0.213, 0.]], 0.85, 6);
    line(m, 18, 0xa66a32, 0.003, &[[0.044, 0.021, -0.036], [0.062, 0.009, 0.], [0.045, 0.021, 0.036]], 0.86, 6);
    trim(m, 18, -0.198, 0.035, 0x171526, 0.014000000000000012, 0.49);
    trim(m, 18, -0.18, 0.036, 0x1a2045, 0.009000000000000008, 0.73);

    // Arms
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [-0.051879999999999996, 0.0020000000000000018, 0.07990543164833536],
            [-0.04588, -0.017999999999999995, 0.08851238418152821],
            [-0.03988, 0.0020000000000000018, 0.08649604027955508],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [-0.02894, 0.0020000000000000018, 0.09058420789880067],
            [-0.02294, -0.017999999999999995, 0.09801262694679953],
            [-0.016939999999999997, 0.0020000000000000018, 0.09340442654113168],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [-0.006, 0.0020000000000000018, 0.09464852629872902],
            [0., -0.017999999999999995, 0.100893],
            [0.006, 0.0020000000000000018, 0.09464852629872902],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [0.016939999999999997, 0.0020000000000000018, 0.09340442654113168],
            [0.02294, -0.017999999999999995, 0.09801262694679953],
            [0.02894, 0.0020000000000000018, 0.09058420789880067],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [0.03988, 0.0020000000000000018, 0.08649604027955508],
            [0.04588, -0.017999999999999995, 0.08851238418152821],
            [0.051879999999999996, 0.0020000000000000018, 0.07990543164833536],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.050019999999999995, -0.033999999999999996, 0.08676086257542198],
            [-0.04402, -0.05399999999999999, 0.09518080103903381],
            [-0.03802, -0.033999999999999996, 0.09335496988845088],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.02801, -0.033999999999999996, 0.0970944350200777],
            [-0.02201, -0.05399999999999999, 0.10429589882733468],
            [-0.016009999999999996, -0.033999999999999996, 0.0999154552829391],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.006, -0.033999999999999996, 0.101053547654907],
            [0., -0.05399999999999999, 0.10705949999999999],
            [0.006, -0.033999999999999996, 0.101053547654907],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [0.016009999999999996, -0.033999999999999996, 0.0999154552829391],
            [0.02201, -0.05399999999999999, 0.10429589882733468],
            [0.02801, -0.033999999999999996, 0.0970944350200777],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [0.03802, -0.033999999999999996, 0.09335496988845088],
            [0.04402, -0.05399999999999999, 0.09518080103903381],
            [0.050019999999999995, -0.033999999999999996, 0.08676086257542198],
        ],
        0.32,
        6,
    );
    trim(m, 7, -0.127, 0.031, 0xb5bada, 0.010000000000000009, 0.85);
    trim(m, 7, -0.111, 0.035, 0x171526, 0.014000000000000012, 0.47);
    trim(m, 12, -0.127, 0.031, 0xb5bada, 0.010000000000000009, 0.85);
    trim(m, 12, -0.111, 0.035, 0x171526, 0.014000000000000012, 0.47);

    // Cuirass
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.057339999999999995, 0.031, -0.045599999999999995],
            [0.057339999999999995, 0.005999999999999998, -0.054599999999999996],
            [0.055510000000000004, 0.028999999999999998, -0.06259999999999999],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.057339999999999995, 0.031, 0.045599999999999995],
            [0.057339999999999995, 0.005999999999999998, 0.054599999999999996],
            [0.055510000000000004, 0.028999999999999998, 0.06259999999999999],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.06298, 0.061, -0.05072999999999999],
            [0.06298, 0.036000000000000004, -0.05972999999999999],
            [0.06097, 0.059, -0.06772999999999998],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.06298, 0.061, 0.05072999999999999],
            [0.06298, 0.036000000000000004, 0.05972999999999999],
            [0.06097, 0.059, 0.06772999999999998],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[[0.06861999999999999, 0.091, -0.05586], [0.06861999999999999, 0.066, -0.06486], [0.06643, 0.089, -0.07286000000000001]],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[[0.06861999999999999, 0.091, 0.05586], [0.06861999999999999, 0.066, 0.06486], [0.06643, 0.089, 0.07286000000000001]],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xb5bada,
        0.0035,
        &[
            [0.07425999999999999, 0.121, -0.060989999999999996],
            [0.07425999999999999, 0.096, -0.06999],
            [0.07189000000000001, 0.119, -0.07799],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xb5bada,
        0.0035,
        &[
            [0.07425999999999999, 0.121, 0.060989999999999996],
            [0.07425999999999999, 0.096, 0.06999],
            [0.07189000000000001, 0.119, 0.07799],
        ],
        0.41,
        6,
    );
    line(m, 1, 0xb5bada, 0.005, &[[0.004, 0.204, -0.073], [0.069, 0.179, -0.086], [0.092, 0.151, -0.052], [0.098, 0.131, 0.]], 0.93, 6);
    line(m, 1, 0xa3132b, 0.006, &[[0.008, 0.205, -0.079], [0.064, 0.19, -0.078], [0.088, 0.168, -0.066]], 0.3, 6);
    line(m, 1, 0xb5bada, 0.005, &[[0.004, 0.204, 0.073], [0.069, 0.179, 0.086], [0.092, 0.151, 0.052], [0.098, 0.131, 0.]], 0.93, 6);
    line(m, 1, 0xa3132b, 0.006, &[[0.008, 0.205, 0.079], [0.064, 0.19, 0.078], [0.088, 0.168, 0.066]], 0.3, 6);
    m.orb(1, [0.097, 0.133, 0.], [0.009, 0.016, 0.012], paint(0xbf9fe8, 2., false));

    // Obi
    m.orb(0, [0.067, 0.034, 0.], [0.009, 0.019, 0.026], paint(0xa66a32, 0.8, false));

    // Ronin
    m.sweep(
        2,
        &[[0.021, -0.032, 0., 0.049, f64::NAN], [0.016, 0.09, 0., 0.096, 0.092], [0., 0.173, 0., 0.082, f64::NAN]],
        8,
        paint(0x171526, 0., true),
    );
    m.sweep(
        2,
        &[
            [0., 0.127, 0., 0.189, 0.172],
            [-0.027, 0.172, 0., 0.164, 0.157],
            [-0.054, 0.226, 0., 0.105, 0.107],
            [-0.096, 0.351, 0., 0.027, 0.032],
            [-0.126, 0.397, 0., 0., f64::NAN],
        ],
        10,
        Paint { crease: true, ..paint(0x1a2045, 0.66, true) },
    );
    m.plate(
        2,
        vec![
            [0.202, 0.106, 0.],
            [0.073, 0.177, -0.161],
            [-0.096, 0.169, -0.175],
            [-0.204, 0.083, -0.135],
            [-0.094, 0.116, -0.16],
            [0.043, 0.134, -0.154],
        ],
        0.019,
        0.007,
        paint(0x1a2045, 0.69, false),
    );
    line(
        m,
        2,
        0xb5bada,
        0.006,
        &[[-0.204, 0.083, -0.135], [-0.094, 0.116, -0.16], [0.043, 0.134, -0.154], [0.202, 0.106, 0.]],
        0.93,
        6,
    );
    line(m, 2, 0x38445b, 0.012, &[[0.187, 0.115, 0.], [0.097, 0.189, -0.061], [-0.038, 0.284, -0.046], [-0.123, 0.39, 0.]], 0.84, 6);
    round_sweep(
        m,
        2,
        &[[0.021, 0.088, -0.083, 0.041], [0.052, 0.041, -0.104, 0.046], [0.087, -0.043, -0.074, 0.029]],
        6,
        paint(0x171526, 0.76, true),
    );
    round_sweep(
        m,
        2,
        &[[0.069, 0.116, -0.126, 0.], [0.111, 0.094, -0.101, 0.013], [0.153, 0.079, -0.038, 0.003]],
        6,
        paint(0xd599ff, 2., false),
    );
    line(m, 2, 0xb5bada, 0.005, &[[0.063, 0.081, -0.141], [0.098, 0.016, -0.108], [0.103, -0.027, -0.081]], 0.78, 6);
    round_sweep(
        m,
        2,
        &[[0.142, 0.019, 0., 0.019], [0.068, 0.024, -0.101, 0.023], [-0.022, 0.051, -0.149, 0.029], [-0.175, 0.069, -0.119, 0.031]],
        9,
        paint(0x1a2045, 0.05, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.142, -0.006000000000000002, 0., 0.019],
            [0.068, -0.0010000000000000009, -0.101, 0.023],
            [-0.022, 0.025999999999999995, -0.149, 0.029],
            [-0.175, 0.044000000000000004, -0.119, 0.031],
        ],
        9,
        paint(0x57346e, 0.05, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.142, -0.031000000000000003, 0., 0.019],
            [0.068, -0.026000000000000002, -0.101, 0.023],
            [-0.022, 0.000999999999999994, -0.149, 0.029],
            [-0.175, 0.019000000000000003, -0.119, 0.031],
        ],
        9,
        paint(0x1a2045, 0.05, false),
    );
    m.plate(
        2,
        vec![
            [0.202, 0.106, 0.],
            [0.073, 0.177, 0.161],
            [-0.096, 0.169, 0.175],
            [-0.204, 0.083, 0.135],
            [-0.094, 0.116, 0.16],
            [0.043, 0.134, 0.154],
        ],
        0.019,
        0.007,
        paint(0x1a2045, 0.69, false),
    );
    line(m, 2, 0xb5bada, 0.006, &[[-0.204, 0.083, 0.135], [-0.094, 0.116, 0.16], [0.043, 0.134, 0.154], [0.202, 0.106, 0.]], 0.93, 6);
    line(m, 2, 0x38445b, 0.012, &[[0.187, 0.115, 0.], [0.097, 0.189, 0.061], [-0.038, 0.284, 0.046], [-0.123, 0.39, 0.]], 0.84, 6);
    round_sweep(
        m,
        2,
        &[[0.021, 0.088, 0.083, 0.041], [0.052, 0.041, 0.104, 0.046], [0.087, -0.043, 0.074, 0.029]],
        6,
        paint(0x171526, 0.76, true),
    );
    round_sweep(
        m,
        2,
        &[[0.069, 0.116, 0.126, 0.], [0.111, 0.094, 0.101, 0.013], [0.153, 0.079, 0.038, 0.003]],
        6,
        paint(0xd599ff, 2., false),
    );
    line(m, 2, 0xb5bada, 0.005, &[[0.063, 0.081, 0.141], [0.098, 0.016, 0.108], [0.103, -0.027, 0.081]], 0.78, 6);
    round_sweep(
        m,
        2,
        &[[0.142, 0.019, 0., 0.019], [0.068, 0.024, 0.101, 0.023], [-0.022, 0.051, 0.149, 0.029], [-0.175, 0.069, 0.119, 0.031]],
        9,
        paint(0x1a2045, 0.05, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.142, -0.006000000000000002, 0., 0.019],
            [0.068, -0.0010000000000000009, 0.101, 0.023],
            [-0.022, 0.025999999999999995, 0.149, 0.029],
            [-0.175, 0.044000000000000004, 0.119, 0.031],
        ],
        9,
        paint(0x57346e, 0.05, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.142, -0.031000000000000003, 0., 0.019],
            [0.068, -0.026000000000000002, 0.101, 0.023],
            [-0.022, 0.000999999999999994, 0.149, 0.029],
            [-0.175, 0.019000000000000003, 0.119, 0.031],
        ],
        9,
        paint(0x1a2045, 0.05, false),
    );
    rosette(m, 6, [-0.031, -0.012, 0.109], 0.023, 0xb5bada);
    rosette(m, 6, [0.008, -0.054000000000000006, 0.1], 0.023, 0xb5bada);
    round_sweep(
        m,
        9,
        &[
            [0.084, 0.018, 0., 0.019],
            [0.34, 0.01, 0., 0.024],
            [0.64, 0.025, 0., 0.018],
            [0.766, 0.036, 0., 0.017],
            [0.83, 0.061, 0., 0.002],
        ],
        6,
        paint(0x703b91, 0.6, true),
    );
    line(
        m,
        9,
        0xbf9fe8,
        0.007,
        &[[0.096, 0.014, 0.017], [0.34, 0.008, 0.022], [0.64, 0.022, 0.018], [0.77, 0.031, 0.018], [0.835, 0.054, 0.002]],
        2.,
        6,
    );
    round_sweep(
        m,
        0,
        &[[-0.538, 0.033, -0.094, 0.012], [-0.39, 0., -0.134, 0.022], [0.084, 0.015, -0.126, 0.021], [0.196, 0.057, -0.126, 0.011]],
        6,
        paint(0x1a2045, 0.68, true),
    );
}

#[rustfmt::skip]
fn bell(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.667, 0., 0.];
    r.joint("knuckles1", 9, [0., 0., 0.]);
    r.joint("knuckle1_0", 22, [0.031, 0.018, 0.029]);
    r.joint("middle1_0", 23, [0., -0.033, 0.002]);
    r.joint("distal1_0", 24, [0., -0.016, -0.025]);
    r.joint("knuckle1_1", 22, [0.009999999999999998, 0.018, 0.029]);
    r.joint("middle1_1", 26, [0., -0.033, 0.002]);
    r.joint("distal1_1", 27, [0., -0.016, -0.025]);
    r.joint("knuckle1_2", 22, [-0.011000000000000003, 0.018, 0.029]);
    r.joint("middle1_2", 29, [0., -0.033, 0.002]);
    r.joint("distal1_2", 30, [0., -0.016, -0.025]);
    r.joint("knuckle1_3", 22, [-0.032, 0.018, 0.029]);
    r.joint("middle1_3", 32, [0., -0.033, 0.002]);
    r.joint("distal1_3", 33, [0., -0.016, -0.025]);
    r.joint("thumb1", 22, [0.024, 0.016, -0.014]);
    r.joint("thumbTip1", 35, [0.006, -0.022, -0.017]);
    r.joint("knuckles-1", 13, [0., 0., 0.]);
    r.joint("knuckle-1_0", 37, [0.031, 0.018, -0.029]);
    r.joint("middle-1_0", 38, [0., -0.033, -0.002]);
    r.joint("distal-1_0", 39, [0., -0.016, 0.025]);
    r.joint("knuckle-1_1", 37, [0.009999999999999998, 0.018, -0.029]);
    r.joint("middle-1_1", 41, [0., -0.033, -0.002]);
    r.joint("distal-1_1", 42, [0., -0.016, 0.025]);
    r.joint("knuckle-1_2", 37, [-0.011000000000000003, 0.018, -0.029]);
    r.joint("middle-1_2", 44, [0., -0.033, -0.002]);
    r.joint("distal-1_2", 45, [0., -0.016, 0.025]);
    r.joint("knuckle-1_3", 37, [-0.032, 0.018, -0.029]);
    r.joint("middle-1_3", 47, [0., -0.033, -0.002]);
    r.joint("distal-1_3", 48, [0., -0.016, 0.025]);
    r.joint("thumb-1", 37, [0.024, 0.016, 0.014]);
    r.joint("thumbTip-1", 50, [0.006, -0.022, 0.017]);

    // torso
    surface(
        m,
        1,
        &[1, 21, 2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.46, joints: &[[0.1, 0.62, 1.], [0.62, 1., 2.]], ..Profile::new(0, 0xa66a32, LACQUER) },
        &[[0., 155., 0., 80., 52., 0.], [3., 201., 0., 54., 49., 0.], [15., 235., 0., 40., 41., 0.], [23., 277., 0., 43., 42., 0.]],
    );

    // arm
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.16,
            joints: &[[0., 0.245, 1.], [0.37, 0.62, 2.], [0.79, 0.94, 3.], [0.94, 1., 4.]],
            bevel: 0.16,
            ..Profile::new(0, 0x476c69, SKIN)
        },
        &[
            [0., 33., -66., 26., 36., 0.],
            [-6., 27., -29., 47., 63., 0.],
            [-8., 6., 0., 62., 68., 0.1],
            [-2., -38., 6., 59., 68., 0.12],
            [4., -83.25, 3., 51., 61., 0.07],
            [9., -116.55, 0., 50., 68., -0.13],
            [1., -157.25, 0., 41., 48., 0.],
            [-4., -185., 0., 39., 38., 0.],
            [3., -213.9, 5., 46., 50., 0.13],
            [10., -242.8, 6., 47., 53., 0.12],
            [9., -276.8, 0., 44., 48., 0.08],
            [2., -321., 0., 31., 34., 0.],
            [0., -355., 0., 28., 29., 0.],
            [0., -367., 0., 25., 23., 0.],
        ],
    );
    let mut p = finish();
    limb(&mut p, 1., true);
    attach(m, p, 6, &[1, 6, 7, 8, 9]);
    surface(
        m,
        6,
        &[1, 6],
        Shell,
        Profile {
            sides: 15,
            gloss: 0.63,
            axis: [1., 0., 0.],
            joints: &[[0., 0.92, 1.]],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xb2632b, LACQUER)
        },
        &[[0., 78., 22., 72.2, 42.75, 0.], [0., 54., 22., 95., 76.95, 0.], [0., 21., 22., 104.5, 91.2, 0.]],
    );
    surface(
        m,
        6,
        &[1, 6],
        Loft,
        Profile { sides: 16, gloss: 0.56, joints: &[[0.1, 0.91, 1.]], bevel: 0.34, ..Profile::new(0, 0xb2632b, LACQUER) },
        &[
            [0., 90., 0., 25.65, 36.1, 0.],
            [0., 74., 0., 52.25, 71.25, 0.],
            [0., 50., 0., 61.75, 85.5, 0.],
            [0., 29., 0., 54.15, 79.8, 0.],
        ],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., 26., 22., 104.5, 92.15, 0.], [0., 20., 22., 104.5, 94.05, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0xb2632b, LACQUER) },
        &[[0., 42., 31., 69.92, 41.4, 0.], [0., 18., 31., 92., 74.52, 0.], [0., -15., 31., 101.2, 88.32, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xa66a32, BRASS)
        },
        &[[0., -10., 31., 101.2, 89.24, 0.], [0., -16., 31., 101.2, 91.08, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile { sides: 15, gloss: 0.63, axis: [1., 0., 0.], thickness: 0.006, arc: 3.5, ..Profile::new(0, 0xb2632b, LACQUER) },
        &[[0., 6., 40., 67.64, 40.05, 0.], [0., -18., 40., 89., 72.09, 0.], [0., -51., 40., 97.9, 85.44, 0.]],
    );
    surface(
        m,
        6,
        &[6],
        Shell,
        Profile {
            sides: 15,
            steps: 1,
            gloss: 0.87,
            axis: [1., 0., 0.],
            thickness: 0.006,
            arc: 3.5,
            ..Profile::new(0, 0xebb24e, BRASS)
        },
        &[[0., -46., 40., 97.9, 86.33, 0.], [0., -52., 40., 97.9, 88.11, 0.]],
    );

    // knuckles1
    surface(
        m,
        22,
        &[22],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0x476c69, SKIN) },
        &[[-44., 14., 14., 13., 16., 0.], [-19., 23., 19., 21., 20., 0.], [23., 24., 19., 23., 21., 0.], [44., 18., 19., 13., 13., 0.]],
    );

    // knuckle1_0
    surface(
        m,
        23,
        &[23, 24, 25],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., -11., 11.5, 11.5, 0.],
            [0., 0., 4., 12.88, 11.5, 0.],
            [0., -21., 7., 11.5, 11.5, 0.],
            [0., -36., 1., 11.5, 11.5, 0.],
            [1., -47., -17., 11.5, 10.695, 0.],
            [2., -46., -34., 9.89, 8.74, 0.],
            [2., -38., -49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle1_1
    surface(
        m,
        26,
        &[26, 27, 28],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., -11., 10.7, 10.7, 0.],
            [0., 0., 4., 11.984, 10.7, 0.],
            [0., -21., 7., 10.7, 10.7, 0.],
            [0., -36., 1., 10.7, 10.7, 0.],
            [1., -47., -17., 10.7, 9.951, 0.],
            [2., -46., -34., 9.202, 8.132, 0.],
            [2., -38., -49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle1_2
    surface(
        m,
        29,
        &[29, 30, 31],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., -11., 9.9, 9.9, 0.],
            [0., 0., 4., 11.088, 9.9, 0.],
            [0., -21., 7., 9.9, 9.9, 0.],
            [0., -36., 1., 9.9, 9.9, 0.],
            [1., -47., -17., 9.9, 9.207, 0.],
            [2., -46., -34., 8.514, 7.524, 0.],
            [2., -38., -49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle1_3
    surface(
        m,
        32,
        &[32, 33, 34],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., -11., 9.1, 9.1, 0.],
            [0., 0., 4., 10.192, 9.1, 0.],
            [0., -21., 7., 9.1, 9.1, 0.],
            [0., -36., 1., 9.1, 9.1, 0.],
            [1., -47., -17., 9.1, 8.463, 0.],
            [2., -46., -34., 7.826, 6.916, 0.],
            [2., -38., -49., 4.732, 5.278, 0.],
        ],
    );

    // thumb1
    surface(
        m,
        35,
        &[35, 36],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [-27., 11., 18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., -11., 14., 15., 0.],
            [20., -21., -14., 12., 13., 0.],
            [8., -35., -12., 11., 10., 0.],
            [-2., -38., -10., 7., 8., 0.],
        ],
    );

    // offArm
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.16,
            joints: &[[0., 0.245, 1.], [0.37, 0.62, 2.], [0.79, 0.94, 3.], [0.94, 1., 4.]],
            bevel: 0.16,
            ..Profile::new(0, 0x476c69, SKIN)
        },
        &[
            [0., 33., 66., 26., 36., 0.],
            [-6., 27., 29., 47., 63., 0.],
            [-8., 6., 0., 62., 68., -0.1],
            [-2., -38., -6., 59., 68., -0.12],
            [4., -83.25, -3., 51., 61., -0.07],
            [9., -116.55, 0., 50., 68., 0.13],
            [1., -157.25, 0., 41., 48., 0.],
            [-4., -185., 0., 39., 38., 0.],
            [3., -213.9, -5., 46., 50., -0.13],
            [10., -242.8, -6., 47., 53., -0.12],
            [9., -276.8, 0., 44., 48., -0.08],
            [2., -321., 0., 31., 34., 0.],
            [0., -355., 0., 28., 29., 0.],
            [0., -367., 0., 25., 23., 0.],
        ],
    );
    let mut p = finish();
    limb(&mut p, -1., true);
    attach(m, p, 11, &[1, 11, 12, 13, 13]);

    // knuckles-1
    surface(
        m,
        37,
        &[37],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [-44., 14., -14., 13., 16., 0.],
            [-19., 23., -19., 21., 20., 0.],
            [23., 24., -19., 23., 21., 0.],
            [44., 18., -19., 13., 13., 0.],
        ],
    );

    // knuckle-1_0
    surface(
        m,
        38,
        &[38, 39, 40],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., 11., 11.5, 11.5, 0.],
            [0., 0., -4., 12.88, 11.5, 0.],
            [0., -21., -7., 11.5, 11.5, 0.],
            [0., -36., -1., 11.5, 11.5, 0.],
            [1., -47., 17., 11.5, 10.695, 0.],
            [2., -46., 34., 9.89, 8.74, 0.],
            [2., -38., 49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle-1_1
    surface(
        m,
        41,
        &[41, 42, 43],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., 11., 10.7, 10.7, 0.],
            [0., 0., -4., 11.984, 10.7, 0.],
            [0., -21., -7., 10.7, 10.7, 0.],
            [0., -36., -1., 10.7, 10.7, 0.],
            [1., -47., 17., 10.7, 9.951, 0.],
            [2., -46., 34., 9.202, 8.132, 0.],
            [2., -38., 49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle-1_2
    surface(
        m,
        44,
        &[44, 45, 46],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., 11., 9.9, 9.9, 0.],
            [0., 0., -4., 11.088, 9.9, 0.],
            [0., -21., -7., 9.9, 9.9, 0.],
            [0., -36., -1., 9.9, 9.9, 0.],
            [1., -47., 17., 9.9, 9.207, 0.],
            [2., -46., 34., 8.514, 7.524, 0.],
            [2., -38., 49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle-1_3
    surface(
        m,
        47,
        &[47, 48, 49],
        Loft,
        Profile { sides: 9, gloss: 0.24, joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]], bevel: 0.32, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [0., 11., 11., 9.1, 9.1, 0.],
            [0., 0., -4., 10.192, 9.1, 0.],
            [0., -21., -7., 9.1, 9.1, 0.],
            [0., -36., -1., 9.1, 9.1, 0.],
            [1., -47., 17., 9.1, 8.463, 0.],
            [2., -46., 34., 7.826, 6.916, 0.],
            [2., -38., 49., 4.732, 5.278, 0.],
        ],
    );

    // thumb-1
    surface(
        m,
        50,
        &[50, 51],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [-27., 11., -18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., 11., 14., 15., 0.],
            [20., -21., 14., 12., 13., 0.],
            [8., -35., 12., 11., 10., 0.],
            [-2., -38., 10., 7., 8., 0.],
        ],
    );

    // thigh
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x476c69, SKIN)
        },
        &[
            [-6., 30., -12., 61.5, 63.96, 0.],
            [-7., -25., 0., 70.11, 75.03, 0.],
            [3., -91., 4., 72.57, 81.18, 0.09],
            [14., -153., 2., 61.5, 68.88, 0.15],
            [12., -209., 0., 47.97, 51.66, -0.12],
            [9., -246., 0., 41.82, 46.74, 0.],
            [0., -278., 0., 39.36, 40.59, 0.],
            [-12., -325., 4., 51.66, 57.81, 0.14],
            [-12., -368., 0., 46.74, 54.12, -0.12],
            [-6., -427., 0., 31.98, 38.13, 0.],
            [0., -484., 0., 28.29, 30.75, 0.],
            [4., -501., 0., 34.44, 33.21, 0.],
        ],
    );
    let mut p = finish();
    limb(&mut p, 1., false);
    attach(m, p, 14, &[0, 14, 15, 16]);

    // knee
    surface(
        m,
        15,
        &[15],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x38445b, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // foot
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[
            [-42., -27., 0., 36.9, 11., 0.],
            [4., -27., 0., 40.59, 12., 0.],
            [71., -27., 0., 50.43, 13., 0.],
            [116., -23., 0., 40.59, 10., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [-33., 4., 0., 33.21, 21., 0.],
            [1., 11., 0., 40.59, 34., 0.],
            [46., -1., 0., 43.05, 23., 0.],
            [83., -7., 0., 46.74, 14., 0.],
        ],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., -36.9, 12.3, 14., 0.], [109., -5., -36.9, 12.3, 14., 0.], [122., -9., -36.9, 9.348, 9., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., -12.3, 12.3, 14., 0.], [103., -5., -12.3, 12.3, 14., 0.], [116., -9., -12.3, 9.348, 9., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., 12.3, 12.3, 14., 0.], [97., -5., 12.3, 12.3, 14., 0.], [110., -9., 12.3, 9.348, 9., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., 36.9, 12.3, 14., 0.], [91., -5., 36.9, 12.3, 14., 0.], [104., -9., 36.9, 9.348, 9., 0.]],
    );

    // offThigh
    rig::begin_mesh();
    profile(
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x476c69, SKIN)
        },
        &[
            [-6., 30., 12., 61.5, 63.96, 0.],
            [-7., -25., 0., 70.11, 75.03, 0.],
            [3., -91., -4., 72.57, 81.18, -0.09],
            [14., -153., -2., 61.5, 68.88, -0.15],
            [12., -209., 0., 47.97, 51.66, 0.12],
            [9., -246., 0., 41.82, 46.74, 0.],
            [0., -278., 0., 39.36, 40.59, 0.],
            [-12., -325., -4., 51.66, 57.81, -0.14],
            [-12., -368., 0., 46.74, 54.12, 0.12],
            [-6., -427., 0., 31.98, 38.13, 0.],
            [0., -484., 0., 28.29, 30.75, 0.],
            [4., -501., 0., 34.44, 33.21, 0.],
        ],
    );
    let mut p = finish();
    limb(&mut p, -1., false);
    attach(m, p, 17, &[0, 17, 18, 19]);

    // offKnee
    surface(
        m,
        18,
        &[18],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x38445b, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // offFoot
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[
            [-42., -27., 0., 36.9, 11., 0.],
            [4., -27., 0., 40.59, 12., 0.],
            [71., -27., 0., 50.43, 13., 0.],
            [116., -23., 0., 40.59, 10., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x476c69, SKIN) },
        &[
            [-33., 4., 0., 33.21, 21., 0.],
            [1., 11., 0., 40.59, 34., 0.],
            [46., -1., 0., 43.05, 23., 0.],
            [83., -7., 0., 46.74, 14., 0.],
        ],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., 36.9, 12.3, 14., 0.], [109., -5., 36.9, 12.3, 14., 0.], [122., -9., 36.9, 9.348, 9., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., 12.3, 12.3, 14., 0.], [103., -5., 12.3, 12.3, 14., 0.], [116., -9., 12.3, 9.348, 9., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., -12.3, 12.3, 14., 0.], [97., -5., -12.3, 12.3, 14., 0.], [110., -9., -12.3, 9.348, 9., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x476c69, SKIN) },
        &[[61., -7., -36.9, 12.3, 14., 0.], [91., -5., -36.9, 12.3, 14., 0.], [104., -9., -36.9, 9.348, 9., 0.]],
    );
    bell_fittings(m);
}

#[rustfmt::skip]
fn bell_fittings(m: &mut Model) {
    // Leg Armor
    trim(m, 15, -0.159, 0.045, 0x171526, 0.017000000000000015, 0.38);
    trim(m, 15, -0.182, 0.04, 0xa66a32, 0.017000000000000015, 0.38);
    trim(m, 15, -0.20500000000000002, 0.034999999999999996, 0x171526, 0.017000000000000015, 0.38);
    trim(m, 18, -0.159, 0.045, 0x171526, 0.017000000000000015, 0.38);
    trim(m, 18, -0.182, 0.04, 0xa66a32, 0.017000000000000015, 0.38);
    trim(m, 18, -0.20500000000000002, 0.034999999999999996, 0x171526, 0.017000000000000015, 0.38);

    // Arms
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [-0.06304, 0.017, 0.0927504527711336],
            [-0.05704, -0.0029999999999999957, 0.10250188303649452],
            [-0.05104, 0.017, 0.09932683113857982],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [-0.03452, 0.017, 0.10551036844701549],
            [-0.02852, -0.0029999999999999957, 0.11431299566358862],
            [-0.02252, 0.017, 0.10832731551082063],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[[-0.006, 0.017, 0.11020812316296859], [0., -0.0029999999999999957, 0.117894], [0.006, 0.017, 0.11020812316296859]],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [0.02252, 0.017, 0.10832731551082063],
            [0.02852, -0.0029999999999999957, 0.11431299566358862],
            [0.03452, 0.017, 0.10551036844701549],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa3132b,
        0.0027,
        &[
            [0.05104, 0.017, 0.09932683113857982],
            [0.05704, -0.0029999999999999957, 0.10250188303649452],
            [0.06304, 0.017, 0.0927504527711336],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.06118, -0.018999999999999996, 0.09961170721089524],
            [-0.05518, -0.03899999999999999, 0.10917029989400012],
            [-0.04918, -0.018999999999999996, 0.10618986609442188],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.03359, -0.018999999999999996, 0.11202385249319752],
            [-0.02759, -0.03899999999999999, 0.12059626754412377],
            [-0.021589999999999998, -0.018999999999999996, 0.11484120988106668],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [-0.006, -0.018999999999999996, 0.11661583179245658],
            [0., -0.03899999999999999, 0.12406049999999999],
            [0.006, -0.018999999999999996, 0.11661583179245658],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [0.021589999999999998, -0.018999999999999996, 0.11484120988106668],
            [0.02759, -0.03899999999999999, 0.12059626754412377],
            [0.03359, -0.018999999999999996, 0.11202385249319752],
        ],
        0.32,
        6,
    );
    line(
        m,
        6,
        0xa66a32,
        0.0027,
        &[
            [0.04918, -0.018999999999999996, 0.10618986609442188],
            [0.05518, -0.03899999999999999, 0.10917029989400012],
            [0.06118, -0.018999999999999996, 0.09961170721089524],
        ],
        0.32,
        6,
    );
    trim(m, 7, -0.14300000000000002, 0.038, 0xebb24e, 0.010000000000000009, 0.85);
    trim(m, 7, -0.127, 0.042, 0x171526, 0.014000000000000012, 0.47);
    trim(m, 12, -0.14300000000000002, 0.038, 0xebb24e, 0.010000000000000009, 0.85);
    trim(m, 12, -0.127, 0.042, 0x171526, 0.014000000000000012, 0.47);

    // Bell
    line(
        m,
        1,
        0xff680e,
        0.009,
        &[
            [0.119, 0.176, -0.129],
            [0.166, 0.125, -0.113],
            [0.179, 0.067, -0.119],
            [0.136, 0.043, -0.173],
            [0.154, -0.011, -0.168],
            [0.171, -0.06, -0.198],
        ],
        2.,
        6,
    );
    line(
        m,
        1,
        0xff680e,
        0.009,
        &[
            [0.119, 0.176, 0.129],
            [0.166, 0.125, 0.113],
            [0.179, 0.067, 0.119],
            [0.136, 0.043, 0.173],
            [0.154, -0.011, 0.168],
            [0.171, -0.06, 0.198],
        ],
        2.,
        6,
    );
    round_sweep(
        m,
        1,
        &[[0., -0.045, 0., 0.13], [0., 0.034, 0., 0.18], [0., 0.182, 0., 0.151], [0., 0.229, 0., 0.098]],
        12,
        paint(0xff8c18, 2., false),
    );
    m.sweep(
        1,
        &[
            [0.195, -0.066, 0., 0.053040000000000004, 0.053430000000000005],
            [0.1838377358549333, -0.014, 0.007725728168384806, 0.050048, 0.050416],
            [0.17398294827851418, 0.061, -0.002435920424779841, 0.047328, 0.047676],
            [0.14986134636618934, 0.104, 0.006448012508752464, 0.0408, 0.041100000000000005],
            [0.137, 0.207, 0., 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0x73503b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [0.16887495373796554, -0.066, 0.09749999999999999, 0.053040000000000004, 0.053430000000000005],
            [0.15534528534039316, -0.014, 0.09860954478402091, 0.050048, 0.050416],
            [0.15189161324689726, 0.061, 0.08488190516980035, 0.047328, 0.047676],
            [0.1265597267440825, 0.104, 0.08051481581959413, 0.0408, 0.041100000000000005],
            [0.11864548031846811, 0.207, 0.06849999999999999, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [0.09750000000000003, -0.066, 0.16887495373796554, 0.053040000000000004, 0.053430000000000005],
            [0.0852281910709124, -0.014, 0.16307101350877798, 0.050048, 0.050416],
            [0.08910104310871382, 0.061, 0.1494556928221174, 0.047328, 0.047676],
            [0.06934653054659523, 0.104, 0.13300773925283496, 0.0408, 0.041100000000000005],
            [0.06850000000000002, 0.207, 0.1186454803184681, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [1.1940306291686694e-17, -0.066, 0.195, 0.053040000000000004, 0.053430000000000005],
            [-0.007725728168384802, -0.014, 0.1838377358549333, 0.050048, 0.050416],
            [0.002435920424779854, 0.061, 0.17398294827851418, 0.047328, 0.047676],
            [-0.006448012508752444, 0.104, 0.14986134636618934, 0.0408, 0.041100000000000005],
            [8.38883057415937e-18, 0.207, 0.137, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0x73503b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-0.09749999999999996, -0.066, 0.16887495373796554, 0.053040000000000004, 0.053430000000000005],
            [-0.09860954478402084, -0.014, 0.1553452853403932, 0.050048, 0.050416],
            [-0.08488190516980036, 0.061, 0.15189161324689726, 0.047328, 0.047676],
            [-0.08051481581959413, 0.104, 0.12655972674408253, 0.0408, 0.041100000000000005],
            [-0.06849999999999998, 0.207, 0.11864548031846811, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-0.16887495373796554, -0.066, 0.09749999999999999, 0.053040000000000004, 0.053430000000000005],
            [-0.16307101350877798, -0.014, 0.0852281910709124, 0.050048, 0.050416],
            [-0.14945569282211746, 0.061, 0.08910104310871376, 0.047328, 0.047676],
            [-0.133007739252835, 0.104, 0.06934653054659518, 0.0408, 0.041100000000000005],
            [-0.11864548031846811, 0.207, 0.06849999999999999, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-0.195, -0.066, 2.3880612583373387e-17, 0.053040000000000004, 0.053430000000000005],
            [-0.1838377358549333, -0.014, -0.00772572816838475, 0.050048, 0.050416],
            [-0.17398294827851418, 0.061, 0.0024359204247798257, 0.047328, 0.047676],
            [-0.14986134636618934, 0.104, -0.006448012508752468, 0.0408, 0.041100000000000005],
            [-0.137, 0.207, 1.677766114831874e-17, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0x73503b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-0.16887495373796557, -0.066, -0.09749999999999995, 0.053040000000000004, 0.053430000000000005],
            [-0.1553452853403932, -0.014, -0.09860954478402083, 0.050048, 0.050416],
            [-0.15189161324689726, 0.061, -0.08488190516980035, 0.047328, 0.047676],
            [-0.12655972674408253, 0.104, -0.08051481581959412, 0.0408, 0.041100000000000005],
            [-0.11864548031846812, 0.207, -0.06849999999999996, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-0.09750000000000009, -0.066, -0.16887495373796552, 0.053040000000000004, 0.053430000000000005],
            [-0.08522819107091248, -0.014, -0.16307101350877792, 0.050048, 0.050416],
            [-0.0891010431087139, 0.061, -0.14945569282211735, 0.047328, 0.047676],
            [-0.06934653054659524, 0.104, -0.13300773925283493, 0.0408, 0.041100000000000005],
            [-0.06850000000000006, 0.207, -0.11864548031846808, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [-3.582091887506008e-17, -0.066, -0.195, 0.053040000000000004, 0.053430000000000005],
            [0.007725728168384738, -0.014, -0.1838377358549333, 0.050048, 0.050416],
            [-0.0024359204247799138, 0.061, -0.17398294827851418, 0.047328, 0.047676],
            [0.006448012508752459, 0.104, -0.14986134636618934, 0.0408, 0.041100000000000005],
            [-2.5166491722478108e-17, 0.207, -0.137, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0x73503b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [0.09750000000000003, -0.066, -0.16887495373796554, 0.053040000000000004, 0.053430000000000005],
            [0.09860954478402088, -0.014, -0.15534528534039316, 0.050048, 0.050416],
            [0.08488190516980033, 0.061, -0.1518916132468973, 0.047328, 0.047676],
            [0.08051481581959416, 0.104, -0.12655972674408247, 0.0408, 0.041100000000000005],
            [0.06850000000000002, 0.207, -0.1186454803184681, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    m.sweep(
        1,
        &[
            [0.1688749537379655, -0.066, -0.09750000000000009, 0.053040000000000004, 0.053430000000000005],
            [0.16307101350877792, -0.014, -0.08522819107091249, 0.050048, 0.050416],
            [0.14945569282211735, 0.061, -0.08910104310871392, 0.047328, 0.047676],
            [0.13300773925283493, 0.104, -0.06934653054659524, 0.0408, 0.041100000000000005],
            [0.11864548031846807, 0.207, -0.06850000000000006, 0.037264000000000005, 0.03753800000000001],
        ],
        6,
        Paint { crease: true, ..paint(0xb2632b, 0.79, false) },
    );
    trim(m, 1, -0.059, 0.26, 0xa66a32, 0.020999999999999998, 0.85);
    trim(m, 1, -0.031, 0.243, 0xa66a32, 0.021000000000000005, 0.85);
    trim(m, 1, 0.113, 0.196, 0xa66a32, 0.02099999999999999, 0.85);
    trim(m, 1, 0.186, 0.181, 0xa66a32, 0.02100000000000002, 0.85);
    round_sweep(
        m,
        7,
        &[[0., 0.039, 0., 0.059], [0., -0.019, 0., 0.103], [0., -0.09, 0., 0.093], [0., -0.151, 0., 0.063]],
        8,
        paint(0x38445b, 0.85, true),
    );
    line(
        m,
        7,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.004, 0.099],
            [0.017798373876248844, 0.014221342821066667, 0.099],
            [0.006798373876248843, 0.02548275200514976, 0.099],
            [-0.006798373876248841, 0.025482752005149763, 0.099],
            [-0.01779837387624884, 0.014221342821066671, 0.099],
            [-0.022, -0.003999999999999997, 0.099],
            [-0.017798373876248844, -0.022221342821066664, 0.099],
            [-0.006798373876248846, -0.03348275200514976, 0.099],
            [0.006798373876248839, -0.03348275200514976, 0.099],
            [0.01779837387624884, -0.022221342821066675, 0.099],
            [0.022, -0.004000000000000008, 0.099],
        ],
        0.94,
        6,
    );
    line(
        m,
        7,
        0x898383,
        0.009,
        &[
            [0.009899999999999999, -0.035, 0.111],
            [0.00800926824431198, -0.016778657178933336, 0.10756230589874906],
            [0.0030592682443119795, -0.005517247994850243, 0.09856230589874905],
            [-0.0030592682443119786, -0.00551724799485024, 0.08743769410125095],
            [-0.008009268244311979, -0.016778657178933332, 0.07843769410125095],
            [-0.009899999999999999, -0.034999999999999996, 0.075],
            [-0.00800926824431198, -0.053221342821066664, 0.07843769410125094],
            [-0.0030592682443119808, -0.06448275200514976, 0.08743769410125095],
            [0.0030592682443119777, -0.06448275200514977, 0.09856230589874905],
            [0.008009268244311979, -0.05322134282106668, 0.10756230589874904],
            [0.009899999999999999, -0.03500000000000001, 0.111],
        ],
        0.94,
        6,
    );
    line(
        m,
        7,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.066, 0.08700000000000001],
            [0.017798373876248844, -0.047778657178933336, 0.08700000000000001],
            [0.006798373876248843, -0.036517247994850247, 0.08700000000000001],
            [-0.006798373876248841, -0.03651724799485024, 0.08700000000000001],
            [-0.01779837387624884, -0.04777865717893333, 0.08700000000000001],
            [-0.022, -0.066, 0.08700000000000001],
            [-0.017798373876248844, -0.08422134282106666, 0.08700000000000001],
            [-0.006798373876248846, -0.09548275200514976, 0.08700000000000001],
            [0.006798373876248839, -0.09548275200514977, 0.08700000000000001],
            [0.01779837387624884, -0.08422134282106668, 0.08700000000000001],
            [0.022, -0.06600000000000002, 0.08700000000000001],
        ],
        0.94,
        6,
    );
    line(
        m,
        7,
        0x898383,
        0.009,
        &[
            [0.009899999999999999, -0.097, 0.099],
            [0.00800926824431198, -0.07877865717893334, 0.09556230589874906],
            [0.0030592682443119795, -0.06751724799485025, 0.08656230589874905],
            [-0.0030592682443119786, -0.06751724799485023, 0.07543769410125095],
            [-0.008009268244311979, -0.07877865717893333, 0.06643769410125096],
            [-0.009899999999999999, -0.097, 0.063],
            [-0.00800926824431198, -0.11522134282106666, 0.06643769410125094],
            [-0.0030592682443119808, -0.12648275200514977, 0.07543769410125095],
            [0.0030592682443119777, -0.12648275200514977, 0.08656230589874905],
            [0.008009268244311979, -0.11522134282106668, 0.09556230589874905],
            [0.009899999999999999, -0.09700000000000002, 0.099],
        ],
        0.94,
        6,
    );
    line(
        m,
        7,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.128, 0.07500000000000001],
            [0.017798373876248844, -0.10977865717893334, 0.07500000000000001],
            [0.006798373876248843, -0.09851724799485025, 0.07500000000000001],
            [-0.006798373876248841, -0.09851724799485023, 0.07500000000000001],
            [-0.01779837387624884, -0.10977865717893333, 0.07500000000000001],
            [-0.022, -0.128, 0.07500000000000001],
            [-0.017798373876248844, -0.14622134282106666, 0.07500000000000001],
            [-0.006798373876248846, -0.15748275200514977, 0.07500000000000001],
            [0.006798373876248839, -0.15748275200514977, 0.07500000000000001],
            [0.01779837387624884, -0.1462213428210667, 0.07500000000000001],
            [0.022, -0.128, 0.07500000000000001],
        ],
        0.94,
        6,
    );
    round_sweep(
        m,
        12,
        &[[0., 0.039, 0., 0.059], [0., -0.019, 0., 0.103], [0., -0.09, 0., 0.093], [0., -0.151, 0., 0.063]],
        8,
        paint(0x38445b, 0.85, true),
    );
    line(
        m,
        12,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.004, -0.099],
            [0.017798373876248844, 0.014221342821066667, -0.099],
            [0.006798373876248843, 0.02548275200514976, -0.099],
            [-0.006798373876248841, 0.025482752005149763, -0.099],
            [-0.01779837387624884, 0.014221342821066671, -0.099],
            [-0.022, -0.003999999999999997, -0.099],
            [-0.017798373876248844, -0.022221342821066664, -0.099],
            [-0.006798373876248846, -0.03348275200514976, -0.099],
            [0.006798373876248839, -0.03348275200514976, -0.099],
            [0.01779837387624884, -0.022221342821066675, -0.099],
            [0.022, -0.004000000000000008, -0.099],
        ],
        0.94,
        6,
    );
    line(
        m,
        12,
        0x898383,
        0.009,
        &[
            [0.009899999999999999, -0.035, -0.111],
            [0.00800926824431198, -0.016778657178933336, -0.10756230589874906],
            [0.0030592682443119795, -0.005517247994850243, -0.09856230589874905],
            [-0.0030592682443119786, -0.00551724799485024, -0.08743769410125095],
            [-0.008009268244311979, -0.016778657178933332, -0.07843769410125095],
            [-0.009899999999999999, -0.034999999999999996, -0.075],
            [-0.00800926824431198, -0.053221342821066664, -0.07843769410125094],
            [-0.0030592682443119808, -0.06448275200514976, -0.08743769410125095],
            [0.0030592682443119777, -0.06448275200514977, -0.09856230589874905],
            [0.008009268244311979, -0.05322134282106668, -0.10756230589874904],
            [0.009899999999999999, -0.03500000000000001, -0.111],
        ],
        0.94,
        6,
    );
    line(
        m,
        12,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.066, -0.08700000000000001],
            [0.017798373876248844, -0.047778657178933336, -0.08700000000000001],
            [0.006798373876248843, -0.036517247994850247, -0.08700000000000001],
            [-0.006798373876248841, -0.03651724799485024, -0.08700000000000001],
            [-0.01779837387624884, -0.04777865717893333, -0.08700000000000001],
            [-0.022, -0.066, -0.08700000000000001],
            [-0.017798373876248844, -0.08422134282106666, -0.08700000000000001],
            [-0.006798373876248846, -0.09548275200514976, -0.08700000000000001],
            [0.006798373876248839, -0.09548275200514977, -0.08700000000000001],
            [0.01779837387624884, -0.08422134282106668, -0.08700000000000001],
            [0.022, -0.06600000000000002, -0.08700000000000001],
        ],
        0.94,
        6,
    );
    line(
        m,
        12,
        0x898383,
        0.009,
        &[
            [0.009899999999999999, -0.097, -0.099],
            [0.00800926824431198, -0.07877865717893334, -0.09556230589874906],
            [0.0030592682443119795, -0.06751724799485025, -0.08656230589874905],
            [-0.0030592682443119786, -0.06751724799485023, -0.07543769410125095],
            [-0.008009268244311979, -0.07877865717893333, -0.06643769410125096],
            [-0.009899999999999999, -0.097, -0.063],
            [-0.00800926824431198, -0.11522134282106666, -0.06643769410125094],
            [-0.0030592682443119808, -0.12648275200514977, -0.07543769410125095],
            [0.0030592682443119777, -0.12648275200514977, -0.08656230589874905],
            [0.008009268244311979, -0.11522134282106668, -0.09556230589874905],
            [0.009899999999999999, -0.09700000000000002, -0.099],
        ],
        0.94,
        6,
    );
    line(
        m,
        12,
        0xa66a32,
        0.009,
        &[
            [0.022, -0.128, -0.07500000000000001],
            [0.017798373876248844, -0.10977865717893334, -0.07500000000000001],
            [0.006798373876248843, -0.09851724799485025, -0.07500000000000001],
            [-0.006798373876248841, -0.09851724799485023, -0.07500000000000001],
            [-0.01779837387624884, -0.10977865717893333, -0.07500000000000001],
            [-0.022, -0.128, -0.07500000000000001],
            [-0.017798373876248844, -0.14622134282106666, -0.07500000000000001],
            [-0.006798373876248846, -0.15748275200514977, -0.07500000000000001],
            [0.006798373876248839, -0.15748275200514977, -0.07500000000000001],
            [0.01779837387624884, -0.1462213428210667, -0.07500000000000001],
            [0.022, -0.128, -0.07500000000000001],
        ],
        0.94,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0., -0.039, 0., 0.177], [0., 0.029, 0., 0.131], [0., 0.148, 0., 0.123], [0., 0.211, 0., 0.1], [0., 0.257, 0., 0.046]],
        12,
        paint(0xb2632b, 0.6, true),
    );
    trim(m, 2, -0.021, 0.178, 0xebb24e, 0.013999999999999999, 0.85);
    trim(m, 2, 0.02, 0.145, 0xebb24e, 0.013999999999999999, 0.85);
    trim(m, 2, 0.125, 0.136, 0xebb24e, 0.014000000000000012, 0.85);
    trim(m, 2, 0.163, 0.129, 0xebb24e, 0.014000000000000012, 0.85);
    trim(m, 2, 0.21, 0.111, 0xebb24e, 0.014000000000000012, 0.85);
    round_sweep(
        m,
        2,
        &[[0.133, 0.028, 0., 0.007], [0.13, 0.073, 0., 0.017], [0.127, 0.113, 0., 0.008]],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.11518137870333035, 0.028, 0.06649999999999999, 0.007],
            [0.11258330249197704, 0.073, 0.06499999999999999, 0.017],
            [0.10998522628062372, 0.113, 0.06349999999999999, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.06650000000000002, 0.028, 0.11518137870333034, 0.007],
            [0.06500000000000002, 0.073, 0.11258330249197702, 0.017],
            [0.06350000000000001, 0.113, 0.10998522628062371, 0.008],
        ],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [8.1439012143299e-18, 0.028, 0.133, 0.007],
            [7.960204194457797e-18, 0.073, 0.13, 0.017],
            [7.776507174585693e-18, 0.113, 0.127, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.06649999999999998, 0.028, 0.11518137870333035, 0.007],
            [-0.06499999999999997, 0.073, 0.11258330249197704, 0.017],
            [-0.06349999999999997, 0.113, 0.10998522628062372, 0.008],
        ],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.11518137870333035, 0.028, 0.06649999999999999, 0.007],
            [-0.11258330249197704, 0.073, 0.06499999999999999, 0.017],
            [-0.10998522628062372, 0.113, 0.06349999999999999, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.133, 0.028, 1.62878024286598e-17, 0.007],
            [-0.13, 0.073, 1.5920408388915593e-17, 0.017],
            [-0.127, 0.113, 1.5553014349171385e-17, 0.008],
        ],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.11518137870333037, 0.028, -0.06649999999999996, 0.007],
            [-0.11258330249197705, 0.073, -0.06499999999999996, 0.017],
            [-0.10998522628062374, 0.113, -0.06349999999999996, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.06650000000000006, 0.028, -0.11518137870333033, 0.007],
            [-0.06500000000000006, 0.073, -0.11258330249197701, 0.017],
            [-0.06350000000000006, 0.113, -0.10998522628062368, 0.008],
        ],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-2.4431703642989695e-17, 0.028, -0.133, 0.007],
            [-2.3880612583373387e-17, 0.073, -0.13, 0.017],
            [-2.3329521523757076e-17, 0.113, -0.127, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.06650000000000002, 0.028, -0.11518137870333034, 0.007],
            [0.06500000000000002, 0.073, -0.11258330249197702, 0.017],
            [0.06350000000000001, 0.113, -0.10998522628062371, 0.008],
        ],
        6,
        paint(0x171526, 0.36, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.11518137870333031, 0.028, -0.06650000000000006, 0.007],
            [0.112583302491977, 0.073, -0.06500000000000006, 0.017],
            [0.10998522628062367, 0.113, -0.06350000000000006, 0.008],
        ],
        6,
        paint(0xe34d14, 2., false),
    );
    line(
        m,
        2,
        0xa66a32,
        0.022,
        &[[-0.052, 0.221, 0.], [-0.057, 0.291, 0.], [0., 0.327, 0.], [0.056, 0.297, 0.], [0.047, 0.227, 0.]],
        0.89,
        6,
    );
    line(
        m,
        2,
        0xff680e,
        0.006,
        &[
            [0.034, 0.21, 0.099],
            [0.059, 0.146, 0.118],
            [0.017, 0.123, 0.14],
            [0.046, 0.062, 0.126],
            [0.016, 0.021, 0.142],
            [0.026, -0.029, 0.179],
        ],
        2.,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.143, 0.022, 0., 0.021], [0.134, 0.082, 0., 0.021], [0.136, 0.13, 0., 0.017]],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[[0.161, 0.029, 0., 0.009], [0.154, 0.069, 0., 0.012], [0.152, 0.118, 0., 0.001]],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.13, 0.163, 0.], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.184, 0.122, 0.], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.12883854811004591, 0.022, 0.06204537469381081, 0.021],
            [0.12072982829892417, 0.082, 0.05814042104175279, 0.021],
            [0.12253176603472901, 0.13, 0.05900818851998791, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.14505598773228948, 0.029, 0.06985528199792686, 0.009],
            [0.13874920565697255, 0.069, 0.06681809582410395, 0.012],
            [0.1369472679211677, 0.118, 0.06595032834586884, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.11712595282731449, 0.163, 0.05640488608528256], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.16577827169404513, 0.12576318301970807, 0.08243791043233605], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.0891590416657989, 0.022, 0.11180190199292825, 0.021],
            [0.0835476334490703, 0.082, 0.104765418650716, 0.021],
            [0.08479461305278778, 0.13, 0.10632908161565206, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.10038185809925611, 0.029, 0.1258748686773528, 0.009],
            [0.09601742948624498, 0.069, 0.12040204830007659, 0.012],
            [0.0947704498825275, 0.118, 0.11883838533514053, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.08105367424163537, 0.163, 0.10163809272084388], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.11472212354200698, 0.13630738752936813, 0.14854798166892566], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.03182049355575296, 0.022, 0.13941469144200078, 0.021],
            [0.029817805150146138, 0.082, 0.13064034023236437, 0.021],
            [0.03026284701805877, 0.13, 0.13259019605672803, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.035825870366966626, 0.029, 0.15696339386127361, 0.009],
            [0.03426822382927242, 0.069, 0.15013889847600084, 0.012],
            [0.0338231819613598, 0.118, 0.14818904265163718, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.02892772141432088, 0.163, 0.12674062858363708], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.04094385184796186, 0.15154420450966005, 0.1852363033145465], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.03182049355575295, 0.022, 0.13941469144200078, 0.021],
            [-0.029817805150146124, 0.082, 0.13064034023236437, 0.021],
            [-0.03026284701805875, 0.13, 0.13259019605672803, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.03582587036696661, 0.029, 0.15696339386127361, 0.009],
            [-0.03426822382927241, 0.069, 0.15013889847600084, 0.012],
            [-0.03382318196135978, 0.118, 0.14818904265163718, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.028927721414320866, 0.163, 0.12674062858363708], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.040943851847961836, 0.16845579549033995, 0.1852363033145465], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.08915904166579888, 0.022, 0.11180190199292826, 0.021],
            [-0.08354763344907029, 0.082, 0.10476541865071601, 0.021],
            [-0.08479461305278777, 0.13, 0.10632908161565208, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.1003818580992561, 0.029, 0.1258748686773528, 0.009],
            [-0.09601742948624495, 0.069, 0.1204020483000766, 0.012],
            [-0.09477044988252749, 0.118, 0.11883838533514055, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.08105367424163536, 0.163, 0.1016380927208439], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.11472212354200696, 0.18369261247063187, 0.1485479816689257], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.12883854811004591, 0.022, 0.06204537469381082, 0.021],
            [-0.12072982829892416, 0.082, 0.05814042104175281, 0.021],
            [-0.122531766034729, 0.13, 0.059008188519987924, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.14505598773228948, 0.029, 0.06985528199792687, 0.009],
            [-0.13874920565697252, 0.069, 0.06681809582410397, 0.012],
            [-0.13694726792116768, 0.118, 0.06595032834586885, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.11712595282731447, 0.163, 0.056404886085282574], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.1657782716940451, 0.19423681698029194, 0.08243791043233606], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.143, 0.022, 1.751244922780715e-17, 0.021],
            [-0.134, 0.082, 1.6410267108574534e-17, 0.021],
            [-0.136, 0.13, 1.6655196468404004e-17, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.161, 0.029, 1.9716813466272386e-17, 0.009],
            [-0.154, 0.069, 1.8859560706869238e-17, 0.012],
            [-0.152, 0.118, 1.8614631347039768e-17, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.13, 0.163, 1.5920408388915593e-17], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.184, 0.198, 2.3268289183799712e-17], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.12883854811004591, 0.022, -0.06204537469381079, 0.021],
            [-0.12072982829892417, 0.082, -0.05814042104175278, 0.021],
            [-0.12253176603472901, 0.13, -0.059008188519987896, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.14505598773228948, 0.029, -0.06985528199792684, 0.009],
            [-0.13874920565697255, 0.069, -0.06681809582410393, 0.012],
            [-0.1369472679211677, 0.118, -0.06595032834586882, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.11712595282731449, 0.163, -0.056404886085282546], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.16577827169404513, 0.19423681698029194, -0.08243791043233602], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.08915904166579891, 0.022, -0.11180190199292823, 0.021],
            [-0.08354763344907032, 0.082, -0.10476541865071598, 0.021],
            [-0.08479461305278779, 0.13, -0.10632908161565205, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.10038185809925614, 0.029, -0.12587486867735279, 0.009],
            [-0.09601742948624499, 0.069, -0.12040204830007657, 0.012],
            [-0.09477044988252752, 0.118, -0.1188383853351405, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.08105367424163538, 0.163, -0.10163809272084387], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.114722123542007, 0.18369261247063187, -0.14854798166892563], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [-0.031820493555752984, 0.022, -0.13941469144200078, 0.021],
            [-0.029817805150146155, 0.082, -0.13064034023236437, 0.021],
            [-0.030262847018058786, 0.13, -0.13259019605672803, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [-0.03582587036696665, 0.029, -0.15696339386127361, 0.009],
            [-0.03426822382927244, 0.069, -0.15013889847600084, 0.012],
            [-0.03382318196135982, 0.118, -0.14818904265163718, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [-0.028927721414320897, 0.163, -0.12674062858363708], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [-0.040943851847961885, 0.16845579549033995, -0.1852363033145465], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.0318204935557528, 0.022, -0.1394146914420008, 0.021],
            [0.02981780515014599, 0.082, -0.1306403402323644, 0.021],
            [0.030262847018058616, 0.13, -0.13259019605672806, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.035825870366966446, 0.029, -0.15696339386127364, 0.009],
            [0.034268223829272255, 0.069, -0.15013889847600087, 0.012],
            [0.033823181961359625, 0.118, -0.1481890426516372, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.028927721414320734, 0.163, -0.1267406285836371], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.040943851847961656, 0.1515442045096601, -0.18523630331454652], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.08915904166579887, 0.022, -0.11180190199292826, 0.021],
            [0.08354763344907028, 0.082, -0.10476541865071601, 0.021],
            [0.08479461305278775, 0.13, -0.10632908161565208, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.10038185809925608, 0.029, -0.1258748686773528, 0.009],
            [0.09601742948624493, 0.069, -0.1204020483000766, 0.012],
            [0.09477044988252747, 0.118, -0.11883838533514055, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.08105367424163534, 0.163, -0.1016380927208439], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.11472212354200693, 0.13630738752936813, -0.1485479816689257], [0.034, 0.035, 0.034], paint(0x915126, 0.73, false));
    round_sweep(
        m,
        2,
        &[
            [0.12883854811004597, 0.022, -0.06204537469381072, 0.021],
            [0.1207298282989242, 0.082, -0.05814042104175271, 0.021],
            [0.12253176603472904, 0.13, -0.05900818851998783, 0.017],
        ],
        6,
        paint(0x643226, 0.69, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.14505598773228953, 0.029, -0.06985528199792676, 0.009],
            [0.13874920565697257, 0.069, -0.06681809582410386, 0.012],
            [0.13694726792116774, 0.118, -0.06595032834586874, 0.001],
        ],
        6,
        paint(0xff8a19, 2., false),
    );
    m.orb(2, [0.11712595282731453, 0.163, -0.05640488608528248], [0.006, 0.007, 0.006], paint(0xebb24e, 0.86, false));
    m.orb(1, [0.16577827169404516, 0.12576318301970807, -0.08243791043233593], [0.034, 0.035, 0.034], paint(0xa66a32, 0.73, false));
    line(m, 1, 0xebb24e, 0.017, &[[0.084, 0.219, -0.147], [0.174, 0.146, -0.122], [0.208, 0.093, -0.061], [0.209, 0.067, 0.]], 0.48, 6);
    line(m, 1, 0xa66a32, 0.013, &[[0.071, 0.21, -0.153], [0.18, 0.128, -0.129], [0.2, 0.095, -0.053], [0.221, 0.048, 0.]], 0.34, 6);
    line(m, 1, 0xebb24e, 0.017, &[[0.084, 0.219, 0.147], [0.174, 0.146, 0.122], [0.208, 0.093, 0.061], [0.209, 0.067, 0.]], 0.48, 6);
    line(m, 1, 0xa66a32, 0.013, &[[0.071, 0.21, 0.153], [0.18, 0.128, 0.129], [0.2, 0.095, 0.053], [0.221, 0.048, 0.]], 0.34, 6);
    round_sweep(m, 9, &[[-0.14, 0., 0., 0.033], [0.28, 0., 0., 0.026], [0.36, 0., 0., 0.07]], 9, paint(0xa66a32, 0.4, true));
    round_sweep(
        m,
        9,
        &[[0.309, 0., 0., 0.046], [0.367, 0., 0., 0.119], [0.538, 0., 0., 0.13], [0.607, 0., 0., 0.169], [0.63, 0., 0., 0.171]],
        14,
        paint(0xb2632b, 0.8, true),
    );
    round_sweep(m, 9, &[[0.631, 0., 0., 0.16], [0.633, 0., 0., 0.153]], 12, paint(0x171526, 0.44, false));
    round_sweep(
        m,
        9,
        &[[0.634, 0., 0., 0.121], [0.658, 0., 0., 0.092], [0.667, 0., 0., 0.076]],
        8,
        Paint { crease: true, ..paint(0xebb24e, 0.94, false) },
    );
    round_sweep(m, 9, &[[0.325, 0., 0., 0.095], [0.34500000000000003, 0., 0., 0.095]], 12, paint(0xebb24e, 1., false));
    round_sweep(m, 9, &[[0.39999999999999997, 0., 0., 0.132], [0.42, 0., 0., 0.132]], 12, paint(0xebb24e, 1., false));
    round_sweep(m, 9, &[[0.527, 0., 0., 0.145], [0.547, 0., 0., 0.145]], 12, paint(0xebb24e, 1., false));
    round_sweep(m, 9, &[[0.599, 0., 0., 0.175], [0.619, 0., 0., 0.175]], 12, paint(0xebb24e, 1., false));
    round_sweep(m, 9, &[[0.429, 0.13, 0., 0.012], [0.472, 0.13, 0., 0.021], [0.517, 0.13, 0., 0.009]], 7, paint(0xff680e, 2., false));
    round_sweep(
        m,
        9,
        &[
            [0.429, 0.11258330249197704, 0.06499999999999999, 0.012],
            [0.472, 0.11258330249197704, 0.06499999999999999, 0.021],
            [0.517, 0.11258330249197704, 0.06499999999999999, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, 0.06500000000000002, 0.11258330249197702, 0.012],
            [0.472, 0.06500000000000002, 0.11258330249197702, 0.021],
            [0.517, 0.06500000000000002, 0.11258330249197702, 0.009],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, 7.960204194457797e-18, 0.13, 0.012],
            [0.472, 7.960204194457797e-18, 0.13, 0.021],
            [0.517, 7.960204194457797e-18, 0.13, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -0.06499999999999997, 0.11258330249197704, 0.012],
            [0.472, -0.06499999999999997, 0.11258330249197704, 0.021],
            [0.517, -0.06499999999999997, 0.11258330249197704, 0.009],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -0.11258330249197704, 0.06499999999999999, 0.012],
            [0.472, -0.11258330249197704, 0.06499999999999999, 0.021],
            [0.517, -0.11258330249197704, 0.06499999999999999, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -0.13, 1.5920408388915593e-17, 0.012],
            [0.472, -0.13, 1.5920408388915593e-17, 0.021],
            [0.517, -0.13, 1.5920408388915593e-17, 0.009],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -0.11258330249197705, -0.06499999999999996, 0.012],
            [0.472, -0.11258330249197705, -0.06499999999999996, 0.021],
            [0.517, -0.11258330249197705, -0.06499999999999996, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -0.06500000000000006, -0.11258330249197701, 0.012],
            [0.472, -0.06500000000000006, -0.11258330249197701, 0.021],
            [0.517, -0.06500000000000006, -0.11258330249197701, 0.009],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, -2.3880612583373387e-17, -0.13, 0.012],
            [0.472, -2.3880612583373387e-17, -0.13, 0.021],
            [0.517, -2.3880612583373387e-17, -0.13, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, 0.06500000000000002, -0.11258330249197702, 0.012],
            [0.472, 0.06500000000000002, -0.11258330249197702, 0.021],
            [0.517, 0.06500000000000002, -0.11258330249197702, 0.009],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        9,
        &[
            [0.429, 0.112583302491977, -0.06500000000000006, 0.012],
            [0.472, 0.112583302491977, -0.06500000000000006, 0.021],
            [0.517, 0.112583302491977, -0.06500000000000006, 0.009],
        ],
        7,
        paint(0x171526, 0.6, false),
    );
}

#[rustfmt::skip]
fn wyrm(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[5].at = [-0.117, -0.043, 0.];
    r.joint("spine0", 5, [-0.256, -0.139, 0.017]);
    r.bones[19].flex = Some([1., 0.69, 1.]);
    r.joint("spine1", 19, [-0.244, 0.12100000000000001, 0.05499999999999999]);
    r.bones[20].flex = Some([2., 0.69, 1.]);
    r.joint("spine2", 20, [-0.22599999999999998, 0.174, -0.06199999999999999]);
    r.bones[21].flex = Some([3., 0.69, 1.]);
    r.joint("mandible", 2, [0., 0., 0.]);
    r.joint("wrist1", 6, [-0.199, 0.203, 0.286]);
    r.bones[23].flex = Some([2., 0.54, 1.]);
    r.bones[23].wing = 1;
    r.joint("fan1", 23, [0.199, -0.203, -0.286]);
    r.joint("wrist-1", 10, [-0.199, 0.203, -0.286]);
    r.bones[25].flex = Some([2., 0.54, -1.]);
    r.bones[25].wing = -1;
    r.joint("fan-1", 25, [0.199, -0.203, 0.286]);
    r.tip = [0.31, -0.046, 0.];
    r.tip_parent = 2;

    // torso
    surface(
        m,
        1,
        &[0, 1, 2],
        Loft,
        Profile {
            sides: 24,
            steps: 5,
            gloss: 0.44,
            joints: &[[0.02, 0.42, 1.], [0.6, 0.97, 2.]],
            bevel: 0.25,
            ..Profile::new(0, 0x1d586e, LACQUER)
        },
        &[
            [-169., -113., 0., 105., 99., 0.],
            [-77., -74., 0., 138., 130., 0.],
            [22., -19., 0., 166., 147., 0.],
            [64., 81., 0., 140., 131., 0.],
            [53., 168., 0., 111., 113., 0.],
            [49., 222., 0., 96., 103., 0.],
            [70., 279., 0., 84., 83., 0.],
            [117., 359., 0., 65., 57., 0.],
        ],
    );

    // tail
    surface(
        m,
        5,
        &[5, 19, 20, 21],
        Loft,
        Profile {
            sides: 16,
            steps: 6,
            gloss: 0.12,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x1d586e, CLOTH)
        },
        &[
            [0., 0., 0., 156., 156., 0.],
            [-120., -94., 0., 132., 132., 0.],
            [-256., -139., 17., 112., 112., 0.],
            [-390., -104., 53., 94., 94., 0.],
            [-500., -18., 72., 71., 71., 0.],
            [-608., 125., 20., 54., 54., 0.],
            [-726., 156., 10., 37., 37., 0.],
        ],
    );
    surface(
        m,
        5,
        &[5, 19, 20, 21],
        Loft,
        Profile {
            sides: 6,
            steps: 6,
            gloss: 0.59,
            joints: &[[0.10666666666666667, 0.3333333333333333, 1.], [0.44, 0.6666666666666666, 2.], [0.7733333333333333, 1., 3.]],
            ..Profile::new(0, 0x73eeff, CLOTH)
        },
        &[
            [0., -98.28, 124.8, 4., 4., 0.],
            [-120., -177.16, 105.6, 4., 4., 0.],
            [-256., -209.56, 106.6, 4., 4., 0.],
            [-390., -163.22, 128.2, 4., 4., 0.],
            [-500., -62.73, 128.8, 4., 4., 0.],
            [-608., 90.98, 63.2, 4., 4., 0.],
            [-726., 132.69, 39.6, 4., 4., 0.],
        ],
    );
    wyrm_fittings(m);
}

#[rustfmt::skip]
fn wyrm_fittings(m: &mut Model) {
    // Wyrm
    m.sweep(
        1,
        &[
            [0.008, -0.082, 0., 0.053, 0.103],
            [0.146, -0.014, 0., 0.059, 0.113],
            [0.196, 0.114, 0., 0.043, 0.099],
            [0.147, 0.187, 0., 0.044, 0.087],
            [0.125, 0.253, 0., 0.041, 0.076],
        ],
        10,
        paint(0xa8ebff, 0.6, true),
    );
    round_sweep(
        m,
        1,
        &[[0.097, -0.018, 0.083, 0.006], [0.133, -0.022, 0., 0.011], [0.097, -0.018, -0.083, 0.006]],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.018, 0., 0.047], [-0.154, 0.021, 0., 0.033], [-0.201, 0.058, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[[0.134, 0.026, 0.083, 0.006], [0.16999999999999998, 0.022, 0., 0.011], [0.134, 0.026, -0.083, 0.006]],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.05, 0., 0.047], [-0.154, 0.061, 0., 0.033], [-0.201, 0.10300000000000001, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[[0.208, 0.06999999999999999, 0.083, 0.006], [0.244, 0.066, 0., 0.011], [0.208, 0.06999999999999999, -0.083, 0.006]],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.082, 0., 0.047], [-0.154, 0.101, 0., 0.033], [-0.201, 0.148, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[
            [0.24500000000000002, 0.114, 0.083, 0.006],
            [0.281, 0.11000000000000001, 0., 0.011],
            [0.24500000000000002, 0.114, -0.083, 0.006],
        ],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.114, 0., 0.047], [-0.154, 0.141, 0., 0.033], [-0.201, 0.193, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[
            [0.20800000000000005, 0.158, 0.083, 0.006],
            [0.24400000000000005, 0.154, 0., 0.011],
            [0.20800000000000005, 0.158, -0.083, 0.006],
        ],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.146, 0., 0.047], [-0.154, 0.181, 0., 0.033], [-0.201, 0.238, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[
            [0.134, 0.20200000000000004, 0.083, 0.006],
            [0.16999999999999998, 0.19800000000000004, 0., 0.011],
            [0.134, 0.20200000000000004, -0.083, 0.006],
        ],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.178, 0., 0.047], [-0.154, 0.221, 0., 0.033], [-0.201, 0.283, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        1,
        &[
            [0.097, 0.24600000000000002, 0.083, 0.006],
            [0.133, 0.24200000000000002, 0., 0.011],
            [0.097, 0.24600000000000002, -0.083, 0.006],
        ],
        5,
        paint(0x223451, 0.53, false),
    );
    round_sweep(
        m,
        1,
        &[[-0.094, 0.21, 0., 0.047], [-0.154, 0.261, 0., 0.033], [-0.201, 0.328, 0., 0.001]],
        5,
        paint(0xa8ebff, 0.69, true),
    );
    round_sweep(
        m,
        0,
        &[[0.05, 0.07, 0., 0.122], [-0.035, -0.022, 0., 0.161], [-0.134, -0.047, 0., 0.14], [-0.217, 0.009, 0., 0.074]],
        10,
        paint(0x1d586e, 0.46, true),
    );
    round_sweep(
        m,
        5,
        &[
            [0.027, 0., -0.07332, 0.07176],
            [-0.031, 0.039, -0.13104, 0.060840000000000005],
            [-0.127, 0.20592000000000002, -0.17004000000000002, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        5,
        &[[0.044, -0.019, -0.12636, 0.05928], [0., -0.036, -0.156, 0.054599999999999996], [-0.104, 0.009, -0.156, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        5,
        &[
            [0.027, 0., 0.07332, 0.07176],
            [-0.031, 0.039, 0.13104, 0.060840000000000005],
            [-0.127, 0.20592000000000002, 0.17004000000000002, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        5,
        &[[0.044, -0.019, 0.12636, 0.05928], [0., -0.036, 0.156, 0.054599999999999996], [-0.104, 0.009, 0.156, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        5,
        &[[-0.093, -0.094, -0.06204, 0.06072], [-0.151, -0.055, -0.11088, 0.051480000000000005], [-0.247, 0.08024, -0.14388, 0.001]],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        5,
        &[
            [-0.076, -0.113, -0.10692000000000002, 0.05016],
            [-0.12, -0.13, -0.132, 0.0462],
            [-0.22399999999999998, -0.085, -0.132, 0.001],
        ],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        5,
        &[[-0.093, -0.094, 0.06204, 0.06072], [-0.151, -0.055, 0.11088, 0.051480000000000005], [-0.247, 0.08024, 0.14388, 0.001]],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        5,
        &[[-0.076, -0.113, 0.10692000000000002, 0.05016], [-0.12, -0.13, 0.132, 0.0462], [-0.22399999999999998, -0.085, 0.132, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        19,
        &[
            [0.027, 0., -0.05264, 0.05152],
            [-0.031, 0.039, -0.09408, 0.043680000000000004],
            [-0.127, 0.14784, -0.12208000000000001, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        19,
        &[[0.044, -0.019, -0.09072000000000001, 0.04256], [0., -0.036, -0.112, 0.0392], [-0.104, 0.009, -0.112, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        19,
        &[[0.027, 0., 0.05264, 0.05152], [-0.031, 0.039, 0.09408, 0.043680000000000004], [-0.127, 0.14784, 0.12208000000000001, 0.001]],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        19,
        &[[0.044, -0.019, 0.09072000000000001, 0.04256], [0., -0.036, 0.112, 0.0392], [-0.104, 0.009, 0.112, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        19,
        &[
            [-0.10700000000000001, 0.03500000000000002, -0.00818, 0.04324],
            [-0.165, 0.07400000000000001, -0.042960000000000005, 0.03666],
            [-0.261, 0.15908000000000003, -0.06646000000000002, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        19,
        &[
            [-0.09000000000000001, 0.016000000000000018, -0.04014, 0.03572],
            [-0.134, -0.00099999999999998, -0.058, 0.0329],
            [-0.238, 0.04400000000000002, -0.058, 0.001],
        ],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        19,
        &[
            [-0.10700000000000001, 0.03500000000000002, 0.08018, 0.04324],
            [-0.165, 0.07400000000000001, 0.11496, 0.03666],
            [-0.261, 0.15908000000000003, 0.13846, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        19,
        &[
            [-0.09000000000000001, 0.016000000000000018, 0.11213999999999999, 0.03572],
            [-0.134, -0.00099999999999998, 0.13, 0.0329],
            [-0.238, 0.04400000000000002, 0.13, 0.001],
        ],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        20,
        &[[0.027, 0., -0.03337, 0.03266], [-0.031, 0.039, -0.05963999999999999, 0.02769], [-0.127, 0.09372, -0.07739, 0.001]],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        20,
        &[[0.044, -0.019, -0.05751, 0.026979999999999997], [0., -0.036, -0.071, 0.024849999999999997], [-0.104, 0.009, -0.071, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        20,
        &[[0.027, 0., 0.03337, 0.03266], [-0.031, 0.039, 0.05963999999999999, 0.02769], [-0.127, 0.09372, 0.07739, 0.001]],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        20,
        &[[0.044, -0.019, 0.05751, 0.026979999999999997], [0., -0.036, 0.071, 0.024849999999999997], [-0.104, 0.009, 0.071, 0.001]],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        20,
        &[
            [-0.08099999999999999, 0.143, -0.07737999999999999, 0.02484],
            [-0.13899999999999998, 0.182, -0.09735999999999999, 0.02106],
            [-0.235, 0.21427999999999997, -0.11085999999999999, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        20,
        &[
            [-0.06399999999999999, 0.12399999999999999, -0.09573999999999999, 0.02052],
            [-0.10799999999999998, 0.10699999999999998, -0.10599999999999998, 0.0189],
            [-0.21199999999999997, 0.152, -0.10599999999999998, 0.001],
        ],
        5,
        paint(0x223451, 0.64, false),
    );
    round_sweep(
        m,
        20,
        &[
            [-0.08099999999999999, 0.143, -0.02661999999999999, 0.02484],
            [-0.13899999999999998, 0.182, -0.006639999999999993, 0.02106],
            [-0.235, 0.21427999999999997, 0.006860000000000012, 0.001],
        ],
        5,
        paint(0xa8ebff, 0.89, true),
    );
    round_sweep(
        m,
        20,
        &[
            [-0.06399999999999999, 0.12399999999999999, -0.00825999999999999, 0.02052],
            [-0.10799999999999998, 0.10699999999999998, 0.0020000000000000087, 0.0189],
            [-0.21199999999999997, 0.152, 0.0020000000000000087, 0.001],
        ],
        5,
        paint(0x223451, 0.64, false),
    );
    m.sweep(
        21,
        &[
            [0.021, 0., 0., 0.032, f64::NAN],
            [-0.059, 0.026, 0., 0.079, 0.028],
            [-0.114, 0.018, 0., 0.051, 0.022],
            [-0.209, -0.014, 0., 0.001, f64::NAN],
        ],
        5,
        paint(0xa8ebff, 0.97, true),
    );
    line(m, 21, 0x73eeff, 0.006, &[[0., 0., 0.032], [-0.081, 0.021, 0.034], [-0.204, -0.013, 0.]], 2., 6);
    m.sweep(
        2,
        &[
            [-0.063, 0.121, 0., 0.101, f64::NAN],
            [0.033, 0.108, 0., 0.143, f64::NAN],
            [0.146, 0.081, 0., 0.111, f64::NAN],
            [0.266, 0.034, 0., 0.043, 0.063],
            [0.34, 0.041, 0., 0.025, 0.053],
        ],
        10,
        paint(0x223451, 0.47, true),
    );
    m.sweep(
        22,
        &[[0.076, 0.03, 0., 0.033, 0.084], [0.18, -0.042, 0., 0.038, 0.084], [0.294, -0.109, 0., 0.018, 0.052]],
        9,
        paint(0x19304c, 0.32, false),
    );
    m.sweep(
        22,
        &[[0.089, 0.023, 0., 0.022, f64::NAN], [0.166, -0.009, 0., 0.009, 0.056], [0.27, -0.089, 0., 0.003, 0.029]],
        7,
        paint(0x73eeff, 2., false),
    );
    m.sweep(
        22,
        &[
            [0.027, 0.013, 0., 0.08, f64::NAN],
            [0.159, -0.036, 0., 0.046, 0.081],
            [0.247, -0.107, 0., 0.035, 0.054],
            [0.297, -0.13, 0., 0.014, 0.04],
        ],
        8,
        paint(0x1d586e, 0.46, true),
    );
    m.sweep(
        2,
        &[
            [0.034, 0.149, 0., 0.07, f64::NAN],
            [0.158, 0.106, 0., 0.08, f64::NAN],
            [0.288, 0.059, 0., 0.035, 0.068],
            [0.336, 0.082, 0., 0.014, 0.036],
        ],
        7,
        paint(0xa8ebff, 0.6, true),
    );
    m.plate(
        2,
        vec![[0.18, 0.06, 0.11], [0.109, 0.077, 0.146], [-0.010000000000000009, 0.146, 0.138], [0.142, 0.11499999999999999, 0.127]],
        0.022,
        0.007,
        paint(0xa8ebff, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.18, 0.06, 0.11], [0.09999999999999999, 0.098, 0.149], [-0.010000000000000009, 0.146, 0.138]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.132, 0.08399999999999999, 0.124],
            [0.06100000000000001, 0.10099999999999999, 0.16],
            [-0.08399999999999999, 0.207, 0.152],
            [0.094, 0.13899999999999998, 0.14100000000000001],
        ],
        0.022,
        0.007,
        paint(0x447dac, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.132, 0.08399999999999999, 0.124], [0.052000000000000005, 0.122, 0.163], [-0.08399999999999999, 0.207, 0.152]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.08399999999999999, 0.108, 0.138],
            [0.012999999999999998, 0.125, 0.17400000000000002],
            [-0.158, 0.268, 0.166],
            [0.04599999999999999, 0.163, 0.15500000000000003],
        ],
        0.022,
        0.007,
        paint(0xa8ebff, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.08399999999999999, 0.108, 0.138], [0.00399999999999999, 0.146, 0.17700000000000002], [-0.158, 0.268, 0.166]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.035999999999999976, 0.132, 0.152],
            [-0.03500000000000002, 0.14900000000000002, 0.188],
            [-0.23200000000000004, 0.32899999999999996, 0.18],
            [-0.0020000000000000226, 0.187, 0.16899999999999998],
        ],
        0.022,
        0.007,
        paint(0x447dac, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[
            [0.035999999999999976, 0.132, 0.152],
            [-0.044000000000000025, 0.17, 0.191],
            [-0.23200000000000004, 0.32899999999999996, 0.18],
        ],
        0.9,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.047, 0.153, 0.16, 0.012], [0.123, 0.102, 0.15, 0.029], [0.19, 0.064, 0.103, 0.009]],
        7,
        paint(0x223451, 0.72, false),
    );
    round_sweep(
        m,
        2,
        &[[0.061, 0.136, 0.177, 0.], [0.124, 0.103, 0.175, 0.014], [0.181, 0.077, 0.126, 0.002]],
        6,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.096, 0.117, 0.179, 0.], [0.123, 0.103, 0.185, 0.007], [0.164, 0.088, 0.152, 0.]],
        5,
        paint(0xfffff4, 2., false),
    );
    m.sweep(
        22,
        &[
            [0.177, -0.034, 0.078, 0.012, f64::NAN],
            [0.18562499999999998, -0.026750000000000003, 0.07799999999999999, 0.011062499999999998, 0.011062499999999998],
            [0.194, -0.015000000000000003, 0.078, 0.009, f64::NAN],
            [0.1940625, 0.004187499999999997, 0.07799999999999999, 0.0043124999999999995, 0.0043124999999999995],
            [0.192, 0.020999999999999998, 0.078, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.211, -0.058, 0.071, 0.012, f64::NAN],
            [0.219625, -0.04963062922066225, 0.071, 0.011062499999999998, 0.011062499999999998],
            [0.22799999999999998, -0.03900000000000001, 0.071, 0.009, f64::NAN],
            [0.22806249999999997, -0.028767466234702006, 0.071, 0.0043124999999999995, 0.0043124999999999995],
            [0.22599999999999998, -0.02090993246940401, 0.071, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.245, -0.082, 0.064, 0.012, f64::NAN],
            [0.253625, -0.07472759578624083, 0.064, 0.011062499999999998, 0.011062499999999998],
            [0.262, -0.063, 0.064, 0.009, f64::NAN],
            [0.26206250000000003, -0.04399173371007336, 0.064, 0.0043124999999999995, 0.0043124999999999995],
            [0.26, -0.02735846742014671, 0.064, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.279, -0.10600000000000001, 0.056999999999999995, 0.012, f64::NAN],
            [0.287625, -0.09767498922768987, 0.056999999999999995, 0.011062499999999998, 0.011062499999999998],
            [0.29600000000000004, -0.08700000000000001, 0.056999999999999995, 0.009, f64::NAN],
            [0.2960625, -0.07641258617848104, 0.056999999999999995, 0.0043124999999999995, 0.0043124999999999995],
            [0.29400000000000004, -0.0682001723569621, 0.056999999999999995, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.orb(2, [0.314, 0.068, 0.054], [0.018, 0.008, 0.006], paint(0x223451, 0.42, false));
    round_sweep(m, 2, &[[0.16, 0.033, 0.08, 0.017], [0.163, -0.035, 0.077, 0.001]], 6, paint(0xfffff4, 0.7, false));
    round_sweep(
        m,
        2,
        &[[0.185, 0.025, 0.073, 0.017], [0.188, -0.010000000000000002, 0.06999999999999999, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(m, 22, &[[0.185, -0.06, 0.068, 0.012], [0.205, -0.027000000000000003, 0.068, 0.]], 5, paint(0xfffff4, 0.73, false));
    round_sweep(
        m,
        2,
        &[[0.21000000000000002, 0.017, 0.066, 0.017], [0.21300000000000002, -0.051000000000000004, 0.063, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.23500000000000001, 0.009000000000000001, 0.059, 0.017],
            [0.23800000000000002, -0.026000000000000002, 0.055999999999999994, 0.001],
        ],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(m, 22, &[[0.23500000000000001, -0.084, 0.068, 0.012], [0.255, -0.047, 0.068, 0.]], 5, paint(0xfffff4, 0.73, false));
    round_sweep(
        m,
        2,
        &[[0.26, 0.0010000000000000009, 0.052000000000000005, 0.017], [0.263, -0.067, 0.049, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        2,
        &[[0.28500000000000003, -0.006999999999999999, 0.045, 0.017], [0.28800000000000003, -0.042, 0.041999999999999996, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        22,
        &[[0.28500000000000003, -0.108, 0.068, 0.012], [0.30500000000000005, -0.067, 0.068, 0.]],
        5,
        paint(0xfffff4, 0.73, false),
    );
    round_sweep(
        m,
        2,
        &[[0.051, 0.124, 0.146, 0.005], [0.109, 0.096, 0.133, 0.023], [0.172, 0.066, 0.088, 0.006]],
        6,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.156, 0.104, 0.086, 0.029],
            [0.05, 0.165, 0.129, 0.047],
            [-0.088, 0.228, 0.13, 0.041],
            [-0.206, 0.305, 0.191, 0.024],
            [-0.244, 0.411, 0.213, 0.002],
        ],
        6,
        paint(0xa8ebff, 0.9, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.012, 0.09, 0.048], [-0.057, 0.024, 0.144, 0.046], [-0.196, -0.029639999999999996, 0.143, 0.001]],
        5,
        paint(0xa8ebff, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.05, 0.09, 0.048], [-0.057, 0.062, 0.144, 0.046], [-0.196, 0.03800000000000001, 0.143, 0.001]],
        5,
        paint(0x5fb9d6, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.088, 0.09, 0.048], [-0.057, 0.09999999999999999, 0.144, 0.046], [-0.196, 0.10564000000000001, 0.143, 0.001]],
        5,
        paint(0xa8ebff, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.126, 0.09, 0.048], [-0.057, 0.138, 0.144, 0.046], [-0.196, 0.17328000000000002, 0.143, 0.001]],
        5,
        paint(0x5fb9d6, 0.51, true),
    );
    line(
        m,
        2,
        0x73eeff,
        0.006,
        &[[0.291, 0.042, 0.052], [0.289, -0.091, 0.079], [0.198, -0.201, 0.123], [0.06, -0.215, 0.154], [-0.077, -0.146, 0.137]],
        2.,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.081, 0.11, 0.119, 0.031],
            [0.046, 0.077, 0.171, 0.044],
            [-0.009000000000000001, 0.052, 0.18, 0.037],
            [-0.05, 0.082, 0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[[0.062, 0.108, 0.153], [0.049, 0.075, 0.215], [0.013999999999999999, 0.061, 0.216], [-0.035, 0.078, 0.183]],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.05, 0.044, 0.119, 0.031],
            [0.015, 0.010999999999999996, 0.171, 0.044],
            [-0.04, -0.014000000000000004, 0.18, 0.037],
            [-0.081, 0.015999999999999997, 0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [0.031, 0.041999999999999996, 0.153],
            [0.018, 0.008999999999999996, 0.215],
            [-0.017, -0.0050000000000000044, 0.216],
            [-0.066, 0.011999999999999997, 0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.019000000000000003, -0.022000000000000006, 0.119, 0.031],
            [-0.016, -0.05500000000000001, 0.171, 0.044],
            [-0.07100000000000001, -0.08, 0.18, 0.037],
            [-0.112, -0.05, 0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [0., -0.024000000000000007, 0.153],
            [-0.013000000000000001, -0.05700000000000001, 0.215],
            [-0.048, -0.07100000000000001, 0.216],
            [-0.097, -0.054000000000000006, 0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [-0.011999999999999997, -0.08800000000000001, 0.119, 0.031],
            [-0.047, -0.12100000000000001, 0.171, 0.044],
            [-0.10200000000000001, -0.14600000000000002, 0.18, 0.037],
            [-0.14300000000000002, -0.116, 0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [-0.031, -0.09000000000000001, 0.153],
            [-0.044, -0.12300000000000001, 0.215],
            [-0.079, -0.137, 0.216],
            [-0.128, -0.12000000000000001, 0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        24,
        &[[-0.199, 0.203, 0.286, 0.033], [-0.2865, 0.3035, 0.3645, 0.02], [-0.374, 0.332, 0.443, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(
        m,
        24,
        &[[-0.374, 0.332, 0.443, 0.018], [-0.40700000000000003, 0.42100000000000004, 0.48, 0.001]],
        6,
        paint(0xa8ebff, 0.7, true),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.374, 0.332, 0.443], [-0.42913999999999997, 0.26022999999999996, 0.513372]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.42913999999999997, 0.26022999999999996, 0.513372], [-0.624, 0.247, 0.631]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(
        m,
        24,
        0x73eeff,
        0.004,
        &[[-0.374, 0.332, 0.443], [-0.42913999999999997, 0.26022999999999996, 0.513372], [-0.624, 0.247, 0.631]],
        2.,
        6,
    );
    round_sweep(
        m,
        24,
        &[[-0.199, 0.203, 0.286, 0.033], [-0.4115, 0.261, 0.4585, 0.02], [-0.624, 0.247, 0.631, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 24, &[[-0.624, 0.247, 0.631, 0.018], [-0.657, 0.33599999999999997, 0.668, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.624, 0.247, 0.631], [-0.57835, 0.15404, 0.6691999999999999]],
        0.009,
        0.,
        paint(0x488ea5, 0.29, false),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.57835, 0.15404, 0.6691999999999999], [-0.721, 0.045, 0.769]],
        0.009,
        0.,
        paint(0x38628b, 0.31, false),
    );
    line(m, 24, 0x73eeff, 0.004, &[[-0.624, 0.247, 0.631], [-0.57835, 0.15404, 0.6691999999999999], [-0.721, 0.045, 0.769]], 2., 6);
    round_sweep(
        m,
        24,
        &[[-0.199, 0.203, 0.286, 0.033], [-0.45999999999999996, 0.16, 0.5275, 0.02], [-0.721, 0.045, 0.769, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 24, &[[-0.721, 0.045, 0.769, 0.018], [-0.754, 0.134, 0.806, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.721, 0.045, 0.769], [-0.5727599999999999, 0.006039999999999997, 0.6562939999999999]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.5727599999999999, 0.006039999999999997, 0.6562939999999999], [-0.611, -0.153, 0.604]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(
        m,
        24,
        0x73eeff,
        0.004,
        &[[-0.721, 0.045, 0.769], [-0.5727599999999999, 0.006039999999999997, 0.6562939999999999], [-0.611, -0.153, 0.604]],
        2.,
        6,
    );
    round_sweep(
        m,
        24,
        &[[-0.199, 0.203, 0.286, 0.033], [-0.405, 0.061000000000000006, 0.44499999999999995, 0.02], [-0.611, -0.153, 0.604, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 24, &[[-0.611, -0.153, 0.604, 0.018], [-0.644, -0.064, 0.641, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.611, -0.153, 0.604], [-0.44419, -0.10829000000000001, 0.47130799999999995]],
        0.009,
        0.,
        paint(0x488ea5, 0.29, false),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.44419, -0.10829000000000001, 0.47130799999999995], [-0.422, -0.264, 0.382]],
        0.009,
        0.,
        paint(0x38628b, 0.31, false),
    );
    line(
        m,
        24,
        0x73eeff,
        0.004,
        &[[-0.611, -0.153, 0.604], [-0.44419, -0.10829000000000001, 0.47130799999999995], [-0.422, -0.264, 0.382]],
        2.,
        6,
    );
    round_sweep(
        m,
        24,
        &[[-0.199, 0.203, 0.286, 0.033], [-0.3105, 0.005499999999999998, 0.33399999999999996, 0.02], [-0.422, -0.264, 0.382, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.422, -0.264, 0.382], [-0.22489, -0.11791, 0.237088]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        24,
        vec![[-0.199, 0.203, 0.286], [-0.22489, -0.11791, 0.237088], [-0.101, -0.179, 0.114]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(m, 24, 0x73eeff, 0.004, &[[-0.422, -0.264, 0.382], [-0.22489, -0.11791, 0.237088], [-0.101, -0.179, 0.114]], 2., 6);
    round_sweep(
        m,
        24,
        &[
            [-0.199, 0.203, 0.286, 0.033],
            [-0.15000000000000002, 0.04800000000000001, 0.19999999999999998, 0.02],
            [-0.101, -0.179, 0.114, 0.004],
        ],
        7,
        paint(0x223451, 0.69, true),
    );
    m.plate(24, vec![[0.031, -0.03, 0.], [-0.199, 0.203, 0.286], [-0.101, -0.179, 0.114]], 0.012, 0., paint(0x28657c, 0.19, false));
    round_sweep(
        m,
        6,
        &[[0.031, -0.03, 0., 0.07], [-0.129, 0.031, 0.092, 0.05], [-0.199, 0.203, 0.286, 0.043], [-0.126, 0.303, 0.329, 0.012]],
        7,
        paint(0x1d586e, 0.52, true),
    );
    round_sweep(
        m,
        6,
        &[[-0.199, 0.203, 0.286, 0.038], [-0.162, 0.316, 0.29, 0.017], [-0.067, 0.353, 0.29, 0.001]],
        6,
        paint(0xa8ebff, 0.58, true),
    );
    round_sweep(
        m,
        13,
        &[[0., 0.017, 0., 0.084], [0.069, -0.086, 0.067, 0.074], [0., -0.229, 0.012, 0.048]],
        9,
        paint(0x1d586e, 0.31, true),
    );
    round_sweep(
        m,
        14,
        &[[0., 0.029, 0., 0.053], [-0.02, -0.053, 0., 0.048], [0., -0.159, 0., 0.029], [0.023, -0.185, 0., 0.047]],
        8,
        paint(0x223451, 0.29, true),
    );
    round_sweep(
        m,
        15,
        &[[0., 0., 0., 0.039], [0.062, -0.009, -0.032, 0.022], [0.087, -0.069, -0.04, 0.001]],
        6,
        paint(0xa8ebff, 0.82, true),
    );
    round_sweep(m, 15, &[[0., 0., 0., 0.039], [0.062, -0.009, 0., 0.022], [0.087, -0.069, 0., 0.001]], 6, paint(0xa8ebff, 0.82, true));
    round_sweep(
        m,
        15,
        &[[0., 0., 0., 0.039], [0.062, -0.009, 0.032, 0.022], [0.087, -0.069, 0.04, 0.001]],
        6,
        paint(0xa8ebff, 0.82, true),
    );
    m.plate(
        2,
        vec![[0.18, 0.06, -0.11], [0.109, 0.077, -0.146], [-0.010000000000000009, 0.146, -0.138], [0.142, 0.11499999999999999, -0.127]],
        0.022,
        0.007,
        paint(0xa8ebff, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.18, 0.06, -0.11], [0.09999999999999999, 0.098, -0.149], [-0.010000000000000009, 0.146, -0.138]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.132, 0.08399999999999999, -0.124],
            [0.06100000000000001, 0.10099999999999999, -0.16],
            [-0.08399999999999999, 0.207, -0.152],
            [0.094, 0.13899999999999998, -0.14100000000000001],
        ],
        0.022,
        0.007,
        paint(0x447dac, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.132, 0.08399999999999999, -0.124], [0.052000000000000005, 0.122, -0.163], [-0.08399999999999999, 0.207, -0.152]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.08399999999999999, 0.108, -0.138],
            [0.012999999999999998, 0.125, -0.17400000000000002],
            [-0.158, 0.268, -0.166],
            [0.04599999999999999, 0.163, -0.15500000000000003],
        ],
        0.022,
        0.007,
        paint(0xa8ebff, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[[0.08399999999999999, 0.108, -0.138], [0.00399999999999999, 0.146, -0.17700000000000002], [-0.158, 0.268, -0.166]],
        0.9,
        6,
    );
    m.plate(
        2,
        vec![
            [0.035999999999999976, 0.132, -0.152],
            [-0.03500000000000002, 0.14900000000000002, -0.188],
            [-0.23200000000000004, 0.32899999999999996, -0.18],
            [-0.0020000000000000226, 0.187, -0.16899999999999998],
        ],
        0.022,
        0.007,
        paint(0x447dac, 0.74, false),
    );
    line(
        m,
        2,
        0xfffff4,
        0.003,
        &[
            [0.035999999999999976, 0.132, -0.152],
            [-0.044000000000000025, 0.17, -0.191],
            [-0.23200000000000004, 0.32899999999999996, -0.18],
        ],
        0.9,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.047, 0.153, -0.16, 0.012], [0.123, 0.102, -0.15, 0.029], [0.19, 0.064, -0.103, 0.009]],
        7,
        paint(0x223451, 0.72, false),
    );
    round_sweep(
        m,
        2,
        &[[0.061, 0.136, -0.177, 0.], [0.124, 0.103, -0.175, 0.014], [0.181, 0.077, -0.126, 0.002]],
        6,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.096, 0.117, -0.179, 0.], [0.123, 0.103, -0.185, 0.007], [0.164, 0.088, -0.152, 0.]],
        5,
        paint(0xfffff4, 2., false),
    );
    m.sweep(
        22,
        &[
            [0.177, -0.034, -0.078, 0.012, f64::NAN],
            [0.18562499999999998, -0.026750000000000003, -0.07799999999999999, 0.011062499999999998, 0.011062499999999998],
            [0.194, -0.015000000000000003, -0.078, 0.009, f64::NAN],
            [0.1940625, 0.004187499999999997, -0.07799999999999999, 0.0043124999999999995, 0.0043124999999999995],
            [0.192, 0.020999999999999998, -0.078, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.211, -0.058, -0.071, 0.012, f64::NAN],
            [0.219625, -0.04963062922066225, -0.071, 0.011062499999999998, 0.011062499999999998],
            [0.22799999999999998, -0.03900000000000001, -0.071, 0.009, f64::NAN],
            [0.22806249999999997, -0.028767466234702006, -0.071, 0.0043124999999999995, 0.0043124999999999995],
            [0.22599999999999998, -0.02090993246940401, -0.071, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.245, -0.082, -0.064, 0.012, f64::NAN],
            [0.253625, -0.07472759578624083, -0.064, 0.011062499999999998, 0.011062499999999998],
            [0.262, -0.063, -0.064, 0.009, f64::NAN],
            [0.26206250000000003, -0.04399173371007336, -0.064, 0.0043124999999999995, 0.0043124999999999995],
            [0.26, -0.02735846742014671, -0.064, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.sweep(
        22,
        &[
            [0.279, -0.10600000000000001, -0.056999999999999995, 0.012, f64::NAN],
            [0.287625, -0.09767498922768987, -0.056999999999999995, 0.011062499999999998, 0.011062499999999998],
            [0.29600000000000004, -0.08700000000000001, -0.056999999999999995, 0.009, f64::NAN],
            [0.2960625, -0.07641258617848104, -0.056999999999999995, 0.0043124999999999995, 0.0043124999999999995],
            [0.29400000000000004, -0.0682001723569621, -0.056999999999999995, 0., f64::NAN],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfffff4, 0.48, false) },
    );
    m.orb(2, [0.314, 0.068, -0.054], [0.018, 0.008, 0.006], paint(0x223451, 0.42, false));
    round_sweep(m, 2, &[[0.16, 0.033, -0.08, 0.017], [0.163, -0.035, -0.077, 0.001]], 6, paint(0xfffff4, 0.7, false));
    round_sweep(
        m,
        2,
        &[[0.185, 0.025, -0.073, 0.017], [0.188, -0.010000000000000002, -0.06999999999999999, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(m, 22, &[[0.185, -0.06, -0.068, 0.012], [0.205, -0.027000000000000003, -0.068, 0.]], 5, paint(0xfffff4, 0.73, false));
    round_sweep(
        m,
        2,
        &[[0.21000000000000002, 0.017, -0.066, 0.017], [0.21300000000000002, -0.051000000000000004, -0.063, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.23500000000000001, 0.009000000000000001, -0.059, 0.017],
            [0.23800000000000002, -0.026000000000000002, -0.055999999999999994, 0.001],
        ],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(m, 22, &[[0.23500000000000001, -0.084, -0.068, 0.012], [0.255, -0.047, -0.068, 0.]], 5, paint(0xfffff4, 0.73, false));
    round_sweep(
        m,
        2,
        &[[0.26, 0.0010000000000000009, -0.052000000000000005, 0.017], [0.263, -0.067, -0.049, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        2,
        &[[0.28500000000000003, -0.006999999999999999, -0.045, 0.017], [0.28800000000000003, -0.042, -0.041999999999999996, 0.001]],
        6,
        paint(0xfffff4, 0.7, false),
    );
    round_sweep(
        m,
        22,
        &[[0.28500000000000003, -0.108, -0.068, 0.012], [0.30500000000000005, -0.067, -0.068, 0.]],
        5,
        paint(0xfffff4, 0.73, false),
    );
    round_sweep(
        m,
        2,
        &[[0.051, 0.124, -0.146, 0.005], [0.109, 0.096, -0.133, 0.023], [0.172, 0.066, -0.088, 0.006]],
        6,
        paint(0x73eeff, 2., false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.156, 0.104, -0.086, 0.029],
            [0.05, 0.165, -0.129, 0.047],
            [-0.088, 0.228, -0.13, 0.041],
            [-0.206, 0.305, -0.191, 0.024],
            [-0.244, 0.411, -0.213, 0.002],
        ],
        6,
        paint(0xa8ebff, 0.9, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.012, -0.09, 0.048], [-0.057, 0.024, -0.144, 0.046], [-0.196, -0.029639999999999996, -0.143, 0.001]],
        5,
        paint(0xa8ebff, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.05, -0.09, 0.048], [-0.057, 0.062, -0.144, 0.046], [-0.196, 0.03800000000000001, -0.143, 0.001]],
        5,
        paint(0x5fb9d6, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.088, -0.09, 0.048], [-0.057, 0.09999999999999999, -0.144, 0.046], [-0.196, 0.10564000000000001, -0.143, 0.001]],
        5,
        paint(0xa8ebff, 0.51, true),
    );
    round_sweep(
        m,
        2,
        &[[0.072, 0.126, -0.09, 0.048], [-0.057, 0.138, -0.144, 0.046], [-0.196, 0.17328000000000002, -0.143, 0.001]],
        5,
        paint(0x5fb9d6, 0.51, true),
    );
    line(
        m,
        2,
        0x73eeff,
        0.006,
        &[[0.291, 0.042, -0.052], [0.289, -0.091, -0.079], [0.198, -0.201, -0.123], [0.06, -0.215, -0.154], [-0.077, -0.146, -0.137]],
        2.,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.081, 0.11, -0.119, 0.031],
            [0.046, 0.077, -0.171, 0.044],
            [-0.009000000000000001, 0.052, -0.18, 0.037],
            [-0.05, 0.082, -0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[[0.062, 0.108, -0.153], [0.049, 0.075, -0.215], [0.013999999999999999, 0.061, -0.216], [-0.035, 0.078, -0.183]],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.05, 0.044, -0.119, 0.031],
            [0.015, 0.010999999999999996, -0.171, 0.044],
            [-0.04, -0.014000000000000004, -0.18, 0.037],
            [-0.081, 0.015999999999999997, -0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [0.031, 0.041999999999999996, -0.153],
            [0.018, 0.008999999999999996, -0.215],
            [-0.017, -0.0050000000000000044, -0.216],
            [-0.066, 0.011999999999999997, -0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [0.019000000000000003, -0.022000000000000006, -0.119, 0.031],
            [-0.016, -0.05500000000000001, -0.171, 0.044],
            [-0.07100000000000001, -0.08, -0.18, 0.037],
            [-0.112, -0.05, -0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [0., -0.024000000000000007, -0.153],
            [-0.013000000000000001, -0.05700000000000001, -0.215],
            [-0.048, -0.07100000000000001, -0.216],
            [-0.097, -0.054000000000000006, -0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        1,
        &[
            [-0.011999999999999997, -0.08800000000000001, -0.119, 0.031],
            [-0.047, -0.12100000000000001, -0.171, 0.044],
            [-0.10200000000000001, -0.14600000000000002, -0.18, 0.037],
            [-0.14300000000000002, -0.116, -0.17, 0.001],
        ],
        6,
        paint(0x223451, 0.64, true),
    );
    line(
        m,
        1,
        0xa8ebff,
        0.006,
        &[
            [-0.031, -0.09000000000000001, -0.153],
            [-0.044, -0.12300000000000001, -0.215],
            [-0.079, -0.137, -0.216],
            [-0.128, -0.12000000000000001, -0.183],
        ],
        0.86,
        6,
    );
    round_sweep(
        m,
        26,
        &[[-0.199, 0.203, -0.286, 0.033], [-0.2865, 0.3035, -0.3645, 0.02], [-0.374, 0.332, -0.443, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(
        m,
        26,
        &[[-0.374, 0.332, -0.443, 0.018], [-0.40700000000000003, 0.42100000000000004, -0.48, 0.001]],
        6,
        paint(0xa8ebff, 0.7, true),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.374, 0.332, -0.443], [-0.42913999999999997, 0.26022999999999996, -0.513372]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.42913999999999997, 0.26022999999999996, -0.513372], [-0.624, 0.247, -0.631]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(
        m,
        26,
        0x73eeff,
        0.004,
        &[[-0.374, 0.332, -0.443], [-0.42913999999999997, 0.26022999999999996, -0.513372], [-0.624, 0.247, -0.631]],
        2.,
        6,
    );
    round_sweep(
        m,
        26,
        &[[-0.199, 0.203, -0.286, 0.033], [-0.4115, 0.261, -0.4585, 0.02], [-0.624, 0.247, -0.631, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 26, &[[-0.624, 0.247, -0.631, 0.018], [-0.657, 0.33599999999999997, -0.668, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.624, 0.247, -0.631], [-0.57835, 0.15404, -0.6691999999999999]],
        0.009,
        0.,
        paint(0x488ea5, 0.29, false),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.57835, 0.15404, -0.6691999999999999], [-0.721, 0.045, -0.769]],
        0.009,
        0.,
        paint(0x38628b, 0.31, false),
    );
    line(m, 26, 0x73eeff, 0.004, &[[-0.624, 0.247, -0.631], [-0.57835, 0.15404, -0.6691999999999999], [-0.721, 0.045, -0.769]], 2., 6);
    round_sweep(
        m,
        26,
        &[[-0.199, 0.203, -0.286, 0.033], [-0.45999999999999996, 0.16, -0.5275, 0.02], [-0.721, 0.045, -0.769, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 26, &[[-0.721, 0.045, -0.769, 0.018], [-0.754, 0.134, -0.806, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.721, 0.045, -0.769], [-0.5727599999999999, 0.006039999999999997, -0.6562939999999999]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.5727599999999999, 0.006039999999999997, -0.6562939999999999], [-0.611, -0.153, -0.604]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(
        m,
        26,
        0x73eeff,
        0.004,
        &[[-0.721, 0.045, -0.769], [-0.5727599999999999, 0.006039999999999997, -0.6562939999999999], [-0.611, -0.153, -0.604]],
        2.,
        6,
    );
    round_sweep(
        m,
        26,
        &[[-0.199, 0.203, -0.286, 0.033], [-0.405, 0.061000000000000006, -0.44499999999999995, 0.02], [-0.611, -0.153, -0.604, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    round_sweep(m, 26, &[[-0.611, -0.153, -0.604, 0.018], [-0.644, -0.064, -0.641, 0.001]], 6, paint(0xa8ebff, 0.7, true));
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.611, -0.153, -0.604], [-0.44419, -0.10829000000000001, -0.47130799999999995]],
        0.009,
        0.,
        paint(0x488ea5, 0.29, false),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.44419, -0.10829000000000001, -0.47130799999999995], [-0.422, -0.264, -0.382]],
        0.009,
        0.,
        paint(0x38628b, 0.31, false),
    );
    line(
        m,
        26,
        0x73eeff,
        0.004,
        &[[-0.611, -0.153, -0.604], [-0.44419, -0.10829000000000001, -0.47130799999999995], [-0.422, -0.264, -0.382]],
        2.,
        6,
    );
    round_sweep(
        m,
        26,
        &[[-0.199, 0.203, -0.286, 0.033], [-0.3105, 0.005499999999999998, -0.33399999999999996, 0.02], [-0.422, -0.264, -0.382, 0.004]],
        7,
        paint(0x223451, 0.69, true),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.422, -0.264, -0.382], [-0.22489, -0.11791, -0.237088]],
        0.009,
        0.,
        paint(0x407891, 0.29, false),
    );
    m.plate(
        26,
        vec![[-0.199, 0.203, -0.286], [-0.22489, -0.11791, -0.237088], [-0.101, -0.179, -0.114]],
        0.009,
        0.,
        paint(0x306179, 0.31, false),
    );
    line(m, 26, 0x73eeff, 0.004, &[[-0.422, -0.264, -0.382], [-0.22489, -0.11791, -0.237088], [-0.101, -0.179, -0.114]], 2., 6);
    round_sweep(
        m,
        26,
        &[
            [-0.199, 0.203, -0.286, 0.033],
            [-0.15000000000000002, 0.04800000000000001, -0.19999999999999998, 0.02],
            [-0.101, -0.179, -0.114, 0.004],
        ],
        7,
        paint(0x223451, 0.69, true),
    );
    m.plate(26, vec![[0.031, -0.03, 0.], [-0.199, 0.203, -0.286], [-0.101, -0.179, -0.114]], 0.012, 0., paint(0x28657c, 0.19, false));
    round_sweep(
        m,
        10,
        &[[0.031, -0.03, 0., 0.07], [-0.129, 0.031, -0.092, 0.05], [-0.199, 0.203, -0.286, 0.043], [-0.126, 0.303, -0.329, 0.012]],
        7,
        paint(0x1d586e, 0.52, true),
    );
    round_sweep(
        m,
        10,
        &[[-0.199, 0.203, -0.286, 0.038], [-0.162, 0.316, -0.29, 0.017], [-0.067, 0.353, -0.29, 0.001]],
        6,
        paint(0xa8ebff, 0.58, true),
    );
    round_sweep(
        m,
        16,
        &[[0., 0.017, 0., 0.084], [0.069, -0.086, -0.067, 0.074], [0., -0.229, -0.012, 0.048]],
        9,
        paint(0x1d586e, 0.31, true),
    );
    round_sweep(
        m,
        17,
        &[[0., 0.029, 0., 0.053], [-0.02, -0.053, 0., 0.048], [0., -0.159, 0., 0.029], [0.023, -0.185, 0., 0.047]],
        8,
        paint(0x223451, 0.29, true),
    );
    round_sweep(
        m,
        18,
        &[[0., 0., 0., 0.039], [0.062, -0.009, -0.032, 0.022], [0.087, -0.069, -0.04, 0.001]],
        6,
        paint(0xa8ebff, 0.82, true),
    );
    round_sweep(m, 18, &[[0., 0., 0., 0.039], [0.062, -0.009, 0., 0.022], [0.087, -0.069, 0., 0.001]], 6, paint(0xa8ebff, 0.82, true));
    round_sweep(
        m,
        18,
        &[[0., 0., 0., 0.039], [0.062, -0.009, 0.032, 0.022], [0.087, -0.069, 0.04, 0.001]],
        6,
        paint(0xa8ebff, 0.82, true),
    );
}

#[rustfmt::skip]
fn twins(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[3].at = [-0.089, 0.118, 0.058];
    r.bones[10].at = [0.419, 0.273, 0.];
    r.joint("knuckles1", 9, [0., 0., 0.]);
    r.bones[22].scale = 0.8;
    r.joint("knuckle1_0", 22, [0.031, 0.018, 0.029]);
    r.joint("middle1_0", 23, [0., -0.033, 0.002]);
    r.joint("distal1_0", 24, [0., -0.016, -0.025]);
    r.joint("knuckle1_1", 22, [0.009999999999999998, 0.018, 0.029]);
    r.joint("middle1_1", 26, [0., -0.033, 0.002]);
    r.joint("distal1_1", 27, [0., -0.016, -0.025]);
    r.joint("knuckle1_2", 22, [-0.011000000000000003, 0.018, 0.029]);
    r.joint("middle1_2", 29, [0., -0.033, 0.002]);
    r.joint("distal1_2", 30, [0., -0.016, -0.025]);
    r.joint("knuckle1_3", 22, [-0.032, 0.018, 0.029]);
    r.joint("middle1_3", 32, [0., -0.033, 0.002]);
    r.joint("distal1_3", 33, [0., -0.016, -0.025]);
    r.joint("thumb1", 22, [0.024, 0.016, -0.014]);
    r.joint("thumbTip1", 35, [0.006, -0.022, -0.017]);
    r.joint("knuckles-1", 13, [0., 0., 0.]);
    r.bones[37].scale = 0.8;
    r.joint("knuckle-1_0", 37, [0.031, 0.018, -0.029]);
    r.joint("middle-1_0", 38, [0., -0.033, -0.002]);
    r.joint("distal-1_0", 39, [0., -0.016, 0.025]);
    r.joint("knuckle-1_1", 37, [0.009999999999999998, 0.018, -0.029]);
    r.joint("middle-1_1", 41, [0., -0.033, -0.002]);
    r.joint("distal-1_1", 42, [0., -0.016, 0.025]);
    r.joint("knuckle-1_2", 37, [-0.011000000000000003, 0.018, -0.029]);
    r.joint("middle-1_2", 44, [0., -0.033, -0.002]);
    r.joint("distal-1_2", 45, [0., -0.016, 0.025]);
    r.joint("knuckle-1_3", 37, [-0.032, 0.018, -0.029]);
    r.joint("middle-1_3", 47, [0., -0.033, -0.002]);
    r.joint("distal-1_3", 48, [0., -0.016, 0.025]);
    r.joint("thumb-1", 37, [0.024, 0.016, 0.014]);
    r.joint("thumbTip-1", 50, [0.006, -0.022, 0.017]);
    r.joint("rearMask", 3, [0.089, -0.118, -0.058]);
    r.joint("mantle1", 4, [-0.0945, -0.103, 0.]);
    r.bones[53].flex = Some([1., 0.421, 1.]);
    r.joint("mantle2", 53, [-0.0945, -0.103, 0.]);
    r.bones[54].flex = Some([2., 0.482, 1.]);
    r.joint("mantle3", 54, [-0.0945, -0.103, 0.]);
    r.bones[55].flex = Some([3., 0.5429999999999999, 1.]);

    // hips
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 32, steps: 4, gloss: 0.17, crease: 37., pleats: 9., amplitude: 0.024, ..Profile::new(0, 0xa3132b, CLOTH) },
        &[[0., 10., 0., 90., 67., 0.], [0., 24., 0., 86., 64., 0.], [0., 43., 0., 82., 63., 0.], [0., 57., 0., 76., 59., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 23., 0., 88., 68., 0.], [0., 28., 0., 87., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0],
        Loft,
        Profile { sides: 24, steps: 1, gloss: 0.26, ..Profile::new(0, 0x171526, CLOTH) },
        &[[0., 41., 0., 84., 68., 0.], [0., 46., 0., 83., 68., 0.]],
    );
    surface(
        m,
        0,
        &[0, 17],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., -16., 14., 6., 0.], [91., -52., -34., 13., 4., 0.], [104., -112., -40., 18., 4., 0.]],
    );
    surface(
        m,
        0,
        &[0, 14],
        Ribbon,
        Profile {
            sides: 9,
            steps: 4,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.13, 0.91, 1.]],
            pleats: 1.5,
            amplitude: 0.003,
            ..Profile::new(0, 0xa3132b, CLOTH)
        },
        &[[69., 29., 0., 11., 4., 0.], [82., 8., 16., 14., 6., 0.], [91., -52., 34., 13., 4., 0.], [104., -112., 40., 18., 4., 0.]],
    );

    // torso
    surface(
        m,
        1,
        &[1, 21, 2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.46, joints: &[[0.1, 0.62, 1.], [0.62, 1., 2.]], ..Profile::new(0, 0x171526, LACQUER) },
        &[[0., 155., 0., 80., 52., 0.], [3., 201., 0., 54., 49., 0.], [15., 235., 0., 40., 41., 0.], [23., 277., 0., 43., 42., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 248., 0., 44., 44., 0.], [11., 231., 0., 51., 50., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0x38445b, STEEL)
        },
        &[[12., 232., 0., 50., 50., 0.], [11., 215., 0., 57., 56., 0.]],
    );
    surface(
        m,
        1,
        &[21, 2],
        Shell,
        Profile {
            sides: 18,
            steps: 2,
            gloss: 0.74,
            axis: [0., 0., -1.],
            joints: &[[0., 1., 1.]],
            arc: 4.36,
            ..Profile::new(0, 0xa66a32, STEEL)
        },
        &[[12., 216., 0., 56., 56., 0.], [11., 199., 0., 63., 62., 0.]],
    );
    surface(
        m,
        1,
        &[0, 20, 1],
        Loft,
        Profile {
            sides: 20,
            steps: 4,
            gloss: 0.24,
            joints: &[[0.01, 0.26, 1.], [0.26, 0.62, 2.]],
            bevel: 0.21,
            ..Profile::new(0, 0x171526, CLOTH)
        },
        &[
            [0., -87., 0., 89., 66., 0.],
            [0., -25., 0., 78., 58., 0.],
            [0., 35., 0., 71., 55., 0.],
            [0., 103., 0., 96., 64., 0.],
            [0., 162., 0., 126., 72., 0.],
            [0., 191., 0., 112., 65., 0.],
            [0., 211., 0., 46., 40., 0.],
        ],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., 44., 0., 80., 61., 0.], [2., 18., 0., 84., 65., 0.], [0., -6., 0., 81., 64., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., 74., 0., 89., 67., 0.], [2., 48., 0., 93., 71., 0.], [0., 24., 0., 90., 70., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., 104., 0., 98., 73., 0.], [2., 78., 0., 102., 77., 0.], [0., 54., 0., 99., 76., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 20, gloss: 0.57, bevel: 0.35, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., 134., 0., 107., 79., 0.], [2., 108., 0., 111., 83., 0.], [0., 84., 0., 108., 82., 0.]],
    );
    surface(
        m,
        1,
        &[1],
        Loft,
        Profile { sides: 28, steps: 4, gloss: 0.71, bevel: 0.38, ..Profile::new(0, 0x241a35, LACQUER) },
        &[
            [4., 92., 0., 97., 78., 0.],
            [6., 121., 0., 118., 88., 0.],
            [5., 158., 0., 132., 83., 0.],
            [0., 187., 0., 119., 69., 0.],
            [0., 204., 0., 62., 52., 0.],
        ],
    );

    // scarf
    rig::begin_mesh();
    profile(
        Ribbon,
        Profile {
            sides: 72,
            steps: 6,
            gloss: 0.08,
            crease: 85.,
            joints: &[[0.03, 0.35, 1.], [0.35, 0.67, 2.], [0.67, 1., 3.]],
            thickness: 0.004,
            pleats: 4.35,
            amplitude: 0.016,
            ..Profile::new(0, 0x6e4299, CLOTH)
        },
        &[
            [31., 12., 0., 115., 49., 0.2],
            [-25., -37., 0., 145., 46., -0.5],
            [-92.4, -92.568, -10., 174., 43., 0.32],
            [-197.4, -178.752, -35., 209., 65., 1.8],
            [-306.6, -242.592, -46., 242., 79., 2.3],
            [-420., -319.2, -28., 278., 66., 1.6],
        ],
    );
    let mut p = finish();
    cloak(&mut p, 0.42, 0x6e4299, 0x271a39);
    attach(m, p, 4, &[4, 53, 54, 55]);

    // arm
    surface(
        m,
        6,
        &[1, 6, 7],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.16,
            crease: 37.,
            joints: &[[0., 0.31, 1.], [0.38, 0.77, 2.]],
            pleats: 9.,
            amplitude: 0.075,
            ..Profile::new(0, 0x382783, CLOTH)
        },
        &[
            [0., 37., -37., 35., 31., 0.],
            [0., 12., 0., 58., 64., 0.],
            [6., -73., 0., 67., 69., 0.],
            [3., -131., 0., 56., 64., 0.],
            [0., -162., 0., 52., 58., 0.],
            [-10., -194., 0., 66., 76., 0.],
            [-30., -256., 0., 74., 88., 0.],
            [-46., -295., 0., 83., 96., 0.],
        ],
    );

    // knuckles1
    surface(
        m,
        22,
        &[22],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[[-44., 14., 14., 13., 16., 0.], [-19., 23., 19., 21., 20., 0.], [23., 24., 19., 23., 21., 0.], [44., 18., 19., 13., 13., 0.]],
    );

    // knuckle1_0
    surface(
        m,
        23,
        &[23, 24, 25],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 11.5, 11.5, 0.],
            [0., 0., 4., 12.88, 11.5, 0.],
            [0., -21., 7., 11.5, 11.5, 0.],
            [0., -36., 1., 11.5, 11.5, 0.],
            [1., -47., -17., 11.5, 10.695, 0.],
            [2., -46., -34., 9.89, 8.74, 0.],
            [2., -38., -49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle1_1
    surface(
        m,
        26,
        &[26, 27, 28],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 10.7, 10.7, 0.],
            [0., 0., 4., 11.984, 10.7, 0.],
            [0., -21., 7., 10.7, 10.7, 0.],
            [0., -36., 1., 10.7, 10.7, 0.],
            [1., -47., -17., 10.7, 9.951, 0.],
            [2., -46., -34., 9.202, 8.132, 0.],
            [2., -38., -49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle1_2
    surface(
        m,
        29,
        &[29, 30, 31],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.9, 9.9, 0.],
            [0., 0., 4., 11.088, 9.9, 0.],
            [0., -21., 7., 9.9, 9.9, 0.],
            [0., -36., 1., 9.9, 9.9, 0.],
            [1., -47., -17., 9.9, 9.207, 0.],
            [2., -46., -34., 8.514, 7.524, 0.],
            [2., -38., -49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle1_3
    surface(
        m,
        32,
        &[32, 33, 34],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., -11., 9.1, 9.1, 0.],
            [0., 0., 4., 10.192, 9.1, 0.],
            [0., -21., 7., 9.1, 9.1, 0.],
            [0., -36., 1., 9.1, 9.1, 0.],
            [1., -47., -17., 9.1, 8.463, 0.],
            [2., -46., -34., 7.826, 6.916, 0.],
            [2., -38., -49., 4.732, 5.278, 0.],
        ],
    );

    // thumb1
    surface(
        m,
        35,
        &[35, 36],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., 18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., -11., 14., 15., 0.],
            [20., -21., -14., 12., 13., 0.],
            [8., -35., -12., 11., 10., 0.],
            [-2., -38., -10., 7., 8., 0.],
        ],
    );

    // offArm
    surface(
        m,
        11,
        &[1, 11, 12],
        Loft,
        Profile {
            sides: 40,
            steps: 4,
            gloss: 0.16,
            crease: 37.,
            joints: &[[0., 0.31, 1.], [0.38, 0.77, 2.]],
            pleats: 9.,
            amplitude: 0.075,
            ..Profile::new(0, 0xe12e30, CLOTH)
        },
        &[
            [0., 37., 37., 35., 31., 0.],
            [0., 12., 0., 58., 64., 0.],
            [6., -73., 0., 67., 69., 0.],
            [3., -131., 0., 56., 64., 0.],
            [0., -162., 0., 52., 58., 0.],
            [-10., -194., 0., 66., 76., 0.],
            [-30., -256., 0., 74., 88., 0.],
            [-46., -295., 0., 83., 96., 0.],
        ],
    );

    // knuckles-1
    surface(
        m,
        37,
        &[37],
        Loft,
        Profile { gloss: 0.24, bevel: 0.42, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-44., 14., -14., 13., 16., 0.],
            [-19., 23., -19., 21., 20., 0.],
            [23., 24., -19., 23., 21., 0.],
            [44., 18., -19., 13., 13., 0.],
        ],
    );

    // knuckle-1_0
    surface(
        m,
        38,
        &[38, 39, 40],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 11.5, 11.5, 0.],
            [0., 0., -4., 12.88, 11.5, 0.],
            [0., -21., -7., 11.5, 11.5, 0.],
            [0., -36., -1., 11.5, 11.5, 0.],
            [1., -47., 17., 11.5, 10.695, 0.],
            [2., -46., 34., 9.89, 8.74, 0.],
            [2., -38., 49., 5.98, 6.67, 0.],
        ],
    );

    // knuckle-1_1
    surface(
        m,
        41,
        &[41, 42, 43],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 10.7, 10.7, 0.],
            [0., 0., -4., 11.984, 10.7, 0.],
            [0., -21., -7., 10.7, 10.7, 0.],
            [0., -36., -1., 10.7, 10.7, 0.],
            [1., -47., 17., 10.7, 9.951, 0.],
            [2., -46., 34., 9.202, 8.132, 0.],
            [2., -38., 49., 5.564, 6.206, 0.],
        ],
    );

    // knuckle-1_2
    surface(
        m,
        44,
        &[44, 45, 46],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.9, 9.9, 0.],
            [0., 0., -4., 11.088, 9.9, 0.],
            [0., -21., -7., 9.9, 9.9, 0.],
            [0., -36., -1., 9.9, 9.9, 0.],
            [1., -47., 17., 9.9, 9.207, 0.],
            [2., -46., 34., 8.514, 7.524, 0.],
            [2., -38., 49., 5.148, 5.742, 0.],
        ],
    );

    // knuckle-1_3
    surface(
        m,
        47,
        &[47, 48, 49],
        Loft,
        Profile {
            sides: 9,
            gloss: 0.24,
            joints: &[[0.09, 0.47, 1.], [0.5, 0.93, 2.]],
            bevel: 0.32,
            ..Profile::new(0, 0xfff2d2, LACQUER)
        },
        &[
            [0., 11., 11., 9.1, 9.1, 0.],
            [0., 0., -4., 10.192, 9.1, 0.],
            [0., -21., -7., 9.1, 9.1, 0.],
            [0., -36., -1., 9.1, 9.1, 0.],
            [1., -47., 17., 9.1, 8.463, 0.],
            [2., -46., 34., 7.826, 6.916, 0.],
            [2., -38., 49., 4.732, 5.278, 0.],
        ],
    );

    // thumb-1
    surface(
        m,
        50,
        &[50, 51],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, joints: &[[0.18, 0.9, 1.]], bevel: 0.3, ..Profile::new(0, 0xfff2d2, LACQUER) },
        &[
            [-27., 11., -18., 19., 17., 0.],
            [2., 11., 0., 16., 18., 0.],
            [19., -4., 11., 14., 15., 0.],
            [20., -21., 14., 12., 13., 0.],
            [8., -35., 12., 11., 10., 0.],
            [-2., -38., 10., 7., 8., 0.],
        ],
    );

    // thigh
    surface(
        m,
        14,
        &[0, 14, 15, 16],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x423243, CLOTH)
        },
        &[
            [-6., 30., -12., 50., 52., 0.],
            [-7., -25., 0., 57., 61., 0.],
            [3., -91., 4., 59., 66., 0.09],
            [14., -153., 2., 50., 56., 0.15],
            [12., -209., 0., 39., 42., -0.12],
            [9., -246., 0., 34., 38., 0.],
            [0., -278., 0., 32., 33., 0.],
            [-12., -325., 4., 42., 47., 0.14],
            [-12., -368., 0., 38., 44., -0.12],
            [-6., -427., 0., 26., 31., 0.],
            [0., -484., 0., 23., 25., 0.],
            [4., -501., 0., 28., 27., 0.],
        ],
    );
    surface(
        m,
        14,
        &[0, 14],
        Shell,
        Profile {
            sides: 20,
            gloss: 0.59,
            axis: [0., 0., -1.],
            joints: &[[0., 0.86, 1.]],
            thickness: 0.006,
            arc: 3.92,
            ..Profile::new(0, 0x241a35, LACQUER)
        },
        &[[0., 12., 0., 62., 62., 0.], [4., -17., 0., 66., 72., 0.], [7., -44., 0., 73., 78., 0.]],
    );
    surface(
        m,
        14,
        &[14],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x38445b, LACQUER) },
        &[[0., -34., 0., 60., 62., 0.], [4., -63., 0., 64., 72., 0.], [7., -90., 0., 71., 78., 0.]],
    );
    surface(
        m,
        14,
        &[14],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., -80., 0., 58., 62., 0.], [4., -109., 0., 62., 72., 0.], [7., -136., 0., 69., 78., 0.]],
    );

    // knee
    surface(
        m,
        15,
        &[15],
        Shell,
        Profile { sides: 20, steps: 4, gloss: 0.76, axis: [0., 0., -1.], arc: 3.94, ..Profile::new(0, 0x241a35, STEEL) },
        &[[6., -25., 0., 39., 38., 0.], [0., -83., 0., 49., 46., 0.], [0., -165., 0., 35., 34., 0.], [5., -214., 0., 29., 27., 0.]],
    );
    surface(
        m,
        15,
        &[15],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x241a35, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // foot
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-42., -27., 0., 30., 11., 0.], [4., -27., 0., 33., 12., 0.], [71., -27., 0., 41., 13., 0.], [116., -23., 0., 33., 10., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[-33., 4., 0., 27., 21., 0.], [1., 11., 0., 33., 34., 0.], [46., -1., 0., 35., 23., 0.], [83., -7., 0., 38., 14., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[61., -7., -20., 20., 14., 0.], [109., -5., -20., 20., 14., 0.], [122., -9., -20., 15.2, 9., 0.]],
    );
    surface(
        m,
        16,
        &[16],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[61., -7., 20., 20., 14., 0.], [103., -5., 20., 20., 14., 0.], [116., -9., 20., 15.2, 9., 0.]],
    );

    // offThigh
    surface(
        m,
        17,
        &[0, 17, 18, 19],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.14,
            joints: &[[0., 0.21, 1.], [0.36, 0.62, 2.], [0.86, 1., 3.]],
            bevel: 0.24,
            ..Profile::new(0, 0x423243, CLOTH)
        },
        &[
            [-6., 30., 12., 50., 52., 0.],
            [-7., -25., 0., 57., 61., 0.],
            [3., -91., -4., 59., 66., -0.09],
            [14., -153., -2., 50., 56., -0.15],
            [12., -209., 0., 39., 42., 0.12],
            [9., -246., 0., 34., 38., 0.],
            [0., -278., 0., 32., 33., 0.],
            [-12., -325., -4., 42., 47., -0.14],
            [-12., -368., 0., 38., 44., 0.12],
            [-6., -427., 0., 26., 31., 0.],
            [0., -484., 0., 23., 25., 0.],
            [4., -501., 0., 28., 27., 0.],
        ],
    );
    surface(
        m,
        17,
        &[0, 17],
        Shell,
        Profile {
            sides: 20,
            gloss: 0.59,
            axis: [0., 0., -1.],
            joints: &[[0., 0.86, 1.]],
            thickness: 0.006,
            arc: 3.92,
            ..Profile::new(0, 0x241a35, LACQUER)
        },
        &[[0., 12., 0., 62., 62., 0.], [4., -17., 0., 66., 72., 0.], [7., -44., 0., 73., 78., 0.]],
    );
    surface(
        m,
        17,
        &[17],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x38445b, LACQUER) },
        &[[0., -34., 0., 60., 62., 0.], [4., -63., 0., 64., 72., 0.], [7., -90., 0., 71., 78., 0.]],
    );
    surface(
        m,
        17,
        &[17],
        Shell,
        Profile { sides: 20, gloss: 0.59, axis: [0., 0., -1.], thickness: 0.006, arc: 3.92, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[0., -80., 0., 58., 62., 0.], [4., -109., 0., 62., 72., 0.], [7., -136., 0., 69., 78., 0.]],
    );

    // offKnee
    surface(
        m,
        18,
        &[18],
        Shell,
        Profile { sides: 20, steps: 4, gloss: 0.76, axis: [0., 0., -1.], arc: 3.94, ..Profile::new(0, 0x241a35, STEEL) },
        &[[6., -25., 0., 39., 38., 0.], [0., -83., 0., 49., 46., 0.], [0., -165., 0., 35., 34., 0.], [5., -214., 0., 29., 27., 0.]],
    );
    surface(
        m,
        18,
        &[18],
        Loft,
        Profile { sides: 10, gloss: 0.74, bevel: 0.56, ..Profile::new(0, 0x241a35, STEEL) },
        &[[31., 34., 0., 29., 12., 0.], [38., 12., 0., 40., 21., 0.], [39., -9., 0., 33., 17., 0.], [32., -46., 0., 8., 6., 0.]],
    );

    // offFoot
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { gloss: 0.24, bevel: 0.72, ..Profile::new(0, 0x171526, CLOTH) },
        &[[-42., -27., 0., 30., 11., 0.], [4., -27., 0., 33., 12., 0.], [71., -27., 0., 41., 13., 0.], [116., -23., 0., 33., 10., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.24, bevel: 0.3, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[-33., 4., 0., 27., 21., 0.], [1., 11., 0., 33., 34., 0.], [46., -1., 0., 35., 23., 0.], [83., -7., 0., 38., 14., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[61., -7., 20., 20., 14., 0.], [109., -5., 20., 20., 14., 0.], [122., -9., 20., 15.2, 9., 0.]],
    );
    surface(
        m,
        19,
        &[19],
        Loft,
        Profile { sides: 8, steps: 2, gloss: 0.24, bevel: 0.5, ..Profile::new(0, 0x241a35, LACQUER) },
        &[[61., -7., -20., 20., 14., 0.], [103., -5., -20., 20., 14., 0.], [116., -9., -20., 15.2, 9., 0.]],
    );
    twins_fittings(m);
}

#[rustfmt::skip]
fn twins_fittings(m: &mut Model) {
    // Leg Armor
    line(m, 14, 0x171526, 0.003, &[[0.017, -0.044, 0.07], [0.063, -0.044, 0.048], [0.086, -0.044, 0.]], 0.74, 6);
    line(m, 14, 0x171526, 0.003, &[[0.017, -0.09, 0.07], [0.063, -0.09, 0.048], [0.086, -0.09, 0.]], 0.74, 6);
    line(m, 14, 0xc6b3a0, 0.003, &[[0.017, -0.136, 0.07], [0.063, -0.136, 0.048], [0.086, -0.136, 0.]], 0.74, 6);
    line(m, 15, 0xc6b3a0, 0.003, &[[0.043, -0.033, 0.], [0.047, -0.082, 0.], [0.031, -0.213, 0.]], 0.85, 6);
    line(m, 15, 0xa66a32, 0.003, &[[0.044, 0.021, 0.036], [0.062, 0.009, 0.], [0.045, 0.021, -0.036]], 0.86, 6);
    trim(m, 15, -0.198, 0.035, 0x171526, 0.014000000000000012, 0.49);
    trim(m, 15, -0.18, 0.036, 0x241a35, 0.009000000000000008, 0.73);
    line(m, 17, 0x171526, 0.003, &[[0.017, -0.044, -0.07], [0.063, -0.044, -0.048], [0.086, -0.044, 0.]], 0.74, 6);
    line(m, 17, 0x171526, 0.003, &[[0.017, -0.09, -0.07], [0.063, -0.09, -0.048], [0.086, -0.09, 0.]], 0.74, 6);
    line(m, 17, 0xc6b3a0, 0.003, &[[0.017, -0.136, -0.07], [0.063, -0.136, -0.048], [0.086, -0.136, 0.]], 0.74, 6);
    line(m, 18, 0xc6b3a0, 0.003, &[[0.043, -0.033, 0.], [0.047, -0.082, 0.], [0.031, -0.213, 0.]], 0.85, 6);
    line(m, 18, 0xa66a32, 0.003, &[[0.044, 0.021, -0.036], [0.062, 0.009, 0.], [0.045, 0.021, 0.036]], 0.86, 6);
    trim(m, 18, -0.198, 0.035, 0x171526, 0.014000000000000012, 0.49);
    trim(m, 18, -0.18, 0.036, 0x241a35, 0.009000000000000008, 0.73);

    // Cuirass
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.057339999999999995, 0.031, -0.045599999999999995],
            [0.057339999999999995, 0.005999999999999998, -0.054599999999999996],
            [0.055510000000000004, 0.028999999999999998, -0.06259999999999999],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.057339999999999995, 0.031, 0.045599999999999995],
            [0.057339999999999995, 0.005999999999999998, 0.054599999999999996],
            [0.055510000000000004, 0.028999999999999998, 0.06259999999999999],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.06298, 0.061, -0.05072999999999999],
            [0.06298, 0.036000000000000004, -0.05972999999999999],
            [0.06097, 0.059, -0.06772999999999998],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[
            [0.06298, 0.061, 0.05072999999999999],
            [0.06298, 0.036000000000000004, 0.05972999999999999],
            [0.06097, 0.059, 0.06772999999999998],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[[0.06861999999999999, 0.091, -0.05586], [0.06861999999999999, 0.066, -0.06486], [0.06643, 0.089, -0.07286000000000001]],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xa3132b,
        0.0035,
        &[[0.06861999999999999, 0.091, 0.05586], [0.06861999999999999, 0.066, 0.06486], [0.06643, 0.089, 0.07286000000000001]],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xebb24e,
        0.0035,
        &[
            [0.07425999999999999, 0.121, -0.060989999999999996],
            [0.07425999999999999, 0.096, -0.06999],
            [0.07189000000000001, 0.119, -0.07799],
        ],
        0.41,
        6,
    );
    line(
        m,
        1,
        0xebb24e,
        0.0035,
        &[
            [0.07425999999999999, 0.121, 0.060989999999999996],
            [0.07425999999999999, 0.096, 0.06999],
            [0.07189000000000001, 0.119, 0.07799],
        ],
        0.41,
        6,
    );
    line(m, 1, 0xebb24e, 0.005, &[[0.004, 0.204, -0.073], [0.069, 0.179, -0.086], [0.092, 0.151, -0.052], [0.098, 0.131, 0.]], 0.93, 6);
    line(m, 1, 0xa3132b, 0.006, &[[0.008, 0.205, -0.079], [0.064, 0.19, -0.078], [0.088, 0.168, -0.066]], 0.3, 6);
    line(m, 1, 0xebb24e, 0.005, &[[0.004, 0.204, 0.073], [0.069, 0.179, 0.086], [0.092, 0.151, 0.052], [0.098, 0.131, 0.]], 0.93, 6);
    line(m, 1, 0xa3132b, 0.006, &[[0.008, 0.205, 0.079], [0.064, 0.19, 0.078], [0.088, 0.168, 0.066]], 0.3, 6);
    m.orb(1, [0.097, 0.133, 0.], [0.009, 0.016, 0.012], paint(0xe12e30, 2., false));

    // Twins
    m.plate(
        7,
        vec![
            [-0.016, -0.022, 0.043],
            [-0.07, -0.056, 0.029],
            [-0.16799999999999998, -0.22799999999999998, 0.041],
            [-0.092, -0.211, 0.062],
        ],
        0.052,
        0.,
        paint(0x382783, 0.24, false),
    );
    line(m, 7, 0xebb24e, 0.005, &[[-0.089, -0.116, 0.053], [-0.162, -0.21999999999999997, 0.046]], 0.89, 6);
    m.plate(
        7,
        vec![[-0.057999999999999996, -0.022, 0.043], [-0.112, -0.056, 0.029], [-0.21, -0.204, 0.041], [-0.134, -0.211, 0.062]],
        0.052,
        0.,
        paint(0x241a35, 0.24, false),
    );
    line(m, 7, 0xebb24e, 0.005, &[[-0.131, -0.116, 0.053], [-0.20400000000000001, -0.19599999999999998, 0.046]], 0.89, 6);
    m.plate(
        7,
        vec![[-0.1, -0.022, 0.043], [-0.154, -0.056, 0.029], [-0.252, -0.18, 0.041], [-0.176, -0.211, 0.062]],
        0.052,
        0.,
        paint(0x382783, 0.24, false),
    );
    line(m, 7, 0xebb24e, 0.005, &[[-0.17300000000000001, -0.116, 0.053], [-0.246, -0.172, 0.046]], 0.89, 6);
    trim(m, 7, -0.127, 0.061, 0xebb24e, 0.009000000000000008, 0.85);
    m.plate(
        12,
        vec![[-0.016, -0.022, 0.043], [-0.07, -0.056, 0.029], [-0.16799999999999998, -0.386, 0.041], [-0.092, -0.211, 0.062]],
        0.052,
        0.,
        paint(0xe12e30, 0.24, false),
    );
    line(m, 12, 0xebb24e, 0.005, &[[-0.089, -0.116, 0.053], [-0.162, -0.378, 0.046]], 0.89, 6);
    m.plate(
        12,
        vec![[-0.057999999999999996, -0.022, 0.043], [-0.112, -0.056, 0.029], [-0.21, -0.362, 0.041], [-0.134, -0.211, 0.062]],
        0.052,
        0.,
        paint(0x241a35, 0.24, false),
    );
    line(m, 12, 0xebb24e, 0.005, &[[-0.131, -0.116, 0.053], [-0.20400000000000001, -0.354, 0.046]], 0.89, 6);
    m.plate(
        12,
        vec![[-0.1, -0.022, 0.043], [-0.154, -0.056, 0.029], [-0.252, -0.338, 0.041], [-0.176, -0.211, 0.062]],
        0.052,
        0.,
        paint(0xe12e30, 0.24, false),
    );
    line(m, 12, 0xebb24e, 0.005, &[[-0.17300000000000001, -0.116, 0.053], [-0.246, -0.33, 0.046]], 0.89, 6);
    trim(m, 12, -0.127, 0.061, 0xebb24e, 0.009000000000000008, 0.85);

    // Obi
    m.orb(0, [0.067, 0.034, 0.], [0.009, 0.019, 0.026], paint(0xa66a32, 0.8, false));

    // Twins
    round_sweep(
        m,
        2,
        &[
            [0., -0.01, 0., 0.084],
            [-0.042, 0.135, 0., 0.122],
            [-0.048, 0.218, 0., 0.081],
            [-0.119, 0.277, 0., 0.062],
            [-0.084, 0.353, 0., 0.021],
            [-0.157, 0.409, 0., 0.001],
        ],
        9,
        paint(0x241a35, 0.28, true),
    );
    m.sweep(
        52,
        &[
            [-0.145, 0.060000000000000005, 0.061, 0.026, 0.043],
            [-0.127, 0.114, 0.061, 0.071, 0.081],
            [-0.127, 0.184, 0.052, 0.077, 0.091],
            [-0.113, 0.242, 0.044, 0.061, 0.069],
            [-0.083, 0.274, 0.04, 0.037, 0.041],
        ],
        11,
        paint(0xe12e30, 0.32, true),
    );
    round_sweep(
        m,
        52,
        &[[-0.088, 0.20099999999999998, 0.107, 0.021], [-0.076, 0.28300000000000003, 0.119, 0.016], [-0.108, 0.334, 0.137, 0.001]],
        7,
        paint(0xebb24e, 0.84, true),
    );
    round_sweep(
        m,
        52,
        &[
            [-0.13199999999999998, 0.20099999999999998, 0.107, 0.021],
            [-0.11999999999999998, 0.28300000000000003, 0.119, 0.016],
            [-0.15199999999999997, 0.334, 0.137, 0.001],
        ],
        7,
        paint(0xebb24e, 0.84, true),
    );
    round_sweep(m, 52, &[[-0.173, 0.088, 0.134, 0.011], [-0.183, 0.14, 0.155, 0.001]], 5, paint(0xfff2d2, 0.44, false));
    round_sweep(m, 52, &[[-0.112, 0.088, 0.134, 0.011], [-0.122, 0.14, 0.155, 0.001]], 5, paint(0xfff2d2, 0.44, false));
    line(
        m,
        52,
        0xa66a32,
        0.006,
        &[[-0.079, 0.204, 0.116], [-0.116, 0.25, 0.107], [-0.158, 0.224, 0.099], [-0.188, 0.16, 0.1]],
        0.89,
        6,
    );
    line(
        m,
        52,
        0x682b40,
        0.0025,
        &[
            [-0.158, 0.209, 0.124],
            [-0.14300000000000002, 0.185, 0.145],
            [-0.161, 0.171, 0.141],
            [-0.152, 0.14100000000000001, 0.141],
            [-0.169, 0.122, 0.131],
        ],
        0.,
        6,
    );
    round_sweep(
        m,
        52,
        &[[-0.081, 0.206, 0.128, 0.006], [-0.108, 0.248, 0.133, 0.015], [-0.13, 0.306, 0.105, 0.]],
        5,
        paint(0xebb24e, 0.91, false),
    );
    round_sweep(
        m,
        52,
        &[[-0.084, 0.211, 0.132, 0.008], [-0.106, 0.196, 0.149, 0.011], [-0.177, 0.151, 0.127, 0.]],
        6,
        paint(0x171526, 0.51, false),
    );
    round_sweep(
        m,
        52,
        &[[-0.08, 0.196, 0.132, 0.009], [-0.136, 0.163, 0.149, 0.02], [-0.185, 0.143, 0.117, 0.008]],
        7,
        paint(0x241a35, 0.1, false),
    );
    line(m, 52, 0x73eeff, 0.006, &[[-0.097, 0.186, 0.145], [-0.149, 0.161, 0.162], [-0.177, 0.148, 0.138]], 2., 6);
    line(m, 52, 0x241a35, 0.006, &[[-0.106, 0.114, 0.136], [-0.154, 0.098, 0.139], [-0.189, 0.108, 0.118]], 0., 6);
    line(m, 52, 0xa3132b, 0.006, &[[-0.082, 0.164, 0.138], [-0.126, 0.14200000000000002, 0.15], [-0.138, 0.123, 0.142]], 0., 6);
    m.sweep(
        2,
        &[
            [0.08800000000000001, 0.003, 0.061, 0.026, 0.043],
            [0.07, 0.057, 0.061, 0.071, 0.081],
            [0.07, 0.127, 0.052, 0.077, 0.091],
            [0.05600000000000001, 0.185, 0.044, 0.061, 0.069],
            [0.02600000000000001, 0.217, 0.04, 0.037, 0.041],
        ],
        11,
        paint(0xfff2d2, 0.32, true),
    );
    round_sweep(
        m,
        2,
        &[
            [0.031000000000000007, 0.144, 0.107, 0.021],
            [0.019000000000000006, 0.226, 0.119, 0.016],
            [0.051000000000000004, 0.277, 0.137, 0.001],
        ],
        7,
        paint(0xebb24e, 0.84, true),
    );
    round_sweep(
        m,
        2,
        &[
            [0.07500000000000001, 0.144, 0.107, 0.021],
            [0.06300000000000001, 0.226, 0.119, 0.016],
            [0.09500000000000001, 0.277, 0.137, 0.001],
        ],
        7,
        paint(0xebb24e, 0.84, true),
    );
    m.plate(
        2,
        vec![[-0.002999999999999989, 0.147, 0.099], [-0.043, 0.309, 0.138], [0.084, 0.209, 0.105]],
        0.053,
        0.,
        paint(0xfff2d2, 0.31, true),
    );
    m.plate(
        2,
        vec![[0.01100000000000001, 0.163, 0.117], [-0.026999999999999996, 0.271, 0.142], [0.05600000000000001, 0.206, 0.122]],
        0.003,
        0.,
        paint(0xa3132b, 0., false),
    );
    round_sweep(
        m,
        2,
        &[[0.093, 0.074, 0.094, 0.036], [0.14100000000000001, 0.051, 0.092, 0.033], [0.189, 0.045, 0.097, 0.009]],
        6,
        paint(0xfff2d2, 0.34, false),
    );
    line(
        m,
        2,
        0xa66a32,
        0.006,
        &[[0.022000000000000006, 0.147, 0.116], [0.05900000000000001, 0.193, 0.107], [0.101, 0.167, 0.099], [0.131, 0.103, 0.1]],
        0.89,
        6,
    );
    line(
        m,
        2,
        0x682b40,
        0.0025,
        &[
            [0.101, 0.152, 0.124],
            [0.08600000000000001, 0.128, 0.145],
            [0.10400000000000001, 0.114, 0.141],
            [0.095, 0.084, 0.141],
            [0.11200000000000002, 0.065, 0.131],
        ],
        0.,
        6,
    );
    round_sweep(
        m,
        2,
        &[
            [0.024000000000000007, 0.149, 0.128, 0.006],
            [0.051000000000000004, 0.191, 0.133, 0.015],
            [0.07300000000000001, 0.249, 0.105, 0.],
        ],
        5,
        paint(0xebb24e, 0.91, false),
    );
    round_sweep(
        m,
        2,
        &[[0.02700000000000001, 0.154, 0.132, 0.008], [0.049, 0.139, 0.149, 0.011], [0.12000000000000001, 0.094, 0.127, 0.]],
        6,
        paint(0xa3132b, 0.51, false),
    );
    round_sweep(
        m,
        2,
        &[[0.023000000000000007, 0.139, 0.132, 0.009], [0.079, 0.106, 0.149, 0.02], [0.128, 0.086, 0.117, 0.008]],
        7,
        paint(0x241a35, 0.1, false),
    );
    line(
        m,
        2,
        0xff3821,
        0.006,
        &[[0.04000000000000001, 0.129, 0.145], [0.092, 0.104, 0.162], [0.12000000000000001, 0.091, 0.138]],
        2.,
        6,
    );
    line(m, 2, 0x241a35, 0.006, &[[0.049, 0.057, 0.136], [0.097, 0.041, 0.139], [0.132, 0.051, 0.118]], 0., 6);
    line(m, 2, 0xa3132b, 0.006, &[[0.02500000000000001, 0.107, 0.138], [0.069, 0.085, 0.15], [0.081, 0.066, 0.142]], 0., 6);
    round_sweep(m, 13, &[[-0.121, 0., 0., 0.014], [0.181, 0., 0., 0.021]], 7, paint(0x171526, 0.39, true));
    round_sweep(m, 13, &[[0.092, 0., 0., 0.065], [0.116, 0., 0., 0.056]], 8, paint(0xebb24e, 0.91, true));
    m.sweep(
        13,
        &[
            [0.036, 0.149, 0., 0.001, f64::NAN],
            [0.0934375, 0.12400000000000001, 0., 0.0181875, 0.0066875],
            [0.166, 0.091, 0., 0.039, 0.013],
            [0.22818750000000002, 0.0629375, 0., 0.0570625, 0.0165],
            [0.287, 0.027, 0., 0.068, 0.018],
            [0.34425, -0.026312499999999996, 0., 0.06331250000000002, 0.017125],
            [0.39, -0.094, 0., 0.049, 0.014],
            [0.4109375, -0.1910625, 0., 0.0238125, 0.00725],
            [0.419, -0.273, 0., 0.001, f64::NAN],
        ],
        6,
        paint(0xa3132b, 0.88, true),
    );
    m.sweep(
        13,
        &[
            [0.03662, 0.14958, 0., 0.00023, 0.014],
            [0.10471375, 0.13454875, 0., 0.004183125, 0.013999999999999999],
            [0.19018000000000002, 0.11362, 0., 0.00897, 0.014],
            [0.26356625, 0.09603375, 0., 0.013124374999999999, 0.013999999999999999],
            [0.32916, 0.06644, 0., 0.01564, 0.014],
            [0.38350375000000003, 0.01040875, 0., 0.014561875, 0.013999999999999999],
            [0.42038000000000003, -0.06558, 0., 0.01127, 0.014],
            [0.42570125000000003, -0.17725125, 0., 0.005476875, 0.013999999999999999],
            [0.41962, -0.27242, 0., 0.00023, 0.014],
        ],
        5,
        paint(0xff9633, 2., false),
    );
    round_sweep(m, 9, &[[-0.121, 0., 0., 0.014], [0.181, 0., 0., 0.021]], 7, paint(0x171526, 0.39, true));
    round_sweep(m, 9, &[[0.092, 0., 0., 0.065], [0.116, 0., 0., 0.056]], 8, paint(0xebb24e, 0.91, true));
    m.sweep(
        9,
        &[
            [0.036, -0.149, 0., 0.001, f64::NAN],
            [0.0934375, -0.12400000000000001, 0., 0.0181875, 0.0066875],
            [0.166, -0.091, 0., 0.039, 0.013],
            [0.22818750000000002, -0.0629375, 0., 0.0570625, 0.0165],
            [0.287, -0.027, 0., 0.068, 0.018],
            [0.34425, 0.026312499999999996, 0., 0.06331250000000002, 0.017125],
            [0.39, 0.094, 0., 0.049, 0.014],
            [0.4109375, 0.1910625, 0., 0.0238125, 0.00725],
            [0.419, 0.273, 0., 0.001, f64::NAN],
        ],
        6,
        paint(0x38445b, 0.88, true),
    );
    m.sweep(
        9,
        &[
            [0.03662, -0.14958, 0., 0.00023, 0.014],
            [0.10471375, -0.13454875, 0., 0.004183125, 0.013999999999999999],
            [0.19018000000000002, -0.11362, 0., 0.00897, 0.014],
            [0.26356625, -0.09603375, 0., 0.013124374999999999, 0.013999999999999999],
            [0.32916, -0.06644, 0., 0.01564, 0.014],
            [0.38350375000000003, -0.01040875, 0., 0.014561875, 0.013999999999999999],
            [0.42038000000000003, 0.06558, 0., 0.01127, 0.014],
            [0.42570125000000003, 0.17725125, 0., 0.005476875, 0.013999999999999999],
            [0.41962, 0.27242, 0., 0.00023, 0.014],
        ],
        5,
        paint(0x73eeff, 2., false),
    );
}

#[rustfmt::skip]
fn eclipse(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[10].at = [0.836, 0., 0.];

    // torso
    surface(
        m,
        1,
        &[0, 1, 2],
        Loft,
        Profile {
            sides: 24,
            steps: 4,
            gloss: 0.72,
            joints: &[[0., 0.48, 1.], [0.78, 1., 2.]],
            bevel: 0.4,
            ..Profile::new(0, 0x271835, LACQUER)
        },
        &[
            [0., -66., 0., 98., 82., 0.],
            [0., 8., 0., 106., 91., 0.],
            [18., 82., 0., 155., 114., 0.],
            [0., 165., 0., 202., 127., 0.],
            [0., 199., 0., 182., 102., 0.],
            [8., 226., 0., 81., 63., 0.],
            [20., 266., 0., 54., 50., 0.],
        ],
    );

    // head
    surface(
        m,
        2,
        &[2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.18, bevel: 0.36, ..Profile::new(0, 0x271835, LACQUER) },
        &[
            [-19., 3., 0., 61., 53., 0.],
            [1., 48., 0., 87., 82., 0.],
            [16., 92., 0., 104., 98., 0.],
            [4., 127., 0., 98., 107., 0.],
            [-6., 164., 0., 93., 100., 0.],
            [-15., 201., 0., 73., 66., 0.],
            [-19., 218., 0., 38., 39., 0.],
        ],
    );
    surface(
        m,
        2,
        &[2],
        Loft,
        Profile { sides: 14, steps: 4, gloss: 0.19, bevel: 0.49, ..Profile::new(0, 0x271835, LACQUER) },
        &[
            [22., 55., 0., 82., 24., 0.],
            [58., 6., 0., 85., 32., 0.],
            [103., -21., 0., 77., 25., 0.],
            [146., -35., 0., 61., 20., 0.],
            [177., -26., 0., 42., 14., 0.],
        ],
    );
    surface(
        m,
        2,
        &[2],
        Loft,
        Profile { sides: 20, steps: 4, gloss: 0.03, bevel: 0.32, ..Profile::new(0, 0x180b18, CLOTH) },
        &[[130., 66., 0., 77., 36., 0.], [141., 40., 0., 85., 38., 0.], [138., 11., 0., 76., 33., 0.], [128., -24., 0., 62., 30., 0.]],
    );
    surface(
        m,
        2,
        &[2],
        Loft,
        Profile { sides: 10, steps: 4, gloss: 0.24, bevel: 0.53, ..Profile::new(0, 0x271835, LACQUER) },
        &[[73., 163., 0., 43., 21., 0.], [116., 120., 0., 29., 21., 0.], [158., 89., 0., 32., 20., 0.], [184., 73., 0., 23., 13., 0.]],
    );

    // arm
    surface(
        m,
        6,
        &[1, 6, 7, 8],
        Loft,
        Profile {
            sides: 20,
            steps: 4,
            gloss: 0.58,
            joints: &[[0., 0.29, 1.], [0.32, 0.67, 2.], [0.79, 1., 3.]],
            bevel: 0.42,
            ..Profile::new(0, 0x271835, LACQUER)
        },
        &[
            [0., 38., -52., 44., 57., 0.],
            [0., 14., 0., 77., 88., 0.],
            [6., -69., 0., 81., 85., 0.],
            [0., -131., 0., 51., 61., 0.],
            [0., -155., 0., 47., 55., 0.],
            [0., -208., 0., 91., 98., 0.],
            [0., -254., 0., 80., 83., 0.],
            [0., -315., 0., 42., 47., 0.],
        ],
    );

    // offArm
    surface(
        m,
        11,
        &[1, 11, 12, 13],
        Loft,
        Profile {
            sides: 20,
            steps: 4,
            gloss: 0.58,
            joints: &[[0., 0.29, 1.], [0.32, 0.67, 2.], [0.79, 1., 3.]],
            bevel: 0.42,
            ..Profile::new(0, 0x271835, LACQUER)
        },
        &[
            [0., 38., 52., 44., 57., 0.],
            [0., 14., 0., 77., 88., 0.],
            [6., -69., 0., 81., 85., 0.],
            [0., -131., 0., 51., 61., 0.],
            [0., -155., 0., 47., 55., 0.],
            [0., -208., 0., 91., 98., 0.],
            [0., -254., 0., 80., 83., 0.],
            [0., -315., 0., 42., 47., 0.],
        ],
    );
    eclipse_fittings(m);
}

#[rustfmt::skip]
fn eclipse_fittings(m: &mut Model) {
    // Eclipse Face
    round_sweep(
        m,
        2,
        &[[0.014, 0.085, -0.08, 0.037], [-0.05, 0.121, -0.139, 0.023], [-0.108, 0.189, -0.177, 0.001]],
        6,
        paint(0x271835, 0.26, true),
    );
    round_sweep(
        m,
        2,
        &[[0.048, 0.147, -0.096, 0.013], [0.103, 0.113, -0.099, 0.028], [0.157, 0.095, -0.037, 0.017]],
        7,
        paint(0x171526, 0.09, false),
    );
    m.sweep(
        2,
        &[
            [0.06, 0.136, -0.116, 0.001, f64::NAN],
            [0.08168749999999998, 0.12406249999999998, -0.11968749999999997, 0.007125, 0.007125],
            [0.108, 0.111, -0.119, 0.013, f64::NAN],
            [0.1284375, 0.10512500000000001, -0.1043125, 0.0133125, 0.0133125],
            [0.145, 0.102, -0.084, 0.011, f64::NAN],
            [0.1558125, 0.09993750000000001, -0.06081249999999999, 0.006375, 0.006375],
            [0.162, 0.099, -0.042, 0.002, f64::NAN],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.089, 0.118, -0.127, 0.], [0.12, 0.109, -0.122, 0.006], [0.153, 0.102, -0.075, 0.001]],
        6,
        paint(0xffffad, 2., false),
    );
    m.sweep(
        2,
        &[
            [0.014, 0.142, -0.101, 0.014, f64::NAN],
            [0.03725, 0.149625, -0.10431250000000002, 0.020812499999999998, 0.020812499999999998],
            [0.066, 0.155, -0.106, 0.027, f64::NAN],
            [0.08881249999999999, 0.1480625, -0.10312500000000001, 0.0258125, 0.0258125],
            [0.11, 0.137, -0.093, 0.022, f64::NAN],
            [0.13225, 0.12587500000000001, -0.0656875, 0.017687499999999995, 0.017687499999999995],
            [0.149, 0.117, -0.04, 0.014, f64::NAN],
        ],
        8,
        paint(0x271835, 0.19, false),
    );
    round_sweep(
        m,
        2,
        &[[0.038, 0.084, -0.085, 0.039], [0.091, 0.075, -0.106, 0.022], [0.149, 0.079, -0.073, 0.011]],
        7,
        paint(0x271835, 0.19, false),
    );
    line(m, 2, 0x35142a, 0.005, &[[0.082, 0.068, -0.117], [0.119, 0.049, -0.096], [0.153, 0.038, -0.088]], 0., 6);
    round_sweep(
        m,
        2,
        &[[0.053, 0.197, -0.072, 0.011], [0.104, 0.16, -0.048, 0.015], [0.136, 0.126, -0.024, 0.008]],
        6,
        paint(0x271835, 0.22, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.053, 0.197, -0.041999999999999996, 0.011],
            [0.104, 0.16, -0.026000000000000002, 0.015],
            [0.136, 0.126, -0.005000000000000001, 0.008],
        ],
        6,
        paint(0x271835, 0.22, false),
    );
    round_sweep(
        m,
        2,
        &[[0.113, 0.083, -0.044, 0.023], [0.157, 0.067, -0.051, 0.019], [0.183, 0.065, -0.029, 0.012]],
        7,
        paint(0x271835, 0.19, false),
    );
    m.orb(2, [0.172, 0.067, -0.044], [0.013, 0.005, 0.009], paint(0x171526, 0.15, false));
    round_sweep(
        m,
        2,
        &[[0.107, 0.06, -0.094, 0.011], [0.11499999999999999, 0.046, -0.094, 0.009], [0.121, 0.038, -0.094, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.125, 0.057999999999999996, -0.0902, 0.011], [0.133, 0.044, -0.0902, 0.009], [0.139, 0.036, -0.0902, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.143, 0.055999999999999994, -0.0788, 0.011],
            [0.151, 0.041999999999999996, -0.0788, 0.009],
            [0.157, 0.006999999999999992, -0.0788, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.16099999999999998, 0.054, -0.0598, 0.011], [0.16899999999999998, 0.04, -0.0598, 0.009], [0.175, 0.032, -0.0598, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.179, 0.052, -0.0332, 0.011], [0.187, 0.038, -0.0332, 0.009], [0.193, 0.03, -0.0332, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.014, 0.085, 0.08, 0.037], [-0.05, 0.121, 0.139, 0.023], [-0.108, 0.189, 0.177, 0.001]],
        6,
        paint(0x271835, 0.26, true),
    );
    round_sweep(
        m,
        2,
        &[[0.048, 0.147, 0.096, 0.013], [0.103, 0.113, 0.099, 0.028], [0.157, 0.095, 0.037, 0.017]],
        7,
        paint(0x171526, 0.09, false),
    );
    m.sweep(
        2,
        &[
            [0.06, 0.136, 0.116, 0.001, f64::NAN],
            [0.08168749999999998, 0.12406249999999998, 0.11968749999999997, 0.007125, 0.007125],
            [0.108, 0.111, 0.119, 0.013, f64::NAN],
            [0.1284375, 0.10512500000000001, 0.1043125, 0.0133125, 0.0133125],
            [0.145, 0.102, 0.084, 0.011, f64::NAN],
            [0.1558125, 0.09993750000000001, 0.06081249999999999, 0.006375, 0.006375],
            [0.162, 0.099, 0.042, 0.002, f64::NAN],
        ],
        7,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.089, 0.118, 0.127, 0.], [0.12, 0.109, 0.122, 0.006], [0.153, 0.102, 0.075, 0.001]],
        6,
        paint(0xffffad, 2., false),
    );
    m.sweep(
        2,
        &[
            [0.014, 0.142, 0.101, 0.014, f64::NAN],
            [0.03725, 0.149625, 0.10431250000000002, 0.020812499999999998, 0.020812499999999998],
            [0.066, 0.155, 0.106, 0.027, f64::NAN],
            [0.08881249999999999, 0.1480625, 0.10312500000000001, 0.0258125, 0.0258125],
            [0.11, 0.137, 0.093, 0.022, f64::NAN],
            [0.13225, 0.12587500000000001, 0.0656875, 0.017687499999999995, 0.017687499999999995],
            [0.149, 0.117, 0.04, 0.014, f64::NAN],
        ],
        8,
        paint(0x271835, 0.19, false),
    );
    round_sweep(
        m,
        2,
        &[[0.038, 0.084, 0.085, 0.039], [0.091, 0.075, 0.106, 0.022], [0.149, 0.079, 0.073, 0.011]],
        7,
        paint(0x271835, 0.19, false),
    );
    line(m, 2, 0x35142a, 0.005, &[[0.082, 0.068, 0.117], [0.119, 0.049, 0.096], [0.153, 0.038, 0.088]], 0., 6);
    round_sweep(
        m,
        2,
        &[[0.053, 0.197, 0.072, 0.011], [0.104, 0.16, 0.048, 0.015], [0.136, 0.126, 0.024, 0.008]],
        6,
        paint(0x271835, 0.22, false),
    );
    round_sweep(
        m,
        2,
        &[
            [0.053, 0.197, 0.041999999999999996, 0.011],
            [0.104, 0.16, 0.026000000000000002, 0.015],
            [0.136, 0.126, 0.005000000000000001, 0.008],
        ],
        6,
        paint(0x271835, 0.22, false),
    );
    round_sweep(
        m,
        2,
        &[[0.113, 0.083, 0.044, 0.023], [0.157, 0.067, 0.051, 0.019], [0.183, 0.065, 0.029, 0.012]],
        7,
        paint(0x271835, 0.19, false),
    );
    m.orb(2, [0.172, 0.067, 0.044], [0.013, 0.005, 0.009], paint(0x171526, 0.15, false));
    round_sweep(
        m,
        2,
        &[[0.107, 0.06, 0.094, 0.011], [0.11499999999999999, 0.046, 0.094, 0.009], [0.121, 0.038, 0.094, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.125, 0.057999999999999996, 0.0902, 0.011], [0.133, 0.044, 0.0902, 0.009], [0.139, 0.036, 0.0902, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[
            [0.143, 0.055999999999999994, 0.0788, 0.011],
            [0.151, 0.041999999999999996, 0.0788, 0.009],
            [0.157, 0.006999999999999992, 0.0788, 0.001],
        ],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.16099999999999998, 0.054, 0.0598, 0.011], [0.16899999999999998, 0.04, 0.0598, 0.009], [0.175, 0.032, 0.0598, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );
    round_sweep(
        m,
        2,
        &[[0.179, 0.052, 0.0332, 0.011], [0.187, 0.038, 0.0332, 0.009], [0.193, 0.03, 0.0332, 0.001]],
        6,
        Paint { material: Some(BONE), ..paint(0xfff2d2, 0.32, false) },
    );

    // Eclipse
    m.plate(
        2,
        vec![
            [0.22, 0.051, 0.016],
            [0.163, 0.092, -0.087],
            [0.061, 0.079, -0.139],
            [0.025, 0.012, -0.151],
            [0.157, -0.043, -0.089],
            [0.192, -0.094, -0.043],
        ],
        0.052,
        0.011,
        paint(0x281d36, 0.75, false),
    );
    line(
        m,
        2,
        0xa66a32,
        0.008,
        &[[0.221, 0.051, 0.017], [0.154, 0.075, -0.103], [0.061, 0.067, -0.151], [-0.038, 0.102, -0.132]],
        0.88,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.179, 0.124, -0.023, 0.025], [0.078, 0.17, -0.112, 0.042], [-0.042, 0.229, -0.158, 0.046], [-0.141, 0.311, -0.213, 0.]],
        6,
        paint(0x271835, 0.83, true),
    );
    round_sweep(
        m,
        2,
        &[[0.073, 0.168, -0.138, 0.025], [0.019, 0.264, -0.162, 0.036], [-0.012, 0.364, -0.192, 0.018], [0.021, 0.458, -0.224, 0.]],
        5,
        paint(0xebb24e, 0.88, false),
    );
    m.plate(
        2,
        vec![
            [0.22, 0.051, 0.016],
            [0.163, 0.092, 0.087],
            [0.061, 0.079, 0.139],
            [0.025, 0.012, 0.151],
            [0.157, -0.043, 0.089],
            [0.192, -0.094, 0.043],
        ],
        0.052,
        0.011,
        paint(0x281d36, 0.75, false),
    );
    line(
        m,
        2,
        0xa66a32,
        0.008,
        &[[0.221, 0.051, 0.017], [0.154, 0.075, 0.103], [0.061, 0.067, 0.151], [-0.038, 0.102, 0.132]],
        0.88,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.179, 0.124, 0.023, 0.025], [0.078, 0.17, 0.112, 0.042], [-0.042, 0.229, 0.158, 0.046], [-0.141, 0.311, 0.213, 0.]],
        6,
        paint(0x271835, 0.83, true),
    );
    round_sweep(
        m,
        2,
        &[[0.073, 0.168, 0.138, 0.025], [0.019, 0.264, 0.162, 0.036], [-0.012, 0.364, 0.192, 0.018], [0.021, 0.458, 0.224, 0.]],
        5,
        paint(0xebb24e, 0.88, false),
    );
    round_sweep(
        m,
        1,
        &[[0.14, 0., 0., 0.012], [0.109, 0.014, -0.14, 0.02], [0.021, 0.041, -0.167, 0.018], [0.006, 0.089, -0.206, 0.005]],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, -0.014, 0.], [0.139, 0., -0.079], [0.049, 0.034, -0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[
            [0.14, 0.044, 0., 0.012],
            [0.109, 0.057999999999999996, -0.14, 0.02],
            [0.021, 0.08499999999999999, -0.167, 0.018],
            [0.006, 0.133, -0.206, 0.005],
        ],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.03, 0.], [0.139, 0.044, -0.079], [0.049, 0.078, -0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[[0.14, 0.088, 0., 0.012], [0.109, 0.102, -0.14, 0.02], [0.021, 0.129, -0.167, 0.018], [0.006, 0.177, -0.206, 0.005]],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.074, 0.], [0.139, 0.088, -0.079], [0.049, 0.122, -0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[
            [0.14, 0.132, 0., 0.012],
            [0.109, 0.14600000000000002, -0.14, 0.02],
            [0.021, 0.17300000000000001, -0.167, 0.018],
            [0.006, 0.221, -0.206, 0.005],
        ],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.11800000000000001, 0.], [0.139, 0.132, -0.079], [0.049, 0.166, -0.151]], 2., 6);
    shred(m, 0, 0x171526, [0.046, 0.065, -0.087], 0.376, 0.114, -1.);
    shred(m, 5, 0x8f370b, [0.046, 0.042, -0.116], 0.323, 0.053, -1.);
    shred(m, 0, 0x271835, [-0.012999999999999998, 0.065, -0.087], 0.341, 0.114, -1.);
    shred(m, 5, 0xa3132b, [-0.012999999999999998, 0.042, -0.116], 0.274, 0.053, -1.);
    shred(m, 0, 0x171526, [-0.072, 0.065, -0.087], 0.306, 0.114, -1.);
    shred(m, 5, 0x8f370b, [-0.072, 0.042, -0.116], 0.225, 0.053, -1.);
    round_sweep(
        m,
        1,
        &[[0.14, 0., 0., 0.012], [0.109, 0.014, 0.14, 0.02], [0.021, 0.041, 0.167, 0.018], [0.006, 0.089, 0.206, 0.005]],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, -0.014, 0.], [0.139, 0., 0.079], [0.049, 0.034, 0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[
            [0.14, 0.044, 0., 0.012],
            [0.109, 0.057999999999999996, 0.14, 0.02],
            [0.021, 0.08499999999999999, 0.167, 0.018],
            [0.006, 0.133, 0.206, 0.005],
        ],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.03, 0.], [0.139, 0.044, 0.079], [0.049, 0.078, 0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[[0.14, 0.088, 0., 0.012], [0.109, 0.102, 0.14, 0.02], [0.021, 0.129, 0.167, 0.018], [0.006, 0.177, 0.206, 0.005]],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.074, 0.], [0.139, 0.088, 0.079], [0.049, 0.122, 0.151]], 2., 6);
    round_sweep(
        m,
        1,
        &[
            [0.14, 0.132, 0., 0.012],
            [0.109, 0.14600000000000002, 0.14, 0.02],
            [0.021, 0.17300000000000001, 0.167, 0.018],
            [0.006, 0.221, 0.206, 0.005],
        ],
        6,
        paint(0xa66a32, 0.89, true),
    );
    line(m, 1, 0xff680e, 0.007, &[[0.147, 0.11800000000000001, 0.], [0.139, 0.132, 0.079], [0.049, 0.166, 0.151]], 2., 6);
    shred(m, 0, 0x171526, [0.046, 0.065, 0.087], 0.376, 0.114, 1.);
    shred(m, 5, 0x8f370b, [0.046, 0.042, 0.116], 0.323, 0.053, 1.);
    shred(m, 0, 0x271835, [-0.012999999999999998, 0.065, 0.087], 0.341, 0.114, 1.);
    shred(m, 5, 0xa3132b, [-0.012999999999999998, 0.042, 0.116], 0.274, 0.053, 1.);
    shred(m, 0, 0x171526, [-0.072, 0.065, 0.087], 0.306, 0.114, 1.);
    shred(m, 5, 0x8f370b, [-0.072, 0.042, 0.116], 0.225, 0.053, 1.);
    round_sweep(
        m,
        2,
        &[[0.037, 0.157, -0.081, 0.049], [0.009, 0.231, -0.128, 0.039], [-0.039, 0.297, -0.147, 0.021], [-0.011, 0.396, -0.167, 0.001]],
        5,
        paint(0x271835, 0.84, true),
    );
    line(
        m,
        2,
        0xff680e,
        0.005,
        &[[0.046, 0.172, -0.124], [0.013, 0.235, -0.166], [-0.037, 0.297, -0.163], [-0.011, 0.394, -0.167]],
        2.,
        6,
    );
    round_sweep(
        m,
        2,
        &[[0.037, 0.157, 0.081, 0.049], [0.009, 0.231, 0.128, 0.039], [-0.039, 0.297, 0.147, 0.021], [-0.011, 0.396, 0.167, 0.001]],
        5,
        paint(0x271835, 0.84, true),
    );
    line(m, 2, 0xff680e, 0.005, &[[0.046, 0.172, 0.124], [0.013, 0.235, 0.166], [-0.037, 0.297, 0.163], [-0.011, 0.394, 0.167]], 2., 6);
    m.orb(1, [-0.172, 0.354, -0.19], [0.303, 0.307, 0.051], paint(0x121020, 0.28, true));
    line(m, 1, 0xef3210, 0.027, &[[0.14200000000000002, 0.354, -0.19], [0.1292807937149522, 0.4424640228482089, -0.19]], 2., 6);
    line(m, 1, 0xffce63, 0.009, &[[0.134, 0.354, -0.163], [0.12160484992603621, 0.44021016239347743, -0.163]], 2., 6);
    m.sweep(
        1,
        &[
            [0.14500000000000002, 0.354, -0.19, 0.019, f64::NAN],
            [0.15495353996559832, 0.36519699448455695, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.1685727234333556, 0.3852124983490124, -0.19, 0.026, f64::NAN],
            [0.1827433748464882, 0.41968560827758117, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.19789787145062743, 0.45576057338819953, -0.19, 0.015, f64::NAN],
            [0.21545243568241126, 0.48218349798085297, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.22934135641203612, 0.4997879131936081, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.14500000000000002, 0.354, -0.17499, 0.008929999999999999],
            [0.15495353996559832, 0.36519699448455695, -0.171681875, 0.010898124999999998],
            [0.1685727234333556, 0.3852124983490124, -0.16946, 0.012219999999999998],
            [0.1827433748464882, 0.41968560827758117, -0.17271875, 0.010281249999999997],
            [0.19789787145062743, 0.45576057338819953, -0.17815, 0.007049999999999999],
            [0.21545243568241126, 0.48218349798085297, -0.184618125, 0.0032018750000000003],
            [0.22934135641203612, 0.4997879131936081, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [0.07400000000000001, 0.354, -0.134],
            [0.08418462395507081, 0.42922259267666174, -0.133],
            [0.03494836907647059, 0.48699764109407695, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.1292807937149522, 0.4424640228482089, -0.19], [0.09215360930899091, 0.5237612166810576, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[0.12160484992603621, 0.44021016239347743, -0.163], [0.08542358104634146, 0.5194360901414128, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [0.1321592726357957, 0.44330922051873317, -0.19, 0.019, f64::NAN],
            [0.13873707611182842, 0.4569695053694459, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.14598355817378206, 0.47989859701815984, -0.19, 0.026, f64::NAN],
            [0.14855525804137643, 0.5161933656777405, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.1513329868611492, 0.5540490514021689, -0.19, 0.015, f64::NAN],
            [0.15940358473181648, 0.5832218113102736, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.16680550401656286, 0.6031257644203769, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.1321592726357957, 0.44330922051873317, -0.17499, 0.008929999999999999],
            [0.13873707611182842, 0.4569695053694459, -0.171681875, 0.010898124999999998],
            [0.14598355817378206, 0.47989859701815984, -0.16946, 0.012219999999999998],
            [0.14855525804137643, 0.5161933656777405, -0.17271875, 0.010281249999999997],
            [0.1513329868611492, 0.5540490514021689, -0.17815, 0.007049999999999999],
            [0.15940358473181648, 0.5832218113102736, -0.184618125, 0.0032018750000000003],
            [0.16680550401656286, 0.6031257644203769, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.09215360930899091, 0.5237612166810576, -0.19], [0.033626270458819524, 0.5913053663472371, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[0.08542358104634146, 0.5194360901414128, -0.163], [0.02838738458725726, 0.585259369752403, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [0.09467736990748443, 0.5253831391334244, -0.19, 0.019, f64::NAN],
            [0.09633221891155172, 0.5394424939742142, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.09763325615200563, 0.5643851401046827, -0.19, 0.026, f64::NAN],
            [0.09576319305579956, 0.6062252928305674, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.0948027620430984, 0.651451470422114, -0.19, 0.015, f64::NAN],
            [0.09974232761757186, 0.6899382160152301, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.10503570495565873, 0.7175416703186674, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.09467736990748443, 0.5253831391334244, -0.17499, 0.008929999999999999],
            [0.09633221891155172, 0.5394424939742142, -0.171681875, 0.010898124999999998],
            [0.09763325615200563, 0.5643851401046827, -0.16946, 0.012219999999999998],
            [0.09576319305579956, 0.6062252928305674, -0.17271875, 0.010281249999999997],
            [0.0948027620430984, 0.651451470422114, -0.17815, 0.007049999999999999],
            [0.09974232761757186, 0.6899382160152301, -0.184618125, 0.0032018750000000003],
            [0.10503570495565873, 0.7175416703186674, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [0.03494836907647059, 0.48699764109407695, -0.134],
            [0.002847815963391148, 0.555785136352587, -0.133],
            [-0.06980790680153592, 0.5777694708572114, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.033626270458819524, 0.5913053663472371, -0.19], [-0.041559685917407635, 0.6396244465413188, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[0.02838738458725726, 0.585259369752403, -0.163], [-0.04488300602142273, 0.6323473905784827, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [0.0355908526606554, 0.5935726150702998, -0.19, 0.019, f64::NAN],
            [0.03418007896424083, 0.6095439119325571, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.02743887128751274, 0.6318275303485292, -0.19, 0.026, f64::NAN],
            [0.006701617319267441, 0.6572442301858321, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.015204600554995534, 0.6823261027782479, -0.19, 0.015, f64::NAN],
            [-0.02662166385579434, 0.7032704122146713, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.0327082931762796, 0.7179024000973799, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.0355908526606554, 0.5935726150702998, -0.17499, 0.008929999999999999],
            [0.03418007896424083, 0.6095439119325571, -0.171681875, 0.010898124999999998],
            [0.02743887128751274, 0.6318275303485292, -0.16946, 0.012219999999999998],
            [0.006701617319267441, 0.6572442301858321, -0.17271875, 0.010281249999999997],
            [-0.015204600554995534, 0.6823261027782479, -0.17815, 0.007049999999999999],
            [-0.02662166385579434, 0.7032704122146713, -0.184618125, 0.0032018750000000003],
            [-0.0327082931762796, 0.7179024000973799, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.041559685917407635, 0.6396244465413188, -0.19], [-0.12731314078218847, 0.6648039327506128, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.04488300602142273, 0.6323473905784827, -0.163], [-0.12845165948837473, 0.6568853612155654, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.040313440878401996, 0.6423533425273823, -0.19, 0.019, f64::NAN],
            [-0.04618008659154607, 0.6571972600718053, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.05891286482005646, 0.6767619863874821, -0.19, 0.026, f64::NAN],
            [-0.08586303731925818, 0.6958954282674304, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.11384192494298691, 0.7145284565575112, -0.19, 0.015, f64::NAN],
            [-0.1306895636696052, 0.7320915285137166, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.1406710698808572, 0.7449337916986685, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.040313440878401996, 0.6423533425273823, -0.17499, 0.008929999999999999],
            [-0.04618008659154607, 0.6571972600718053, -0.171681875, 0.010898124999999998],
            [-0.05891286482005646, 0.6767619863874821, -0.16946, 0.012219999999999998],
            [-0.08586303731925818, 0.6958954282674304, -0.17271875, 0.010281249999999997],
            [-0.11384192494298691, 0.7145284565575112, -0.17815, 0.007049999999999999],
            [-0.1306895636696052, 0.7320915285137166, -0.184618125, 0.0032018750000000003],
            [-0.1406710698808572, 0.7449337916986685, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.06980790680153592, 0.5777694708572114, -0.134],
            [-0.13400193818103284, 0.618282324982209, -0.133],
            [-0.2070094502152281, 0.5974960747027094, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.12731314078218847, 0.6648039327506128, -0.19], [-0.21668685921781156, 0.6648039327506128, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.12845165948837473, 0.6568853612155654, -0.163], [-0.21554834051162527, 0.6568853612155654, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.1268861962673686, 0.6677733970762556, -0.19, 0.019, f64::NAN],
            [-0.13681718644912508, 0.6813128668843135, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.15442624806481542, 0.6955481858287651, -0.19, 0.026, f64::NAN],
            [-0.18496430245663287, 0.6995349086723355, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.215850819536287, 0.7011149789199163, -0.19, 0.015, f64::NAN],
            [-0.23485373190332412, 0.7057236874804095, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.24617857283642736, 0.7096365469045087, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.1268861962673686, 0.6677733970762556, -0.17499, 0.008929999999999999],
            [-0.13681718644912508, 0.6813128668843135, -0.171681875, 0.010898124999999998],
            [-0.15442624806481542, 0.6955481858287651, -0.16946, 0.012219999999999998],
            [-0.18496430245663287, 0.6995349086723355, -0.17271875, 0.010281249999999997],
            [-0.215850819536287, 0.7011149789199163, -0.17815, 0.007049999999999999],
            [-0.23485373190332412, 0.7057236874804095, -0.184618125, 0.0032018750000000003],
            [-0.24617857283642736, 0.7096365469045087, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.21668685921781147, 0.6648039327506129, -0.19], [-0.3024403140825923, 0.6396244465413188, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.2155483405116252, 0.6568853612155654, -0.163], [-0.29911699397857716, 0.6323473905784827, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.21711380373263134, 0.6677733970762556, -0.19, 0.019, f64::NAN],
            [-0.2296713379343361, 0.6761650497026073, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.2513633521762359, 0.6866641825194753, -0.19, 0.026, f64::NAN],
            [-0.2871095837396893, 0.6948295082379573, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.3244391924977962, 0.7035240240436053, -0.19, 0.015, f64::NAN],
            [-0.35246471551830955, 0.7161399172091377, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.3713557584986279, 0.726648330184154, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.21711380373263134, 0.6677733970762556, -0.17499, 0.008929999999999999],
            [-0.2296713379343361, 0.6761650497026073, -0.171681875, 0.010898124999999998],
            [-0.2513633521762359, 0.6866641825194753, -0.16946, 0.012219999999999998],
            [-0.2871095837396893, 0.6948295082379573, -0.17271875, 0.010281249999999997],
            [-0.3244391924977962, 0.7035240240436053, -0.17815, 0.007049999999999999],
            [-0.35246471551830955, 0.7161399172091377, -0.184618125, 0.0032018750000000003],
            [-0.3713557584986279, 0.726648330184154, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.2070094502152281, 0.5974960747027094, -0.134],
            [-0.28291580847150366, 0.5968717427596564, -0.133],
            [-0.3330957405505401, 0.5399143952911476, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.3024403140825923, 0.6396244465413188, -0.19], [-0.37762627045881947, 0.5913053663472372, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.29911699397857716, 0.6323473905784827, -0.163], [-0.3723873845872572, 0.585259369752403, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.3036865591215979, 0.6423533425273824, -0.19, 0.019, f64::NAN],
            [-0.3179446805361894, 0.6466820736519469, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.341870909486367, 0.6508297055725294, -0.19, 0.026, f64::NAN],
            [-0.37954480031684756, 0.6499347704250384, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.4192157697710557, 0.6493809119406748, -0.19, 0.015, f64::NAN],
            [-0.45113031321614316, 0.6548928505137667, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.47337674912564465, 0.6605858882908404, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.3036865591215979, 0.6423533425273824, -0.17499, 0.008929999999999999],
            [-0.3179446805361894, 0.6466820736519469, -0.171681875, 0.010898124999999998],
            [-0.341870909486367, 0.6508297055725294, -0.16946, 0.012219999999999998],
            [-0.37954480031684756, 0.6499347704250384, -0.17271875, 0.010281249999999997],
            [-0.4192157697710557, 0.6493809119406748, -0.17815, 0.007049999999999999],
            [-0.45113031321614316, 0.6548928505137667, -0.184618125, 0.0032018750000000003],
            [-0.47337674912564465, 0.6605858882908404, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.37762627045881947, 0.5913053663472372, -0.19], [-0.43615360930899083, 0.5237612166810577, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.3723873845872572, 0.585259369752403, -0.163], [-0.4294235810463414, 0.5194360901414129, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.37959085266065534, 0.5935726150702999, -0.19, 0.019, f64::NAN],
            [-0.3940542004524856, 0.5934176396483902, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.41861653597111087, 0.5909478511943288, -0.19, 0.026, f64::NAN],
            [-0.45757774555644176, 0.5816154781500626, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.49940843778547067, 0.572429346937115, -0.19, 0.015, f64::NAN],
            [-0.5354487038788884, 0.5705445258083274, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.5613899822455112, 0.5709745177116914, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.37959085266065534, 0.5935726150702999, -0.17499, 0.008929999999999999],
            [-0.3940542004524856, 0.5934176396483902, -0.171681875, 0.010898124999999998],
            [-0.41861653597111087, 0.5909478511943288, -0.16946, 0.012219999999999998],
            [-0.45757774555644176, 0.5816154781500626, -0.17271875, 0.010281249999999997],
            [-0.49940843778547067, 0.572429346937115, -0.17815, 0.007049999999999999],
            [-0.5354487038788884, 0.5705445258083274, -0.184618125, 0.0032018750000000003],
            [-0.5613899822455112, 0.5709745177116914, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.3330957405505401, 0.5399143952911476, -0.134],
            [-0.39661469326592536, 0.4983510982606446, -0.133],
            [-0.4080352715091663, 0.42330620898299165, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.43615360930899083, 0.5237612166810577, -0.19], [-0.47328079371495213, 0.442464022848209, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.4294235810463414, 0.5194360901414129, -0.163], [-0.4656048499260361, 0.44021016239347754, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.4386773699074844, 0.5253831391334245, -0.19, 0.019, f64::NAN],
            [-0.45397902947272134, 0.5216181045567385, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.47538275739648866, 0.5118698910954945, -0.19, 0.026, f64::NAN],
            [-0.4997557253012249, 0.4884537879689225, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.5241993042647314, 0.46400446001903206, -0.19, 0.015, f64::NAN],
            [-0.5458854764235798, 0.450123347264514, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.5614695802238978, 0.44222541339455357, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.4386773699074844, 0.5253831391334245, -0.17499, 0.008929999999999999],
            [-0.45397902947272134, 0.5216181045567385, -0.171681875, 0.010898124999999998],
            [-0.47538275739648866, 0.5118698910954945, -0.16946, 0.012219999999999998],
            [-0.4997557253012249, 0.4884537879689225, -0.17271875, 0.010281249999999997],
            [-0.5241993042647314, 0.46400446001903206, -0.17815, 0.007049999999999999],
            [-0.5458854764235798, 0.450123347264514, -0.184618125, 0.0032018750000000003],
            [-0.5614695802238978, 0.44222541339455357, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(m, 1, 0xef3210, 0.027, &[[-0.4732807937149522, 0.4424640228482089, -0.19], [-0.486, 0.35400000000000004, -0.19]], 2., 6);
    line(m, 1, 0xffce63, 0.009, &[[-0.4656048499260362, 0.44021016239347743, -0.163], [-0.478, 0.35400000000000004, -0.163]], 2., 6);
    m.sweep(
        1,
        &[
            [-0.47615927263579566, 0.44330922051873317, -0.19, 0.019, f64::NAN],
            [-0.49048145467140475, 0.4353977354788586, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.5075707121043342, 0.4200022513084969, -0.19, 0.026, f64::NAN],
            [-0.5193699809137166, 0.39047680160410403, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.5297073152828974, 0.3601302582646, -0.19, 0.015, f64::NAN],
            [-0.5409488349550209, 0.3414503995537936, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.5494232792298241, 0.33025453997347426, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.47615927263579566, 0.44330922051873317, -0.17499, 0.008929999999999999],
            [-0.49048145467140475, 0.4353977354788586, -0.171681875, 0.010898124999999998],
            [-0.5075707121043342, 0.4200022513084969, -0.16946, 0.012219999999999998],
            [-0.5193699809137166, 0.39047680160410403, -0.17271875, 0.010281249999999997],
            [-0.5297073152828974, 0.3601302582646, -0.17815, 0.007049999999999999],
            [-0.5409488349550209, 0.3414503995537936, -0.184618125, 0.0032018750000000003],
            [-0.5494232792298241, 0.33025453997347426, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.4080352715091663, 0.42330620898299165, -0.134],
            [-0.439, 0.35400000000000004, -0.133],
            [-0.4080352715091663, 0.28469379101700826, -0.134],
        ],
        0.83,
        6,
    );
    line(m, 1, 0xef3210, 0.027, &[[-0.486, 0.35400000000000015, -0.19], [-0.47328079371495224, 0.2655359771517913, -0.19]], 2., 6);
    line(m, 1, 0xffce63, 0.009, &[[-0.478, 0.35400000000000015, -0.163], [-0.46560484992603623, 0.2677898376065227, -0.163]], 2., 6);
    m.sweep(
        1,
        &[
            [-0.489, 0.35400000000000015, -0.19, 0.019, f64::NAN],
            [-0.5004978993572888, 0.34237814527875254, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.5125727234333556, 0.32278750165098785, -0.19, 0.026, f64::NAN],
            [-0.515684678253103, 0.2911063037389109, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.5171881211835785, 0.2590371903988511, -0.19, 0.015, f64::NAN],
            [-0.5228288977025575, 0.23789488505915474, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.5278927495027586, 0.22472136862597553, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.489, 0.35400000000000015, -0.17499, 0.008929999999999999],
            [-0.5004978993572888, 0.34237814527875254, -0.171681875, 0.010898124999999998],
            [-0.5125727234333556, 0.32278750165098785, -0.16946, 0.012219999999999998],
            [-0.515684678253103, 0.2911063037389109, -0.17271875, 0.010281249999999997],
            [-0.5171881211835785, 0.2590371903988511, -0.17815, 0.007049999999999999],
            [-0.5228288977025575, 0.23789488505915474, -0.184618125, 0.0032018750000000003],
            [-0.5278927495027586, 0.22472136862597553, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.4732807937149522, 0.26553597715179117, -0.19], [-0.43615360930899094, 0.18423878331894245, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.46560484992603623, 0.2677898376065226, -0.163], [-0.4294235810463415, 0.18856390985858723, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.4761592726357957, 0.26469077948126685, -0.19, 0.019, f64::NAN],
            [-0.48304199870690706, 0.2508418362555187, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.48998355817378203, 0.22810140298184028, -0.19, 0.026, f64::NAN],
            [-0.49035600680616204, 0.19310377953150334, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.49045422533989125, 0.15696948259839752, -0.19, 0.015, f64::NAN],
            [-0.49629886441216325, 0.12968235539364364, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.5020846700886716, 0.11128671823682007, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.4761592726357957, 0.26469077948126685, -0.17499, 0.008929999999999999],
            [-0.48304199870690706, 0.2508418362555187, -0.171681875, 0.010898124999999998],
            [-0.48998355817378203, 0.22810140298184028, -0.16946, 0.012219999999999998],
            [-0.49035600680616204, 0.19310377953150334, -0.17271875, 0.010281249999999997],
            [-0.49045422533989125, 0.15696948259839752, -0.17815, 0.007049999999999999],
            [-0.49629886441216325, 0.12968235539364364, -0.184618125, 0.0032018750000000003],
            [-0.5020846700886716, 0.11128671823682007, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.40803527150916635, 0.28469379101700837, -0.134],
            [-0.39661469326592547, 0.20964890173935552, -0.133],
            [-0.33309574055054014, 0.16808560470885248, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.4361536093089909, 0.18423878331894236, -0.19], [-0.3776262704588196, 0.11669463365276292, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.42942358104634143, 0.18856390985858712, -0.163], [-0.3723873845872573, 0.12274063024759699, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.4386773699074844, 0.18261686086657555, -0.19, 0.019, f64::NAN],
            [-0.44057162116975285, 0.16829060266549467, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.44163325615200566, 0.14361485989531741, -0.19, 0.026, f64::NAN],
            [-0.43801860340771454, 0.10363877233932714, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.43497232591188034, 0.06081898334254654, -0.19, 0.015, f64::NAN],
            [-0.43830746188796155, 0.024768434809208033, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.4424752141440584, -0.0009326291550341148, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.4386773699074844, 0.18261686086657555, -0.17499, 0.008929999999999999],
            [-0.44057162116975285, 0.16829060266549467, -0.171681875, 0.010898124999999998],
            [-0.44163325615200566, 0.14361485989531741, -0.16946, 0.012219999999999998],
            [-0.43801860340771454, 0.10363877233932714, -0.17271875, 0.010281249999999997],
            [-0.43497232591188034, 0.06081898334254654, -0.17815, 0.007049999999999999],
            [-0.43830746188796155, 0.024768434809208033, -0.184618125, 0.0032018750000000003],
            [-0.4424752141440584, -0.0009326291550341148, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.3776262704588196, 0.11669463365276292, -0.19], [-0.3024403140825923, 0.06837555345868118, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.3723873845872573, 0.12274063024759699, -0.163], [-0.2991169939785772, 0.07565260942151736, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.3795908526606554, 0.11442738492970014, -0.19, 0.019, f64::NAN],
            [-0.3776200912072227, 0.09962869006033341, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.3714388712875127, 0.07617246965147073, -0.19, 0.026, f64::NAN],
            [-0.3548650398035801, 0.042492140494062296, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.33775520355729416, 0.006912265335503154, -0.19, 0.015, f64::NAN],
            [-0.329429964588171, -0.024142139077962366, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.325315184085325, -0.04653901795193194, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.3795908526606554, 0.11442738492970014, -0.17499, 0.008929999999999999],
            [-0.3776200912072227, 0.09962869006033341, -0.171681875, 0.010898124999999998],
            [-0.3714388712875127, 0.07617246965147073, -0.16946, 0.012219999999999998],
            [-0.3548650398035801, 0.042492140494062296, -0.17271875, 0.010281249999999997],
            [-0.33775520355729416, 0.006912265335503154, -0.17815, 0.007049999999999999],
            [-0.329429964588171, -0.024142139077962366, -0.184618125, 0.0032018750000000003],
            [-0.325315184085325, -0.04653901795193194, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.33309574055054014, 0.16808560470885248, -0.134],
            [-0.28291580847150366, 0.11112825724034353, -0.133],
            [-0.20700945021522815, 0.11050392529729056, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.30244031408259253, 0.06837555345868135, -0.19], [-0.21668685921781183, 0.04319606724938713, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.2991169939785775, 0.07565260942151747, -0.163], [-0.21554834051162552, 0.05111463878443462, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.30368655912159825, 0.06564665747261778, -0.19, 0.019, f64::NAN],
            [-0.2977111431440149, 0.05147701904625707, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.28508713517994383, 0.03123801361251799, -0.19, 0.026, f64::NAN],
            [-0.25901295262828145, 0.007320612805953114, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.23189839928804182, -0.017316922446509064, -0.19, 0.015, f64::NAN],
            [-0.2151129081696616, -0.04043646566383736, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.20497600903776916, -0.05748664187378727, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.30368655912159825, 0.06564665747261778, -0.17499, 0.008929999999999999],
            [-0.2977111431440149, 0.05147701904625707, -0.171681875, 0.010898124999999998],
            [-0.28508713517994383, 0.03123801361251799, -0.16946, 0.012219999999999998],
            [-0.25901295262828145, 0.007320612805953114, -0.17271875, 0.010281249999999997],
            [-0.23189839928804182, -0.017316922446509064, -0.17815, 0.007049999999999999],
            [-0.2151129081696616, -0.04043646566383736, -0.184618125, 0.0032018750000000003],
            [-0.20497600903776916, -0.05748664187378727, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.21668685921781156, 0.04319606724938713, -0.19], [-0.12731314078218853, 0.04319606724938707, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.21554834051162527, 0.05111463878443456, -0.163], [-0.1284516594883748, 0.05111463878443456, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.2171138037326314, 0.0402266029237443, -0.19, 0.019, f64::NAN],
            [-0.2071785773032705, 0.02665359976298109, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.18957375193518466, 0.01245181417123492, -0.19, 0.026, f64::NAN],
            [-0.15906080218413468, 0.008704461715376383, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.12821696042538497, 0.007421554723371249, -0.19, 0.015, f64::NAN],
            [-0.1092885670265003, 0.0030775509870386887, -0.19, 0.006812500000000001, 0.006812500000000001],
            [-0.0980297725663406, -0.0006376703183109123, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.2171138037326314, 0.0402266029237443, -0.17499, 0.008929999999999999],
            [-0.2071785773032705, 0.02665359976298109, -0.171681875, 0.010898124999999998],
            [-0.18957375193518466, 0.01245181417123492, -0.16946, 0.012219999999999998],
            [-0.15906080218413468, 0.008704461715376383, -0.17271875, 0.010281249999999997],
            [-0.12821696042538497, 0.007421554723371249, -0.17815, 0.007049999999999999],
            [-0.1092885670265003, 0.0030775509870386887, -0.184618125, 0.0032018750000000003],
            [-0.0980297725663406, -0.0006376703183109123, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.20700945021522815, 0.11050392529729056, -0.134],
            [-0.13400193818103293, 0.08971767501779093, -0.133],
            [-0.06980790680153602, 0.13023052914278843, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.12731314078218853, 0.04319606724938707, -0.19], [-0.041559685917407774, 0.06837555345868118, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.1284516594883748, 0.05111463878443456, -0.163], [-0.04488300602142287, 0.0756526094215173, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.1268861962673687, 0.0402266029237443, -0.19, 0.019, f64::NAN],
            [-0.11395320785605796, 0.0309740807005696, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.09263664782376418, 0.021335817480524655, -0.19, 0.026, f64::NAN],
            [-0.059433611934534586, 0.019355815803708137, -0.19, 0.021874999999999995, 0.021874999999999995],
            [-0.02556807485589993, 0.018249889505562777, -0.19, 0.015, f64::NAN],
            [-0.0016015100659859758, 0.012107927800202471, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.013981483102944947, 0.0063517070917124, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.1268861962673687, 0.0402266029237443, -0.17499, 0.008929999999999999],
            [-0.11395320785605796, 0.0309740807005696, -0.171681875, 0.010898124999999998],
            [-0.09263664782376418, 0.021335817480524655, -0.16946, 0.012219999999999998],
            [-0.059433611934534586, 0.019355815803708137, -0.17271875, 0.010281249999999997],
            [-0.02556807485589993, 0.018249889505562777, -0.17815, 0.007049999999999999],
            [-0.0016015100659859758, 0.012107927800202471, -0.184618125, 0.0032018750000000003],
            [0.013981483102944947, 0.0063517070917124, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[-0.041559685917407774, 0.06837555345868118, -0.19], [0.03362627045881936, 0.11669463365276275, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[-0.04488300602142287, 0.0756526094215173, -0.163], [0.028387384587257092, 0.12274063024759682, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [-0.04031344087840211, 0.06564665747261761, -0.19, 0.019, f64::NAN],
            [-0.025386341508135367, 0.060518611163594666, -0.19, 0.023187499999999996, 0.023187499999999996],
            [-0.002129090513633136, 0.0571702944274704, -0.19, 0.026, f64::NAN],
            [0.030902661868882624, 0.06385657361189298, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.06451212248025082, 0.07140813101065974, -0.19, 0.015, f64::NAN],
            [0.09008020639016273, 0.07152092713191219, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.10731813867583917, 0.06985399368026596, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [-0.04031344087840211, 0.06564665747261761, -0.17499, 0.008929999999999999],
            [-0.025386341508135367, 0.060518611163594666, -0.171681875, 0.010898124999999998],
            [-0.002129090513633136, 0.0571702944274704, -0.16946, 0.012219999999999998],
            [0.030902661868882624, 0.06385657361189298, -0.17271875, 0.010281249999999997],
            [0.06451212248025082, 0.07140813101065974, -0.17815, 0.007049999999999999],
            [0.09008020639016273, 0.07152092713191219, -0.184618125, 0.0032018750000000003],
            [0.10731813867583917, 0.06985399368026596, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [-0.06980790680153602, 0.13023052914278843, -0.134],
            [0.0028478159633910094, 0.1522148636474129, -0.133],
            [0.034948369076470476, 0.22100235890592282, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.03362627045881936, 0.11669463365276275, -0.19], [0.09215360930899075, 0.18423878331894214, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[0.028387384587257092, 0.12274063024759682, -0.163], [0.08542358104634135, 0.18856390985858693, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [0.03559085266065523, 0.11442738492969998, -0.19, 0.019, f64::NAN],
            [0.049688660540486096, 0.11482622897270424, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.07461653597111076, 0.11705214880567102, -0.19, 0.026, f64::NAN],
            [0.11614335455692727, 0.12459326841592411, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.16125707637746123, 0.13166875512537105, -0.19, 0.015, f64::NAN],
            [0.20053256474695552, 0.13203214335511318, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.22897798556565602, 0.13056845579489285, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.03559085266065523, 0.11442738492969998, -0.17499, 0.008929999999999999],
            [0.049688660540486096, 0.11482622897270424, -0.171681875, 0.010898124999999998],
            [0.07461653597111076, 0.11705214880567102, -0.16946, 0.012219999999999998],
            [0.11614335455692727, 0.12459326841592411, -0.17271875, 0.010281249999999997],
            [0.16125707637746123, 0.13166875512537105, -0.17815, 0.007049999999999999],
            [0.20053256474695552, 0.13203214335511318, -0.184618125, 0.0032018750000000003],
            [0.22897798556565602, 0.13056845579489285, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.09215360930899091, 0.1842387833189424, -0.19], [0.1292807937149522, 0.265535977151791, -0.19]],
        2.,
        6,
    );
    line(
        m,
        1,
        0xffce63,
        0.009,
        &[[0.08542358104634146, 0.18856390985858718, -0.163], [0.12160484992603621, 0.2677898376065225, -0.163]],
        2.,
        6,
    );
    m.sweep(
        1,
        &[
            [0.09467736990748443, 0.18261686086657558, -0.19, 0.019, f64::NAN],
            [0.10941849521375602, 0.18655697037308977, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.13138275739648875, 0.19613010890450552, -0.19, 0.026, f64::NAN],
            [0.15971991402885632, 0.21821532728431245, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.1891678524081778, 0.24119434110371826, -0.19, 0.015, f64::NAN],
            [0.21557524157872604, 0.2543426613935295, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.2347594938728132, 0.2618579526584392, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xcd2912, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.09467736990748443, 0.18261686086657558, -0.17499, 0.008929999999999999],
            [0.10941849521375602, 0.18655697037308977, -0.171681875, 0.010898124999999998],
            [0.13138275739648875, 0.19613010890450552, -0.16946, 0.012219999999999998],
            [0.15971991402885632, 0.21821532728431245, -0.17271875, 0.010281249999999997],
            [0.1891678524081778, 0.24119434110371826, -0.17815, 0.007049999999999999],
            [0.21557524157872604, 0.2543426613935295, -0.184618125, 0.0032018750000000003],
            [0.2347594938728132, 0.2618579526584392, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    line(
        m,
        1,
        0xa66a32,
        0.012,
        &[
            [0.03494836907647059, 0.221002358905923, -0.134],
            [0.08418462395507081, 0.2787774073233382, -0.133],
            [0.07400000000000001, 0.3539999999999999, -0.134],
        ],
        0.83,
        6,
    );
    line(
        m,
        1,
        0xef3210,
        0.027,
        &[[0.1292807937149522, 0.265535977151791, -0.19], [0.14200000000000002, 0.3539999999999999, -0.19]],
        2.,
        6,
    );
    line(m, 1, 0xffce63, 0.009, &[[0.12160484992603621, 0.2677898376065225, -0.163], [0.134, 0.3539999999999999, -0.163]], 2., 6);
    m.sweep(
        1,
        &[
            [0.1321592726357957, 0.26469077948126674, -0.19, 0.019, f64::NAN],
            [0.14511222549690148, 0.27262572987425127, -0.19, 0.023187499999999996, 0.023187499999999996],
            [0.16357071210433433, 0.287997748691503, -0.19, 0.026, f64::NAN],
            [0.1851143114609333, 0.31714977015072304, -0.19, 0.021874999999999995, 0.021874999999999995],
            [0.2076149820749505, 0.3474942960856405, -0.19, 0.015, f64::NAN],
            [0.22990175371205607, 0.3676363328056813, -0.19, 0.006812500000000001, 0.006812500000000001],
            [0.24668299160283463, 0.3803413011014551, -0.19, 0., f64::NAN],
        ],
        7,
        paint(0xf36c0c, 0.43, false),
    );
    round_sweep(
        m,
        1,
        &[
            [0.1321592726357957, 0.26469077948126674, -0.17499, 0.008929999999999999],
            [0.14511222549690148, 0.27262572987425127, -0.171681875, 0.010898124999999998],
            [0.16357071210433433, 0.287997748691503, -0.16946, 0.012219999999999998],
            [0.1851143114609333, 0.31714977015072304, -0.17271875, 0.010281249999999997],
            [0.2076149820749505, 0.3474942960856405, -0.17815, 0.007049999999999999],
            [0.22990175371205607, 0.3676363328056813, -0.184618125, 0.0032018750000000003],
            [0.24668299160283463, 0.3803413011014551, -0.19, 0.],
        ],
        6,
        paint(0xff9217, 2., false),
    );
    pauldron(m, 6, 1.);
    trim(m, 6, -0.06, 0.088, 0xa66a32, 0.015000000000000006, 0.85);
    trim(m, 7, -0.048, 0.099, 0xebb24e, 0.017, 0.85);
    trim(m, 7, -0.092, 0.092, 0xff680e, 0.016000000000000014, 2.);
    m.orb(8, [0., 0., 0.], [0.081, 0.057, 0.067], paint(0x271835, 0.54, true));

    // Claw
    round_sweep(
        m,
        8,
        &[[-0.046, 0.008, 0.009, 0.015], [-0.026, -0.072, 0.009, 0.016], [0.019, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        8,
        &[
            [-0.013999999999999999, 0.008, 0.009, 0.015],
            [0.006000000000000002, -0.072, 0.009, 0.016],
            [0.051000000000000004, -0.112, 0.009, 0.002],
        ],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        8,
        &[[0.018000000000000002, 0.008, 0.009, 0.015], [0.038000000000000006, -0.072, 0.009, 0.016], [0.083, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        8,
        &[[0.05, 0.008, 0.009, 0.015], [0.07, -0.072, 0.009, 0.016], [0.115, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );

    // Eclipse
    round_sweep(
        m,
        6,
        &[[-0.069, 0.047, 0., 0.026], [-0.155, 0.127, 0.043, 0.021], [-0.21, 0.16899999999999998, 0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        6,
        &[[-0.069, -0.018000000000000002, 0., 0.026], [-0.155, 0.062, 0.043, 0.021], [-0.21, 0.104, 0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        6,
        &[[-0.069, -0.083, 0., 0.026], [-0.155, -0.0030000000000000027, 0.043, 0.021], [-0.21, 0.03899999999999999, 0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.061, 0.133, 0.084, 0.004], [0.016, 0.18, 0.101, 0.031], [-0.017, 0.223, 0.072, 0.013], [-0.044, 0.32, 0.091, 0.001]],
        7,
        paint(0xef3210, 2., false),
    );
    pauldron(m, 11, -1.);
    trim(m, 11, -0.06, 0.088, 0xa66a32, 0.015000000000000006, 0.85);
    trim(m, 12, -0.048, 0.099, 0xebb24e, 0.017, 0.85);
    trim(m, 12, -0.092, 0.092, 0xff680e, 0.016000000000000014, 2.);
    m.orb(13, [0., 0., 0.], [0.081, 0.057, 0.067], paint(0x271835, 0.54, true));

    // Claw
    round_sweep(
        m,
        13,
        &[[-0.046, 0.008, 0.009, 0.015], [-0.026, -0.072, 0.009, 0.016], [0.019, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        13,
        &[
            [-0.013999999999999999, 0.008, 0.009, 0.015],
            [0.006000000000000002, -0.072, 0.009, 0.016],
            [0.051000000000000004, -0.112, 0.009, 0.002],
        ],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        13,
        &[[0.018000000000000002, 0.008, 0.009, 0.015], [0.038000000000000006, -0.072, 0.009, 0.016], [0.083, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );
    round_sweep(
        m,
        13,
        &[[0.05, 0.008, 0.009, 0.015], [0.07, -0.072, 0.009, 0.016], [0.115, -0.112, 0.009, 0.002]],
        6,
        paint(0xebb24e, 0.63, true),
    );

    // Eclipse
    round_sweep(
        m,
        11,
        &[[-0.069, 0.047, 0., 0.026], [-0.155, 0.127, -0.043, 0.021], [-0.21, 0.16899999999999998, -0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        11,
        &[[-0.069, -0.018000000000000002, 0., 0.026], [-0.155, 0.062, -0.043, 0.021], [-0.21, 0.104, -0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        11,
        &[[-0.069, -0.083, 0., 0.026], [-0.155, -0.0030000000000000027, -0.043, 0.021], [-0.21, 0.03899999999999999, -0.048, 0.001]],
        6,
        paint(0xff680e, 2., false),
    );
    round_sweep(
        m,
        2,
        &[[0.061, 0.133, -0.084, 0.004], [0.016, 0.18, -0.101, 0.031], [-0.017, 0.223, -0.072, 0.013], [-0.044, 0.32, -0.091, 0.001]],
        7,
        paint(0xef3210, 2., false),
    );
    m.sweep(
        9,
        &[
            [-0.333, 0., 0., 0.001, f64::NAN],
            [-0.214, 0., 0., 0.042, f64::NAN],
            [0.377, 0., 0., 0.022, f64::NAN],
            [0.531, 0., 0., 0.049, f64::NAN],
            [0.608, 0., 0., 0.089, 0.041],
            [0.836, 0., 0., 0.001, f64::NAN],
        ],
        7,
        paint(0x271835, 0.86, true),
    );
    m.sweep(
        9,
        &[
            [0.298, -0.272, 0., 0.001, f64::NAN],
            [0.466, -0.184, 0., 0.043, 0.016],
            [0.56, -0.067, 0., 0.076, 0.034],
            [0.567, 0., 0., 0.061, f64::NAN],
        ],
        6,
        paint(0xebb24e, 0.96, true),
    );
    round_sweep(
        m,
        9,
        &[[0.298, -0.272, 0., 0.001], [0.489, -0.213, 0., 0.014], [0.606, -0.105, 0., 0.026], [0.836, 0., 0., 0.001]],
        5,
        paint(0xff680e, 2., false),
    );
    m.sweep(
        9,
        &[
            [0.298, 0.272, 0., 0.001, f64::NAN],
            [0.466, 0.184, 0., 0.043, 0.016],
            [0.56, 0.067, 0., 0.076, 0.034],
            [0.567, 0., 0., 0.061, f64::NAN],
        ],
        6,
        paint(0xebb24e, 0.96, true),
    );
    round_sweep(
        m,
        9,
        &[[0.298, 0.272, 0., 0.001], [0.489, 0.213, 0., 0.014], [0.606, 0.105, 0., 0.026], [0.836, 0., 0., 0.001]],
        5,
        paint(0xff680e, 2., false),
    );
    round_sweep(m, 9, &[[-0.181, 0., 0., 0.037], [-0.155, 0., 0., 0.04]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.14500000000000002, 0., 0., 0.037], [0.171, 0., 0., 0.04]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.34099999999999997, 0., 0., 0.037], [0.367, 0., 0., 0.04]], 8, paint(0xebb24e, 0.94, false));
    round_sweep(m, 9, &[[0.39199999999999996, 0., 0., 0.037], [0.418, 0., 0., 0.04]], 8, paint(0xebb24e, 0.94, false));
    line(
        m,
        9,
        0xffcf45,
        0.013,
        &[
            [0.587, 0., 0.056],
            [0.5797685555885722, 0.03635492607468353, 0.056],
            [0.559175144212722, 0.06717514421272201, 0.056],
            [0.5283549260746835, 0.08776855558857224, 0.056],
            [0.492, 0.095, 0.056],
            [0.45564507392531645, 0.08776855558857224, 0.056],
            [0.42482485578727797, 0.06717514421272203, 0.056],
            [0.4042314444114278, 0.03635492607468354, 0.056],
            [0.397, 1.1634144591899856e-17, 0.056],
            [0.4042314444114277, -0.03635492607468351, 0.056],
            [0.42482485578727797, -0.06717514421272201, 0.056],
            [0.4556450739253164, -0.08776855558857222, 0.056],
            [0.492, -0.095, 0.056],
            [0.5283549260746836, -0.08776855558857223, 0.056],
            [0.559175144212722, -0.06717514421272203, 0.056],
            [0.5797685555885722, -0.03635492607468359, 0.056],
            [0.587, -2.3268289183799712e-17, 0.056],
        ],
        2.,
        6,
    );
}
