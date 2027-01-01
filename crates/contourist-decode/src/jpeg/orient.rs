//! Turns an image as its EXIF orientation says (EXIF 2.3, tag 274).

use crate::Rgba;
use alloc::vec::Vec;

pub fn turn(image: Rgba, orientation: u8) -> Rgba {
    if orientation < 2 {
        return image;
    }
    let (w, h) = (image.width as usize, image.height as usize);
    let source = image.data.as_chunks::<4>().0;
    let (width, height) = if orientation > 4 { (h, w) } else { (w, h) };
    let mut data = Vec::with_capacity(image.data.len());
    for y in 0..height {
        for x in 0..width {
            let (from_x, from_y) = match orientation {
                2 => (w - 1 - x, y),
                3 => (w - 1 - x, h - 1 - y),
                4 => (x, h - 1 - y),
                5 => (y, x),
                6 => (y, h - 1 - x),
                7 => (w - 1 - y, h - 1 - x),
                _ => (w - 1 - y, x),
            };
            data.extend_from_slice(&source[from_y * w + from_x]);
        }
    }
    Rgba {
        width: width as u32,
        height: height as u32,
        data,
    }
}
