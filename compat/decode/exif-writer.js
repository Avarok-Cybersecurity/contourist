'use strict';
// Writes the body of an EXIF segment with an orientation among other entries, in either byte
// order, in any of the directories EXIF has, and now and then with something wrong in it.

function exifSegment(r, orientation) {
  const big = r.chance(0.5);
  const u16 = (v) => (big ? [v >> 8 & 255, v & 255] : [v & 255, v >> 8 & 255]);
  const u32 = (v) => (big ? [...u16(v >>> 16), ...u16(v)] : [...u16(v), ...u16(v >>> 16)]);
  const text = (s) => [...Buffer.from(s, 'latin1')];
  const pad = (bytes) => [...bytes, 0, 0, 0, 0].slice(0, 4);

  // Values longer than four bytes live at the end, after every directory.
  const far = [];
  const entry = (tag, format, count, bytes) => ({ tag, format, count, bytes });
  const date = (tag) => entry(tag, 2, 20, text(r.pick(['2026:12:31 10:11:12\0', '2026:12:31T10:11:12\0', '2026-12-31 10:11:12\0'])));
  const turned = () => r.pick([
    entry(0x112, 3, 1, u16(orientation)), entry(0x112, 3, 1, u16(orientation)), entry(0x112, 3, 1, u16(orientation)),
    entry(0x112, 4, 1, u32(orientation)), entry(0x112, 1, 1, [orientation]), entry(0x112, 3, 2, [...u16(orientation), ...u16(1)]),
    entry(0x112, 2, 2, [48 + orientation, 0]), entry(0x112, 7, 1, [orientation]), entry(0x112, 0, 1, []),
  ]);
  const others = () => [
    entry(0x10f, 2, 6, text('maker\0')), entry(0x11a, 5, 1, [...u32(72), ...u32(1)]), date(0x132), date(0x9003),
    entry(0x103, 3, 1, u16(6)), entry(0x103, 0, 1, []), entry(0x9286, 7, 4, [1, 2, 3, 4]), entry(0x128, 3, 0, []),
    entry(0x132, 1, 19, Array(19).fill(7)), entry(0x200, 13, 1, []), entry(0x201, 4, 1, u32(9)), entry(0x10e, 2, 100000, text('longer than the file')),
  ].filter(() => r.chance(0.12));

  const directories = { first: others(), second: others(), gps: others(), sub: others(), interop: others() };
  const where = r.chance(0.7) ? 'first' : r.pick(['second', 'gps', 'sub', 'interop']);
  directories[where].splice(r.int(0, directories[where].length), 0, turned());
  const used = (name) => name === where || (name !== 'interop' && r.chance(0.2));
  const has = Object.fromEntries(Object.keys(directories).map((name) => [name, name === 'first' || used(name)]));
  if (has.interop) has.sub = true;
  const pointer = (tag) => entry(tag, 4, 1, null);
  if (has.gps) directories.first.push(pointer(0x8825));
  if (has.sub) directories.first.push(pointer(0x8769));
  if (has.interop) directories.sub.push(pointer(0xa005));

  const starts = {};
  let at = 8;
  for (const name of Object.keys(directories)) {
    if (!has[name]) continue;
    starts[name] = at;
    at += 2 + 12 * directories[name].length + 4;
  }
  const target = { 0x8825: starts.gps, 0x8769: starts.sub, 0xa005: starts.interop };
  const place = (bytes) => { const from = at + far.length; far.push(...bytes); return u32(from); };
  const body = [];
  for (const name of Object.keys(directories)) {
    if (!has[name]) continue;
    body.push(...u16(directories[name].length));
    for (const e of directories[name]) {
      const bytes = e.bytes === null ? u32(target[e.tag]) : e.bytes;
      body.push(...u16(e.tag), ...u16(e.format), ...u32(e.count), ...(bytes.length > 4 ? place(bytes) : pad(bytes)));
    }
    body.push(...u32(name === 'first' && has.second ? starts.second : 0));
  }
  const damaged = r.chance(0.1) ? r.pick([[0x45, 0x78], [...text('Exif\0\0'), 1, 2, 3, 4]]) : null;
  return damaged ?? [...text('Exif\0\0'), ...text(big ? 'MM' : 'II'), ...u16(42), ...u32(8), ...body, ...far];
}

module.exports = { exifSegment };
