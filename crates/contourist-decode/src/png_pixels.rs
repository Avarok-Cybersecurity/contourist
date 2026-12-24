//! PNG samples to Jimp's RGBA: samples of fewer than 8 bits scale to 0..255, 16-bit samples
//! become round(v * 255 / 65535), a palette entry takes its tRNS alpha (255 without one), and a
//! grey or RGB pixel equal to the tRNS key becomes 0,0,0,0. Gamma and colour-space chunks are
//! ignored.

use crate::Rgba;
use crate::png_chunks::{chunk_data, is_plain_png};
use png::{BitDepth, ColorType, Decoder, Limits, Transformations};
use std::io::Cursor;

/// Decodes `bytes`, or `None` when the file is not one the fast path is verified on.
pub fn decode_png(bytes: &[u8]) -> Option<Rgba> {
    if !is_plain_png(bytes) {
        return None;
    }
    let mut decoder = Decoder::new_with_limits(Cursor::new(bytes), Limits { bytes: usize::MAX });
    decoder.set_transformations(Transformations::IDENTITY);
    let mut reader = decoder.read_info().ok()?;
    let mut raw = vec![0u8; reader.output_buffer_size()?];
    let frame = reader.next_frame(&mut raw).ok()?;
    let info = reader.info();
    let (w, h) = (frame.width as usize, frame.height as usize);
    let depth = match frame.bit_depth {
        BitDepth::One => 1,
        BitDepth::Two => 2,
        BitDepth::Four => 4,
        BitDepth::Eight => 8,
        BitDepth::Sixteen => 16,
    };
    let channels = match frame.color_type {
        ColorType::Grayscale | ColorType::Indexed => 1,
        ColorType::GrayscaleAlpha => 2,
        ColorType::Rgb => 3,
        ColorType::Rgba => 4,
    };
    let samples = Samples {
        raw: &raw,
        line: frame.line_size,
        depth,
        channels,
    };
    let to8 = |v: u32| -> u8 {
        match depth {
            16 => ((v * 255) as f64 / 65535.0).round() as u8,
            8 => v as u8,
            d => (v * 255 / ((1 << d) - 1)) as u8,
        }
    };
    let trns = chunk_data(bytes, b"tRNS");
    let key: Option<Vec<u32>> = match frame.color_type {
        ColorType::Grayscale | ColorType::Rgb => trns.map(|t| {
            t.as_chunks::<2>()
                .0
                .iter()
                .map(|p| u32::from(u16::from_be_bytes(*p)))
                .collect()
        }),
        _ => None,
    };
    let palette = info.palette.as_deref();
    let alpha = match frame.color_type {
        ColorType::Indexed => trns,
        _ => None,
    };
    let mut data = vec![0u8; w * h * 4];
    let mut px = [0u32; 4];
    for y in 0..h {
        for x in 0..w {
            for (c, slot) in px.iter_mut().enumerate().take(channels) {
                *slot = samples.get(y, x, c);
            }
            let out = &mut data[4 * (y * w + x)..4 * (y * w + x) + 4];
            if key
                .as_deref()
                .is_some_and(|k| k.len() == channels && k == &px[..channels])
            {
                continue;
            }
            match frame.color_type {
                ColorType::Grayscale => {
                    out.copy_from_slice(&[to8(px[0]), to8(px[0]), to8(px[0]), 255])
                }
                ColorType::GrayscaleAlpha => {
                    out.copy_from_slice(&[to8(px[0]), to8(px[0]), to8(px[0]), to8(px[1])])
                }
                ColorType::Rgb => out.copy_from_slice(&[to8(px[0]), to8(px[1]), to8(px[2]), 255]),
                ColorType::Rgba => {
                    out.copy_from_slice(&[to8(px[0]), to8(px[1]), to8(px[2]), to8(px[3])])
                }
                ColorType::Indexed => {
                    let i = px[0] as usize;
                    let rgb = palette?.get(3 * i..3 * i + 3)?;
                    let a = alpha.and_then(|t| t.get(i)).copied().unwrap_or(255);
                    out.copy_from_slice(&[rgb[0], rgb[1], rgb[2], a]);
                }
            }
        }
    }
    Some(Rgba {
        width: frame.width,
        height: frame.height,
        data,
    })
}

struct Samples<'a> {
    raw: &'a [u8],
    line: usize,
    depth: usize,
    channels: usize,
}

impl Samples<'_> {
    fn get(&self, y: usize, x: usize, c: usize) -> u32 {
        let row = &self.raw[y * self.line..];
        let k = x * self.channels + c;
        match self.depth {
            16 => u32::from(u16::from_be_bytes([row[2 * k], row[2 * k + 1]])),
            8 => u32::from(row[k]),
            d => {
                let bit = k * d;
                u32::from((row[bit / 8] >> (8 - d - bit % 8)) & ((1 << d) - 1) as u8)
            }
        }
    }
}
