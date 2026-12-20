//! The DOM owns selection and focus. Rust computes the node presentation
//! and applies the selected action to the same mastery book as the run.
use crate::mastery::{root_of, Mastery, Stats, COUNT};
use wasm_bindgen::prelude::*;

const TREE: [(&str, &str); COUNT] = [
    ("Dash", "Dash recharges one second sooner."),
    ("Tide", "Tide keeps enemies soaked for one extra second."),
    ("Bolt", "Bolt recharges one second sooner."),
    ("Bloom", "Bloom protects you for one extra second."),
    ("Blaze", "Dash deals 50% more damage."),
    ("Siphon", "Heal 3 HP for each enemy you hit with Dash."),
    (
        "Freeze",
        "Tide stuns foes and staggers bosses for 0.5s longer.",
    ),
    (
        "Current",
        "Each Tide cast takes one second off Bolt’s cooldown.",
    ),
    ("Fork", "Bolt also hits an extra enemy that isn’t soaked."),
    ("Surge", "Bolt deals 30% more damage to soaked enemies."),
    ("Petals", "Bloom restores 55% of your maximum health."),
    ("Renew", "Bloom takes two seconds off your other cooldowns."),
];

#[wasm_bindgen(getter_with_clone)]
pub struct Talent {
    pub name: String,
    pub effect: String,
    pub state: String,
    pub title: String,
    pub hint: String,
    pub button: String,
    pub disabled: bool,
    pub art: String,
}

fn points(n: usize) -> String {
    format!("{n} point{}", if n == 1 { "" } else { "s" })
}

#[wasm_bindgen]
impl Stats {
    #[wasm_bindgen(js_name = pointLabel)]
    pub fn point_label(&self) -> String {
        points(self.points)
    }

    #[wasm_bindgen(js_name = xpLabel)]
    pub fn xp_label(&self) -> String {
        if self.goal == 0.0 {
            format!("{} XP · Max", self.xp)
        } else {
            format!("{} / {} XP", self.progress, self.goal)
        }
    }

    pub fn fraction(&self) -> f64 {
        if self.goal == 0.0 {
            1.0
        } else {
            self.progress / self.goal
        }
    }
}

#[wasm_bindgen(js_name = talentDetails)]
pub fn talent_details(book: &Mastery, id: usize, in_run: bool) -> Option<Talent> {
    let &(name, effect) = TREE.get(id)?;
    let root = root_of(id);
    let parent = TREE[root].0;
    let learned = book.learned(id);
    let locked = id != root && !book.learned(root);
    let stats = book.stats();
    let children: Vec<_> = (4 + 2 * root..6 + 2 * root)
        .filter(|&i| id == root && book.learned(i))
        .map(|i| TREE[i].0)
        .collect();
    let hint = if !children.is_empty() {
        format!("Refund also removes {}.", children.join(" and "))
    } else if in_run {
        "Changes apply on your next run. Refunds are free.".into()
    } else {
        "1 Mastery XP per kill · 30 per gate · Free refunds".into()
    };
    let button = if learned {
        format!("Refund {}", points(1 + children.len()))
    } else if locked {
        format!("View {parent}")
    } else if stats.points > 0 {
        "Learn · 1 point".into()
    } else if stats.goal > 0. {
        format!("Need {} XP", stats.goal - stats.progress)
    } else {
        "Refund a skill first".into()
    };
    let mut title = if id == root {
        name.into()
    } else {
        format!("{parent} · {name}")
    };
    if learned {
        title.push_str(" ✓");
    }
    let state = if learned {
        "learned"
    } else if locked {
        "locked"
    } else {
        "available"
    };
    let art = if id < 4 {
        ["0 0", "100% 0", "0 100%", "100% 100%"][id].into()
    } else {
        format!(
            "{}% {}%",
            (id % 4 * 100) as f64 / 3.,
            if id < 8 { 0 } else { 100 }
        )
    };
    Some(Talent {
        name: name.into(),
        effect: effect.into(),
        state: state.into(),
        title,
        hint,
        button,
        disabled: !locked && !learned && stats.points == 0,
        art,
    })
}

/// Returns the next selection. Activating a locked node focuses its parent.
#[wasm_bindgen(js_name = activateTalent)]
pub fn activate_talent(book: &mut Mastery, id: usize) -> Option<usize> {
    TREE.get(id)?;
    if id >= 4 && !book.learned(root_of(id)) {
        return Some(root_of(id));
    }
    if book.learned(id) {
        book.refund(id);
    } else {
        book.learn(id);
    }
    Some(id)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mastery_progress_rolls_over_and_stays_full_at_max() {
        let mut book = Mastery::default();
        assert_eq!(book.stats().point_label(), "1 point");
        book.earn(65., 1., 9.);
        assert_eq!(book.stats().xp_label(), "35 / 70 XP");
        assert_eq!(book.stats().fraction(), 0.5);
        book.earn(6001., 1., 9.);
        assert_eq!(book.stats().xp_label(), "6001 XP · Max");
        assert_eq!(book.stats().fraction(), 1.);
    }

    #[test]
    fn parent_navigation_and_budget() {
        let mut book = Mastery::default();
        for id in 4..12 {
            let t = talent_details(&book, id, false).unwrap();
            assert_eq!(t.state, "locked");
            assert_eq!(activate_talent(&mut book, id), Some(root_of(id)));
        }
        assert!(talent_details(&book, 12, false).is_none());
        activate_talent(&mut book, 0);
        let t = talent_details(&book, 4, true).unwrap();
        assert!(t.disabled);
        assert_eq!(t.button, "Need 30 XP");
        assert_eq!(t.title, "Dash · Blaze");
        assert!(t.hint.contains("next run"));
    }

    #[test]
    fn refund_preview_matches_action() {
        let mut book = Mastery::default();
        book.earn(100., 1., 0.);
        for id in [0, 4, 5] {
            activate_talent(&mut book, id);
        }
        let t = talent_details(&book, 0, false).unwrap();
        assert_eq!(t.title, "Dash ✓");
        assert_eq!(t.hint, "Refund also removes Blaze and Siphon.");
        assert_eq!(t.button, "Refund 3 points");
        activate_talent(&mut book, 0);
        assert_eq!(book.stats().points, 3);
    }

    #[test]
    fn max_level_has_no_xp_prompt() {
        let mut book = Mastery::default();
        book.earn(6000., 1., 9.);
        for id in 0..8 {
            activate_talent(&mut book, id);
        }
        assert_eq!(
            talent_details(&book, 11, false).unwrap().button,
            "Refund a skill first"
        );
        assert_eq!(talent_details(&book, 11, false).unwrap().art, "100% 100%");
    }
}
