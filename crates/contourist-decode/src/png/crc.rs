//! CRC-32 as PNG uses it (ISO 3309, reflected 0xEDB88320), eight bytes at a time.

const TABLES: [[u32; 256]; 8] = tables();

const fn tables() -> [[u32; 256]; 8] {
    let mut t = [[0u32; 256]; 8];
    let mut n = 0;
    while n < 256 {
        let mut c = n as u32;
        let mut k = 0;
        while k < 8 {
            c = if c & 1 == 1 {
                0xedb8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
            k += 1;
        }
        t[0][n] = c;
        n += 1;
    }
    let mut i = 1;
    while i < 8 {
        let mut n = 0;
        while n < 256 {
            let c = t[i - 1][n];
            t[i][n] = t[0][(c & 255) as usize] ^ (c >> 8);
            n += 1;
        }
        i += 1;
    }
    t
}

pub fn crc32(bytes: &[u8]) -> u32 {
    let (blocks, rest) = bytes.as_chunks::<8>();
    let mut c = u32::MAX;
    for b in blocks {
        let x = (u64::from_le_bytes(*b) ^ u64::from(c)).to_le_bytes();
        c = 0;
        for (i, &byte) in x.iter().enumerate() {
            c ^= TABLES[7 - i][usize::from(byte)];
        }
    }
    for &byte in rest {
        c = TABLES[0][((c ^ u32::from(byte)) & 255) as usize] ^ (c >> 8);
    }
    !c
}

#[cfg(test)]
mod tests {
    use super::crc32;
    use alloc::vec::Vec;

    #[test]
    fn known_values() {
        assert_eq!(crc32(b""), 0);
        assert_eq!(crc32(b"123456789"), 0xcbf4_3926);
        assert_eq!(crc32(b"IEND"), 0xae42_6082);
    }

    #[test]
    fn every_length_agrees_with_one_byte_at_a_time() {
        let data: Vec<u8> = (0..40u8).map(|i| i.wrapping_mul(37)).collect();
        for n in 0..data.len() {
            let mut c = u32::MAX;
            for &b in &data[..n] {
                c = super::TABLES[0][((c ^ u32::from(b)) & 255) as usize] ^ (c >> 8);
            }
            assert_eq!(crc32(&data[..n]), !c, "length {n}");
        }
    }
}
