//! One scan: entropy-coded coefficients, baseline or progressive (ITU T.81, annexes F and G).
//! A stream that breaks the rules gives `None`.

use super::huffman::{Bits, Table};
use super::{Component, ZIGZAG};
use crate::be16;

/// The component of a scan and its tables.
pub struct Part<'t> {
    pub component: usize,
    pub dc: Option<&'t Table>,
    pub ac: Option<&'t Table>,
}

#[derive(Clone, Copy)]
pub enum Mode {
    Baseline,
    DcFirst { low: u32 },
    DcRefine { low: u32 },
    AcFirst(Band),
    AcRefine(Band),
}

/// The coefficients a progressive AC scan is about, and how many low bits it leaves out.
#[derive(Clone, Copy)]
pub struct Band {
    pub from: usize,
    pub to: usize,
    pub low: u32,
}

pub struct Layout {
    pub mcus_per_line: usize,
    pub mcus: usize,
    pub restart_interval: usize,
}

struct State<'a> {
    bits: Bits<'a>,
    mode: Mode,
    /// Blocks still covered by the last end-of-band run.
    run: u32,
}

/// Decodes the scan whose data starts at `at`, and returns where the next marker is.
pub fn decode(
    data: &[u8],
    mut at: usize,
    components: &mut [Component],
    parts: &[Part],
    mode: Mode,
    layout: &Layout,
) -> Option<usize> {
    let (total, spare_rows) = match parts {
        [one] => {
            let c = &components[one.component];
            (
                c.columns * c.rows,
                c.rows < c.blocks.len() / c.stored_columns,
            )
        }
        _ => (layout.mcus, false),
    };
    let interval = match layout.restart_interval {
        0 => total,
        // Jimp reads on past the end here, into rows stored only to fill the last MCUs.
        n if spare_rows && !total.is_multiple_of(n) => return None,
        n => n,
    };
    let mut mcu = 0;
    loop {
        let mut state = State {
            bits: Bits::new(data, at),
            mode,
            run: 0,
        };
        let mut predictions = [0i32; 4];
        let end = total.min(mcu + interval);
        if let [part] = parts {
            let c = &mut components[part.component];
            for n in mcu..end {
                let block = c.block(n / c.columns, n % c.columns)?;
                state.block(block, part, &mut predictions[0])?;
            }
        } else {
            for n in mcu..end {
                let (row, column) = (n / layout.mcus_per_line, n % layout.mcus_per_line);
                for (part, prediction) in parts.iter().zip(&mut predictions) {
                    let c = &mut components[part.component];
                    for y in 0..c.v {
                        for x in 0..c.h {
                            let block = c.block(row * c.v + y, column * c.h + x)?;
                            state.block(block, part, prediction)?;
                        }
                    }
                }
            }
        }
        mcu = end;
        if state.run != 0 {
            return None;
        }
        // Jimp forgives bytes after a scan, except in one case, where it has lost count.
        at = if mcu == total && (parts.len() > 1 || total.is_multiple_of(interval)) {
            state.bits.skip_to_marker()?
        } else {
            state.bits.marker()?
        };
        let restart = matches!(be16(data, at)?, 0xffd0..=0xffd7);
        if restart {
            at += 2;
        }
        if mcu == total {
            return Some(at);
        }
        if !restart {
            return None;
        }
    }
}

impl State<'_> {
    #[inline]
    fn block(&mut self, block: &mut [i16; 64], part: &Part, prediction: &mut i32) -> Option<()> {
        match self.mode {
            Mode::Baseline => {
                self.dc(block, part.dc?, prediction, 0)?;
                self.ac(block, part.ac?)
            }
            Mode::DcFirst { low } => self.dc(block, part.dc?, prediction, low),
            Mode::DcRefine { low } => {
                block[0] |= (self.bits.take(1)? << low) as i16;
                Some(())
            }
            Mode::AcFirst(band) => self.ac_first(block, part.ac?, band),
            Mode::AcRefine(band) => self.ac_refine(block, part.ac?, band),
        }
    }

    #[inline]
    fn dc(&mut self, out: &mut [i16; 64], table: &Table, last: &mut i32, low: u32) -> Option<()> {
        let size = self.bits.symbol(table)?;
        if size > 15 {
            return None;
        }
        if size > 0 {
            *last += self.bits.signed(u32::from(size))? << low;
        }
        out[0] = i16::try_from(*last).ok()?;
        Some(())
    }

    #[inline]
    fn ac(&mut self, block: &mut [i16; 64], table: &Table) -> Option<()> {
        let mut k = 1;
        while k < 64 {
            let symbol = self.bits.symbol(table)?;
            let (zeros, size) = (usize::from(symbol >> 4), u32::from(symbol & 15));
            if size == 0 {
                if zeros < 15 {
                    break;
                }
                k += 16;
                continue;
            }
            k += zeros;
            block[*ZIGZAG.get(k)?] = self.bits.signed(size)? as i16;
            k += 1;
        }
        Some(())
    }

    fn ac_first(&mut self, block: &mut [i16; 64], table: &Table, band: Band) -> Option<()> {
        let Band { from, to, low } = band;
        if self.run > 0 {
            self.run -= 1;
            return Some(());
        }
        let mut k = from;
        while k <= to {
            let symbol = self.bits.symbol(table)?;
            let (zeros, size) = (u32::from(symbol >> 4), u32::from(symbol & 15));
            if size == 0 {
                if zeros < 15 {
                    self.run = self.bits.take(zeros)? as u32 + (1 << zeros) - 1;
                    break;
                }
                k += 16;
                continue;
            }
            k += zeros as usize;
            if k > to {
                return None;
            }
            block[ZIGZAG[k]] = i16::try_from(self.bits.signed(size)? << low).ok()?;
            k += 1;
        }
        Some(())
    }

    fn ac_refine(&mut self, block: &mut [i16; 64], table: &Table, band: Band) -> Option<()> {
        let Band { from, to, low } = band;
        let mut k = from;
        while self.run == 0 && k <= to {
            let symbol = self.bits.symbol(table)?;
            let zeros = u32::from(symbol >> 4);
            let (skip, value) = match symbol & 15 {
                0 if zeros < 15 => {
                    self.run = self.bits.take(zeros)? as u32 + (1 << zeros);
                    break;
                }
                0 => (15, 0),
                1 => (zeros, self.bits.signed(1)? << low),
                _ => return None,
            };
            let place = self.correct(block, skip, Band { from: k, ..band })?;
            // The run of zeros must end inside the band.
            if place > to {
                return None;
            }
            block[ZIGZAG[place]] = value as i16;
            k = place + 1;
        }
        if self.run > 0 {
            self.correct(block, u32::MAX, Band { from: k, ..band })?;
            self.run -= 1;
        }
        Some(())
    }

    /// Reads one more bit for every coefficient that is not zero of the band, passing `skip`
    /// that are; returns where the next zero after them is, or one past the band.
    fn correct(&mut self, block: &mut [i16; 64], mut skip: u32, band: Band) -> Option<usize> {
        for k in band.from..=band.to {
            let c = &mut block[ZIGZAG[k]];
            if *c != 0 {
                let step = (self.bits.take(1)? << band.low) as i16;
                *c = c.checked_add(if *c < 0 { -step } else { step })?;
            } else if skip == 0 {
                return Some(k);
            } else {
                skip -= 1;
            }
        }
        Some(band.to + 1)
    }
}
