//! Component planes to RGBA: nearest-sample upsampling and the JFIF and Adobe colour models.
//! The coefficients, the use of 64-bit floating point and the truncation are those of jpeg-js
//! 0.4, the decoder inside Jimp 0.14: see THIRD-PARTY-NOTICES.md.

use alloc::vec;
use alloc::vec::Vec;

/// The samples of one component, at its own resolution.
pub struct Plane {
    pub samples: Vec<u8>,
    pub stride: usize,
    /// Samples per pixel, at most 1.
    pub scale_x: f64,
    pub scale_y: f64,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Model {
    Grey,
    YCbCr,
    /// Four inks, stored inverted as Adobe's software does.
    Cmyk,
    /// The same, with the first three as YCbCr.
    Ycck,
}

fn clamp(v: f64) -> f64 {
    v.clamp(0.0, 255.0)
}

fn rgb([y, cb, cr]: [u8; 3]) -> [f64; 3] {
    let (y, cb, cr) = (f64::from(y), f64::from(cb) - 128.0, f64::from(cr) - 128.0);
    [
        clamp(y + 1.402 * cr),
        clamp(y - 0.3441363 * cb - 0.71413636 * cr),
        clamp(y + 1.772 * cb),
    ]
}

/// An RGB value from an inverted ink and inverted black.
fn from_ink(ink: u8, black: u8) -> u8 {
    let (ink, black) = (f64::from(ink), f64::from(black));
    (255.0 - clamp(ink * (1.0 - black / 255.0) + black)) as u8
}

pub fn rgba(planes: &[Plane], model: Model, width: usize, height: usize) -> Vec<u8> {
    let columns: Vec<Vec<usize>> = planes
        .iter()
        .map(|p| {
            (0..width)
                .map(|x| (x as f64 * p.scale_x) as usize)
                .collect()
        })
        .collect();
    let mut data = vec![255u8; width * height * 4];
    for (y, out) in data.chunks_exact_mut(4 * width).enumerate() {
        let row = |i: usize| {
            let start = (y as f64 * planes[i].scale_y) as usize * planes[i].stride;
            &planes[i].samples[start..start + planes[i].stride]
        };
        let out = out.as_chunks_mut::<4>().0.iter_mut();
        match model {
            Model::Grey => {
                let (line, at) = (row(0), &columns[0]);
                for (px, &x) in out.zip(at) {
                    px[..3].fill(line[x]);
                }
            }
            Model::YCbCr => {
                let lines = [row(0), row(1), row(2)];
                for (px, x) in out.zip(0..width) {
                    let ycc = core::array::from_fn(|i| lines[i][columns[i][x]]);
                    px[..3].copy_from_slice(&rgb(ycc).map(|v| v as u8));
                }
            }
            Model::Cmyk | Model::Ycck => {
                let lines = [row(0), row(1), row(2), row(3)];
                for (px, x) in out.zip(0..width) {
                    let [a, b, c, k]: [u8; 4] = core::array::from_fn(|i| lines[i][columns[i][x]]);
                    let inks = if model == Model::Ycck {
                        // Twice taken from 255, as the original does, before it is truncated.
                        rgb([a, b, c]).map(|v| (255.0 - (255.0 - v)) as u8)
                    } else {
                        [a, b, c].map(|v| 255 - v)
                    };
                    let black = 255 - k;
                    px[..3].copy_from_slice(&inks.map(|ink| from_ink(ink, black)));
                }
            }
        }
    }
    data
}
