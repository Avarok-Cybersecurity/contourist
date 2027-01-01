//! The entropy-coded bits of a scan, and Huffman codes (ITU T.81, annex C and F.2.2).

use alloc::vec::Vec;

/// Codes up to this many bits are found in one step.
const FAST: u32 = 9;

pub struct Table {
    /// `length << 8 | value` by the next `FAST` bits; 0 where the code is longer.
    fast: [u16; 1 << FAST],
    /// For each length: one past the last code, and what to add to a code to index `values`.
    limit: [i32; 17],
    offset: [i32; 17],
    values: Vec<u8>,
}

impl Table {
    /// From the number of codes of each length. `None` when there are more codes than bits allow.
    pub fn new(counts: &[u8; 16], values: &[u8]) -> Option<Table> {
        let mut table = Table {
            fast: [0; 1 << FAST],
            limit: [0; 17],
            offset: [0; 17],
            values: values.to_vec(),
        };
        let (mut code, mut next) = (0i32, 0i32);
        for len in 1..=16u32 {
            let count = i32::from(counts[len as usize - 1]);
            table.offset[len as usize] = next - code;
            if len <= FAST {
                for i in 0..count {
                    let value = u16::from(*values.get((next + i) as usize)?);
                    let first = ((code + i) as usize) << (FAST - len);
                    let same = table.fast.get_mut(first..first + (1 << (FAST - len)))?;
                    same.fill((len as u16) << 8 | value);
                }
            }
            code += count;
            next += count;
            if code > 1 << len {
                return None;
            }
            table.limit[len as usize] = code;
            code <<= 1;
        }
        (next as usize == values.len()).then_some(table)
    }
}

pub struct Bits<'a> {
    data: &'a [u8],
    at: usize,
    held: u64,
    count: u32,
}

impl<'a> Bits<'a> {
    pub fn new(data: &'a [u8], at: usize) -> Bits<'a> {
        Bits {
            data,
            at,
            held: 0,
            count: 0,
        }
    }

    /// Takes whole bytes in until there is no room, stopping at a marker.
    #[inline]
    fn fill(&mut self) {
        while self.count <= 56 {
            let Some(&byte) = self.data.get(self.at) else {
                return;
            };
            self.at += 1;
            if byte == 0xff {
                if self.data.get(self.at) != Some(&0) {
                    self.at -= 1;
                    return;
                }
                self.at += 1;
            }
            self.held = self.held << 8 | u64::from(byte);
            self.count += 8;
        }
    }

    /// The next `n` bits (at most 16), or `None` when a marker or the end comes first.
    #[inline]
    pub fn take(&mut self, n: u32) -> Option<i32> {
        if self.count < n {
            self.fill();
            if self.count < n {
                return None;
            }
        }
        self.count -= n;
        Some((self.held >> self.count) as i32 & ((1 << n) - 1))
    }

    /// A number of `n` bits (1 to 15) in the signed form of T.81, F.1.2.1.
    #[inline]
    pub fn signed(&mut self, n: u32) -> Option<i32> {
        let v = self.take(n)?;
        Some(if v < 1 << (n - 1) {
            v - (1 << n) + 1
        } else {
            v
        })
    }

    #[inline]
    pub fn symbol(&mut self, table: &Table) -> Option<u8> {
        if self.count < 16 {
            self.fill();
        }
        // Zeros stand in for bits past the end; the length check below rejects using them.
        let window = match self.count.checked_sub(16) {
            Some(spare) => (self.held >> spare) as u32 & 0xffff,
            None => (self.held << (16 - self.count)) as u32 & 0xffff,
        };
        let entry = table.fast[(window >> (16 - FAST)) as usize];
        if entry != 0 {
            self.count = self.count.checked_sub(u32::from(entry >> 8))?;
            return Some(entry as u8);
        }
        for len in FAST + 1..=16 {
            let code = (window >> (16 - len)) as i32;
            if code < table.limit[len as usize] {
                self.count = self.count.checked_sub(len)?;
                let index = code + table.offset[len as usize];
                return table.values.get(index as usize).copied();
            }
        }
        None
    }

    /// Where the next marker is, when fewer than 8 bits are left before it.
    pub fn marker(mut self) -> Option<usize> {
        self.fill();
        (self.count < 8 && self.data.get(self.at) == Some(&0xff)).then_some(self.at)
    }

    /// Where the next marker is, whatever lies before it.
    pub fn skip_to_marker(self) -> Option<usize> {
        let rest = self.data.get(self.at..)?;
        let found = rest.windows(2).position(|w| w[0] == 0xff && w[1] != 0)?;
        Some(self.at + found)
    }
}
