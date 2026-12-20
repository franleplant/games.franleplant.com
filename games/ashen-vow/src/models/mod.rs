//! Procedural actors. Geometry and rig controls are complete before export.
#![allow(clippy::approx_constant)]
pub mod hero;
pub mod kit;
pub mod kitsune;

#[cfg(test)]
mod tests {
    use super::*;
    fn check(mut m: kit::Model, n: usize, count: usize, bones: usize) {
        assert_eq!(m.mesh.len(), n);
        let indices = m.indices();
        assert_eq!(indices.len(), count);
        assert!(indices.iter().all(|&v| (v as usize) < n));
        assert_eq!(m.rig.bones.len(), bones);
        for node in &m.rig.bones {
            assert!(node.at.iter().all(|v| v.is_finite()));
            let mut parent = node.parent;
            for _ in 0..bones {
                if parent < 0 {
                    break;
                }
                parent = m.rig.bones[parent as usize].parent;
            }
            assert_eq!(parent, -1);
        }
        for attr in [
            m.positions(),
            m.normals(),
            m.cover(),
            m.dye(),
            m.fiber(),
            m.uv(),
            m.tuft(),
        ] {
            assert!(attr.iter().all(|v| v.is_finite()));
        }
        assert!(m.joints().iter().all(|&v| (v as usize) < bones));
        for w in m.weights().chunks_exact(4) {
            assert_eq!(w.iter().copied().map(u16::from).sum::<u16>(), 255);
        }
    }
    #[test]
    fn hero_mesh() {
        let m = hero::build();
        assert_eq!(m.rig.bones[26].name, "swordPalm");
        assert_eq!(m.rig.bones[26].parent, 9);
        check(m, 139564, 734040, 61);
    }
    #[test]
    fn fox_mesh() {
        let m = kitsune::build();
        assert_eq!(m.rig.bones[9].parent, 2);
        assert!(m.tuft().iter().all(|v| (0.0..=1.0).contains(v)));
        check(m, 9243, 53070, 19);
    }
    #[test]
    fn sculpt_extracts_into_owned_part() {
        kit::sculpt([-1.; 3], [1.; 3], [16; 3]);
        assert!(crate::sdf::sdf_ellipsoid(
            0., 0., 0., 0.6, 0.4, 0.5, 0., 0., 0., 0, 0., 0xffffff, 2, 4, 4
        ));
        let p = kit::extract();
        crate::rig::begin_mesh();
        assert!(!p.triangles.is_empty());
        assert!(p
            .vertices
            .iter()
            .all(|v| v.pos.iter().chain(&v.normal).all(|x| x.is_finite())));
    }
}

#[cfg(test)]
mod accessories {
    use super::*;
    #[test]
    fn double_sided_silk_has_separate_normals_and_uvs() {
        let mut m = kit::Model::new(true);
        m.geometry()
            .grid(3, 4, kit::material::CLOTH, 2, 2, |u, v| kit::ClothPoint {
                at: [u, v, 0.],
                color: 0xfff5e3,
                gloss: 0.16,
                weight: u,
            });
        assert!(m.has_uv());
        assert_eq!(m.positions().len(), 54);
        assert_eq!(m.normals()[2], -m.normals()[29]);
        assert_eq!(m.uv()[16..18], [1., 1.]);
        assert_eq!(m.indices().len(), 48);
    }
    #[test]
    fn alternate_fittings_build_in_local_space() {
        for fire in [true, false] {
            let mut m = kit::Model::new(false);
            hero::katana(&mut m, 9, 0xffb64b, fire, 0.56);
            hero::mane(&mut m, 3, 0xffffff, 0x17162c, 1.);
            m.assemble(&[]);
            assert!(!m.mesh.is_empty());
            assert!(m
                .positions()
                .iter()
                .chain(&m.normals())
                .all(|v| v.is_finite()));
            assert!(m.surfaces().contains(&kit::material::STEEL));
        }
    }
}
