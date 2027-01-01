//! Path decomposition: closed boundary paths between foreground and background, found in scan
//! order, each removed from the working bitmap by inverting its interior.

use crate::bitmap::Bitmap;
use alloc::vec::Vec;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TurnPolicy {
    Black,
    White,
    Left,
    Right,
    Minority,
    Majority,
}

/// A closed path along pixel edges. `pts[k]` is the k-th vertex; the path returns to `pts[0]`.
#[derive(Clone, Debug)]
pub struct Path {
    pub pts: Vec<(i64, i64)>,
    pub area: i64,
}

#[derive(Debug, PartialEq, Eq)]
pub struct UnclosedPath;

/// All paths of `original`, in the order found, without those of area `<= turd_size`.
pub fn decompose(
    original: &Bitmap,
    policy: TurnPolicy,
    turd_size: f64,
) -> Result<Vec<Path>, UnclosedPath> {
    let mut work = original.clone();
    let mut paths = Vec::new();
    let mut cursor = 0;
    while let Some(i) = work.next_set(cursor) {
        let (x, y) = (i % work.w, i / work.w);
        let path = find_path(&work, x, y, policy)?;
        invert_interior(&mut work, &path);
        // A NaN size keeps every path, as a failed `area <= turdSize` comparison does.
        if turd_size.is_nan() || path.area as f64 > turd_size {
            paths.push(path);
        }
        cursor = i;
    }
    Ok(paths)
}

fn find_path(bm: &Bitmap, x0: i64, y0: i64, policy: TurnPolicy) -> Result<Path, UnclosedPath> {
    let limit = 4 * (bm.w + 2) * (bm.h + 2);
    let (mut x, mut y) = (x0, y0);
    let (mut dx, mut dy) = (0i64, 1i64);
    let mut pts = Vec::new();
    let mut area = 0i64;
    loop {
        pts.push((x, y));
        if pts.len() as i64 > limit {
            return Err(UnclosedPath);
        }
        x += dx;
        y += dy;
        area += y * dx;
        if x == x0 && y == y0 {
            break;
        }
        let ahead_left = bm.get(x + (dx + dy - 1) / 2, y + (dy - dx - 1) / 2);
        let ahead_right = bm.get(x + (dx - dy - 1) / 2, y + (dy + dx - 1) / 2);
        let turn_right = match (ahead_left, ahead_right) {
            (true, false) => continue,
            (false, false) => false,
            (true, true) => true,
            (false, true) => joins(bm, x, y, policy),
        };
        (dx, dy) = if turn_right { (-dy, dx) } else { (dy, -dx) };
    }
    Ok(Path { pts, area })
}

/// Whether the turn policy joins the two foreground pixels meeting diagonally at `(x, y)`.
fn joins(bm: &Bitmap, x: i64, y: i64, policy: TurnPolicy) -> bool {
    match policy {
        TurnPolicy::Right | TurnPolicy::Black => true,
        TurnPolicy::Left | TurnPolicy::White => false,
        TurnPolicy::Majority => foreground_majority(bm, x, y),
        TurnPolicy::Minority => !foreground_majority(bm, x, y),
    }
}

/// Counts the square rings of radius 2, 3 and 4 around the corner `(x, y)`; the first ring
/// that is not balanced decides.
fn foreground_majority(bm: &Bitmap, x: i64, y: i64) -> bool {
    for r in 2..=4i64 {
        let mut balance = 0i64;
        for i in -r..r {
            for j in -r..r {
                if i == -r || i == r - 1 || j == -r || j == r - 1 {
                    balance += if bm.get(x + i, y + j) { 1 } else { -1 };
                }
            }
        }
        if balance != 0 {
            return balance > 0;
        }
    }
    false
}

/// Inverts every pixel inside `path`: each vertical edge flips its row from the edge to the
/// path's start column, and the parity of the flips leaves exactly the interior inverted.
fn invert_interior(bm: &mut Bitmap, path: &Path) {
    let x_ref = path.pts[0].0;
    let n = path.pts.len();
    for k in 0..n {
        let (x, y) = path.pts[k];
        let (_, y1) = path.pts[(k + 1) % n];
        if y1 != y {
            bm.flip_row_span(y.min(y1), x, x_ref);
        }
    }
}
