//! The PNG fast path on files made here: what it decodes, and what it leaves to Jimp.

use contourist_decode::{Rgba, decode_png};

fn encode(w: u32, h: u32, color: png::ColorType, depth: png::BitDepth, data: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut enc = png::Encoder::new(&mut out, w, h);
    enc.set_color(color);
    enc.set_depth(depth);
    enc.write_header().unwrap().write_image_data(data).unwrap();
    out
}

#[test]
fn rgb_and_grey_become_opaque_rgba() {
    let rgb = encode(
        2,
        1,
        png::ColorType::Rgb,
        png::BitDepth::Eight,
        &[1, 2, 3, 4, 5, 6],
    );
    assert_eq!(
        decode_png(&rgb),
        Some(Rgba {
            width: 2,
            height: 1,
            data: vec![1, 2, 3, 255, 4, 5, 6, 255]
        })
    );
    let grey2 = encode(
        4,
        1,
        png::ColorType::Grayscale,
        png::BitDepth::Two,
        &[0b00_01_10_11],
    );
    assert_eq!(
        decode_png(&grey2).unwrap().data,
        [
            0, 0, 0, 255, 85, 85, 85, 255, 170, 170, 170, 255, 255, 255, 255, 255
        ]
    );
}

#[test]
fn sixteen_bit_samples_round_to_eight() {
    let grey16 = encode(
        3,
        1,
        png::ColorType::Grayscale,
        png::BitDepth::Sixteen,
        &[0x00, 0x80, 0x7f, 0xff, 0xff, 0xff],
    );
    // 128 * 255 / 65535 = 0.498..., 32767 * 255 / 65535 = 127.498...
    assert_eq!(
        decode_png(&grey16).unwrap().data,
        [0, 0, 0, 255, 127, 127, 127, 255, 255, 255, 255, 255]
    );
}

/// The same file with a chunk inserted after IHDR (which ends at byte 33).
fn with_chunk(file: &[u8], kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    let mut chunk = (body.len() as u32).to_be_bytes().to_vec();
    chunk.extend_from_slice(kind);
    chunk.extend_from_slice(body);
    chunk.extend_from_slice(&crc32fast::hash(&chunk[4..]).to_be_bytes());
    [&file[..33], &chunk, &file[33..]].concat()
}

#[test]
fn anything_unusual_is_declined() {
    let file = encode(
        1,
        1,
        png::ColorType::Rgba,
        png::BitDepth::Eight,
        &[9, 8, 7, 6],
    );
    assert!(decode_png(&file).is_some());
    assert!(
        decode_png(&with_chunk(&file, b"tEXt", b"a\0b")).is_some(),
        "known ancillary chunks are fine"
    );
    assert_eq!(
        decode_png(&with_chunk(&file, b"acTL", &[0; 8])),
        None,
        "APNG"
    );
    assert_eq!(
        decode_png(&with_chunk(&file, b"zzZZ", &[])),
        None,
        "unknown chunk"
    );
    let mut bad_crc = file.clone();
    let n = bad_crc.len();
    bad_crc[n - 1] ^= 1;
    assert_eq!(decode_png(&bad_crc), None, "bad CRC");
    assert_eq!(
        decode_png(&[file.as_slice(), &[0]].concat()),
        None,
        "bytes after IEND"
    );
    assert_eq!(decode_png(&file[..file.len() - 4]), None, "truncated");
    assert_eq!(decode_png(b"GIF89a"), None);
}

mod fuzz {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(400))]
        #[test]
        fn mutated_files_never_panic(flips in prop::collection::vec((any::<usize>(), any::<u8>()), 0..6), cut in any::<usize>()) {
            let mut file = encode(5, 3, png::ColorType::Rgb, png::BitDepth::Eight, &[77; 45]);
            for (at, v) in flips {
                let i = at % file.len();
                file[i] ^= v;
            }
            file.truncate(cut % (file.len() + 1));
            let _ = decode_png(&file);
        }

        #[test]
        fn random_bytes_never_panic(bytes in prop::collection::vec(any::<u8>(), 0..300)) {
            let mut with_sig = vec![137, 80, 78, 71, 13, 10, 26, 10];
            with_sig.extend_from_slice(&bytes);
            let _ = decode_png(&with_sig);
            let _ = decode_png(&bytes);
        }
    }
}
