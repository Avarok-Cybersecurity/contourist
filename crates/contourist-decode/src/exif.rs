//! The EXIF orientation of a JPEG, as Jimp 0.14 sees it. Jimp ignores EXIF data altogether when
//! any directory of it cannot be read, so every entry is checked here, not only the orientation.
//! The format is TIFF 6.0 inside an APP1 segment (EXIF 2.3, section 4.5).

use crate::be16;

const ORIENTATION: usize = 0x0112;
const SUB_DIRECTORY: usize = 0x8769;
const GPS_DIRECTORY: usize = 0x8825;
const INTEROP_DIRECTORY: usize = 0xa005;
/// ModifyDate, DateTimeOriginal and CreateDate.
const DATES: [usize; 3] = [0x0132, 0x9003, 0x9004];
/// Compression, ThumbnailOffset and ThumbnailLength.
const THUMBNAIL: [usize; 3] = [0x0103, 0x0201, 0x0202];

/// Why an orientation was not found.
enum Stop {
    /// Jimp cannot read this EXIF data either, and ignores it.
    Unreadable,
    /// Too unusual to say what Jimp would do.
    Unsure,
}

/// What Jimp records: the first entry of each name, in the order the directories are read.
#[derive(Default)]
struct Record {
    orientation: Option<Value>,
    dates: [Option<Value>; 3],
}

/// The orientation to apply, 1 to 8 (1: none), or `None` when it is not clear what Jimp does.
pub fn orientation(jpeg: &[u8]) -> Option<u8> {
    let mut record = Record::default();
    let orientation = sections(jpeg, &mut record).and_then(|()| record.settle());
    match orientation {
        Ok(v @ 1..=8) => Some(v as u8),
        Ok(_) | Err(Stop::Unreadable) => Some(1),
        Err(Stop::Unsure) => None,
    }
}

impl Record {
    fn add(&mut self, tag: usize, value: Value) {
        let slot = match DATES.iter().position(|&date| date == tag) {
            Some(i) => &mut self.dates[i],
            None if tag == ORIENTATION => &mut self.orientation,
            None => return,
        };
        slot.get_or_insert(value);
    }

    fn settle(self) -> Result<u32, Stop> {
        for date in self.dates.into_iter().flatten() {
            match date {
                Value::BadDate => return Err(Stop::Unreadable),
                Value::OddDate => return Err(Stop::Unsure),
                _ => {}
            }
        }
        match self.orientation {
            Some(Value::Number(v)) => Ok(v),
            Some(Value::Fraction) => Err(Stop::Unsure),
            _ => Ok(1),
        }
    }
}

fn sections(jpeg: &[u8], record: &mut Record) -> Result<(), Stop> {
    let mut at = 0;
    while at < jpeg.len() {
        let &[0xff, marker] = jpeg.get(at..at + 2).ok_or(Stop::Unreadable)? else {
            return Err(Stop::Unreadable);
        };
        at += 2;
        match marker {
            0xda => break,
            0xd0..=0xd9 => continue,
            _ => {}
        }
        let len = be16(jpeg, at).ok_or(Stop::Unreadable)?;
        if len < 2 {
            return Err(Stop::Unreadable);
        }
        if marker == 0xe1
            && let Some(tiff) = Tiff::new(jpeg, at + 2)
        {
            tiff.read(record)?;
        }
        at += len;
    }
    Ok(())
}

struct Tiff<'a> {
    file: &'a [u8],
    start: usize,
    big_endian: bool,
}

/// Pointers to further directories, 0 where there is none.
#[derive(Default)]
struct Pointers {
    gps: u32,
    sub: u32,
    interop: u32,
}

impl<'a> Tiff<'a> {
    fn new(file: &'a [u8], section: usize) -> Option<Tiff<'a>> {
        let head = file.get(section..section + 10)?;
        let big_endian = match head {
            b"Exif\0\0II\x2a\0" => false,
            b"Exif\0\0MM\0\x2a" => true,
            _ => return None,
        };
        Some(Tiff {
            file,
            start: section + 6,
            big_endian,
        })
    }

    fn number(&self, at: usize, bytes: usize) -> Result<u32, Stop> {
        let end = at.checked_add(bytes).ok_or(Stop::Unreadable)?;
        let b = self.file.get(at..end).ok_or(Stop::Unreadable)?;
        let add = |n: u32, &v: &u8| n << 8 | u32::from(v);
        Ok(if self.big_endian {
            b.iter().fold(0, add)
        } else {
            b.iter().rev().fold(0, add)
        })
    }

    fn read(&self, record: &mut Record) -> Result<(), Stop> {
        let mut to = Pointers::default();
        let first = self.number(self.start + 4, 4)?;
        let pointers = [SUB_DIRECTORY, GPS_DIRECTORY];
        let end = self.directory(first, &pointers, &mut to, record)?;
        let second = self.number(end, 4)?;
        for (offset, pointers) in [
            (second, &[][..]),
            (to.gps, &[][..]),
            (to.sub, &[INTEROP_DIRECTORY][..]),
        ] {
            if offset != 0 {
                self.directory(offset, pointers, &mut to, record)?;
            }
        }
        if to.interop != 0 {
            self.directory(to.interop, &[], &mut to, record)?;
        }
        Ok(())
    }

    /// Reads the directory at `offset` and returns where it ends.
    fn directory(
        &self,
        offset: u32,
        pointers: &[usize],
        to: &mut Pointers,
        record: &mut Record,
    ) -> Result<usize, Stop> {
        let at = self.start.saturating_add(offset as usize);
        let entries = self.number(at, 2)? as usize;
        for i in 0..entries {
            let (tag, value) = self.entry(at + 2 + 12 * i)?;
            if !pointers.contains(&tag) {
                if !matches!(value, Value::Binary) {
                    record.add(tag, value);
                }
                continue;
            }
            let Value::Number(v) = value else {
                return Err(Stop::Unsure);
            };
            match tag {
                SUB_DIRECTORY => to.sub = v,
                GPS_DIRECTORY => to.gps = v,
                _ => to.interop = v,
            }
        }
        Ok(at + 2 + 12 * entries)
    }

    fn entry(&self, at: usize) -> Result<(usize, Value), Stop> {
        let tag = self.number(at, 2)? as usize;
        let format = self.number(at + 2, 2)?;
        let count = self.number(at + 4, 4)? as usize;
        let size = match format {
            1 | 2 | 6 | 7 => 1,
            3 | 8 => 2,
            4 | 9 | 11 => 4,
            5 | 10 | 12 => 8,
            _ => 0,
        };
        let bytes = count.checked_mul(size).ok_or(Stop::Unsure)?;
        let value_at = if bytes > 4 {
            self.start.saturating_add(self.number(at + 8, 4)? as usize)
        } else {
            at + 8
        };
        let end = value_at.checked_add(bytes).ok_or(Stop::Unsure)?;
        match format {
            2 => Ok((tag, self.text(tag, value_at, count))),
            7 => Ok((tag, Value::Binary)),
            0 if THUMBNAIL.contains(&tag) => Err(Stop::Unreadable),
            0 => Ok((tag, Value::Other)),
            _ if count == 0 => Ok((tag, Value::Other)),
            _ if size == 0 || end > self.file.len() => Err(Stop::Unreadable),
            // A date is read as text, and these many numbers look long enough to be one.
            _ if DATES.contains(&tag) && (count == 19 || count == 25) => Ok((tag, Value::BadDate)),
            1 | 3 | 4 | 6 | 8 | 9 if count == 1 => {
                Ok((tag, Value::Number(self.number(value_at, size)?)))
            }
            _ if count == 1 => Ok((tag, Value::Fraction)),
            _ => Ok((tag, Value::Other)),
        }
    }

    fn text(&self, tag: usize, at: usize, count: usize) -> Value {
        if !DATES.contains(&tag) {
            return Value::Other;
        }
        let end = at.saturating_add(count).min(self.file.len());
        let text = self.file.get(at..end).unwrap_or_default();
        let text = text.split(|&b| b == 0).next().unwrap_or_default();
        match text {
            _ if !text.is_ascii() => Value::OddDate,
            _ if text.len() == 19 && text[4] == b':' && !text.contains(&b' ') => Value::BadDate,
            _ => Value::Other,
        }
    }
}

enum Value {
    /// One whole number.
    Number(u32),
    /// One number with a fraction.
    Fraction,
    /// Bytes without a meaning of their own, which Jimp does not record.
    Binary,
    /// A date that stops Jimp from reading the EXIF data at all, and one that may.
    BadDate,
    OddDate,
    /// Text, no value, or several.
    Other,
}
