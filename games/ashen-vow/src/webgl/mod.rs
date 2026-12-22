//! Shared, immutable geometry and actor-local pose graphs.
use glam::{DMat4 as Mat, DQuat as Quat, DVec3 as V};
use std::collections::HashMap;
mod contact;
mod fall;
mod feet;
mod glb;
mod gpu;
mod ink;
#[cfg(test)]
mod probe;
mod rig;
mod shaders;
mod stage;

#[derive(Clone, Default)]
struct Bone {
    name: String,
    parent: Option<usize>,
    pos: V,
    q: Quat,
    scale: V,
    flex: [f64; 3],
    fold: Option<usize>,
    wing: f64,
    ember: f64,
}
impl Bone {
    fn new(name: &str) -> Self {
        Self {
            name: name.into(),
            scale: V::ONE,
            ..Default::default()
        }
    }
    fn local(&self) -> Mat {
        Mat::from_scale_rotation_translation(self.scale, self.q, self.pos)
    }
}
fn world(bones: &[Bone], mut i: usize) -> Mat {
    let mut m = bones[i].local();
    while let Some(j) = bones[i].parent {
        m = bones[j].local() * m;
        i = j;
    }
    m
}
#[derive(Clone, Default)]
struct Geometry {
    attrs: Vec<(&'static str, i32, Vec<f32>)>,
    indices: Vec<u32>,
    material: Material,
}
#[derive(Clone, Default)]
struct Material {
    name: String,
    double: bool,
    blend: bool,
    maps: [Option<usize>; 3],
    emission: V,
}
impl Material {
    fn flame(&self) -> bool {
        self.name.contains("fire") && self.emission != V::ZERO
    }
}
#[derive(Clone, Default)]
struct Asset {
    bones: Vec<Bone>,
    palette: Vec<(usize, Mat)>,
    groups: Vec<Geometry>,
    frame: Mat,
    blade: V,
    images: Vec<Vec<u8>>,
    procedural: Option<(String, String)>,
}
impl Asset {
    fn find(&self, name: &str) -> Option<usize> {
        self.bones.iter().position(|b| b.name == name)
    }
}

use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub struct GlbModel {
    asset: std::rc::Rc<Asset>,
    key: u32,
}
#[wasm_bindgen]
impl GlbModel {
    #[wasm_bindgen(constructor)]
    pub fn new(key: u32, bytes: &[u8]) -> Result<GlbModel, JsValue> {
        Ok(Self {
            key,
            asset: std::rc::Rc::new(glb::parse(bytes, key).map_err(JsValue::from_str)?),
        })
    }
    pub fn images(&self) -> js_sys::Array {
        self.asset
            .images
            .iter()
            .map(|b| js_sys::Uint8Array::from(b.as_slice()))
            .collect()
    }
    // Compatibility view for callers that only need a bind-pose Rig.
    pub fn controls(&self) -> JsValue {
        use crate::canvas::*;
        self.asset
            .bones
            .iter()
            .map(|b| {
                record!(
                    ("name", b.name.as_str()),
                    ("parent", b.parent.map_or(-1, |i| i as i32)),
                    (
                        "position",
                        js_sys::Float64Array::from(b.pos.to_array().as_slice())
                    ),
                    (
                        "rotation",
                        js_sys::Float64Array::from(b.q.to_array().as_slice())
                    )
                )
            })
            .collect::<js_sys::Array>()
            .into()
    }
}

/// Centripetal Catmull-Rom with reflected endpoints. Two samples define
/// a rigid sweep, so use a rotation for the direction in that case.
pub(crate) fn blade_arc(bases: &[V], axes: &[V], i: usize, t: f64) -> (V, V) {
    if bases.len() == 2 {
        let arc = Quat::from_rotation_arc(axes[0], axes[1]);
        return (
            bases[0].lerp(bases[1], t),
            Quat::IDENTITY.slerp(arc, t) * axes[0],
        );
    }
    let sample = |v: &[V]| {
        let a = v[i];
        let b = v[i + 1];
        let prev = if i > 0 { v[i - 1] } else { 2. * a - b };
        let next = v.get(i + 2).copied().unwrap_or(2. * b - a);
        let h = a.distance(b).sqrt();
        let h = if h < 1e-4 { 1. } else { h };
        let tangent = |x: V, y: V, z: V| {
            let d = x.distance(y).sqrt();
            let d = if d < 1e-4 { h } else { d };
            ((y - x) / d - (z - x) / (h + d) + (z - y) / h) * h
        };
        let m = tangent(prev, a, b);
        let n = -tangent(next, b, a);
        a + (m + ((b - a) * 3. - 2. * m - n + ((a - b) * 2. + m + n) * t) * t) * t
    };
    (sample(bases), sample(axes).normalize_or_zero())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sweep_matches_the_recorded_sockets_and_preserves_reach() {
        let bases = [V::ZERO, V::X, V::X, V::Y];
        let axes = [V::Y, V::Z, V::Z, V::X];
        for count in [2, 4] {
            for i in 0..count - 1 {
                for step in 0..=16 {
                    let (base, axis) =
                        blade_arc(&bases[..count], &axes[..count], i, step as f64 / 16.);
                    assert!(base.is_finite() && (axis.length() - 1.).abs() < 1e-10);
                    if step == 0 || step == 16 {
                        let index = i + step / 16;
                        assert!(base.abs_diff_eq(bases[index], 1e-10));
                        assert!(axis.abs_diff_eq(axes[index], 1e-10));
                    }
                }
            }
        }
    }
}
