//! Shared, immutable geometry and actor-local pose graphs.
use glam::{DMat4 as Mat, DQuat as Quat, DVec3 as V};
use std::collections::HashMap;
mod berth;
mod collapse;
mod contact;
mod fall;
mod feet;
mod glb;
mod gpu;
mod hull;
mod ink;
#[cfg(test)]
pub(crate) use ink::sweep;
#[cfg(test)]
mod probe;
mod rig;
mod shaders;
mod smear;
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
