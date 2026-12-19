use super::*;

// Start at the northwest corner. The maps specify both the solid scenery
// and all five pickups so a record is always earned on the same route.
struct Course {
    rows: [&'static [u8; W]; H],
    limit: u16,
    gold: u16,
}

const COURSES: [Course; 3] = [
    // Lotus Loop. Long straightaways and a shortcut to the inner star.
    Course {
        limit: 26,
        gold: 10,
        rows: [
            b"......*......",
            b".#.#.#.#.#.#.",
            b"...XX...XX..*",
            b".#.#.#.#.#.#.",
            b"......*......",
            b".#.#X#.#X#.#.",
            b"..X...#...X..",
            b".#.#X#.#X#.#.",
            b"....X...X....",
            b".#.#.#.#.#.#.",
            b"*...........*",
        ],
    },
    // Twin Gates. Each gate has a side loop long enough to collect a
    // star and return as the flames clear.
    Course {
        limit: 36,
        gold: 15,
        rows: [
            b"...#.....#..*",
            b".#.#.#.#.#.#.",
            b"...X..*..#...",
            b".#.#.#.#.#.#.",
            b"...#..#..#...",
            b".#.#.#.#.#.#.",
            b"*..#..#..#...",
            b".#.#.#.#.#.#.",
            b"...#.....X...",
            b".#.#.#.#.#.#.",
            b"...#.*...#*..",
        ],
    },
    // Comet Cross. The open perimeter is fast but exposed on every side.
    Course {
        limit: 40,
        gold: 12,
        rows: [
            b"......*.....*",
            b".#.#.#.#.#.#.",
            b".............",
            b".#.###.###.#.",
            b".............",
            b".#.#.#*#.#.#.",
            b".............",
            b".#.###.###.#.",
            b".............",
            b".#.#.#.#.#.#.",
            b"*...........*",
        ],
    },
];

#[no_mangle]
pub extern "C" fn rush_limit(course: u8) -> u16 {
    COURSES[course.min(2) as usize].limit * 30
}

#[no_mangle]
pub extern "C" fn rush_gold(course: u8) -> u16 {
    COURSES[course.min(2) as usize].gold * 30
}

pub(super) fn start(a: &mut Arena, course: u8) {
    let course = course.min(2);
    a.reserved = [course + 1, 0];
    a.bots = 0;
    for p in &mut a.players[1..] {
        p.alive = 0;
    }
    for (z, row) in COURSES[course as usize].rows.iter().enumerate() {
        for (x, &symbol) in row.iter().enumerate() {
            let cell = z * W + x;
            a.tiles[cell] = match symbol {
                b'#' => ROCK,
                b'X' => CRATE,
                _ => 0,
            };
            if symbol == b'*' {
                a.items[cell] = 5;
            }
        }
    }
}

pub(super) fn before(a: &mut Arena) {
    if a.reserved[0] != 3 {
        return;
    }
    let pair = match (a.tick - 1) % 180 {
        0 => [2 * W + 2, 2 * W + 10],
        45 | 135 => [2 * W + 6, 8 * W + 6],
        90 => [8 * W + 2, 8 * W + 10],
        _ => return,
    };
    for cell in pair {
        if !a.open(cell) || a.fire[cell] != 0 || a.players[0].cell() == cell {
            continue;
        }
        if let Some(slot) = a.bombs.iter_mut().find(|b| b.fuse == 0) {
            *slot = Bomb {
                cell: cell as u8,
                // The engine decrements all fuses immediately after this hook.
                fuse: FUSE + 1,
                owner: 4,
                range: 3,
            };
        }
    }
}

pub(super) fn finish(a: &mut Arena) {
    if a.players[0].alive == 0 {
        a.winner = -1;
    } else if a.reserved[1] == 5 {
        a.winner = 0;
    } else if a.tick >= rush_limit(a.reserved[0] - 1) {
        a.winner = -1;
    }
}
