//! Bind-time weight transfer for the imported meshes. The renderer owns
//! the skeleton and geometry. Compute all vertex changes before cloning it.
use super::*;

#[wasm_bindgen]
pub enum Follower {
    Streamer,
    Ponytail,
    Mane,
    Hem,
    Flame,
}

// Vertex rows contain bind XYZ followed by four joint indices and weights.
// Return sparse changes so the shared skin is untouched when no branch fits.
#[wasm_bindgen(js_name=bindFollowers)]
pub fn bind_followers(
    kind: Follower,
    driver: usize,
    next: usize,
    train: &[f64],
    vertices: &[f64],
) -> Vec<f64> {
    let driver = driver as f64;
    let next = next as f64;
    let mut changes = Vec::new();
    let mane = matches!(kind, Follower::Mane);
    let pivots = if mane {
        [0.23, 0.47, 0.72, 0.95]
    } else {
        [0.35, 0.55, 0.76, 0.95]
    };
    let hair = matches!(kind, Follower::Ponytail | Follower::Mane);
    let length = if hair {
        vertices
            .chunks_exact(11)
            .filter(|v| v[3] == driver && v[7] != 0.)
            .map(|v| -v[0])
            .fold(0., f64::max)
    } else {
        0.
    };
    if hair && length <= 0.01 {
        return changes;
    }
    if hair {
        changes.extend(pivots[..3].iter().map(|d| d * length))
    }
    for (i, v) in vertices.chunks_exact(11).enumerate() {
        let [x, y, z] = [v[0], v[1], v[2]];
        let mut indices = [v[3], v[4], v[5], v[6]];
        let mut weights = [v[7], v[8], v[9], v[10]];
        match kind {
            Follower::Streamer => {
                if z >= 0. {
                    continue;
                }
                let mut moved = false;
                for j in 0..4 {
                    if weights[j] == 0. {
                        continue;
                    }
                    if let Some(link) = train.iter().position(|b| *b == indices[j]) {
                        indices[j] = next + link as f64;
                        moved = true
                    }
                }
                if !moved {
                    continue;
                }
            }
            Follower::Ponytail | Follower::Mane => {
                let along = -x / length;
                if indices[0] != driver || weights[2] != 0. || along <= pivots[0] {
                    continue;
                }
                let link = if along < pivots[1] {
                    0
                } else if along < pivots[2] {
                    1
                } else {
                    2
                };
                let f = smooth((along - pivots[link]) / (pivots[link + 1] - pivots[link]));
                let w = weights[0];
                if link > 0 {
                    indices[0] = next + link as f64 - 1.
                }
                indices[2] = next + link as f64;
                weights[0] = w * (1. - f);
                weights[2] = w * f;
                if mane && link >= 1 && weights[3] == 0. {
                    let near = smooth((z + 0.048) / 0.132);
                    indices[3] = next + link as f64 + 2.;
                    weights[2] = w * f * near;
                    weights[3] = w * f * (1. - near);
                    if link == 2 && weights[1] == 0. {
                        indices[1] = next + 3.;
                        weights[0] = w * (1. - f) * near;
                        weights[1] = w * (1. - f) * (1. - near)
                    }
                }
            }
            Follower::Hem | Follower::Flame => {
                if weights[2] != 0. || weights[3] != 0. {
                    continue;
                }
                if matches!(kind, Follower::Hem) {
                    let slot = usize::from(indices[0] != driver);
                    if indices[slot] != driver {
                        continue;
                    }
                    let share = weights[slot] * smooth((z.abs() - 0.045) / 0.176);
                    indices[2] = next + if z < 0. { 0. } else { 1. };
                    weights[slot] -= share;
                    weights[2] = share;
                } else {
                    if indices[0] != driver {
                        continue;
                    }
                    let end = smooth((y - 0.466 - 0.12 * x * x) / 0.19);
                    if end == 0. {
                        continue;
                    }
                    let bias = 0.5 + 0.5 * (43. * x).sin();
                    let w = weights[0] * end;
                    indices[2] = next;
                    indices[3] = next + 1.;
                    weights[0] -= w;
                    weights[2] = w * bias;
                    weights[3] = w * (1. - bias)
                }
            }
        }
        changes.push(i as f64);
        changes.extend(indices);
        changes.extend(weights)
    }
    changes
}
