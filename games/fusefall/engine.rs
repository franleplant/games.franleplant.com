// One instance per arena. All state, including queued actions and bot plans,
// lives in Arena. Positions are in 1/256 tiles, with (0,0) at the NW center.
#![no_std]

mod forecast;
mod ghost;
mod round;
mod rush;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const W: usize = 13;
const H: usize = 11;
const N: usize = W * H;
const UNIT: i32 = 256;
const FUSE: u8 = 72;
const FLAME: u8 = 14;
const DASH: u8 = 90;
const FALL: u16 = 1950;
const RING: u16 = 120;
const SAFE: u8 = 255;
const ROCK: u8 = 1;
const CRATE: u8 = 2;
const VOID: u8 = 3;
const UP: u8 = 1;
const RIGHT: u8 = 2;
const DOWN: u8 = 4;
const LEFT: u8 = 8;
const BOMB: u8 = 16;
const BURST: u8 = 32;
const DIRS: [u8; 4] = [UP, RIGHT, DOWN, LEFT];

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Player {
    x: u16,
    z: u16,
    dir: u8,
    moving: u8,
    alive: u8,
    shield: u8,
    dash: u8,
    dashing: u8,
    invulnerable: u8,
    range: u8,
    stock: u8,
    speed: u8,
    kills: u8,
    bomb_buffer: u8,
    dash_buffer: u8,
    route: u8,
    wait: u8,
    cooldown: u8,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Bomb {
    cell: u8,
    fuse: u8,
    owner: u8,
    range: u8,
}

#[repr(C)]
#[derive(Clone, Copy)]
pub struct Arena {
    rng: u32,
    tick: u16,
    winner: i8,
    bots: u8,
    level: u8,
    version: u8,
    reserved: [u8; 2], // Star Rush course (1..3) and stars, both zero in arena matches
    players: [Player; 4],
    bombs: [Bomb; 12],
    tiles: [u8; N],
    items: [u8; N],
    fire: [u8; N],
    warning: [u8; N],
    owner: [u8; N],
    pad: u8,
}

static mut ARENA: Arena = unsafe { core::mem::zeroed() };

#[no_mangle]
pub extern "C" fn state() -> *mut Arena {
    &raw mut ARENA
}

#[no_mangle]
pub extern "C" fn size() -> usize {
    core::mem::size_of::<Arena>()
}

fn random(seed: &mut u32) -> u32 {
    *seed ^= *seed << 13;
    *seed ^= *seed >> 17;
    *seed ^= *seed << 5;
    *seed
}

fn edge(c: usize) -> usize {
    let x = c % W;
    let z = c / W;
    x.min(W - 1 - x).min(z.min(H - 1 - z))
}

fn neighbor(c: usize, dir: u8) -> Option<usize> {
    match dir {
        UP if c >= W => Some(c - W),
        RIGHT if c % W < W - 1 => Some(c + 1),
        DOWN if c < N - W => Some(c + W),
        LEFT if c % W > 0 => Some(c - 1),
        _ => None,
    }
}

impl Player {
    fn cell(&self) -> usize {
        (self.x as usize + 128) / 256 + (self.z as usize + 128) / 256 * W
    }

    fn centered(&self) -> bool {
        (self.x | self.z) & 255 == 0
    }
}

#[no_mangle]
pub extern "C" fn reset(seed: u32, bots: u8, level: u8) {
    ghost::clear();
    let a = unsafe { &mut *state() };
    *a = unsafe { core::mem::zeroed() };
    a.version = 1;
    a.rng = if seed == 0 { 0xf10a7 } else { seed };
    a.winner = -2;
    a.bots = bots & 15;
    a.level = level.min(2);

    // Mirror a seeded quadrant. Two clear steps on both exits leave room
    // to turn away from the opening blast, with a crate just beyond.
    for z in 0..=H / 2 {
        for x in 0..=W / 2 {
            let tile = if x % 2 == 1 && z % 2 == 1 {
                ROCK
            } else if (x <= 2 && z <= 2 && x + z <= 3) || (x == W / 2 && z == H / 2) {
                0
            } else if (x + z == 3 && x * z == 0) || random(&mut a.rng) % 100 < 55 {
                CRATE
            } else {
                0
            };
            for row in [z, H - 1 - z] {
                for col in [x, W - 1 - x] {
                    a.tiles[row * W + col] = tile;
                }
            }
        }
    }

    for (i, c) in [0, N - 1, W - 1, N - W].into_iter().enumerate() {
        a.players[i] = Player {
            x: ((c % W) as i32 * UNIT) as u16,
            z: ((c / W) as i32 * UNIT) as u16,
            dir: if c < W { DOWN } else { UP },
            alive: 1,
            stock: 1,
            range: 2,
            wait: (random(&mut a.rng) % 8) as u8,
            ..Player::default()
        };
    }
}

// Visit the origin and four rays. Everyone uses this same geometry, including
// the bots and chain reactions. A crate stops all rays for the entire tick.
fn blast(tiles: &[u8; N], b: Bomb, mut visit: impl FnMut(usize)) {
    visit(b.cell as usize);
    for dir in DIRS {
        let mut c = b.cell as usize;
        for _ in 0..b.range {
            let Some(next) = neighbor(c, dir) else { break };
            c = next;
            if matches!(tiles[c], ROCK | VOID) {
                break;
            }
            visit(c);
            if tiles[c] == CRATE {
                break;
            }
        }
    }
}

impl Arena {
    fn open(&self, c: usize) -> bool {
        self.tiles[c] == 0
            && !self
                .bombs
                .iter()
                .any(|b| b.fuse > 0 && b.cell as usize == c)
    }

    fn can_plant(&self, i: usize, c: usize) -> bool {
        self.fire[c] == 0
            && self.open(c)
            && self
                .bombs
                .iter()
                .filter(|b| b.fuse > 0 && b.owner as usize == i)
                .count()
                < self.players[i].stock as usize
    }

    fn collapse(&mut self) {
        if self.tick < FALL - 90 {
            return;
        }
        for c in 0..N {
            let fall = FALL + RING * edge(c) as u16;
            let time = fall.saturating_sub(self.tick);
            self.warning[c] = if time <= 90 { time as u8 } else { 0 };
            if self.tick == fall {
                self.tiles[c] = VOID;
                self.fire[c] = 0;
                self.items[c] = 0;
                for b in &mut self.bombs {
                    if b.cell as usize == c {
                        b.fuse = 0;
                    }
                }
            }
        }
    }

    fn explode(&mut self) {
        for f in &mut self.fire {
            *f = f.saturating_sub(1);
        }
        let mut pending = 0u16;
        for (i, b) in self.bombs.iter_mut().enumerate() {
            if b.fuse > 0 {
                b.fuse -= 1;
                if b.fuse == 0 {
                    pending |= 1 << i;
                }
            }
        }
        if pending == 0 {
            return;
        }
        while pending != 0 {
            let slot = pending.trailing_zeros() as usize;
            pending &= pending - 1;
            let bomb = self.bombs[slot];
            blast(&self.tiles, bomb, |c| {
                // Credit the first blast to arrive, even if a triggered
                // bomb immediately sends a second ray back over this cell.
                if self.fire[c] != FLAME {
                    self.owner[c] = bomb.owner;
                }
                self.fire[c] = FLAME;
                for (j, b) in self.bombs.iter_mut().enumerate() {
                    if b.fuse > 0 && b.cell as usize == c {
                        b.fuse = 0;
                        pending |= 1 << j;
                    }
                }
            });
        }
        for c in 0..N {
            if self.tiles[c] == CRATE && self.fire[c] > 0 {
                self.tiles[c] = 0;
                if self.reserved[0] != 0 {
                    continue;
                }
                self.items[c] = match random(&mut self.rng) % 100 {
                    0..=14 => 1,
                    15..=27 => 2,
                    28..=38 => 3,
                    39..=45 => 4,
                    _ => 0,
                };
            }
        }
    }

    fn hit(&mut self, i: usize) {
        let p = &mut self.players[i];
        let c = p.cell();
        if self.tiles[c] == VOID {
            p.alive = 0;
        } else if self.fire[c] > 0 && p.invulnerable == 0 {
            if p.shield > 0 {
                p.shield = 0;
                p.invulnerable = 36;
            } else {
                p.alive = 0;
                let owner = self.owner[c] as usize;
                if owner != i && owner < self.players.len() {
                    self.players[owner].kills += 1;
                }
            }
        }
        if self.players[i].alive == 0 {
            self.players[i].moving = 0;
            self.players[i].dashing = 0;
        }
    }

    fn walk(&self, p: &mut Player, dir: u8, mut distance: i32, bot: bool) {
        let c = p.cell();
        let horizontal = dir == LEFT || dir == RIGHT;
        let (along, across, center, lane) = if horizontal {
            (
                &mut p.x,
                &mut p.z,
                (c % W) as i32 * UNIT,
                (c / W) as i32 * UNIT,
            )
        } else {
            (
                &mut p.z,
                &mut p.x,
                (c / W) as i32 * UNIT,
                (c % W) as i32 * UNIT,
            )
        };
        let sign = if dir == UP || dir == LEFT { -1 } else { 1 };
        let offset = *across as i32 - lane;
        let open = neighbor(c, dir).is_some_and(|n| self.open(n));
        if offset != 0 {
            // Round into an open lane. If the turn was pressed early,
            // finish moving along the old lane to the adjacent opening.
            let target = if open {
                lane
            } else {
                if offset.abs() < 56 {
                    return;
                }
                let side = match (horizontal, offset > 0) {
                    (true, true) => DOWN,
                    (true, false) => UP,
                    (false, true) => RIGHT,
                    (false, false) => LEFT,
                };
                let Some(n) = neighbor(c, side) else { return };
                if !self.open(n) || !neighbor(n, dir).is_some_and(|v| self.open(v)) {
                    return;
                }
                lane + offset.signum() * UNIT
            };
            let slide = (target - *across as i32).clamp(-distance, distance);
            *across = (*across as i32 + slide) as u16;
            distance -= slide.abs();
            if distance == 0 || !open {
                return;
            }
        }
        let remaining = (center - *along as i32) * sign;
        if !open || (bot && remaining > 0) {
            distance = distance.min(remaining.max(0));
        }
        *along = (*along as i32 + sign * distance) as u16;
    }

    fn act(&mut self, i: usize, input: u8, bot: bool) {
        let mut p = self.players[i];
        let c = p.cell();
        if input & BOMB != 0 {
            p.bomb_buffer = 5;
        }
        if input & BURST != 0 {
            p.dash_buffer = 5;
        }
        if p.bomb_buffer > 0 {
            p.bomb_buffer -= 1;
            if self.can_plant(i, c) {
                if let Some(b) = self.bombs.iter_mut().find(|b| b.fuse == 0) {
                    *b = Bomb {
                        cell: c as u8,
                        fuse: FUSE,
                        owner: i as u8,
                        range: p.range,
                    };
                    p.bomb_buffer = 0;
                }
            }
        }
        let dir = input & 15;
        if p.dashing == 0 && DIRS.contains(&dir) {
            p.dir = dir;
        }
        if p.dash_buffer > 0 {
            p.dash_buffer -= 1;
            if p.dash == 0 {
                p.dash = DASH;
                p.dashing = 6;
                p.dash_buffer = 0;
            }
        }
        let face = p.dir;
        if p.dashing > 0 {
            let distance = if p.dashing % 3 == 0 { 86 } else { 85 };
            self.walk(&mut p, face, distance, false);
            p.dashing -= 1;
        } else if DIRS.contains(&dir) {
            let speed = 34 + 4 * p.speed as i32;
            self.walk(&mut p, face, speed, bot);
        }
        p.moving = (self.players[i].x != p.x || self.players[i].z != p.z) as u8;
        if p.moving == 0 {
            p.dashing = 0;
        }
        self.players[i] = p;
        self.hit(i);
        let p = &mut self.players[i];
        let c = p.cell();
        if p.alive > 0 && self.fire[c] == 0 {
            match self.items[c] {
                1 => p.range = (p.range + 1).min(5),
                2 => p.stock = (p.stock + 1).min(3),
                3 => p.speed = (p.speed + 1).min(3),
                4 => p.shield = 1,
                5 => self.reserved[1] += 1,
                _ => return,
            }
            self.items[c] = 0;
        }
    }
}

fn distance(a: usize, b: usize) -> usize {
    (a % W).abs_diff(b % W) + (a / W).abs_diff(b / W)
}

impl Arena {
    // Forecast the earliest hit at each tile. Process fuses in time order,
    // shortening any bomb in a ray before evaluating the next fuse.
    fn danger(&self, i: usize, horizon: u8, extra: Option<Bomb>) -> [u8; N] {
        let mut eta = [SAFE; N];
        let mut bombs = self.bombs;
        // A bot plans its own escape immediately, but has a limited window
        // for noticing rivals' fuses. Faster reactions on higher difficulties.
        for b in &mut bombs {
            if b.owner as usize != i && b.fuse > horizon {
                b.fuse = 0;
            }
        }
        if let Some(b) = extra {
            if let Some(slot) = bombs.iter_mut().find(|s| s.fuse == 0) {
                *slot = b;
            }
        }
        while let Some((slot, _)) = bombs
            .iter()
            .enumerate()
            .filter(|(_, b)| b.fuse > 0)
            .min_by_key(|(_, b)| b.fuse)
        {
            let b = bombs[slot];
            bombs[slot].fuse = 0;
            blast(&self.tiles, b, |c| eta[c] = eta[c].min(b.fuse));
            for other in &mut bombs {
                other.fuse = other.fuse.min(eta[other.cell as usize]);
            }
        }
        for (c, time) in eta.iter_mut().enumerate() {
            if self.fire[c] > 0 {
                *time = 0;
            }
            if self.warning[c] > 0 && self.warning[c] <= horizon + 10 {
                *time = (*time).min(self.warning[c]);
            }
        }
        eta
    }

    fn targets(&self, i: usize, c: usize) -> (i32, i32) {
        let mut crates = 0;
        let mut foes = 0;
        let bomb = Bomb {
            cell: c as u8,
            range: self.players[i].range,
            ..Bomb::default()
        };
        blast(&self.tiles, bomb, |tile| {
            if self.tiles[tile] == CRATE {
                crates += 1;
            }
            for (j, p) in self.players.iter().enumerate() {
                if i != j && p.alive != 0 && p.cell() == tile {
                    foes += 1;
                }
            }
        });
        (crates, foes)
    }

    // BFS stores only arrival time and the first move. Replan at the next
    // intersection. Allow crossing a future blast only if we can leave in time.
    fn route(&self, i: usize, eta: &[u8; N], salt: u32) -> u8 {
        let p = self.players[i];
        let start = p.cell();
        let escaping = eta[start] != SAFE;
        let cost = 256u16.div_ceil(34 + 4 * p.speed as u16) as u8;
        let mut queue = [0u8; N];
        let mut first = [0u8; N];
        let mut arrival = [SAFE; N];
        queue[0] = start as u8;
        arrival[start] = 0;
        let (mut head, mut tail) = (0, 1);
        let mut best = i32::MIN;
        let mut direction = 0;
        while head < tail {
            let c = queue[head] as usize;
            head += 1;
            let time = arrival[c];
            if eta[c] == SAFE {
                if escaping {
                    return first[c];
                }
                let mut nearest = N;
                for (j, other) in self.players.iter().enumerate() {
                    if i != j && other.alive != 0 {
                        nearest = nearest.min(distance(c, other.cell()));
                    }
                }
                let (crates, foes) = self.targets(i, c);
                let loot = if self.items[c] > 0 { 74 } else { 0 };
                let jitter = (salt.rotate_left(c as u32) % 11) as i32;
                let score =
                    loot + 14 * crates.min(2) + 24 * foes - 9 * nearest as i32 - time as i32 / 2
                        + jitter
                        + if c == start { -14 } else { 0 };
                if score > best {
                    best = score;
                    direction = first[c];
                }
            }
            for k in 0..4 {
                let dir = DIRS[((salt as usize & 3) + k) & 3];
                let Some(n) = neighbor(c, dir) else {
                    continue;
                };
                if arrival[n] != SAFE || !self.open(n) {
                    continue;
                }
                let next = time.saturating_add(cost);
                if next.saturating_add(cost / 2 + 2) >= eta[n] {
                    continue;
                }
                queue[tail] = n as u8;
                tail += 1;
                first[n] = if c == start { dir } else { first[c] };
                arrival[n] = next;
            }
        }
        direction
    }

    fn think(&mut self, i: usize) -> u8 {
        let p = self.players[i];
        if p.dashing > 0 {
            return p.dir;
        }
        if !p.centered() && p.moving != 0 {
            return p.route;
        }
        if p.wait > 0 {
            self.players[i].wait -= 1;
            return 0;
        }
        let c = p.cell();
        let salt = random(&mut self.rng);
        let horizon = [11, 17, 25][self.level as usize] + (salt % 11) as u8;
        let eta = self.danger(i, horizon, None);
        let mut action = 0;
        let mut route = 0;
        if eta[c] == SAFE && p.cooldown == 0 && self.can_plant(i, c) {
            let (crates, foes) = self.targets(i, c);
            if crates > 0 || foes > 0 {
                let bomb = Bomb {
                    cell: c as u8,
                    owner: i as u8,
                    fuse: FUSE,
                    range: p.range,
                };
                let forecast = self.danger(i, horizon, Some(bomb));
                route = self.route(i, &forecast, salt);
                if route != 0 && forecast[c] > 18 {
                    action = BOMB;
                    self.players[i].cooldown = [54, 33, 20][self.level as usize];
                } else {
                    route = 0;
                }
            }
        }
        if route == 0 {
            route = self.route(i, &eta, salt);
        }
        if route != 0 && self.level > 0 && p.dash == 0 && eta[c] < 32 {
            if let Some(n) = neighbor(c, route).and_then(|v| neighbor(v, route)) {
                if self.open(n) && eta[n] == SAFE {
                    action |= BURST;
                }
            }
        }
        self.players[i].route = route;
        if eta[c] == SAFE && action == 0 && self.level == 0 {
            self.players[i].wait = (salt % 5) as u8;
        }
        route | action
    }
}

#[no_mangle]
pub extern "C" fn rush_start(course: u8) {
    reset(1, 0, 1);
    rush::start(unsafe { &mut *state() }, course);
}

#[no_mangle]
pub extern "C" fn step(one: u8, two: u8, three: u8, four: u8) {
    let a = unsafe { &mut *state() };
    if a.reserved[0] != 0 && a.winner == -2 {
        ghost::record(a.tick, one);
    }
    simulate(a, [one, two, three, four]);
}

fn simulate(a: &mut Arena, inputs: [u8; 4]) {
    if a.winner != -2 {
        return;
    }
    a.tick += 1;
    if a.reserved[0] != 0 {
        rush::before(a);
    } else {
        a.collapse();
    }
    a.explode();
    for offset in 0..4 {
        let i = (a.tick as usize + offset) % 4;
        let p = &mut a.players[i];
        if p.alive == 0 {
            continue;
        }
        p.dash = p.dash.saturating_sub(1);
        p.invulnerable = p.invulnerable.saturating_sub(1);
        p.cooldown = p.cooldown.saturating_sub(1);
        a.hit(i);
        if a.players[i].alive == 0 {
            continue;
        }
        let bot = a.bots & (1 << i) != 0;
        let input = if bot { a.think(i) } else { inputs[i] };
        a.act(i, input, bot);
    }
    if a.reserved[0] != 0 {
        return rush::finish(a);
    }
    let mut survivors = a.players.iter().enumerate().filter(|(_, p)| p.alive != 0);
    a.winner = match (survivors.next(), survivors.next()) {
        (None, _) => -1,
        (Some((i, _)), None) => i as i8,
        _ => -2,
    };
}
