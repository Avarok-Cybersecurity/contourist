//! The structure a PNG must have before it is decoded: a valid signature and header, whole
//! chunks with correct checksums in a valid order, and nothing after IEND.

use super::crc::crc32;
use crate::be32;
use alloc::vec::Vec;

const SIGNATURE: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];

/// An animated PNG; Jimp sees another file type in it and refuses it.
const ANIMATED: &[u8] = b"acTL";

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Color {
    Grey,
    Rgb,
    Palette,
    GreyAlpha,
    Rgba,
}

/// A PNG whose structure is sound; the slices point into the file.
pub struct File<'a> {
    pub width: usize,
    pub height: usize,
    pub depth: usize,
    pub color: Color,
    pub interlaced: bool,
    pub palette: Option<&'a [u8]>,
    pub transparency: Option<&'a [u8]>,
    pub data: Vec<&'a [u8]>,
}

impl Color {
    pub fn channels(self) -> usize {
        match self {
            Color::Grey | Color::Palette => 1,
            Color::GreyAlpha => 2,
            Color::Rgb => 3,
            Color::Rgba => 4,
        }
    }
}

fn header(body: &[u8]) -> Option<File<'static>> {
    let (w, h) = (be32(body, 0)?, be32(body, 4)?);
    let &[depth, color, 0, 0, interlace @ 0..=1] = body.get(8..)? else {
        return None;
    };
    let color = match (color, depth) {
        (0, 1 | 2 | 4 | 8 | 16) => Color::Grey,
        (2, 8 | 16) => Color::Rgb,
        (3, 1 | 2 | 4 | 8) => Color::Palette,
        (4, 8 | 16) => Color::GreyAlpha,
        (6, 8 | 16) => Color::Rgba,
        _ => return None,
    };
    if w == 0 || h == 0 {
        return None;
    }
    Some(File {
        width: w as usize,
        height: h as usize,
        depth: usize::from(depth),
        color,
        interlaced: interlace == 1,
        palette: None,
        transparency: None,
        data: Vec::new(),
    })
}

impl<'a> File<'a> {
    /// Reads the structure of `bytes`, or `None` when anything about it is unusual.
    pub fn parse(bytes: &'a [u8]) -> Option<File<'a>> {
        if bytes.get(..8)? != SIGNATURE {
            return None;
        }
        let mut file: Option<File<'a>> = None;
        let mut data_ended = false;
        let mut at = 8;
        loop {
            let len = be32(bytes, at)? as usize;
            let body_end = at.checked_add(8)?.checked_add(len)?;
            let typed = bytes.get(at + 4..body_end)?;
            if crc32(typed) != be32(bytes, body_end)? {
                return None;
            }
            let (kind, body) = typed.split_at(4);
            at = body_end + 4;
            let Some(f) = file.as_mut() else {
                if kind != b"IHDR" {
                    return None;
                }
                file = Some(header(body)?);
                continue;
            };
            if kind != b"IDAT" {
                data_ended = !f.data.is_empty();
            }
            match kind {
                b"IDAT" if !data_ended => f.data.push(body),
                b"PLTE" => f.set_palette(body)?,
                b"tRNS" => f.set_transparency(body)?,
                b"IEND" => {
                    let whole = at == bytes.len()
                        && !f.data.is_empty()
                        && (f.color != Color::Palette || f.palette.is_some());
                    return file.filter(|_| whole);
                }
                // Bit 5 of the first letter marks a chunk a reader may ignore.
                k if k[0] & 0x20 != 0 && k != ANIMATED => {}
                _ => return None,
            }
        }
    }

    fn set_palette(&mut self, body: &'a [u8]) -> Option<()> {
        let allowed = !matches!(self.color, Color::Grey | Color::GreyAlpha);
        let sound = !body.is_empty() && body.len() <= 768 && body.len().is_multiple_of(3);
        let first = self.palette.is_none() && self.transparency.is_none() && self.data.is_empty();
        (allowed && sound && first).then(|| self.palette = Some(body))
    }

    fn set_transparency(&mut self, body: &'a [u8]) -> Option<()> {
        let sound = match self.color {
            Color::Grey => body.len() == 2,
            Color::Rgb => body.len() == 6,
            Color::Palette => !body.is_empty() && body.len() <= self.palette?.len() / 3,
            Color::GreyAlpha | Color::Rgba => false,
        };
        let first = self.transparency.is_none() && self.data.is_empty();
        (sound && first).then(|| self.transparency = Some(body))
    }

    /// Bytes of one unfiltered row of `width` pixels.
    pub fn row_bytes(&self, width: usize) -> usize {
        // In 64 bits: the bits of a wide row do not fit the 32 of WebAssembly.
        let bits = width as u64 * (self.color.channels() * self.depth) as u64;
        bits.div_ceil(8) as usize
    }
}
