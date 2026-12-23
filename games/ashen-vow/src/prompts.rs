//! Combat hints read the active frame before the next fixed step.
use super::*;
use crate::FPS;


#[wasm_bindgen(getter_with_clone)]
#[derive(Default, Debug, PartialEq)]
pub struct Cue {
    pub message: String,
    pub action: Option<String>,
    pub slot: Option<usize>,
    pub wait: Option<bool>,
    /// The foe this answers, so its warning can wear the same colour.
    pub foe: Option<i32>,
}

fn message(text: &str) -> Cue {
    Cue {
        message: text.into(),
        ..Cue::default()
    }
}
fn cast(slot: usize, text: &str, action: &str) -> Cue {
    Cue {
        slot: Some(slot),
        action: Some(action.into()),
        ..message(text)
    }
}

#[wasm_bindgen(js_name = moveName)]
pub fn move_name(id: usize) -> Option<String> {
    [
        "",
        "Slash",
        "Pounce",
        "Slam",
        "Spirit orb",
        "Fire wave",
        "Rush",
        "Volley",
        "Skyfall",
        "Feint",
        "Pack leap",
        "Shield wall",
        "Lantern barrage",
        "Snipe",
        "Brace",
        "Hex",
        "Briar snare",
        "Blink strike",
        "Death knell",
        "Blizzard",
        "Mirror dance",
        "Eclipse",
        "Crossfire",
        "Dark ritual",
    ]
    .get(id)
    .map(|s| s.to_string())
}

/// Keepers that share a strike each make it their own.
pub(crate) fn strike_name(attack: i32, keeper: usize) -> String {
    match (attack, keeper) {
        (WAVE, 2) => "Banner flame",
        (WAVE, 4) => "Wind blade",
        (RAIN, 1) => "Moon tears",
        (RAIN, 5) => "Falling bells",
        (RAIN, 6) => "Icefall",
        (VOLLEY, 1) => "River darts",
        (VOLLEY, 3) => "Thorn volley",
        (SLAM, 0) => "Club slam",
        (SLAM, 3) => "Root slam",
        (SLAM, 5) => "Hammer blow",
        (SLAM, 8) => "Sunbreaker",
        (ORB, 6) => "Frost orb",
        (RUSH, 8) => "Spear rush",
        _ => return move_name(attack as usize).unwrap_or_default(),
    }
    .into()
}

#[wasm_bindgen]
pub fn reaction(key: &str) -> Option<String> {
    Some(
        match key {
            "resonance" => "Resonance Surge!",
            "blink" => "Blink Reset!",
            "overload" => "Overload!",
            "blossom" => "Counter Blossom!",
            "seal" => "Seal shattered",
            "last" => "Last seal · It strikes twice",
            "early" => "Too early",
            "late" => "Too late",
            "spent" => "Not ready",
            "wrong" => "Wrong counter",
            "slip" => "Slipped through",
            "stand" => "Held firm",
            "stagger" => "Windup broken",
            "hurry" => "Provoked",
            "slow" => "Bolt breaks the next",
            "load" => "Blade loaded",
            "mend" => "Mended",
            _ => return None,
        }
        .into(),
    )
}

fn stopped(chain: i32, e: &Spark, dash: i32) -> bool {
    e.target.abs() == LORD
        && match (chain, e.kind) {
            (2, Effect::Parry) | (4, Effect::Reflect) | (1, Effect::Evade) => true,
            (1, Effect::Riposte) => dash > 0,
            _ => false,
        }
}

#[wasm_bindgen(js_name = chainStopped)]
pub fn chain_stopped(chain: i32) -> bool {
    GAME.with_borrow(|s| s.effects().iter().any(|e| stopped(chain, e, s.dash)))
}

pub(super) fn encounter(s: &Run) -> Option<&Foe> {
    s.enemies()
        .find(|e| e.kind == LORD || (e.leader == e.id && e.tell > 0))
}

#[wasm_bindgen(js_name = encounterId)]
pub fn encounter_id() -> Option<i32> {
    GAME.with_borrow(|s| encounter(s).map(|e| e.id))
}

fn counter(s: &Run, e: &Foe, slot: usize, text: &str, action: &str) -> Option<Cue> {
    let window = if slot == 0 { COUNTER } else { i32::MAX };
    timed_counter(s, e, slot, text, action, window)
}

fn timed_counter(
    s: &Run,
    e: &Foe,
    slot: usize,
    text: &str,
    action: &str,
    window: i32,
) -> Option<Cue> {
    if matches!(slot, 1 | 2) && !Run::targetable(e, slot) {
        return None;
    }
    let delay = s.cooldown[slot].max(s.rattled).max(e.tell - window);
    if delay > 0 {
        if delay + 5 > e.tell {
            return None;
        }
        // Name the thing the player is waiting for.
        if s.rattled == delay {
            return Some(Cue {
                wait: Some(true),
                ..message("Off balance")
            });
        }
        let name = ["Dash", "Tide", "Bolt", "Bloom"][slot];
        let tenths = (delay * 10 + FPS - 1) / FPS;
        return Some(Cue {
            wait: Some(true),
            ..message(&format!("{name} in {}.{}s", tenths / 10, tenths % 10))
        });
    }
    s.can_cast(slot).then(|| cast(slot, text, action))
}

fn formation(s: &Run, e: &Foe) -> Cue {
    if e.tell > LINE_COUNTER {
        if let Some(c) = incoming(s, e.answer().checked_sub(1).map(|i| i as usize)) {
            return c;
        }
    }
    let impact = e.tell + (s.frost - 1).max(0);
    let blocks = s.shield > impact;
    let dodges = s.dash > impact;
    let suggest = |slot, text, action| counter(s, e, slot, text, action);
    let best = match e.attack {
        HOWL if dodges => return message("Dodging"),
        HOWL => suggest(0, "Dash now", "Dodge"),
        WALL => timed_counter(s, e, 1, "Tide now", "Break", LINE_COUNTER),
        CROSSFIRE => timed_counter(s, e, 2, "Bolt now", "Scatter", LINE_COUNTER),
        RITUAL => {
            let combo = if e.soaked > 1 {
                timed_counter(s, e, 0, "Dash now", "Scatter", i32::MAX)
            } else if impact >= 2 && s.cooldown[0] <= (impact - 5).max(1) {
                suggest(1, "Tide then Dash", "Soak")
            } else {
                None
            };
            if combo.as_ref().is_none_or(|c| c.wait.is_some()) && s.can_cast(4) {
                return cast(
                    if s.hp * 4 < s.max_hp * 3 { 4 } else { 6 },
                    "Any signature",
                    "Scatter",
                );
            }
            combo
        }
        BARRAGE if blocks => return message("Reflecting"),
        BARRAGE => {
            let bolt = || suggest(2, "Bolt to overload", "Combo");
            let bloom = || suggest(3, "Bloom to reflect", "Reflect");
            if e.soaked > 1 && s.can_cast(2) && Run::targetable(e, 2) {
                bolt()
            } else if s.can_cast(3) {
                bloom()
            } else if e.soaked > 1 {
                bolt().or_else(bloom)
            } else if e.tell >= 2 && s.cooldown[2] <= (e.tell - 5).max(1) && Run::targetable(e, 2) {
                suggest(1, "Tide then Bolt", "Soak").or_else(bloom)
            } else {
                bloom()
            }
        }
        _ => None,
    };
    if s.frost > 1
        && best
            .as_ref()
            .is_none_or(|c| c.wait.is_some() || (c.slot == Some(3) && impact > 60))
    {
        return message("Time locked");
    }
    if let Some(c) = best {
        return c;
    }
    if blocks || dodges {
        return message(if blocks { "Shielded" } else { "Dodging" });
    }
    suggest(3, "Bloom to guard", "Block")
        .or_else(|| suggest(0, "Dash now", "Dodge"))
        .unwrap_or_else(|| message("No counter ready"))
}

// Every keeper strike has one counter, and it only works in the last half
// second. Name the skill early, count down to the window, then light the key.
fn windup(s: &Run, e: &Foe) -> Cue {
    let double = e.chain != 0;
    let answer = e.answer();
    // A drenched keeper can be stopped before its strike begins.
    if e.soaked > 1 && s.edge & DRENCH != 0 && s.dash + s.brace + s.guard == 0 {
        if WINDUP.contains(&e.tell) && s.can_cast(2) {
            return cast(2, "Bolt breaks it", "Break");
        }
        if e.tell > *WINDUP.end() && s.cooldown[2] < e.tell - *WINDUP.start() - 4 {
            return Cue {
                wait: Some(true),
                ..message("Bolt can break it")
            };
        }
    }
    if answer == 1 && s.dash > e.tell {
        return message("Dodging");
    }
    if s.brace > e.tell && (answer == 2 || e.lunge()) {
        return message("Bracing");
    }
    if answer == 4 && s.guard > e.tell {
        return message("Reflecting");
    }
    let (slot, text, action) = match (answer, double) {
        (2, true) => (1, "Tide now", "Parry ×2"),
        (2, false) => (1, "Tide now", "Parry"),
        (4, true) => (3, "Bloom now", "Reflect ×2"),
        (4, false) => (3, "Bloom now", "Reflect"),
        (_, true) => (0, "Dash now", "Dodge ×2"),
        _ => (0, "Dash now", "Dodge"),
    };
    if e.tell > COUNTER + 5 {
        if let Some(c) = incoming(s, Some(slot)) {
            return c;
        }
    }
    if let Some(c) = timed_counter(s, e, slot, text, action, COUNTER) {
        return c;
    }
    if s.can_cast(5) {
        return cast(5, "Winter Seal", "Freeze");
    }
    if s.rattled > 0 {
        return message("Off balance");
    }
    if s.shield > e.tell || s.dash > e.tell {
        return message("Bracing");
    }
    timed_counter(s, e, 3, "Bloom to brace", "Brace", COUNTER)
        .or_else(|| timed_counter(s, e, 0, "Dash to brace", "Brace", COUNTER))
        .map(|c| Cue {
            foe: c.slot.map(|_| e.id),
            ..c
        })
        .unwrap_or_else(|| message("No counter ready"))
}

// Road packs strike one by one. Point at the counter for the heaviest blow
// that is about to land, but leave small pokes to the player's judgement.
// Beside a keeper, keep the skill that its own strike will need.
fn incoming(s: &Run, reserve: Option<usize>) -> Option<Cue> {
    let soon = s
        .enemies()
        .filter(|e| e.leader == 0 && e.kind != LORD && (3..=COUNTER).contains(&e.tell));
    let weight = |e: &Foe| match e.kind {
        OGRE | KNIGHT => 3,
        MONK | WITCH | ARCHER | WOLF => 2,
        _ => 1,
    };
    if s.shield > COUNTER || s.dash > 0 || soon.clone().map(weight).sum::<i32>() < 2 {
        return None;
    }
    let e = soon.max_by_key(|e| weight(e))?;
    let slot = e.answer() as usize - 1;
    let ready = |i: &usize| s.can_cast(*i) && Some(*i) != reserve;
    [slot, 0, 1, 3].into_iter().find(ready).map(|i| Cue {
        foe: Some(e.id),
        ..match i {
            0 => cast(0, "Dash to dodge", "Dodge"),
            1 => cast(1, "Tide to parry", "Parry"),
            _ => cast(3, "Bloom to guard", "Guard"),
        }
    })
}

// Round down at each stage of the strongest possible automatic sword hit.
fn imminent_break(s: &Run, b: &Foe) -> bool {
    let ticks = 1.max(s.swing).max(s.dash);
    if ticks > 8 || ticks >= b.open + (s.frost - 1).max(0) {
        return false;
    }
    let base = (29 + 3 * (s.level - 1)) * (100 + 28 * s.ranks[EDGE]) / 100;
    let cut = if s.combo == 2 {
        base * (155 + 37 * s.ranks[ECHO]) / 100
    } else {
        base
    };
    let damage = cut * 5 / 8 * 105 / 100 * 2;
    damage >= b.hp - b.floor()
}

/// What each core skill does to the keeper's next strike.
pub(crate) const EDGES: [&str; 4] = ["Hurry", "Slow", "Load", "Mend"];

// Between strikes the next one is already known. Suggest a skill that helps
// against it, and never the one that has to answer it.
fn lull(s: &Run, b: &Foe) -> Option<Cue> {
    if b.kind != LORD || s.omen == 0 {
        return None;
    }
    let picks = s.edge.count_ones();
    if picks > 1 {
        return (s.fox_ticks > 0 && s.fox_slot >= 0)
            .then(|| cast(s.fox_slot as usize, "Fox Spirit", "Strike"));
    }
    let free = |i: usize| s.can_cast(i) && s.calls & 1 << i == 0 && s.fox_slot != i as i32;
    let hurt = |share: i32| s.hp * 100 < s.max_hp * share;
    let slot = if free(3) && hurt(70) {
        3
    } else if picks == 0 && free(1) && s.cooldown[2] < 24 {
        1
    } else if free(2) && s.edge & DRENCH == 0 {
        2
    } else if free(0) {
        0
    } else {
        return None;
    };
    Some(cast(slot, EDGES[slot], EDGES[slot]))
}

pub(super) fn prompt(s: &Run, boss: Option<&Foe>) -> Cue {
    // Nothing is left to press once the finishing cut is on its way.
    if s.hp == 0 || s.doom > 0 {
        return Cue::default();
    }
    if let Some(b) = boss {
        if b.tell > 0 {
            return if b.leader != 0 {
                let c = formation(s, b);
                Cue {
                    foe: c.foe.or(c.slot.filter(|&i| i < 4).map(|_| b.id)),
                    ..c
                }
            } else {
                windup(s, b)
            };
        }
        if b.open > 0 {
            if b.open + (s.frost - 1).max(0) < 6 || imminent_break(s, b) {
                return message("Riposte");
            }
            if s.frost > 1 && s.can_cast(1) && Run::targetable(b, 1) {
                return cast(1, "Tide to shatter", "Shatter");
            }
            let wet = b.soaked > 1;
            let primary = || {
                s.enemies()
                    .filter(|e| Run::targetable(e, 2))
                    .max_by_key(|e| e.hp)
                    .is_some_and(|e| e.id == b.id)
            };
            // A dry Bolt may leave the seal standing. Soak first when both
            // skills are ready and there is time to use them.
            let spell = (29 + 3 * (s.level - 1)) * (100 + 40 * s.ranks[ELEMENTS]) / 100;
            let seal = b.hp - b.floor();
            if !wet
                && b.open > 14
                && s.can_cast(1)
                && s.cooldown[2] < 6
                && spell * 6 * 95 / 100 < seal
            {
                return cast(1, "Tide to soak", "Soak");
            }
            if s.can_cast(2) && Run::targetable(b, 2) && (wet || primary()) {
                return if wet {
                    cast(2, "Bolt to overload", "Combo")
                } else {
                    cast(2, "Strike with Bolt", "Strike")
                };
            }
            if s.fox_ticks > 0 && s.fox_slot >= 0 {
                return cast(s.fox_slot as usize, "Fox Spirit", "Strike");
            }
            if s.can_cast(0) && Run::targetable(b, 0) && s.omen_answer != 1 {
                return cast(0, "Dash to strike", "Strike");
            }
            return message("Riposte");
        }
    }
    if let Some(c) = boss.and_then(|_| incoming(s, None)) {
        return c;
    }
    let seals = boss.map_or(0, |b| (3 * b.hp + b.max_hp - 1) / b.max_hp);
    let text = format!("{seals} seal{} left", if seals == 1 { "" } else { "s" });
    if let Some(c) = boss.and_then(|b| lull(s, b)) {
        return c;
    }
    if s.hp * 100 < s.max_hp * 42 && s.can_cast(3) {
        return cast(3, &text, "Heal");
    }
    if boss.is_none() {
        if let Some(c) = incoming(s, None) {
            return c;
        }
        if s.can_cast(2) && s.enemies().any(|e| e.soaked > 1 && Run::targetable(e, 2)) {
            return cast(2, "Bolt to overload", "Combo");
        }
        if s.can_cast(4) {
            let pack = s
                .enemies()
                .filter(|e| e.leader == 0 && e.kind != LORD && Run::targetable(e, 2));
            let n = pack.clone().count();
            if n >= 2 && s.hp * 4 < s.max_hp * 3 {
                return cast(4, "Blood Moon", "Drain");
            }
            if n >= 4 || pack.filter(|e| e.soaked > 1).count() >= 2 {
                return cast(6, "Starfall", "Storm");
            }
        }
        // Nothing is about to land, so spend the combo on a dry crowd.
        let dry = s
            .enemies()
            .filter(|e| e.leader == 0 && e.soaked <= 1 && Run::targetable(e, 1));
        if s.can_cast(1) && s.cooldown[2] < 10 && dry.count() >= 3 {
            return cast(1, "Tide to soak", "Soak");
        }
    }
    message(&text)
}

#[wasm_bindgen(js_name = promptFor)]
pub fn prompt_for() -> Cue {
    GAME.with_borrow(|s| prompt(s, encounter(s)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn combat(attack: i32, chain: i32, tell: i32) -> Run {
        let mut s = Run::new(1, 0);
        s.foes.fill(Foe::default());
        s.swing = 12;
        let formation = matches!(attack, HOWL | WALL | CROSSFIRE | RITUAL | BARRAGE);
        s.foes[0] = Foe {
            id: 1,
            kind: if formation { WOLF } else { LORD },
            hp: 90,
            max_hp: 90,
            x: 420,
            attack,
            chain,
            tell,
            windup: 36,
            leader: formation as i32,
            ..Foe::default()
        };
        s
    }
    fn cue(s: &Run) -> Cue {
        prompt(s, encounter(s))
    }

    #[test]
    fn doubles_and_escort_ripostes() {
        for (chain, kind) in [(1, Effect::Evade), (2, Effect::Parry), (4, Effect::Reflect)] {
            let mut s = combat(MIRROR, chain, 12);
            let c = cue(&s);
            assert_eq!(c.slot, Some(chain as usize - 1));
            assert!(c.action.unwrap().ends_with("×2"));
            for target in [-6, 6, 3] {
                assert_eq!(
                    stopped(
                        chain,
                        &Spark {
                            kind,
                            target,
                            ..Spark::default()
                        },
                        0
                    ),
                    target != 3
                );
            }
            s.cooldown.fill(60);
            s.charge = 100;
            assert_eq!(cue(&s).slot, Some(5));
        }
        let riposte = Spark {
            kind: Effect::Riposte,
            target: 6,
            ..Spark::default()
        };
        assert!(stopped(1, &riposte, 1));
        assert!(!stopped(1, &riposte, 0));
        assert!(!stopped(2, &riposte, 8));
    }

    #[test]
    fn counters_wait_for_the_window_then_offer_a_brace() {
        for (attack, chain, slot, name) in [
            (RUSH, 1, 0, "Dash"),
            (SLAM, 0, 1, "Tide"),
            (WAVE, 0, 3, "Bloom"),
        ] {
            let mut s = combat(attack, chain, COUNTER + 3);
            assert_eq!(cue(&s).wait, Some(true));
            assert_eq!(cue(&s).message, format!("{name} in 0.1s"));
            s.foes[0].tell = COUNTER;
            assert_eq!(cue(&s).slot, Some(slot));
            assert_eq!(cue(&s).message, format!("{name} now"));
        }
        let mut s = combat(RUSH, 1, COUNTER);
        s.cooldown[0] = 30;
        assert_eq!(cue(&s).message, "Bloom to brace");
        s.rattled = 20;
        assert_eq!(cue(&s).message, "Off balance");
        s.rattled = 0;
        s.cooldown.fill(40);
        assert_eq!(cue(&s).message, "No counter ready");
        s.foes[0].chain = 2;
        s.cooldown[1] = 5;
        assert_eq!(cue(&s).message, "Tide in 0.2s");
        s.foes[0].x = 666;
        assert_eq!(cue(&s).wait, None);
    }

    #[test]
    fn only_the_matching_guard_counts_as_an_answer() {
        let mut s = combat(WAVE, 0, 10);
        s.shield = 60;
        assert_eq!(cue(&s).slot, Some(3));
        s.guard = 11;
        assert_eq!(cue(&s).message, "Reflecting");
        s.foes[0].attack = FEINT;
        assert_eq!(cue(&s).slot, Some(0));
        s.dash = 10;
        assert_eq!(cue(&s).slot, Some(0));
        s.dash = 11;
        assert_eq!(cue(&s).message, "Dodging");
    }

    #[test]
    fn a_heavy_escort_borrows_a_spare_skill() {
        let mut s = combat(SLAM, 0, 40);
        s.foes[1] = Foe {
            kind: OGRE,
            id: 2,
            tell: 10,
            attack: SLAM,
            ..s.foes[0]
        };
        // Tide is kept for the keeper's own slam.
        assert_eq!(cue(&s).slot, Some(0));
        s.foes[0].hp = 0;
        assert_eq!(cue(&s).slot, Some(1));
        s.foes[1].kind = BAT;
        assert_eq!(cue(&s).slot, None);
    }

    #[test]
    fn openings_follow_last_highest_hp_and_soak() {
        let mut s = combat(SLAM, 0, 0);
        s.foes[0].open = 20;
        s.foes[1] = Foe {
            kind: IMP,
            id: 2,
            ..s.foes[0]
        };
        assert_eq!(cue(&s).slot, Some(0));
        s.foes[0].soaked = 2;
        assert_eq!(cue(&s).action.as_deref(), Some("Combo"));
        s.foes[0].soaked = 1;
        assert_eq!(cue(&s).slot, Some(0));
        s.foes.swap(0, 1);
        assert_eq!(cue(&s).slot, Some(2));
        s.foes[1].open = 5;
        assert_eq!(cue(&s).message, "Riposte");
        s.frost = 2;
        assert_eq!(cue(&s).slot, Some(1));
    }

    #[test]
    fn imminent_critical_accounts_for_rounding_and_delay() {
        let mut s = combat(SLAM, 0, 0);
        s.foes[0].max_hp = 600;
        s.foes[0].hp = 298;
        s.cooldown[1] = 60;
        s.foes[0].open = 30;
        s.swing = 8;
        s.level = 2;
        s.ranks[EDGE] = 1;
        s.ranks[ECHO] = 1;
        assert_eq!(cue(&s).slot, Some(2));
        s.combo = 2;
        assert_eq!(cue(&s).message, "Riposte");
        s.foes[0].hp += 1;
        assert_eq!(cue(&s).slot, Some(2));
        s.foes[0].hp -= 1;
        s.dash = 9;
        assert_eq!(cue(&s).slot, Some(2));
    }

    #[test]
    fn formation_windows_and_chains() {
        let mut s = combat(HOWL, 0, 43);
        assert_eq!(cue(&s).message, "Dash in 1.0s");
        s.foes[0].attack = CROSSFIRE;
        s.foes[0].tell = 25;
        assert_eq!(cue(&s).wait, Some(true));
        s.foes[0].tell = 24;
        assert_eq!(cue(&s).slot, Some(2));
        s.foes[0].attack = RITUAL;
        assert_eq!(cue(&s).slot, Some(1));
        s.foes[0].soaked = 60;
        assert_eq!(cue(&s).slot, Some(0));
        s.cooldown[0] = 60;
        s.charge = 100;
        assert_eq!(cue(&s).message, "Any signature");
        s.frost = 3;
        assert_eq!(cue(&s).message, "Time locked");
        s.foes[0].tell = 0;
        assert!(encounter(&s).is_none());
    }

    #[test]
    fn barrage_prefers_overload_or_reflection() {
        let mut s = combat(BARRAGE, 0, 25);
        assert_eq!(cue(&s).slot, Some(3));
        s.shield = 26;
        assert_eq!(cue(&s).message, "Reflecting");
        s.shield = 0;
        s.cooldown[3] = 90;
        assert_eq!(cue(&s).slot, Some(1));
        s.foes[0].soaked = 60;
        s.cooldown[3] = 0;
        assert_eq!(cue(&s).slot, Some(2));
    }

    #[test]
    fn pack_signatures_yield_to_heals_and_combos() {
        let mut s = combat(SLAM, 0, 0);
        for i in 0..4 {
            s.foes[i] = Foe {
                kind: IMP,
                id: i as i32 + 1,
                ..s.foes[0]
            };
        }
        s.charge = 100;
        assert_eq!(cue(&s).slot, Some(6));
        s.foes[0].soaked = 90;
        assert_eq!(cue(&s).slot, Some(2));
        s.hp = 50;
        assert_eq!(cue(&s).slot, Some(3));
        s.cooldown.fill(90);
        assert_eq!(cue(&s).slot, Some(4));
        s.hp = 0;
        assert_eq!(cue(&s), Cue::default());
    }

    #[test]
    fn legal_cues_rout_three_formations() {
        let mut s = Run::new(23, 0);
        let mut captains = std::collections::HashSet::new();
        for _ in 0..1250 {
            let slot = cue(&s).slot;
            if let Some(skill) = slot {
                assert!(s.can_cast(skill));
            }
            s.step(slot.unwrap_or(usize::MAX));
            for e in s.effects() {
                if matches!(e.kind, Effect::Rout) && e.target > 0 {
                    captains.insert(e.id);
                }
            }
            if captains.len() == 3 {
                break;
            }
        }
        assert_eq!(captains.len(), 3);
    }
}
