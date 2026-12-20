//! Re-export the rig's sculptor so both ABIs write into the same mesh.
pub use super::sdf::*;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(js_name = beginSculpt)]
pub fn begin_sculpt(min: &[f32], max: &[f32], resolution: &[u32]) -> bool {
    let ([x, y, z], [ex, ey, ez], [nx, ny, nz]) = (min, max, resolution) else {
        return false;
    };
    sdf_begin(
        *x,
        *y,
        *z,
        *ex,
        *ey,
        *ez,
        *nx as usize,
        *ny as usize,
        *nz as usize,
    )
}

#[wasm_bindgen(js_name = extractSculpt)]
pub fn extract_sculpt() -> i32 {
    sdf_extract()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_grid_and_sphere_share_the_rig_mesh() {
        let min = [-1.; 3];
        let max = [1.; 3];
        assert!(!begin_sculpt(&min, &max, &[4, 4]));
        assert!(!begin_sculpt(&min, &max, &[256; 3]));
        assert!(begin_sculpt(&min, &max, &[12; 3]));
        assert_eq!(extract_sculpt(), 0);
        assert!(sdf_capsule(
            0., 0., 0., 0., 0., 0., 0.5, 0.5, 0, 0., 0xffffff, 0, 0, 0
        ));
        assert!(extract_sculpt() > 0);
        assert!(crate::rig::index_count() > 0);
    }
}
