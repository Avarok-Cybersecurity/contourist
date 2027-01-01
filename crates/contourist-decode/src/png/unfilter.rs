//! Undoes the per-row filters of a PNG in place (PNG specification, section 9).

use alloc::vec;

/// `pass` is rows of `line` bytes, each led by its filter type. `bpp` is the distance in bytes
/// to the pixel on the left. `None` for an unknown filter type.
pub fn unfilter(pass: &mut [u8], line: usize, bpp: usize) -> Option<()> {
    let zero = vec![0u8; line];
    let mut above: &[u8] = &zero[1..];
    for row in pass.chunks_exact_mut(line) {
        let (filter, row) = row.split_first_mut()?;
        match *filter {
            0 => {}
            1 => sub(row, bpp),
            2 => row
                .iter_mut()
                .zip(above)
                .for_each(|(v, &b)| *v = v.wrapping_add(b)),
            3 => with_left(row, above, bpp, |a, b, _| {
                ((u16::from(a) + u16::from(b)) / 2) as u8
            }),
            4 => with_left(row, above, bpp, paeth),
            _ => return None,
        }
        above = row;
    }
    Some(())
}

fn sub(row: &mut [u8], bpp: usize) {
    for i in bpp..row.len() {
        row[i] = row[i].wrapping_add(row[i - bpp]);
    }
}

/// Adds `predict(left, above, above-left)` to every byte, where pixels off the row are 0.
fn with_left(row: &mut [u8], above: &[u8], bpp: usize, predict: impl Fn(u8, u8, u8) -> u8) {
    match bpp {
        1 => pixels::<1>(row, above, predict),
        2 => pixels::<2>(row, above, predict),
        3 => pixels::<3>(row, above, predict),
        4 => pixels::<4>(row, above, predict),
        6 => pixels::<6>(row, above, predict),
        _ => pixels::<8>(row, above, predict),
    }
}

fn pixels<const N: usize>(row: &mut [u8], above: &[u8], predict: impl Fn(u8, u8, u8) -> u8) {
    let (mut left, mut corner) = ([0u8; N], [0u8; N]);
    for (px, up) in row
        .as_chunks_mut::<N>()
        .0
        .iter_mut()
        .zip(above.as_chunks::<N>().0)
    {
        for c in 0..N {
            px[c] = px[c].wrapping_add(predict(left[c], up[c], corner[c]));
        }
        (left, corner) = (*px, *up);
    }
}

fn paeth(a: u8, b: u8, c: u8) -> u8 {
    let (x, y, z) = (i16::from(a), i16::from(b), i16::from(c));
    let (pa, pb, pc) = ((y - z).abs(), (x - z).abs(), (x + y - 2 * z).abs());
    if pa <= pb && pa <= pc {
        a
    } else if pb <= pc {
        b
    } else {
        c
    }
}
