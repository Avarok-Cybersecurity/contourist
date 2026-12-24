//! contourist-decode: PNG (and, where verified, JPEG) bytes to RGBA with exactly the pixels Jimp
//! 0.14 produces. Anything outside the verified set returns `None`, and the JavaScript layer
//! hands the file to Jimp instead, so a fast path can never change a result.
#![forbid(unsafe_code)]

pub mod png_chunks;
pub mod png_pixels;

/// An RGBA image, 4 bytes a pixel, rows top to bottom.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rgba {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

pub use png_pixels::decode_png;
