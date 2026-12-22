//! Camera motion on the presentation clock, in normalized screen coordinates.
use crate::{
    attack,
    engine::GATE_DISTANCE,
    field, flag,
    foes::{clamp, ease, mix, smooth},
    fx, number, set,
};
use js_sys::{Array, Object};
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

fn push(age: f64, rise: f64, hold: f64, end: f64) -> f64 {
    smooth(age / rise) * (1. - smooth((age - hold) / (end - hold)))
}

#[derive(Default)]
struct Mark {
    kind: i32,
    start: f64,
    tick: f64,
    target: i32,
    damage: f64,
    x: f64,
    attack: i32,
    soaked: bool,
    cause: i32,
}
impl Mark {
    fn read(m: JsValue) -> Self {
        Self {
            kind: number(&m, "kind") as i32,
            start: number(&m, "start"),
            tick: number(&m, "tick"),
            target: number(&m, "target") as i32,
            damage: number(&m, "damage"),
            x: number(&m, "x"),
            attack: number(&m, "attack") as i32,
            cause: number(&m, "cause") as i32,
            soaked: field(&m, "held").is_some_and(|h| h.is_truthy() && flag(&h, "soaked")),
        }
    }
    fn decisive(&self) -> bool {
        self.kind == fx::BREAK || (self.kind == fx::RIPOSTE && self.target != 0)
    }
    fn impulse(&self) -> Option<(f64, f64, f64)> {
        use fx::*;
        let slam =
            matches!(self.kind, HIT | EVADE) && matches!(self.attack, attack::SLAM | attack::WALL);
        let moon = self.cause == FURY
            && self.damage != 0.
            && matches!(self.kind, CUT | FINISH | RIPOSTE | DASH);
        Some(match self.kind {
            _ if slam => (if self.target == 6 { 21. } else { 13. }, 1.79, 26.),
            STAR | SHATTER => (13., 1.41, 30.),
            _ if moon => (6., 0.4, 39.),
            _ if (self.kind == BOLT && self.soaked)
                || self.decisive()
                || matches!(self.kind, PARRY | REFLECT) =>
            {
                (if self.kind == BREAK || self.target == -6 { 22. } else { 15. }, 0.35, 28.)
            }
            _ if self.damage < 0. => (15., 0.42, 28.),
            DASH | FINISH => (10., 0.3, 32.),
            TIDE | BOLT | HIT => (9., if self.kind == HIT { 2.7 } else { 0.2 }, 34.),
            CUT => (5., 0.5, 44.),
            _ => return None,
        })
    }
}

#[derive(Default)]
struct Cast {
    kind: i32,
    start: f64,
    end: f64,
    crest: f64,
    lift: f64,
}
impl Cast {
    fn read(c: JsValue) -> Self {
        Self {
            kind: number(&c, "kind") as i32,
            start: number(&c, "start"),
            end: number(&c, "end"),
            crest: number(&c, "crest"),
            lift: number(&c, "lift"),
        }
    }
    // Vertical components of hero-motion's dashPhase and dashPose. The
    // Hermite return arc retains the downward velocity at touchdown.
    fn dash(&self, age: f64) -> (f64, f64) {
        const RETURN_START: f64 = 318.0 / 1000.0;
        const RETURN_END: f64 = 465.0 / 1000.0;
        let hop = clamp((age - RETURN_START) / (RETURN_END - RETURN_START));
        let vault = if hop < 0.5 {
            1. - (1. - 2. * hop).powf(2.85)
        } else {
            let f = (hop - 0.5) / 0.5;
            1. - smooth(f) + 0.5 * f * (1. - f) * 0.36 * f
        };
        let height = if (0.056..0.246).contains(&age) {
            let f = clamp((age - 0.056) / 0.19);
            let peak = ((self.crest - 0.42) / self.end).clamp(0.22, 0.74);
            let arc = if f < peak {
                f / peak
            } else {
                (1. - f) / (1. - peak)
            };
            0.17 * (f * PI).sin() + self.lift * smooth(arc)
        } else {
            1.31 * vault
        };
        (vault, height)
    }
}

#[derive(Default)]
struct Shot {
    zoom: f64,
    headroom: f64,
    vault: f64,
    pan: f64,
    drop: f64,
    portrait: bool,
    center: f64,
    clash: f64,
    shade: f64,
    shake: f64,
    finishing: f64,
}
fn movement(
    t: f64,
    travel: f64,
    marks: &[Mark],
    casts: &[Cast],
    portrait: bool,
    reduced: bool,
) -> Shot {
    let mut shot = Shot {
        portrait,
        ..Shot::default()
    };
    let (mut invoking, mut recoil, mut focus, mut dash, mut peak, mut strike) =
        (0f64, 0f64, 0f64, 0f64, 0f64, 0f64);
    // Sample critical damping analytically. Keep only the strongest whole
    // vector, even if several hits and a seal break arrive together.
    let mut kick = |age: f64, pixels: f64, angle: f64, rate: f64| {
        if reduced || !(0.0..0.24).contains(&age) {
            return;
        }
        let u = age * rate;
        let amount = pixels * ((1. + u) * (-u).exp());
        if amount <= peak {
            return;
        }
        peak = amount;
        shot.pan = amount * angle.cos() / if portrait { 1080. } else { 1920. };
        shot.drop = amount * angle.sin() / if portrait { 1920. } else { 1080. };
    };
    for cast in casts {
        let age = t - cast.start;
        if cast.kind >= fx::FURY {
            invoking = invoking.max(push(age, 0.172, 0.258, 0.78));
            if cast.kind != fx::STORM
                || !marks
                    .iter()
                    .any(|m| m.kind == fx::STAR && m.tick == cast.start)
            {
                kick(
                    age - 0.15,
                    7.5,
                    if cast.kind == fx::FURY { -2.69 } else { 1.37 },
                    34.,
                );
            }
        } else if cast.kind == fx::DASH {
            dash = dash.max(push(age, 0.178, 0.224, 0.5));
            if age >= 0.246
                && !marks
                    .iter()
                    .any(|m| m.kind == fx::DASH && m.tick == cast.start && m.target != 0)
            {
                kick(age - 0.246, 3.7, 2.67, 40.);
            }
            // Slipping back he stays on the road, so there is no vault to frame.
            if !reduced && cast.end >= 0. && (0.0..0.6).contains(&age) {
                let (vault, height) = cast.dash(age);
                shot.vault = shot
                    .vault
                    .max(vault)
                    .max(push(age - 0.202, 0.148, 0.23, 0.398));
                shot.headroom = shot.headroom.max((1.48 + height + 0.54 * vault).min(3.25));
            }
        }
    }
    for m in marks {
        let age = t - m.start;
        if !reduced && m.target != 0 && (0.0..0.24).contains(&age) {
            if let Some((pixels, angle, rate)) = m.impulse() {
                kick(age, pixels, angle, rate);
            }
        }
        if m.target == -6 {
            shot.finishing = push(age + 0.038, 0.25, 0.42, 0.82);
            focus = push(age + 0.079, 0.132, 0.52, 0.92);
            if age >= 0. {
                recoil = recoil.max(1. - ease(age / 0.34));
            }
        } else if m.decisive() || (m.kind == fx::PARRY && m.target != 0) {
            shot.clash = shot.clash.max(push(age, 0.095, 0.135, 0.46));
        } else if m.kind == fx::ROUT {
            strike = strike.max(push(age, 0.103, 0.139, 0.48));
            if age >= 0. {
                recoil = recoil.max(0.49 * (1. - ease(age / 0.31)));
            }
        } else if m.kind == fx::FOX {
            invoking =
                invoking.max(if m.x == 9. { 1. } else { 0.58 } * push(age, 0.154, 0.233, 0.65));
        } else if age >= 0. && m.target < 0 && m.kind == fx::FINISH && m.damage >= 0. {
            recoil = recoil.max(0.27 * (1. - ease(age / 0.21)));
        }
    }
    let duel = smooth(1. - (GATE_DISTANCE as f64 - travel) / 280.);
    // In a duel the picture holds still, or a step back leaves it.
    dash *= 1. - duel;
    let finish = shot.finishing * if portrait { 0.243 } else { 0.349 };
    let invoke = invoking * if portrait { 0.131 } else { 0.178 };
    shot.zoom = 1.
        + if portrait { 0.05 } else { 0.16 } * duel
        + finish
            .max(invoke)
            .max(0.13 * shot.clash)
            .max(0.085 * strike)
            .max(0.047 * dash);
    shot.center = 0.38 + 0.165 * shot.finishing + 0.219 * dash - 0.079 * invoking;
    shot.shade = (0.54 * focus).max(0.24 * invoking).max(0.14 * strike);
    shot.shake = recoil * 0.006;
    if reduced {
        shot.zoom = 1.;
        shot.clash = 0.;
        shot.shade *= 0.42;
        shot.shake = 0.;
    }
    shot
}

// Widen at once for a new threat, then close in slowly behind it. A keeper
// that hops back must not pump the zoom.
#[derive(Default)]
pub(crate) struct Follow(std::cell::Cell<Option<(f64, f64)>>);
impl Follow {
    pub fn follow(&self, t: f64, right: f64, back: f64) -> f64 {
        let next = match self.0.get() {
            Some((at, last)) if (0.0..0.2).contains(&(t - at)) => {
                let rate = if right > last { 7. } else { back };
                mix(right, last, (-(t - at) * rate).exp())
            }
            _ => right,
        };
        self.0.set(Some((t, next)));
        next
    }
}

#[wasm_bindgen(js_name=cameraMove)]
pub fn camera_move(
    t: f64,
    travel: f64,
    marks: &Array,
    casts: &Array,
    portrait: bool,
    reduced: bool,
) -> Object {
    let marks: Vec<_> = marks.iter().map(Mark::read).collect();
    let casts: Vec<_> = casts.iter().map(Cast::read).collect();
    let s = movement(t, travel, &marks, &casts, portrait, reduced);
    let out = Object::new();
    for (key, value) in [
        ("zoom", s.zoom),
        ("headroom", s.headroom),
        ("vault", s.vault),
        ("pan", s.pan),
        ("drop", s.drop),
        ("center", s.center),
        ("clash", s.clash),
        ("shade", s.shade),
        ("shake", s.shake),
        ("finishing", s.finishing),
    ] {
        set(&out, key, value);
    }
    set(&out, "portrait", s.portrait);
    out
}

// Limit lens travel by both the furthest active warning and the apex of
// the vault. Compensate for translation with the smallest possible crop.
fn frame(s: &Shot, hero: f64, right: f64, floor: f64, body: f64) -> (f64, f64, f64) {
    let left = 0.155 - 0.027 * s.finishing;
    let span = (right - hero).max(0.41);
    let height = floor / if s.portrait { 0.66 } else { 0.704 };
    let dy = height * s.drop;
    let tilt = body * (0.41 + s.finishing * 0.1);
    let shake = 0.008 + (s.shake * 0.66).max(0.029);
    let ceiling = |h: f64| {
        let span = body * (h + shake) - tilt;
        if span > 0. {
            ((floor - tilt + dy.min(0.)) / span).max(1.)
        } else {
            f64::INFINITY
        }
    };
    let limit = ((0.978 - left) / span).min(ceiling(s.headroom));
    let push = s.zoom.min(limit).max(1.);
    let base = mix(push, push.min(ceiling(3.25)), s.vault);
    let center = mix(s.center, (hero + right) / 2., s.clash);
    let dx = (1. - base) * center + s.pan;
    let up = (floor - tilt) * (1. - base) + dy;
    let crop = 0f64
        .max(2. * dx)
        .max(2. * (1. - base - dx))
        .max(up / floor)
        .max((height * (1. - base) - up) / (height - floor));
    let zoom = base + crop.min((limit - base).max(0.)) * (1. - s.vault);
    let shift = (1. - zoom)
        .max(left - hero * zoom)
        .max(0f64.min(dx - (zoom - base) * 0.5).min(0.978 - right * zoom));
    let lift = up - floor * (zoom - base);
    let clearance = zoom * (body * (s.headroom + shake) - floor).min(0.);
    (
        zoom,
        if zoom == 1. { 0. } else { shift },
        clearance.max(height * (1. - zoom)).max(lift.min(0.)),
    )
}
#[wasm_bindgen]
pub fn framing(s: &JsValue, hero: f64, right: f64, floor: f64, body: f64) -> Object {
    let shot = Shot {
        zoom: number(s, "zoom"),
        headroom: number(s, "headroom"),
        vault: number(s, "vault"),
        pan: number(s, "pan"),
        drop: number(s, "drop"),
        portrait: flag(s, "portrait"),
        center: number(s, "center"),
        clash: number(s, "clash"),
        shake: number(s, "shake"),
        finishing: number(s, "finishing"),
        ..Shot::default()
    };
    let (zoom, shift, lift) = frame(&shot, hero, right, floor, body);
    let out = Object::new();
    set(&out, "zoom", zoom);
    set(&out, "shift", shift);
    set(&out, "lift", lift);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn strongest_contact_wins_and_reduced_motion_is_still() {
        let marks = [
            Mark {
                kind: fx::PARRY,
                target: 6,
                ..Mark::default()
            },
            Mark {
                kind: fx::HIT,
                attack: attack::SLAM,
                target: 6,
                ..Mark::default()
            },
        ];
        let shot = movement(0., 8400., &marks, &[], false, false);
        // The keeper's slam outweighs the parry.
        assert!(((shot.pan * 1920.).hypot(shot.drop * 1080.) - 21.).abs() < 1e-10);
        let still = movement(0., 8400., &marks, &[], true, true);
        assert_eq!(
            (still.zoom, still.pan, still.drop, still.shake),
            (1., 0., 0., 0.)
        );
    }
    #[test]
    fn finish_keeps_hero_and_warnings_visible() {
        let kill = [Mark {
            kind: fx::RIPOSTE,
            target: -6,
            start: 2.2,
            ..Mark::default()
        }];
        for portrait in [true, false] {
            let shot = movement(2.451, 8400., &kill, &[], portrait, false);
            assert_eq!(shot.finishing, 1.);
            assert_eq!(
                movement(3., 8400., &kill, &[], portrait, false).finishing,
                0.
            );
            let hero = if portrait { 0.212 } else { 0.218 };
            for right in [0.58, 0.72, 0.88, 0.934, 0.977] {
                let (zoom, shift, lift) = frame(&shot, hero, right, 0.66, 0.207);
                assert!(shift <= 0. && shift + zoom >= 1.);
                assert!(hero * zoom + shift >= 0.127 && right * zoom + shift <= 0.979);
                assert!(0.66 * zoom + lift < 0.715);
            }
        }
    }
    #[test]
    fn vault_reserves_headroom_and_starfall_waits_for_impact() {
        let dash = Cast {
            kind: fx::DASH,
            end: 3.,
            lift: 0.6,
            crest: 2.,
            ..Cast::default()
        };
        let shot = movement(0.3915, 8400., &[], &[dash], false, false);
        assert_eq!((shot.vault, shot.headroom), (1., 3.25));
        let star = Mark {
            kind: fx::STAR,
            start: 0.5,
            target: 1,
            ..Mark::default()
        };
        let storm = Cast {
            kind: fx::STORM,
            ..Cast::default()
        };
        let shot = movement(0.15, 8400., &[star], &[storm], true, false);
        assert_eq!((shot.pan, shot.drop), (0., 0.));
    }
}
