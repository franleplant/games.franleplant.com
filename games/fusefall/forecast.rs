use super::*;

// Render data is derived on demand and excluded from network snapshots.
#[repr(C)]
pub struct Forecast {
    eta: [u8; N],
    direction: [i8; N],
}

static mut MAP: Forecast = Forecast {
    eta: [0; N],
    direction: [0; N],
};

#[no_mangle]
pub extern "C" fn forecast() -> *const Forecast {
    let a = unsafe { &*state() };
    let map = unsafe { &mut *(&raw mut MAP) };
    map.eta.fill(0);
    map.direction.fill(0);
    let mut pending = a.bombs;
    let mut tiles = a.tiles;
    let mut time = 0;
    while let Some(slot) = (0..pending.len())
        .filter(|&i| pending[i].fuse != 0)
        .min_by_key(|&i| pending[i].fuse)
    {
        let bomb = pending[slot];
        pending[slot].fuse = 0;
        if time != bomb.fuse {
            time = bomb.fuse;
            for (c, tile) in tiles.iter_mut().enumerate() {
                if a.warning[c] != 0 && a.warning[c] <= time {
                    *tile = VOID;
                } else if *tile == CRATE && map.eta[c] != 0 {
                    // All rays in a single tick see the same intact crates.
                    *tile = 0;
                }
            }
        }
        let origin = bomb.cell as usize;
        if tiles[origin] == VOID {
            continue;
        }
        blast(&tiles, bomb, |c| {
            if c == origin || map.eta[c] == 0 {
                map.eta[c] = time;
                let sign = (c as i16 - origin as i16).signum() as i8;
                map.direction[c] = if c / W == origin / W {
                    sign
                } else {
                    sign * W as i8
                };
            }
        });
        for other in &mut pending {
            let hit = map.eta[other.cell as usize];
            if hit > 0 && hit < other.fuse {
                other.fuse = hit;
            }
        }
    }
    map
}
