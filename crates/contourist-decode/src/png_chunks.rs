//! The structural check a PNG must pass before the fast path decodes it: a valid signature,
//! whole chunks with correct CRCs, only chunk types Jimp's decoder is known to treat as we do,
//! and nothing after IEND.

const SIGNATURE: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];

/// Chunk types the fast path accepts. Anything else (APNG's acTL, for one, which makes Jimp
/// see a different MIME type) sends the file to Jimp.
const KNOWN: [&[u8; 4]; 18] = [
    b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS", b"gAMA", b"cHRM", b"sRGB", b"iCCP", b"sBIT",
    b"bKGD", b"hIST", b"pHYs", b"sPLT", b"tIME", b"tEXt", b"zTXt", b"iTXt",
];

/// True when `bytes` is a well-formed PNG made only of known chunks.
pub fn is_plain_png(bytes: &[u8]) -> bool {
    if bytes.len() < SIGNATURE.len() || bytes[..8] != SIGNATURE {
        return false;
    }
    let mut at = 8;
    let mut first = true;
    while at + 12 <= bytes.len() {
        let len =
            u32::from_be_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]) as usize;
        let Some(end) = at.checked_add(12).and_then(|e| e.checked_add(len)) else {
            return false;
        };
        if end > bytes.len() {
            return false;
        }
        let kind: &[u8; 4] = bytes[at + 4..at + 8].try_into().unwrap_or(&[0; 4]);
        if !KNOWN.contains(&kind) || (first != (kind == b"IHDR")) {
            return false;
        }
        let crc = u32::from_be_bytes([
            bytes[end - 4],
            bytes[end - 3],
            bytes[end - 2],
            bytes[end - 1],
        ]);
        if crc32fast::hash(&bytes[at + 4..end - 4]) != crc {
            return false;
        }
        if kind == b"IEND" {
            return end == bytes.len();
        }
        first = false;
        at = end;
    }
    false
}

/// The data of the first chunk of type `kind` in a PNG that passed `is_plain_png`.
pub fn chunk_data<'a>(bytes: &'a [u8], kind: &[u8; 4]) -> Option<&'a [u8]> {
    let mut at = 8;
    while at + 12 <= bytes.len() {
        let len =
            u32::from_be_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]) as usize;
        if &bytes[at + 4..at + 8] == kind {
            return bytes.get(at + 8..at + 8 + len);
        }
        at += 12 + len;
    }
    None
}
