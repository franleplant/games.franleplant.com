//! The hero in passing. While his path crosses a body he is drawn as one
//! brush stroke along that path, and as a figure again once he is clear.
use web_sys::CanvasRenderingContext2d as Context;

/// How long a stroke takes to dry behind the brush.
const TAIL: f64 = 0.1;

/// The bristles: height on the body, half width, reach ahead of him, share of
/// the tail and ink. Coat, hakama, hair, then the scarf and the steel.
const HAIRS: [(f64, f64, f64, f64, &str); 18] = [
    (0.60, 0.100, 0.10, 0.95, "#141b33"),
    (0.47, 0.115, 0.20, 1.05, "#1b2546"),
    (0.33, 0.090, 0.12, 0.90, "#141b33"),
    (0.66, 0.045, 0.02, 0.70, "#2f4375"),
    (0.54, 0.050, 0.27, 0.80, "#35497d"),
    (0.42, 0.035, 0.16, 1.20, "#2f4375"),
    (0.29, 0.030, 0.02, 1.10, "#35497d"),
    (0.22, 0.045, 0.05, 0.75, "#141b33"),
    (0.20, 0.032, 0.02, 0.85, "#c4cbdf"),
    (0.12, 0.020, -0.08, 0.60, "#dfe3ee"),
    (0.90, 0.050, 0.12, 0.55, "#5f6d98"),
    (0.875, 0.042, 0.17, 0.70, "#f2f4fa"),
    (0.95, 0.020, 0.00, 0.80, "#f2f4fa"),
    (0.81, 0.020, 0.10, 0.45, "#aab3cf"),
    (0.72, 0.032, 0.02, 1.35, "#e4263c"),
    (0.76, 0.014, -0.12, 1.15, "#ff5a5a"),
    (0.50, 0.011, 0.31, 1.30, "#f6f7fc"),
    (0.37, 0.008, 0.05, 1.40, "#8fa0cc"),
];

/// Clear road, in foe heights, from the spine of a foe to the hero in front
/// of it, and behind it with whatever trails there.
fn room(key: u32) -> (f64, f64) {
    match key {
        100.. => (0.95, 0.9),
        2 | 4 => (0.8, 0.8),
        _ => (0.7, 0.7),
    }
}

#[derive(Default)]
pub(super) struct Smear {
    path: Vec<(f64, f64, f64)>,
    pub(super) veiled: bool,
    last: f64,
}

impl Smear {
    /// Follow the hero to `x`, `y` and decide whether a foe is in the way.
    /// `foes` holds each model with the span of its spine and its height.
    pub(super) fn follow(&mut self, t: f64, x: f64, y: f64, passing: bool, foes: impl Iterator<Item = (u32, [f64; 2], f64)>) {
        if self.path.last().is_some_and(|p| p.0 > t || t - p.0 > 0.12) {
            self.path.clear();
        }
        if self.path.last().is_none_or(|p| p.0 < t) {
            self.path.push((t, x, y));
        }
        // Keep one point older than the tail to cut it from.
        while self.path.len() > 2 && self.path[1].0 < t - TAIL {
            self.path.remove(0);
        }
        self.veiled = passing
            && foes.into_iter().any(|(key, [lo, hi], size)| {
                let (near, far) = room(key);
                x > lo - near * size && x < hi + far * size
            });
        if self.veiled {
            self.last = t;
        } else if !passing && t - self.last > TAIL {
            self.last = f64::NEG_INFINITY;
        }
    }

    /// The stroke still wet behind a figure that has just come clear.
    pub(super) fn wet(&self, t: f64) -> bool {
        !self.veiled && self.last > 0. && t - self.last < 0.07
    }

    pub(super) fn paint(&self, c: &Context, t: f64, size: f64, low: bool) {
        let Some(&(_, x, y)) = self.path.last() else { return };
        let since = t - TAIL;
        let tail = match self.path.windows(2).find(|w| w[1].0 >= since) {
            Some(w) => {
                let u = ((since - w[0].0) / (w[1].0 - w[0].0).max(1e-6)).clamp(0., 1.);
                (w[0].1 + (w[1].1 - w[0].1) * u, w[0].2 + (w[1].2 - w[0].2) * u)
            }
            None => (x, y),
        };
        let (dx, dy) = (x - tail.0, y - tail.1);
        let way = if dx < 0. { -1. } else { 1. };
        let length = (dx.abs() / size).max(0.45);
        let tall = if low { 0.72 } else { 0.95 };
        let fade = if self.veiled { 1. } else { 1. - (t - self.last) / 0.07 };
        c.save();
        c.set_global_alpha(c.global_alpha() * fade.clamp(0., 1.) * 0.95);
        for (h, half, lead, share, ink) in HAIRS {
            let half = half * 0.8 * tall * size;
            let run = (length * share + 0.15) * size;
            let (hx, hy) = (x + way * 0.9 * lead * size, y - h * tall * size);
            let (ex, ey) = (hx - way * run, y - dy * share - (0.82 * h + 0.08) * tall * size);
            let bx = hx - way * (0.3 * run).min(0.3 * size);
            let (mx, my) = (0.5 * (bx + ex), 0.5 * (hy + ey) - 0.02 * size);
            let nose = hx - way * 0.06 * size;
            c.begin_path();
            c.move_to(hx, hy);
            let _ = c.quadratic_curve_to(nose, hy - half, bx, hy - half);
            let _ = c.quadratic_curve_to(mx, my - 0.75 * half, ex, ey);
            let _ = c.quadratic_curve_to(mx, my + 0.55 * half, bx, hy + half);
            let _ = c.quadratic_curve_to(nose, hy + half, hx, hy);
            c.set_fill_style_str(ink);
            c.fill();
        }
        c.restore();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn he_is_a_stroke_only_while_a_body_is_in_the_way() {
        let mut s = Smear::default();
        let keeper = || [(100, [1.5, 1.7], 1.)].into_iter();
        for (i, (x, veiled)) in [(0., false), (0.4, false), (1., true), (2.4, true), (3.1, false), (1.6, true), (0., false)]
            .into_iter()
            .enumerate()
        {
            s.follow(1. + i as f64 / 60., x, 0., true, keeper());
            assert_eq!(s.veiled, veiled, "at {x}");
        }
        s.follow(1.2, 1.6, 0., false, keeper());
        assert!(!s.veiled, "only a dash crosses a body");
    }
}
