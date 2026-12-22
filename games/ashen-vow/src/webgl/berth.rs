//! Where the escorts of a keeper stand. The sim walks them through its body.
//! Drawn, they wait in line behind it, and one that strikes steps out of the
//! shadows in front. Nobody is ever drawn inside the keeper.
fn smooth(v: f64) -> f64 {
    let v = v.clamp(0., 1.);
    v * v * (3. - 2. * v)
}

/// Air between two bodies.
const GAP: f64 = 0.22;
/// Seconds to melt away, and to take shape again on the other side.
const MELT: f64 = 0.1;

/// Body length on the road, in hero heights.
pub(super) fn girth(k: i32) -> f64 {
    match k {
        // At full stretch, muzzle to tail.
        2 => 1.65,
        3 => 1.15,
        4 => 1.05,
        5 | 9 => 0.95,
        _ => 0.62,
    }
}
/// The room a keeper takes, weapon, wings and all. It grows at once and gives
/// ground slowly, so nobody follows every swing.
#[derive(Clone, Copy)]
pub(super) struct Span {
    pub left: f64,
    pub right: f64,
}
impl Span {
    pub fn follow(old: Option<Self>, left: f64, right: f64, dt: f64) -> Self {
        old.map_or(Self { left, right }, |o| Self {
            left: left.min(o.left + 1.6 * dt),
            right: right.max(o.right - 1.6 * dt),
        })
    }
}
#[derive(Clone, Copy, Default)]
pub(super) struct Berth {
    pub front: bool,
    /// 0 is solid, 1 is gone.
    veil: f64,
    at: Option<f64>,
    /// When it took its place behind the keeper. Whoever comes back later
    /// goes to the end of the line.
    pub joined: f64,
}
impl Berth {
    fn placed(&self) -> bool {
        self.at.is_some() || self.veil > 0.
    }
    /// The dissolve to draw it with.
    pub fn fade(&self) -> f64 {
        smooth(self.veil)
    }
    /// Without a keeper it is an ordinary runner again.
    pub fn leave(&mut self, dt: f64) {
        self.at = None;
        self.front = true;
        self.veil = (self.veil - dt / MELT).max(0.);
    }
    /// The place of escort `k` for this picture. `own` is where its strike
    /// needs it, `busy` says that it is striking, `warns` that the keeper is.
    /// `line` holds the others who wait behind the keeper: when they joined,
    /// what they are and where they are drawn. `now` tells two of them apart.
    pub fn step(&mut self, k: i32, own: f64, busy: bool, warns: bool, line: &[(f64, i32, f64)], span: Span, edge: f64, now: f64, dt: f64) -> f64 {
        let half = 0.5 * girth(k);
        // Archers and casters strike from where they stand.
        let front = !matches!(k, 5 | 7 | 9) && (busy || self.front && !warns && self.placed());
        let fresh = !self.placed();
        if fresh {
            (self.front, self.joined) = (front, now);
        } else if front != self.front {
            self.veil += dt / MELT;
            if self.veil >= 1. {
                (self.veil, self.front, self.at, self.joined) = (1., front, None, now);
            }
        } else {
            self.veil = (self.veil - dt / MELT).max(0.);
        }
        let at = if self.front {
            own.min(span.left - half - 0.04).max(own.min(0.85))
        } else {
            let ahead = line.iter().filter(|o| o.0 < self.joined).map(|o| o.2 + 0.5 * girth(o.1));
            let place = ahead.fold(span.right, f64::max) + GAP + half;
            // In a narrow picture the line stands half outside.
            let place = place.min((edge - 0.1).max(span.right + 0.04 + half));
            // It yields at once, and closes up at a walk.
            self.at.map_or(place, |old| place.max(old - 2.2 * dt))
        };
        self.at = Some(at);
        at
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    /// A pair of every kind against a keeper that lunges, backs off and warns.
    #[test]
    fn escorts_never_share_the_keepers_body() {
        let dt = 1. / 60.;
        for a in [1, 2, 3, 4, 5, 7, 8, 9] {
            for b in [1, 2, 3, 4, 5, 7, 8, 9] {
                let mut berths = [Berth::default(); 2];
                let mut span = None;
                for i in 0..1800 {
                    let t = i as f64 * dt;
                    let x = 3.9 - 2.3 * (t * 1.3).sin().max(0.).powi(6);
                    let s = Span::follow(span, x - 1.2 - 0.4 * (t * 5.).sin(), x + 1.1 + 0.5 * (t * 3.).cos(), dt);
                    span = Some(s);
                    let warns = (t * 1.3).sin() > -0.3;
                    let mut drawn = vec![];
                    let kinds = [a, b];
                    for j in 0..2 {
                        let busy = !warns && (t * 1.3 + j as f64 * 0.7).cos() > 0.5;
                        let o = 1 - j;
                        let line: Vec<_> = (!berths[o].front && i > 0).then_some((berths[o].joined, kinds[o], berths[o].at.unwrap_or(0.))).into_iter().collect();
                        let at = berths[j].step(kinds[j], 1.4 + j as f64 * 0.3, busy, warns, &line, s, 9., t + j as f64 * 1e-6, dt);
                        if berths[j].fade() < 0.9 {
                            drawn.push((at, 0.5 * girth(kinds[j]), berths[j].front));
                        }
                    }
                    for &(at, half, front) in &drawn {
                        let room = if front { s.left - at - half } else { at - half - s.right };
                        assert!(room > 0. || front && s.left < 0.9 + 2. * half, "{a} {b} at {t:.2}: {room:.2}");
                    }
                    if let ([p, q], true) = (&drawn[..], i > 1) {
                        assert!(p.2 || q.2 || (p.0 - q.0).abs() > p.1 + q.1, "{a} {b} meet at {t:.2}");
                    }
                }
            }
        }
    }
}
