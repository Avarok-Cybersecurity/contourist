//! JPEG files to RGBA: baseline, extended and progressive Huffman-coded images of 8-bit samples
//! (ITU T.81), turned as their EXIF orientation says. Damaged and unusual files give `None`.

use alloc::vec;
use alloc::vec::Vec;

mod color;
mod frame;
mod huffman;
mod idct;
mod orient;
mod scan;

use crate::{Rgba, be16, exif};
use color::{Model, Plane};
use frame::{Component, Frame};
use huffman::Table;
use scan::{Band, Mode, Part};

/// Where the coefficient sent as number k belongs in the block (T.81, figure A.6).
const ZIGZAG: [usize; 64] = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20,
    13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59,
    52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

#[derive(Default)]
struct Decoder {
    frame: Option<Frame>,
    quantisers: [Option<[i32; 64]>; 4],
    dc: [Option<Table>; 4],
    ac: [Option<Table>; 4],
    restart_interval: usize,
    /// The colour transform an Adobe segment names; `None` without such a segment.
    adobe: Option<u8>,
}

/// Decodes `bytes`, or `None` when the file is not one read here.
pub fn decode(bytes: &[u8]) -> Option<Rgba> {
    let orientation = exif::orientation(bytes)?;
    let mut decoder = Decoder::default();
    decoder.parse(bytes)?;
    Some(orient::turn(decoder.image()?, orientation))
}

impl Decoder {
    fn parse(&mut self, bytes: &[u8]) -> Option<()> {
        if be16(bytes, 0)? != 0xffd8 {
            return None;
        }
        let mut at = 2;
        loop {
            while bytes.get(at..at + 2)? == [0xff, 0xff] {
                at += 1;
            }
            let marker = be16(bytes, at)?;
            if marker == 0xffd9 {
                return Some(());
            }
            let len = be16(bytes, at + 2)?;
            let body = bytes.get(at + 4..at + 2 + len)?;
            at += 2 + len;
            match marker {
                0xffdb => self.read_quantisers(body)?,
                0xffc4 => self.read_huffman(body)?,
                0xffc0..=0xffc2 if self.frame.is_none() => {
                    self.frame = Some(Frame::new(body, marker == 0xffc2)?);
                }
                0xffdd => self.restart_interval = be16(body, 0)?,
                0xffda => at = self.read_scan(bytes, body, at)?,
                0xffee if body.starts_with(b"Adobe\0") => self.adobe = Some(*body.get(11)?),
                0xffe0..=0xffef | 0xfffe => {}
                _ => return None,
            }
        }
    }

    fn read_quantisers(&mut self, mut body: &[u8]) -> Option<()> {
        while let Some((&spec, rest)) = body.split_first() {
            let bytes = match spec >> 4 {
                0 => 1,
                1 => 2,
                _ => return None,
            };
            let values = rest.get(..64 * bytes)?;
            let mut table = [0; 64];
            for (value, &place) in values.chunks_exact(bytes).zip(&ZIGZAG) {
                table[place] = value.iter().fold(0, |n, &b| n << 8 | i32::from(b));
            }
            *self.quantisers.get_mut(usize::from(spec & 15))? = Some(table);
            body = &rest[64 * bytes..];
        }
        Some(())
    }

    fn read_huffman(&mut self, mut body: &[u8]) -> Option<()> {
        while let Some((&spec, rest)) = body.split_first() {
            let (counts, rest) = rest.split_first_chunk::<16>()?;
            let total = counts.iter().map(|&c| usize::from(c)).sum();
            let tables = match spec >> 4 {
                0 => &mut self.dc,
                1 => &mut self.ac,
                _ => return None,
            };
            let table = Table::new(counts, rest.get(..total)?)?;
            *tables.get_mut(usize::from(spec & 15))? = Some(table);
            body = &rest[total..];
        }
        Some(())
    }

    fn read_scan(&mut self, bytes: &[u8], body: &[u8], at: usize) -> Option<usize> {
        let frame = self.frame.as_mut()?;
        let (&count, rest) = body.split_first()?;
        let (specs, rest) = rest.split_at_checked(2 * usize::from(count))?;
        let &[from, to, precision] = rest else {
            return None;
        };
        let mut parts: Vec<Part> = Vec::new();
        for &[id, tables] in specs.as_chunks::<2>().0 {
            let component = frame.components.iter().position(|c| c.id == id)?;
            if parts.iter().any(|p| p.component == component) {
                return None;
            }
            parts.push(Part {
                component,
                dc: self
                    .dc
                    .get(usize::from(tables >> 4))
                    .and_then(Option::as_ref),
                ac: self
                    .ac
                    .get(usize::from(tables & 15))
                    .and_then(Option::as_ref),
            });
        }
        let (high, low) = (precision >> 4, u32::from(precision & 15));
        let (first, last) = (usize::from(from), usize::from(to));
        let mode = match (frame.progressive, from, high) {
            _ if parts.is_empty() || low > 13 => return None,
            (false, ..) => Mode::Baseline,
            (true, 0, _) if to != 0 => return None,
            (true, 0, 0) => Mode::DcFirst { low },
            (true, 0, _) => Mode::DcRefine { low },
            _ if parts.len() != 1 || last > 63 || first > last => return None,
            (true, _, 0) => Mode::AcFirst(Band {
                from: first,
                to: last,
                low,
            }),
            (true, _, _) => Mode::AcRefine(Band {
                from: first,
                to: last,
                low,
            }),
        };
        frame.layout.restart_interval = self.restart_interval;
        scan::decode(
            bytes,
            at,
            &mut frame.components,
            &parts,
            mode,
            &frame.layout,
        )
    }

    fn image(self) -> Option<Rgba> {
        let frame = self.frame?;
        let model = match (frame.components.len(), self.adobe) {
            (1, _) => Model::Grey,
            (3, _) => Model::YCbCr,
            (_, Some(0)) => Model::Cmyk,
            (_, Some(_)) => Model::Ycck,
            (_, None) => return None,
        };
        let mut planes = Vec::new();
        for c in &frame.components {
            let quantisers = self.quantisers.get(c.quantiser)?.as_ref()?;
            let stride = 8 * c.columns;
            let mut samples = vec![0u8; stride * 8 * c.rows];
            for (row, lines) in samples.chunks_exact_mut(8 * stride).enumerate() {
                let blocks = &c.blocks[row * c.stored_columns..][..c.columns];
                for (column, block) in blocks.iter().enumerate() {
                    idct::block(block, quantisers, &mut lines[8 * column..], stride);
                }
            }
            planes.push(Plane {
                samples,
                stride,
                scale_x: c.h as f64 / frame.max_h as f64,
                scale_y: c.v as f64 / frame.max_v as f64,
            });
        }
        Some(Rgba {
            width: frame.width as u32,
            height: frame.height as u32,
            data: color::rgba(&planes, model, frame.width, frame.height),
        })
    }
}
