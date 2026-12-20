// Keyframe angles and normalized timing samples are artist-authored decimals.
#![allow(clippy::approx_constant)]

// This also includes the original nested sdf module with its mesh access.
include!("../rig.rs");

#[path = "sdf.rs"]
pub mod sculpt;

use wasm_bindgen::prelude::*;

#[wasm_bindgen(js_name = createRig)]
pub fn create_rig() -> Option<usize> {
    let handle = rig_alloc();
    (handle != 0).then_some(handle)
}

#[wasm_bindgen(js_name = freeRig)]
pub fn free_rig(handle: usize) {
    rig_free(handle)
}

#[wasm_bindgen(js_name = updateRigs)]
pub fn update_rigs(dt: f64) {
    rig_update_batch(dt)
}

#[wasm_bindgen(js_name = rigBuffer)]
pub fn buffer(handle: usize, id: usize) -> usize {
    rig_buffer(handle, id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn independent_handles_and_release() {
        let a = create_rig().unwrap();
        let b = create_rig().unwrap();
        assert_ne!(buffer(a, 0), buffer(b, 0));
        update_rigs(1. / 60.);
        assert_ne!(buffer(a, 1), 0);
        free_rig(a);
        assert_eq!(buffer(a, 1), 0);
        assert_eq!(create_rig(), Some(a));
        free_rig(a);
        free_rig(b);
    }
}

// Presentation uses a local palette so sampling a held drawing never
// advances the cloth clock or consumes one of the stage's live slots.
pub(crate) fn motion_palette(clip: f64, phase: f64) -> ([f64; 57], [f64; 76]) {
    let mut rig = NEW;
    rig.rotations.fill(ID);
    rig.pose(Frame {
        clip: clip as f32,
        phase: phase as f32,
        feet: [V(-0.178, 0., 0.056), V(0.166, 0., -0.056)],
        ..INITIAL
    });
    let mut positions = [0.; 57];
    let mut rotations = [0.; 76];
    for i in 0..JOINTS {
        let V(x, y, z) = rig.joints[i];
        positions[i * 3..i * 3 + 3].copy_from_slice(&[x as f64, y as f64, z as f64]);
        let Q(V(x, y, z), w) = rig.rotations[i];
        rotations[i * 4..i * 4 + 4].copy_from_slice(&[x as f64, y as f64, z as f64, w as f64]);
    }
    (positions, rotations)
}

pub(crate) fn motion_ik(
    root: [f64; 3],
    goal: [f64; 3],
    pole: [f64; 3],
    a: f64,
    b: f64,
) -> ([f64; 3], [f64; 3]) {
    let point = |[x, y, z]: [f64; 3]| V(x as f32, y as f32, z as f32);
    let xyz = |V(x, y, z): V| [x as f64, y as f64, z as f64];
    let mut previous = ZERO;
    let (mid, end) = ik(
        point(root),
        point(goal),
        point(pole),
        a as f32,
        b as f32,
        &mut previous,
    );
    (xyz(mid), xyz(end))
}

// An actor's solver is owned by its animation instance, independently of
// the public handle pool used by standalone mesh and rig clients.
pub(crate) struct ClothSolver(Rig);
impl ClothSolver {
    pub(crate) fn new(strands: [[f64; 11]; 4]) -> Self {
        let mut rig = NEW;
        rig.rotations.fill(ID);
        for (s, [parent, x, y, z, dx, dy, dz, len, limit, drag, stiff]) in
            rig.input.strands.iter_mut().zip(strands)
        {
            *s = Strand {
                parent: parent as f32,
                offset: V(x as f32, y as f32, z as f32),
                direction: V(dx as f32, dy as f32, dz as f32),
                length: len as f32,
                limit: limit as f32,
                drag: drag as f32,
                stiffness: stiff as f32,
            };
        }
        Self(rig)
    }
    pub(crate) fn advance(
        &mut self,
        dt: f64,
        reset: bool,
        clip: f64,
        phase: f64,
        root: [f64; 3],
        wind: [f64; 3],
        feet: [[f64; 3]; 2],
    ) {
        let point = |[x, y, z]: [f64; 3]| V(x as f32, y as f32, z as f32);
        let rig = &mut self.0;
        rig.input.frame = Frame {
            clip: clip as f32,
            phase: phase as f32,
            root: point(root),
            wind: point(wind),
            feet: feet.map(point),
        };
        if reset {
            rig.chains = [CHAIN; STRANDS];
            rig.poles = [ZERO; 4];
            rig.carry = 0.;
            rig.update(0.)
        }
        rig.update(dt)
    }
    pub(crate) fn link(&self, strand: usize, i: usize) -> [f64; 3] {
        let V(x, y, z) = self.0.chains[strand].points[i];
        [x as f64, y as f64, z as f64]
    }
    pub(crate) fn pin(&self, strand: usize) -> [f64; 4] {
        let Q(V(x, y, z), w) = self.0.rotations[self.0.input.strands[strand].parent as usize];
        [x as f64, y as f64, z as f64, w as f64]
    }
}

// The native model builders share the same scratch mesh as the standalone
// ABI. Keep access scoped to the RefCell borrow, even across memory growth.
pub(crate) fn bind_points() -> [[f64; 3]; JOINTS] {
    BIND.map(|V(x, y, z)| [x as f64, y as f64, z as f64])
}

pub(crate) fn read_part() -> crate::models::kit::Part {
    use crate::models::kit::{Part, Sample};
    MESH.with_borrow(|m| {
        let xyz = |V(x, y, z)| [x, y, z];
        Part {
            vertices: (0..m.count)
                .map(|i| Sample {
                    pos: xyz(m.pos[i]),
                    normal: xyz(m.normal[i]),
                    color: xyz(m.color[i]),
                    surface: xyz(m.surface[i]),
                    joints: m.bones[i],
                    weights: m.weights[i],
                })
                .collect(),
            triangles: m.indices[..m.used].to_vec(),
            contours: Some(m.next[..m.count].to_vec()),
        }
    })
}

pub(crate) fn profile(p: &crate::models::kit::Profile, sections: &[[f64; 6]]) {
    let v = |[x, y, z]: [f64; 3]| V(x as f32, y as f32, z as f32);
    MESH.with_borrow_mut(|m| {
        let c = &mut m.command;
        c.axis = v(p.axis);
        c.color = v(crate::models::kit::rgb(p.color));
        c.gloss = p.gloss as f32;
        c.material = p.material as f32;
        c.crease = p.crease.to_radians().cos() as f32;
        c.thickness = p.thickness as f32;
        c.arc = p.arc as f32;
        c.pleats = p.pleats as f32;
        c.amplitude = p.amplitude as f32;
        c.bevel = p.bevel as f32;
        c.bone = p.bone as f32;
        c.zones = [[0.; 3]; 8];
        for (i, zone) in p.joints.iter().enumerate() {
            c.zones[i] = zone.map(|n| n as f32);
        }
        for (i, &[x, y, z, w, d, skew]) in sections.iter().enumerate() {
            c.controls[i] = Section {
                center: v([x / 1000., y / 1000., z / 1000.]),
                width: (w / 1000.) as f32,
                depth: (d / 1000.) as f32,
                skew: skew as f32,
            };
        }
    });
}
