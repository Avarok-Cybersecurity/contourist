//! One bit per pixel, stored by linear index `y * w + x`.
//!
//! Lookups follow the reference's image-edge rule: rows outside the image, columns left of it
//! and columns more than one past its right edge are background, but the column just right of
//! the image (`x = w`) is read through its linear index, so it reads as the start of the next
//! row. Width-1 images use plain bounds instead (see docs/COMPAT.md): with the linear rule
//! their paths never close.

use alloc::vec;
use alloc::vec::Vec;

#[derive(Clone, Debug)]
pub struct Bitmap {
    pub w: i64,
    pub h: i64,
    words: Vec<u64>,
    wrap: bool,
}

impl Bitmap {
    /// Foreground where `fg(luminance)` holds.
    pub fn from_levels(levels: &[u8], w: usize, h: usize, fg: impl Fn(u8) -> bool) -> Self {
        let size = w * h;
        let mut words = vec![0u64; size.div_ceil(64)];
        for (i, &l) in levels[..size].iter().enumerate() {
            if fg(l) {
                words[i >> 6] |= 1u64 << (i & 63);
            }
        }
        Bitmap {
            w: w as i64,
            h: h as i64,
            words,
            wrap: w != 1,
        }
    }

    fn size(&self) -> i64 {
        self.w * self.h
    }

    pub fn get_index(&self, i: i64) -> bool {
        i >= 0 && i < self.size() && (self.words[(i >> 6) as usize] >> (i & 63)) & 1 == 1
    }

    pub fn get(&self, x: i64, y: i64) -> bool {
        if x < 0 || y < 0 || y >= self.h || x > self.w || (!self.wrap && x == self.w) {
            return false;
        }
        self.get_index(y * self.w + x)
    }

    /// The first foreground linear index at or after `from`.
    pub fn next_set(&self, from: i64) -> Option<i64> {
        let size = self.size();
        if from >= size {
            return None;
        }
        let mut wi = (from >> 6) as usize;
        let mut word = self.words[wi] & (!0u64 << (from & 63));
        loop {
            if word != 0 {
                let i = ((wi as i64) << 6) + i64::from(word.trailing_zeros());
                return (i < size).then_some(i);
            }
            wi += 1;
            if wi >= self.words.len() {
                return None;
            }
            word = self.words[wi];
        }
    }

    /// Inverts the pixels from `(x0, y)` up to but excluding `(x1, y)`, in either order, by
    /// linear index (so a span past the right edge continues on the next row).
    pub fn flip_row_span(&mut self, y: i64, x0: i64, x1: i64) {
        let (a, b) = if x0 <= x1 { (x0, x1) } else { (x1, x0) };
        let (a, b) = if self.wrap {
            (a, b)
        } else {
            (a.max(0), b.min(self.w))
        };
        self.flip_range((y * self.w + a).max(0), (y * self.w + b).min(self.size()));
    }

    fn flip_range(&mut self, a: i64, b: i64) {
        let mut i = a;
        while i < b {
            let wi = (i >> 6) as usize;
            let lo = i & 63;
            let span = (64 - lo).min(b - i);
            let mask = if span == 64 {
                !0u64
            } else {
                ((1u64 << span) - 1) << lo
            };
            self.words[wi] ^= mask;
            i += span;
        }
    }
}
