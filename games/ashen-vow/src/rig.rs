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
