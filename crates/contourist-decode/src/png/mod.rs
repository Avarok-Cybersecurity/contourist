//! PNG samples to Jimp's RGBA: samples of fewer than 8 bits scale to 0..255, 16-bit samples
//! become round(v * 255 / 65535), a palette entry takes its tRNS alpha (255 without one), and a
//! grey or RGB pixel equal to the tRNS key becomes 0,0,0,0. Gamma and colour-space chunks are
//! ignored. The caller inflates the zlib stream between the two calls: Node has zlib built in.

use alloc::vec;
use alloc::vec::Vec;

mod crc;
mod file;
mod unfilter;

use crate::{Rgba, be16};
use file::{Color, File};

/// x and y of the first pixel, then the steps, of each interlace pass.
const ADAM7: [[usize; 4]; 7] = [
    [0, 0, 8, 8],
    [4, 0, 8, 8],
    [0, 4, 4, 8],
    [2, 0, 4, 4],
    [0, 2, 2, 4],
    [1, 0, 2, 2],
    [0, 1, 1, 2],
];
const WHOLE: [[usize; 4]; 1] = [[0, 0, 1, 1]];

/// The RGBA of a larger image would not fit beside its input in 32-bit memory.
const MAX_PIXELS: usize = 1 << 28;

/// The compressed stream of a PNG, and how many bytes it must inflate to.
pub struct Compressed {
    pub stream: Vec<u8>,
    pub inflated_len: usize,
}

fn passes(file: &File) -> impl Iterator<Item = (usize, usize, [usize; 4])> {
    let all: &[[usize; 4]] = if file.interlaced { &ADAM7 } else { &WHOLE };
    let (w, h) = (file.width, file.height);
    all.iter().filter_map(move |&[x0, y0, dx, dy]| {
        let size = (
            w.saturating_sub(x0).div_ceil(dx),
            h.saturating_sub(y0).div_ceil(dy),
        );
        (size.0 > 0 && size.1 > 0).then_some((size.0, size.1, [x0, y0, dx, dy]))
    })
}

fn inflated_len(file: &File) -> usize {
    passes(file)
        .map(|(w, h, _)| h * (1 + file.row_bytes(w)))
        .sum()
}

fn parse(bytes: &[u8]) -> Option<File<'_>> {
    let small = |f: &File| {
        f.width
            .checked_mul(f.height)
            .is_some_and(|n| n <= MAX_PIXELS)
    };
    File::parse(bytes).filter(small)
}

/// The zlib stream of the PNG `bytes`, or `None` when the file is not one read here.
pub fn compressed(bytes: &[u8]) -> Option<Compressed> {
    let file = parse(bytes)?;
    Some(Compressed {
        stream: file.data.concat(),
        inflated_len: inflated_len(&file),
    })
}

/// The pixels of the PNG `bytes`, whose inflated stream is `inflated`.
pub fn pixels(bytes: &[u8], mut inflated: Vec<u8>) -> Option<Rgba> {
    let file = parse(bytes)?;
    if inflated.len() != inflated_len(&file) {
        return None;
    }
    let channels = file.color.channels();
    let bpp = (channels * file.depth).div_ceil(8);
    let mut data = vec![0u8; file.width * file.height * 4];
    let painter = Painter::new(&file)?;
    let mut samples = vec![0u16; file.width * channels];
    let mut rest = inflated.as_mut_slice();
    for (w, h, [x0, y0, dx, dy]) in passes(&file) {
        let line = 1 + file.row_bytes(w);
        let (pass, after) = rest.split_at_mut(h * line);
        rest = after;
        unfilter::unfilter(pass, line, bpp)?;
        let samples = &mut samples[..w * channels];
        for (y, row) in pass.chunks_exact(line).enumerate() {
            unpack(&row[1..], file.depth, samples);
            let out = &mut data[4 * ((y0 + y * dy) * file.width + x0)..];
            painter.paint(samples, out.chunks_mut(4 * dx))?;
        }
    }
    Some(Rgba {
        width: file.width as u32,
        height: file.height as u32,
        data,
    })
}

fn unpack(row: &[u8], depth: usize, samples: &mut [u16]) {
    match depth {
        16 => {
            for (s, b) in samples.iter_mut().zip(row.as_chunks::<2>().0) {
                *s = u16::from_be_bytes(*b);
            }
        }
        8 => {
            for (s, b) in samples.iter_mut().zip(row) {
                *s = u16::from(*b);
            }
        }
        d => {
            for (i, s) in samples.iter_mut().enumerate() {
                let bit = i * d;
                *s = u16::from(row[bit / 8] >> (8 - d - bit % 8)) & ((1 << d) - 1);
            }
        }
    }
}

struct Painter {
    color: Color,
    depth: usize,
    key: Option<[u16; 3]>,
    palette: Vec<[u8; 4]>,
}

impl Painter {
    fn new(file: &File) -> Option<Painter> {
        let trns = file.transparency;
        let key_at = |i: usize| trns.and_then(|t| be16(t, 2 * i)).map(|v| v as u16);
        let key = match file.color {
            Color::Grey => key_at(0).map(|v| [v; 3]),
            Color::Rgb => trns.and_then(|_| Some([key_at(0)?, key_at(1)?, key_at(2)?])),
            _ => None,
        };
        let mut palette = Vec::new();
        if file.color == Color::Palette {
            for (i, &[r, g, b]) in file.palette?.as_chunks::<3>().0.iter().enumerate() {
                let alpha = trns.and_then(|t| t.get(i)).copied();
                palette.push([r, g, b, alpha.unwrap_or(255)]);
            }
        }
        Some(Painter {
            color: file.color,
            depth: file.depth,
            key,
            palette,
        })
    }

    fn to8(&self, v: u16) -> u8 {
        match self.depth {
            // v * 255 / 65535 rounded to nearest; there are no ties, because 257 is odd.
            16 => ((u32::from(v) + 128) / 257) as u8,
            8 => v as u8,
            d => (v * 255 / ((1 << d) - 1)) as u8,
        }
    }

    /// Writes one row of samples; each item of `out` starts with the pixel it is for.
    fn paint<'o>(&self, samples: &[u16], out: impl Iterator<Item = &'o mut [u8]>) -> Option<()> {
        let opaque = |rgb: [u16; 3]| {
            if self.key == Some(rgb) {
                [0; 4]
            } else {
                let [r, g, b] = rgb.map(|v| self.to8(v));
                [r, g, b, 255]
            }
        };
        match self.color {
            Color::Grey => {
                for (px, &v) in out.zip(samples) {
                    px[..4].copy_from_slice(&opaque([v; 3]));
                }
            }
            Color::Rgb => {
                for (px, rgb) in out.zip(samples.as_chunks::<3>().0) {
                    px[..4].copy_from_slice(&opaque(*rgb));
                }
            }
            Color::GreyAlpha => {
                for (px, &[v, a]) in out.zip(samples.as_chunks::<2>().0) {
                    let v = self.to8(v);
                    px[..4].copy_from_slice(&[v, v, v, self.to8(a)]);
                }
            }
            Color::Rgba => {
                for (px, rgba) in out.zip(samples.as_chunks::<4>().0) {
                    px[..4].copy_from_slice(&rgba.map(|v| self.to8(v)));
                }
            }
            Color::Palette => {
                for (px, &i) in out.zip(samples) {
                    px[..4].copy_from_slice(self.palette.get(usize::from(i))?);
                }
            }
        }
        Some(())
    }
}
