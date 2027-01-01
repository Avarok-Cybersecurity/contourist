//! The PNG reader on files made here: what it decodes, and what it leaves to Jimp. The image
//! data is handed over inflated, as Node's zlib hands it over, so `IDAT` may hold anything.

use contourist_decode::{Rgba, png};
use proptest::prelude::*;

fn crc(bytes: &[u8]) -> u32 {
    !bytes.iter().fold(u32::MAX, |mut c, &b| {
        c ^= u32::from(b);
        for _ in 0..8 {
            c = if c & 1 == 1 {
                0xedb8_8320 ^ (c >> 1)
            } else {
                c >> 1
            };
        }
        c
    })
}

fn chunk(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    let typed = [kind, body].concat();
    let len = (body.len() as u32).to_be_bytes();
    [&len[..], &typed, &crc(&typed).to_be_bytes()].concat()
}

fn file(w: u32, h: u32, depth: u8, color: u8, middle: &[Vec<u8>]) -> Vec<u8> {
    let header = [
        &w.to_be_bytes()[..],
        &h.to_be_bytes(),
        &[depth, color, 0, 0, 0],
    ]
    .concat();
    let mut out = vec![137, 80, 78, 71, 13, 10, 26, 10];
    out.extend(chunk(b"IHDR", &header));
    middle.iter().for_each(|c| out.extend(c));
    out.extend(chunk(b"IEND", &[]));
    out
}

fn idat() -> Vec<u8> {
    chunk(b"IDAT", b"compressed")
}

fn data(w: u32, h: u32, depth: u8, color: u8, rows: &[u8]) -> Vec<u8> {
    let file = file(w, h, depth, color, &[idat()]);
    let compressed = png::compressed(&file).unwrap();
    assert_eq!(compressed.stream, b"compressed");
    assert_eq!(compressed.inflated_len, rows.len());
    png::pixels(&file, rows.to_vec()).unwrap().data
}

#[test]
fn rgb_and_grey_become_opaque_rgba() {
    let rgb = file(2, 1, 8, 2, &[idat()]);
    let want = Rgba {
        width: 2,
        height: 1,
        data: vec![1, 2, 3, 255, 4, 5, 6, 255],
    };
    assert_eq!(png::pixels(&rgb, vec![0, 1, 2, 3, 4, 5, 6]), Some(want));
    assert_eq!(
        data(4, 1, 2, 0, &[0, 0b00_01_10_11]),
        [
            0, 0, 0, 255, 85, 85, 85, 255, 170, 170, 170, 255, 255, 255, 255, 255
        ]
    );
}

#[test]
fn sixteen_bit_samples_round_to_eight() {
    // 128 * 255 / 65535 = 0.498..., 32767 * 255 / 65535 = 127.498...
    assert_eq!(
        data(3, 1, 16, 0, &[0, 0x00, 0x80, 0x7f, 0xff, 0xff, 0xff]),
        [0, 0, 0, 255, 127, 127, 127, 255, 255, 255, 255, 255]
    );
}

#[test]
fn every_filter_is_undone() {
    let rows = [
        1, 10, 5, 5, // left: 10 15 20
        2, 1, 1, 1, // above: 11 16 21
        3, 5, 5, 5, // mean: 10 18 24
        4, 1, 1, 1, // nearest: 11 19 25
    ];
    let grey: Vec<u8> = data(3, 4, 8, 0, &rows).iter().copied().step_by(4).collect();
    assert_eq!(grey, [10, 15, 20, 11, 16, 21, 10, 18, 24, 11, 19, 25]);
    let bad = file(1, 1, 8, 0, &[idat()]);
    assert_eq!(png::pixels(&bad, vec![5, 0]), None, "no filter 5");
}

#[test]
fn a_palette_needs_every_index_it_uses() {
    let plte = chunk(b"PLTE", &[1, 2, 3, 4, 5, 6]);
    let trns = chunk(b"tRNS", &[9]);
    let good = file(2, 1, 1, 3, &[plte.clone(), trns.clone(), idat()]);
    let pixels = |row: u8| png::pixels(&good, vec![0, row]).map(|i| i.data);
    assert_eq!(pixels(0b0100_0000), Some(vec![1, 2, 3, 9, 4, 5, 6, 255]));
    let short = file(2, 1, 2, 3, &[plte.clone(), idat()]);
    assert_eq!(png::pixels(&short, vec![0, 0b1100_0000]), None);
    for middle in [
        vec![idat()],
        vec![trns, plte.clone(), idat()],
        vec![idat(), plte],
    ] {
        assert!(png::compressed(&file(2, 1, 1, 3, &middle)).is_none());
    }
}

#[test]
fn anything_unusual_is_declined() {
    let reads = |bytes: &[u8]| png::compressed(bytes).is_some();
    let with = |c: Vec<u8>| file(1, 1, 8, 6, &[c, idat()]);
    let good = file(1, 1, 8, 6, &[idat()]);
    assert!(reads(&good));
    assert!(reads(&with(chunk(b"tEXt", b"a\0b"))));
    assert!(reads(&with(chunk(b"zzZZ", b""))), "a chunk to ignore");
    assert!(!reads(&with(chunk(b"ZzZZ", b""))), "a chunk to obey");
    assert!(!reads(&with(chunk(b"acTL", &[0; 8]))), "animated");
    assert!(!reads(&file(1, 1, 8, 6, &[])), "no data");
    let split = [idat(), chunk(b"tEXt", b"a\0b"), idat()];
    assert!(!reads(&file(1, 1, 8, 6, &split)), "data in two places");
    let mut bad_crc = good.clone();
    *bad_crc.last_mut().unwrap() ^= 1;
    assert!(!reads(&bad_crc));
    assert!(!reads(&[good.as_slice(), &[0]].concat()), "more after IEND");
    assert!(!reads(&good[..good.len() - 4]), "cut short");
    assert!(!reads(b"GIF89a"));
    assert!(!reads(&file(0, 1, 8, 6, &[idat()])), "no width");
    assert!(!reads(&file(1, 1, 4, 6, &[idat()])), "no such depth");
    assert!(!reads(&file(u32::MAX, u32::MAX, 16, 6, &[idat()])), "huge");
    assert_eq!(png::pixels(&good, vec![0; 4]), None, "too little data");
    assert_eq!(png::pixels(&good, vec![0; 6]), None, "too much data");
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(400))]
    #[test]
    fn no_file_and_no_data_makes_it_panic(
        size in (1u32..20, 1u32..20),
        depth in prop::sample::select(vec![1u8, 2, 4, 8, 16]),
        color in prop::sample::select(vec![0u8, 2, 3, 4, 6]),
        flips in prop::collection::vec((any::<usize>(), any::<u8>()), 0..4),
        rows in prop::collection::vec(any::<u8>(), 3200),
    ) {
        let plte = chunk(b"PLTE", &[7; 9]);
        let middle = if color == 3 { vec![plte, idat()] } else { vec![idat()] };
        let mut bytes = file(size.0, size.1, depth, color, &middle);
        if let Some(c) = png::compressed(&bytes) {
            let _ = png::pixels(&bytes, rows[..c.inflated_len].to_vec());
        }
        for (at, v) in flips {
            let i = at % bytes.len();
            bytes[i] ^= v;
        }
        let _ = png::compressed(&bytes);
        let _ = png::pixels(&bytes, rows);
    }
}
