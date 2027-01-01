//! The JPEG reader on the corpus files: they decode, and no damage to them makes it panic. That
//! the pixels are Jimp's is checked from JavaScript (test/load.test.js, compat/decode/run.mjs).

use contourist_decode::{exif, jpeg};
use proptest::prelude::*;

const SMALL: &[u8] = include_bytes!("../../../docs/spec/golden/disc_r12_q60.jpg");
const COLOR: &[u8] = include_bytes!("../../../docs/spec/golden/color_blocks48_q70.jpg");

/// `SMALL` with an EXIF segment that holds one entry, in little-endian order.
fn with_exif(entry: [u8; 12]) -> Vec<u8> {
    let tiff = [
        &b"Exif\0\0II\x2a\0\x08\0\0\0\x01\0"[..],
        &entry,
        &[0, 0, 0, 0],
    ]
    .concat();
    let len = (tiff.len() as u16 + 2).to_be_bytes();
    [&SMALL[..2], &[0xff, 0xe1], &len, &tiff, &SMALL[2..]].concat()
}

const fn orientation(v: u8) -> [u8; 12] {
    [0x12, 0x01, 3, 0, 1, 0, 0, 0, v, 0, 0, 0]
}

#[test]
fn a_turned_image_swaps_its_sides() {
    let plain = jpeg::decode(SMALL).unwrap();
    assert_eq!(plain.data.len(), (4 * plain.width * plain.height) as usize);
    for v in 0..=9 {
        let bytes = with_exif(orientation(v));
        let turned = (2..=8).contains(&v);
        assert_eq!(exif::orientation(&bytes), Some(if turned { v } else { 1 }));
        let image = jpeg::decode(&bytes).unwrap();
        let size = if (5..=8).contains(&v) {
            (plain.height, plain.width)
        } else {
            (plain.width, plain.height)
        };
        assert_eq!((image.width, image.height), size, "orientation {v}");
        assert_eq!(image == plain, !turned || v == 1, "orientation {v}");
    }
}

#[test]
fn exif_data_with_an_unreadable_entry_is_ignored() {
    let mut entry = orientation(6);
    entry[2] = 13;
    assert_eq!(exif::orientation(&with_exif(entry)), Some(1));
}

#[test]
fn damaged_files_are_declined() {
    assert!(jpeg::decode(&SMALL[..SMALL.len() - 2]).is_none(), "no end");
    assert!(jpeg::decode(&SMALL[..SMALL.len() / 2]).is_none(), "cut");
    assert!(jpeg::decode(b"\xff\xd8\xff").is_none());
    assert!(jpeg::decode(b"").is_none());
    let after = [SMALL, b"more"].concat();
    assert_eq!(jpeg::decode(&after), jpeg::decode(SMALL), "trailing bytes");
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(400))]
    #[test]
    fn no_damage_makes_it_panic(
        color in any::<bool>(),
        flips in prop::collection::vec((any::<usize>(), any::<u8>()), 1..6),
        exif_bytes in prop::collection::vec(any::<u8>(), 0..60),
        cut in prop::option::of(any::<usize>()),
    ) {
        let mut bytes = if color { COLOR.to_vec() } else { with_exif(orientation(6)) };
        for (at, v) in flips {
            let i = at % bytes.len();
            bytes[i] ^= v;
        }
        if let Some(cut) = cut {
            bytes.truncate(cut % (bytes.len() + 1));
        }
        let _ = jpeg::decode(&bytes);
        let len = (exif_bytes.len() as u16 + 16).to_be_bytes();
        let head = [&[0xff, 0xd8, 0xff, 0xe1][..], &len, b"Exif\0\0MM\0\x2a\0\0\0\x08"].concat();
        let _ = exif::orientation(&[head, exif_bytes].concat());
    }
}
