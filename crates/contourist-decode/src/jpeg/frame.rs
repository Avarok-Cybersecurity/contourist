//! The size of a JPEG, its components and the blocks they store (ITU T.81, annex A).

use super::scan::Layout;
use crate::be16;
use alloc::vec;
use alloc::vec::Vec;

/// Jimp refuses images above these two limits, and so they are not read here.
const MAX_PIXELS: usize = 100_000_000;
const MAX_MEMORY: usize = 512 << 20;

pub struct Component {
    pub id: u8,
    pub h: usize,
    pub v: usize,
    pub quantiser: usize,
    /// Blocks that hold samples of the image, then blocks stored: whole MCUs.
    pub columns: usize,
    pub rows: usize,
    pub stored_columns: usize,
    pub blocks: Vec<[i16; 64]>,
}

impl Component {
    #[inline]
    pub fn block(&mut self, row: usize, column: usize) -> Option<&mut [i16; 64]> {
        self.blocks.get_mut(row * self.stored_columns + column)
    }
}

pub struct Frame {
    pub width: usize,
    pub height: usize,
    pub progressive: bool,
    pub max_h: usize,
    pub max_v: usize,
    pub layout: Layout,
    pub components: Vec<Component>,
}

impl Frame {
    pub fn new(body: &[u8], progressive: bool) -> Option<Frame> {
        let &[8, _, _, _, _, count @ (1 | 3 | 4)] = body.get(..6)? else {
            return None;
        };
        let (height, width) = (be16(body, 1)?, be16(body, 3)?);
        let specs = body[6..].as_chunks::<3>().0;
        if specs.len() != usize::from(count) || body.len() != 6 + 3 * specs.len() {
            return None;
        }
        let sampling = |s: &[u8; 3]| (usize::from(s[1] >> 4), usize::from(s[1] & 15));
        let max_h = specs.iter().map(|s| sampling(s).0).max()?;
        let max_v = specs.iter().map(|s| sampling(s).1).max()?;
        if width == 0 || height == 0 || width * height > MAX_PIXELS {
            return None;
        }
        let mcus_per_line = width.div_ceil(8 * max_h.max(1));
        let mcus_per_column = height.div_ceil(8 * max_v.max(1));
        let mut memory = width * height * (specs.len() + 4);
        let mut components: Vec<Component> = Vec::new();
        for spec in specs {
            let (h, v) = sampling(spec);
            if !(1..=4).contains(&h) || !(1..=4).contains(&v) {
                return None;
            }
            if components.iter().any(|c| c.id == spec[0]) {
                return None;
            }
            let columns = (width.div_ceil(8) * h).div_ceil(max_h);
            let rows = (height.div_ceil(8) * v).div_ceil(max_v);
            let (stored_columns, stored_rows) = (mcus_per_line * h, mcus_per_column * v);
            memory += stored_columns * stored_rows * 256 + columns * rows * 64;
            if memory > MAX_MEMORY {
                return None;
            }
            components.push(Component {
                id: spec[0],
                h,
                v,
                quantiser: usize::from(spec[2]),
                columns,
                rows,
                stored_columns,
                blocks: vec![[0; 64]; stored_columns * stored_rows],
            });
        }
        Some(Frame {
            width,
            height,
            progressive,
            max_h,
            max_v,
            layout: Layout {
                mcus_per_line,
                mcus: mcus_per_line * mcus_per_column,
                restart_interval: 0,
            },
            components,
        })
    }
}
