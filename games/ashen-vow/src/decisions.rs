//! Do decisions matter? Four kinds of player fight every keeper and walk the
//! first ten roads. Players only see the HUD cue, and press after a delay.
use super::*;
use crate::prompts;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Player {
    /// Never presses anything.
    Idle,
    /// One skill every two seconds in a fixed order, like the capture script.
    Blind,
    /// Random keys as fast as a hand can alternate them.
    Mash,
    /// Learning the game: slow, misses one warning in four and fumbles keys.
    Novice,
    /// Follows the cue about 300 ms late, with lapses and wrong keys.
    Human,
    /// Follows the cue about 130 ms late.
    Expert,
    /// Always takes the risky answer: a last-moment Dash or Tide.
    Bold,
    /// An expert at answers who spends every lull on whatever comes to hand.
    Rash,
    /// An expert at answers who never presses between warnings.
    Meek,
}
use Player::*;
pub const PLAYERS: [Player; 9] = [Idle, Blind, Mash, Novice, Human, Expert, Bold, Rash, Meek];

struct Hands {
    player: Player,
    rng: u32,
    seen: (i32, i32, usize),
    press: Option<(i32, i32)>,
    next: i32,
    turn: usize,
}

impl Hands {
    fn new(player: Player, seed: u32) -> Self {
        let mut rng = seed.wrapping_mul(0x9e37_79b9).max(1);
        for _ in 0..4 {
            Run::roll(&mut rng, 9);
        }
        let next = 45 + Run::roll(&mut rng, 60);
        let turn = Run::roll(&mut rng, 5) as usize;
        Self {
            player,
            rng,
            seen: (0, 0, usize::MAX),
            press: None,
            next,
            turn,
        }
    }

    fn decide(&mut self, s: &Run) -> i32 {
        match self.player {
            Idle => return -1,
            Blind | Mash => {
                if s.tick < self.next {
                    return -1;
                }
                if self.player == Mash {
                    self.next = s.tick + 6 + Run::roll(&mut self.rng, 12);
                    return Run::roll(&mut self.rng, 7);
                }
                self.next = s.tick + 60;
                self.turn += 1;
                return [1, 2, 0, 3, 4][self.turn % 5];
            }
            _ => {}
        }
        let lead = prompts::encounter(s);
        if self.player == Bold {
            if let Some(e) = lead.filter(|e| e.kind == LORD && e.tell > 0) {
                let late = (3..=6).contains(&e.tell);
                let slot = if e.lunge() && s.cooldown[1] == 0 { 1 } else { 0 };
                if late && s.dash + s.brace + s.guard == 0 && s.can_cast(slot) {
                    return slot as i32;
                }
                if s.cooldown[slot] < e.tell - 3 && e.tell > 2 {
                    return -1;
                }
            }
        }
        let mut cue = prompts::prompt(s, lead);
        let quiet = lead.is_some_and(|e| e.kind == LORD && e.tell == 0 && e.open == 0);
        if quiet && self.player == Meek {
            cue.slot = None;
        } else if quiet && self.player == Rash && s.edge.count_ones() < 2 && s.rest > 0 {
            let turn = (self
                .rng
                .wrapping_add(s.serial as u32 * 7 + lead.map_or(0, |e| e.sequence) as u32 * 5))
                >> 3;
            cue.slot = Some(turn as usize % 4).filter(|&i| s.can_cast(i));
        }
        // A cue is news once per warning, opening or suggestion.
        let id = cue.slot.map_or((0, 0, usize::MAX), |slot| {
            lead.map_or((0, 0, slot), |e| {
                (
                    e.id,
                    e.sequence * 4 + i32::from(e.open > 0) + 2 * i32::from(e.tell > 0) + 1,
                    slot,
                )
            })
        });
        if id != self.seen {
            self.seen = id;
            if let Some(slot) = cue.slot {
                let (delay, spread, lapse, slip) = match self.player {
                    Novice => (8, 10, 25, 12),
                    Human => (6, 8, 10, 6),
                    _ => (3, 3, 0, 0),
                };
                let delay = delay + Run::roll(&mut self.rng, spread);
                if Run::roll(&mut self.rng, 100) >= lapse {
                    let slot = if Run::roll(&mut self.rng, 100) < slip {
                        Run::roll(&mut self.rng, 4)
                    } else {
                        slot as i32
                    };
                    self.press = Some((s.tick + delay, slot));
                }
            }
        }
        if let Some((at, slot)) = self.press {
            if s.tick >= at {
                self.press = None;
                return if slot == s.fox_slot && s.fox_ticks > 0 {
                    7
                } else {
                    slot
                };
            }
        }
        // A lit fox is a free tap whenever nothing else needs an answer.
        if s.fox_ticks > 0 && s.fox_ticks < 55 && self.press.is_none() && cue.slot.is_none() {
            return 7;
        }
        -1
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Bout {
    pub won: bool,
    pub ticks: i32,
    pub hits: u32,
    /// Life left, as a percentage.
    pub life: i32,
    /// Skills that fired.
    pub casts: i32,
    /// Presses that did something, and those made with no warning up.
    pub presses: i32,
    pub between: i32,
    /// The different things those presses achieved, one bit each.
    pub uses: u32,
}

/// What a press achieved, as a bit: how a strike was met, how an opening or
/// a lull was spent, the fox and the signatures.
fn achieved(before: Option<Foe>, s: &Run, skill: i32) -> (bool, u32) {
    let mut uses = 0;
    if s.outcomes & STAGGER != 0 {
        uses |= 1 << 5;
    } else if s.outcomes & NERVE != 0 {
        uses |= if s.nerve == 2 { 1 << 4 } else { 1 << 3 };
    } else if s.outcomes & CLEAN != 0 {
        let has = |k: fn(&Effect) -> bool| s.effects().iter().any(|e| k(&e.kind));
        uses |= if has(|k| matches!(k, Effect::Evade)) {
            1
        } else if has(|k| matches!(k, Effect::Parry)) {
            2
        } else {
            4
        };
    }
    let cast = s.core_cast >= 0 || matches!(skill, 4..=7);
    if let Some(e) = before.filter(|e| cast && e.tell == 0) {
        uses |= match skill {
            0..=3 if e.open > 0 => 1 << (6 + skill),
            0..=3 => 1 << (10 + skill),
            7 => 1 << 14,
            _ => 1 << 15,
        };
    }
    (cast, uses)
}

pub fn duel(keeper: i32, player: Player, seed: u32) -> Bout {
    let mut s = Run::duel(keeper);
    let mut hands = Hands::new(player, seed + 977 * keeper as u32);
    let mut out = Bout::default();
    while s.hp > 0 && s.ko == 0 && s.tick < 90 * crate::FPS {
        let skill = hands.decide(&s);
        let before = s.enemies().find(|e| e.kind == LORD).copied();
        let ready = s.travel >= GATE && s.can_cast(skill as usize);
        s.step(if s.travel < GATE {
            usize::MAX
        } else {
            skill as usize
        });
        let (cast, uses) = achieved(before, &s, if ready { skill } else { -1 });
        out.presses += i32::from(cast);
        out.between += i32::from(cast && before.is_some_and(|e| e.tell == 0));
        out.uses |= uses;
        out.casts += i32::from(s.core_cast >= 0);
        out.hits += s
            .effects()
            .iter()
            .filter(|e| matches!(e.kind, Effect::Hit) && e.damage > 0)
            .count() as u32;
    }
    out.won = s.ko > 0;
    out.ticks = s.tick - APPROACH / 7;
    out.life = 100 * s.hp / s.max_hp;
    out
}

#[derive(Clone, Debug, Default)]
pub struct Walk {
    /// Roads finished, including their keepers, out of ten.
    pub gates: i32,
    /// Hit damage on each road as a percentage of maximum life.
    pub hurt: [i32; 10],
    /// Lowest life on each road, as a percentage.
    pub low: [i32; 10],
    pub ticks: i32,
    /// Ticks and kills on the first road, up to its gate.
    pub first: (i32, i32),
}

pub fn walk(player: Player, seed: u32) -> Walk {
    let mut s = Run::new(seed, 0);
    let mut hands = Hands::new(player, seed);
    let mut out = Walk {
        low: [100; 10],
        ..Walk::default()
    };
    while s.hp > 0 && s.stage <= 10 && s.tick < 20 * 60 * crate::FPS {
        if s.bank > 0 {
            s.grant(0);
        }
        let skill = hands.decide(&s);
        s.step(skill as usize);
        if s.stage > 10 {
            break;
        }
        if s.stage == 1 && s.travel < GATE {
            out.first = (s.tick, s.kills);
        }
        if s.travel < GATE {
            let i = s.stage as usize - 1;
            for e in s.effects() {
                if matches!(e.kind, Effect::Hit) {
                    out.hurt[i] += 1000 * e.damage / s.max_hp;
                }
            }
            out.low[i] = out.low[i].min(100 * s.hp / s.max_hp);
        }
    }
    out.gates = s.stage - 1;
    out.ticks = s.tick;
    out.hurt.iter_mut().for_each(|x| *x /= 10);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    const SEEDS: u32 = 200;

    fn percent(n: usize, of: usize) -> usize {
        100 * n / of.max(1)
    }

    fn wins(keeper: i32, p: Player) -> (usize, usize, f64) {
        let b: Vec<_> = (1..=SEEDS).map(|i| duel(keeper, p, i)).collect();
        let w = b.iter().filter(|b| b.won);
        let gold = w
            .clone()
            .filter(|b| trials::award(keeper as usize, b.ticks, b.hits) == 3)
            .count();
        let hits = b.iter().map(|b| b.hits).sum::<u32>() as f64 / b.len() as f64;
        (percent(w.count(), b.len()), percent(gold, b.len()), hits)
    }

    #[test]
    fn keepers_reward_reading_and_punish_rhythm() {
        for keeper in 0..9 {
            assert_eq!(wins(keeper, Idle).0, 0, "idle beat keeper {keeper}");
            // Two lucky rhythms in two hundred, on the first gates only.
            let blind = wins(keeper, Blind).0;
            assert!(
                blind <= i32::from(keeper < 2) as usize,
                "blind beat keeper {keeper}"
            );
            assert!(wins(keeper, Mash).0 <= 4, "mash beat keeper {keeper}");
            let (won, gold, hits) = wins(keeper, Human);
            assert!(won >= 85, "keeper {keeper} is unfair: {won}%");
            assert!((10..=80).contains(&gold), "keeper {keeper} gold {gold}%");
            assert!(hits >= 0.4, "keeper {keeper} never lands a hit");
            assert!(wins(keeper, Expert).1 >= 95, "keeper {keeper} denies gold");
        }
        // Someone still learning clears the first gates more often than not.
        for keeper in 0..3 {
            assert!((50..=85).contains(&wins(keeper, Novice).0));
        }
    }

    #[test]
    fn roads_cost_life_and_a_sloppy_run_ends() {
        let runs = |p| (1..=60).map(|i| walk(p, i)).collect::<Vec<_>>();
        let median = |w: &[Walk]| {
            let mut g: Vec<_> = w.iter().map(|w| w.gates).collect();
            g.sort();
            g[g.len() / 2]
        };
        let hurt = |w: &[Walk]| w.iter().map(|w| w.hurt[0]).sum::<i32>() / w.len() as i32;
        let (blind, mash) = (runs(Blind), runs(Mash));
        // A lucky rhythm slips past one keeper in thirty runs.
        assert!(blind.iter().filter(|w| w.gates > 0).count() <= 3);
        assert_eq!(median(&mash), 0);
        assert!(hurt(&blind) >= 40, "blind {}%", hurt(&blind));
        let novice = runs(Novice);
        assert!((2..=6).contains(&median(&novice)));
        let (human, expert) = (runs(Human), runs(Expert));
        assert!(median(&human) >= 9 && hurt(&human) >= 5);
        assert!(expert.iter().all(|w| w.gates == 10) && hurt(&expert) <= 5);
    }

    #[test]
    fn first_warnings_leave_time_to_read() {
        for keeper in 0..9 {
            let mut s = Run::duel(keeper);
            while s.hp > 0 {
                s.step(usize::MAX);
                for e in s.enemies().filter(|e| e.tell > 0) {
                    assert!(e.windup >= 14, "move {} on keeper {keeper}", e.attack);
                    assert!(e.kind != LORD || e.windup >= 27);
                }
            }
        }
    }

    /// Stretches of the first three roads with no warning up and no blow
    /// landing on either side: the longest, and the share of road spent in long ones.
    fn quiet(player: Player, seed: u32) -> (i32, i32, i32) {
        let mut s = Run::new(seed, 0);
        let mut hands = Hands::new(player, seed);
        let (mut run, mut longest, mut long, mut road) = (0, 0, 0, 0);
        while s.hp > 0 && s.stage <= 3 {
            if s.bank > 0 {
                s.grant(0);
            }
            let skill = hands.decide(&s);
            s.step(skill as usize);
            // The gate clears its own road for the keeper's entrance.
            if s.travel >= GATE - 600 || s.ko > 0 {
                run = 0;
                continue;
            }
            road += 1;
            run = if s.enemies().any(|e| e.tell > 0) || !s.effects().is_empty() || s.frost > 0 {
                0
            } else {
                run + 1
            };
            longest = longest.max(run);
            long += i32::from(run > 30);
        }
        (longest, long, road)
    }

    #[test]
    fn the_road_never_leaves_the_runner_waiting() {
        for p in [Human, Expert] {
            let all: Vec<_> = (1..=100).map(|i| quiet(p, i)).collect();
            let longest = all.iter().map(|q| q.0).max().unwrap();
            let long =
                1000 * all.iter().map(|q| q.1).sum::<i32>() / all.iter().map(|q| q.2).sum::<i32>();
            println!("{p:?}: longest quiet {longest} ticks, {long} per mille past a second");
            assert!(longest <= 80 && long <= 8);
        }
    }

    /// cargo test --release choices -- --ignored --nocapture
    #[test]
    #[ignore = "prints presses and distinct useful choices per won fight"]
    fn choices() {
        for keeper in 0..9 {
            let mut line = format!("keeper {}", keeper + 1);
            for p in PLAYERS
                .into_iter()
                .filter(|p| !matches!(p, Idle | Blind | Mash))
            {
                let b: Vec<_> = (1..=SEEDS)
                    .map(|i| duel(keeper, p, i))
                    .filter(|b| b.won)
                    .collect();
                let mean = |f: fn(&Bout) -> i32| {
                    b.iter().map(f).sum::<i32>() as f64 / b.len().max(1) as f64
                };
                line += &format!(
                    " | {p:?} {:.1}s presses {:.1} between {:.1} kinds {:.1}",
                    mean(|b| b.ticks) / 30.,
                    mean(|b| b.presses),
                    mean(|b| b.between),
                    mean(|b| b.uses.count_ones() as i32)
                );
            }
            println!("{line}");
        }
    }

    /// cargo test --release report -- --ignored --nocapture
    #[test]
    #[ignore = "prints the tuning tables"]
    fn report() {
        for keeper in 0..9 {
            let mut line = format!("keeper {}", keeper + 1);
            for p in PLAYERS {
                let b: Vec<_> = (1..=SEEDS).map(|i| duel(keeper, p, i)).collect();
                let w: Vec<_> = b.iter().filter(|b| b.won).collect();
                let gold = w
                    .iter()
                    .filter(|b| trials::award(keeper as usize, b.ticks, b.hits) == 3)
                    .count();
                let mut t: Vec<_> = w.iter().map(|b| b.ticks).collect();
                t.sort();
                line += &format!(
                    " | {p:?} {}% g{}% h{:.1} {:.1}s c{:.1}",
                    percent(w.len(), b.len()),
                    percent(gold, b.len()),
                    b.iter().map(|b| b.hits).sum::<u32>() as f64 / b.len() as f64,
                    t.get(t.len() / 2).copied().unwrap_or(0) as f64 / 30.,
                    300. * b.iter().map(|b| b.casts).sum::<i32>() as f64
                        / b.iter().map(|b| b.ticks).sum::<i32>() as f64
                );
            }
            println!("{line}");
        }
        for p in PLAYERS {
            let w: Vec<_> = (1..=SEEDS / 2).map(|i| walk(p, i)).collect();
            let mut g: Vec<_> = w.iter().map(|w| w.gates).collect();
            g.sort();
            print!(
                "{p:?}: road one {:.1}s, {:.0} kills/min; gates p10/50/90 {}/{}/{} ",
                w.iter().map(|w| w.first.0).sum::<i32>() as f64 / 30. / w.len() as f64,
                1800. * w.iter().map(|w| w.first.1).sum::<i32>() as f64
                    / w.iter().map(|w| w.first.0).sum::<i32>() as f64,
                g[g.len() / 10],
                g[g.len() / 2],
                g[g.len() * 9 / 10]
            );
            for r in 0..10 {
                let at: Vec<_> = w.iter().filter(|w| w.gates >= r).collect();
                if at.is_empty() {
                    break;
                }
                let n = at.len() as i32;
                let r = r as usize;
                print!(
                    "| r{} n{n} hurt{}% low{}% ",
                    r + 1,
                    at.iter().map(|w| w.hurt[r]).sum::<i32>() / n,
                    at.iter().map(|w| w.low[r]).sum::<i32>() / n
                );
            }
            println!();
        }
    }
}
