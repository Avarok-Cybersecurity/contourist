//! Coefficients to samples. The transform is the one of Loeffler, Ligtenberg and Moschytz
//! ("Practical Fast 1-D DCT Algorithms with 11 Multiplications", ICASSP 1989) in fixed point.
//! T.81 leaves the rounding open, so the constants, shifts and order of operations here are
//! those of jpeg-js 0.4, the decoder inside Jimp 0.14: see THIRD-PARTY-NOTICES.md.

use core::num::Wrapping;

type W = Wrapping<i32>;

const fn w(v: i32) -> W {
    Wrapping(v)
}

/// cos and sin of pi/16, 3 pi/16 and 6 pi/16, the root of 2 and half of it, times 4096.
const COS1: W = w(4017);
const SIN1: W = w(799);
const COS3: W = w(3406);
const SIN3: W = w(2276);
const COS6: W = w(1567);
const SIN6: W = w(3784);
const SQRT2: W = w(5793);
const SQRT1_2: W = w(2896);

/// The fraction bits the two passes drop: rows keep four more than columns do.
struct Pass {
    flat: usize,
    even: usize,
    odd: usize,
}
const ROWS: Pass = Pass {
    flat: 10,
    even: 8,
    odd: 4,
};
const COLUMNS: Pass = Pass {
    flat: 14,
    even: 12,
    odd: 0,
};

fn round(v: W, bits: usize) -> W {
    (v + w(1 << (bits - 1))) >> bits
}

/// Half the sum and half the difference, both rounded up.
fn halves(a: W, b: W) -> (W, W) {
    ((a + b + w(1)) >> 1, (a - b + w(1)) >> 1)
}

/// One pass over the eight values of `p` at `at`, `at + step`, ...
#[inline(always)]
fn transform(p: &mut [W; 64], at: usize, step: usize, pass: &Pass) {
    let i = |k: usize| (at + k * step) & 63;
    let v: [W; 8] = core::array::from_fn(|k| p[i(k)]);
    if v[1..].iter().all(|&c| c.0 == 0) {
        let t = round(SQRT2 * v[0], pass.flat);
        (0..8).for_each(|k| p[i(k)] = t);
        return;
    }
    let (a0, a1) = halves(
        round(SQRT2 * v[0], pass.even),
        round(SQRT2 * v[4], pass.even),
    );
    let a3 = round(v[2] * SIN6 + v[6] * COS6, pass.even);
    let a2 = round(v[2] * COS6 - v[6] * SIN6, pass.even);
    let b4 = round(SQRT1_2 * (v[1] - v[7]), pass.even);
    let b7 = round(SQRT1_2 * (v[1] + v[7]), pass.even);
    let (c4, c6) = halves(b4, v[5] << pass.odd);
    let (c7, c5) = halves(b7, v[3] << pass.odd);

    let (e0, e3) = halves(a0, a3);
    let (e1, e2) = halves(a1, a2);
    let o7 = round(c4 * SIN3 + c7 * COS3, 12);
    let o4 = round(c4 * COS3 - c7 * SIN3, 12);
    let o6 = round(c5 * SIN1 + c6 * COS1, 12);
    let o5 = round(c5 * COS1 - c6 * SIN1, 12);

    for (k, (e, o)) in [(e0, o7), (e1, o6), (e2, o5), (e3, o4)]
        .into_iter()
        .enumerate()
    {
        p[i(k)] = e + o;
        p[i(7 - k)] = e - o;
    }
}

/// Dequantises one block and writes its 8 x 8 samples to `out`, whose rows are `stride` apart.
pub fn block(coefficients: &[i16; 64], quantisers: &[i32; 64], out: &mut [u8], stride: usize) {
    let mut p: [W; 64] = core::array::from_fn(|i| w(i32::from(coefficients[i])) * w(quantisers[i]));
    for row in 0..8 {
        transform(&mut p, 8 * row, 1, &ROWS);
    }
    for column in 0..8 {
        transform(&mut p, column, 8, &COLUMNS);
    }
    for (line, values) in out.chunks_mut(stride).zip(p.as_chunks::<8>().0) {
        for (sample, &v) in line.iter_mut().zip(values) {
            *sample = (w(128) + ((v + w(8)) >> 4)).0.clamp(0, 255) as u8;
        }
    }
}
