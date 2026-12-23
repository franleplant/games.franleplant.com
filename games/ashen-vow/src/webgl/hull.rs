//! The drawn outline of a body, weapon and wings included. Each bone keeps its
//! outermost vertices, so the frame can be fitted to the real pose.
use super::{ink::projected, rig::Rig, world, Asset, Mat, V};

pub(super) struct Hull(Vec<(usize, Vec<V>)>);
impl Hull {
    pub fn new(a: &Asset) -> Self {
        let mut axes = vec![];
        for x in -1..=1 {
            for y in -1..=1 {
                for z in -1..=1 {
                    if (x, y, z) != (0, 0, 0) {
                        axes.push(V::new(x as f64, y as f64, z as f64));
                    }
                }
            }
        }
        let mut far = vec![vec![(f64::MIN, V::ZERO); axes.len()]; a.palette.len()];
        for g in &a.groups {
            let find = |n: &str| g.attrs.iter().find(|v| v.0 == n).map(|v| &v.2);
            let (Some(p), Some(j), Some(w)) = (find("position"), find("skinIndex"), find("skinWeight")) else {
                continue;
            };
            for i in 0..p.len() / 3 {
                let v = V::new(p[3 * i] as f64, p[3 * i + 1] as f64, p[3 * i + 2] as f64);
                let k = (4 * i..4 * i + 4).max_by(|&a, &b| w[a].total_cmp(&w[b])).unwrap();
                let id = j[k] as usize;
                let v = a.palette[id].1.transform_point3(v);
                for (best, axis) in far[id].iter_mut().zip(&axes) {
                    let d = v.dot(*axis);
                    if d > best.0 {
                        *best = (d, v);
                    }
                }
            }
        }
        Self(
            far.into_iter()
                .zip(&a.palette)
                .filter(|(f, _)| f[0].0 > f64::MIN)
                .map(|(f, &(bone, _))| (bone, f.into_iter().map(|p| p.1).collect()))
                .collect(),
        )
    }
    /// Lowest point of what hangs on one bone, in canvas units.
    pub fn low(&self, r: &Rig, bone: usize) -> f64 {
        let root = r.root.local();
        self.0.iter().filter(|(b, _)| *b == bone).flat_map(|(b, points)| {
            let m: Mat = root * world(&r.bones, *b);
            points.iter().map(move |p| projected(m.transform_point3(*p)).y)
        }).fold(f64::MIN, f64::max)
    }
    /// The same four edges for each bone on its own.
    pub fn boxes(&self, r: &Rig) -> Vec<[f64; 4]> {
        let root = r.root.local();
        self.0
            .iter()
            .map(|(bone, points)| {
                let m: Mat = root * world(&r.bones, *bone);
                points.iter().fold([f64::MAX, f64::MAX, f64::MIN, f64::MIN], |b, p| {
                    let p = projected(m.transform_point3(*p));
                    [b[0].min(p.x), b[1].min(p.y), b[2].max(p.x), b[3].max(p.y)]
                })
            })
            .collect()
    }
    /// Left, top, right and bottom on the canvas, in body units.
    pub fn bounds(&self, r: &Rig) -> [f64; 4] {
        let root = r.root.local();
        let mut b = [f64::MAX, f64::MAX, f64::MIN, f64::MIN];
        for (bone, points) in &self.0 {
            let m: Mat = root * world(&r.bones, *bone);
            for p in points {
                let p = projected(m.transform_point3(*p));
                b = [b[0].min(p.x), b[1].min(p.y), b[2].max(p.x), b[3].max(p.y)];
            }
        }
        b
    }
}
