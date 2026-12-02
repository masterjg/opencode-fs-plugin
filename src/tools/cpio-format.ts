import { FsError } from "../core/errors.js";

/** One newc cpio archive member. */
export interface Entry {
  readonly name: string;
  readonly mode: number;
  readonly uid: number;
  readonly gid: number;
  readonly mtime: number;
  readonly data: Buffer;
}

interface DecodedMember {
  readonly entry: Entry | undefined;
  readonly radix: 8 | 16;
  readonly next: number;
}

interface MemberSpan {
  readonly dataStart: number;
  readonly dataPadding: number;
}

/**
 * Serialize members as a newc cpio archive, trailer included.
 * @primary
 *
 * @param {readonly Entry[]} entries
 * @returns {Buffer}
 */
export function encode(entries: readonly Entry[]): Buffer {
  const chunks: Buffer[] = [];
  let inode: number = 1;
  for (const entry of entries) {
    const name: Buffer<ArrayBuffer> = Buffer.from(`${entry.name}\0`, "utf8");
    const header: string = [
      "070701",
      hexField(inode++),
      hexField(entry.mode),
      hexField(entry.uid),
      hexField(entry.gid),
      hexField(1),
      hexField(entry.mtime),
      hexField(entry.data.length),
      hexField(0),
      hexField(0),
      hexField(0),
      hexField(0),
      hexField(name.length),
      hexField(0),
    ].join("");
    chunks.push(
      Buffer.from(header, "ascii"),
      name,
      pad4(110 + name.length),
      entry.data,
      pad4(entry.data.length),
    );
  }
  const trailer: Buffer<ArrayBuffer> = Buffer.from("TRAILER!!!\0", "utf8");
  chunks.push(
    Buffer.from(
      [
        "070701",
        hexField(0),
        hexField(0),
        hexField(0),
        hexField(0),
        hexField(1),
        hexField(Math.floor(Date.now() / 1000)),
        hexField(0),
        hexField(0),
        hexField(0),
        hexField(0),
        hexField(0),
        hexField(trailer.length),
        hexField(0),
      ].join(""),
      "ascii",
    ),
    trailer,
    pad4(110 + trailer.length),
  );
  return Buffer.concat(chunks);
}

/**
 * Parse a newc archive, retrying the legacy octal field layout when the first
 * pass fails.
 *
 * @param {Buffer} data
 * @returns {Entry[]}
 */
export function decode(data: Buffer): Entry[] {
  let firstError: unknown;
  try {
    return decodeWithPadding(data, false);
  } catch (error: unknown) {
    firstError = error;
  }
  try {
    return decodeWithPadding(data, true);
  } catch {
    throw firstError;
  }
}

/**
 * @param {Buffer} data
 * @param {boolean} legacyNamePadding
 * @returns {Entry[]}
 */
function decodeWithPadding(data: Buffer, legacyNamePadding: boolean): Entry[] {
  const entries: Entry[] = [];
  let offset: number = 0;
  let radix: 8 | 16 | undefined;
  for (;;) {
    const decoded: DecodedMember = decodeMember(
      data,
      offset,
      legacyNamePadding,
      radix,
    );
    radix ??= decoded.radix;
    const entry: Entry | undefined = decoded.entry;
    if (entry === undefined) return entries;
    entries.push(entry);
    offset = decoded.next;
  }
}

type CpioFields = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * @param {Buffer} data
 * @param {number} offset
 * @param {boolean} legacyNamePadding
 * @param {16 | 8} [preferred]
 * @returns {DecodedMember}
 */
function decodeMember(data: Buffer, offset: number, legacyNamePadding: boolean, preferred?: 8 | 16): DecodedMember {
  assertHeaderStart(data, offset);
  const decoded: { fields: CpioFields; radix: 8 | 16 } = decodeFields(
    data,
    offset,
    preferred,
  );
  const fields: CpioFields = decoded.fields;
  const mode: number = fields[1];
  const size: number = fields[6];
  const nameSize: number = fields[11];
  const name: string = memberName(
    data,
    offset,
    nameSize,
  );
  const span: MemberSpan = memberSpan(
    data,
    offset,
    nameSize,
    size,
    legacyNamePadding,
  );
  const end: number = span.dataStart + size + span.dataPadding;
  if (name === "TRAILER!!!") return trailerMember(
    data,
    end,
    decoded.radix,
  );
  if ((mode & 0o170000) === 0) throw new FsError("Invalid cpio mode field.", "archive");
  return {
    entry: entryFrom(
      name,
      fields,
      data,
      span,
      size,
    ),
    radix: decoded.radix,
    next: nextMemberOffset(
      data.length,
      offset,
      end,
    ),
  };
}

/**
 * @param {Buffer} data
 * @param {number} offset
 */
function assertHeaderStart(data: Buffer, offset: number): void {
  if (offset + 110 > data.length) throw new FsError("Truncated cpio header.", "archive");
  if (data.subarray(offset, offset + 6).toString("ascii") !== "070701") {
    throw new FsError("Unsupported cpio format.", "archive");
  }
}

/**
 * @param {Buffer} data
 * @param {number} end
 * @param {16 | 8} radix
 * @returns {DecodedMember}
 */
function trailerMember(data: Buffer, end: number, radix: 8 | 16): DecodedMember {
  if (data.subarray(end).some((byte: number) : boolean => byte !== 0)) {
    throw new FsError("Trailing cpio data.", "archive");
  }
  return {
    entry: undefined,
    radix,
    next: end,
  };
}

/**
 * @param {number} length
 * @param {number} offset
 * @param {number} next
 * @returns {number}
 */
function nextMemberOffset(length: number, offset: number, next: number): number {
  if (next > length || next <= offset) throw new FsError("Truncated cpio member.", "archive");
  return next;
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @param {number} nameSize
 * @returns {string}
 */
function memberName(data: Buffer, offset: number, nameSize: number): string {
  const nameStart: number = offset + 110;
  if (nameSize < 1 || nameStart + nameSize > data.length || data[nameStart + nameSize - 1] !== 0) {
    throw new FsError("Truncated cpio name.", "archive");
  }
  return data.subarray(nameStart, nameStart + nameSize - 1).toString("utf8");
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @param {number} nameSize
 * @param {number} size
 * @param {boolean} legacyNamePadding
 * @returns {MemberSpan}
 */
function memberSpan(data: Buffer, offset: number, nameSize: number, size: number, legacyNamePadding: boolean): MemberSpan {
  const nameStart: number = offset + 110;
  const namePadding: number = legacyNamePadding ? align4(nameSize) : align4(nameStart + nameSize);
  const dataStart: number = nameStart + nameSize + namePadding;
  if (dataStart > data.length || dataStart + size > data.length) {
    throw new FsError("Truncated cpio member.", "archive");
  }
  const dataPadding: number = legacyNamePadding ? align4(size) : align4(dataStart + size);
  return { dataStart, dataPadding };
}

/**
 * @param {string} name
 * @param {CpioFields} fields
 * @param {Buffer} data
 * @param {MemberSpan} span
 * @param {number} size
 * @returns {Entry}
 */
function entryFrom(name: string, fields: CpioFields, data: Buffer, span: MemberSpan, size: number): Entry {
  return {
    name,
    mode: fields[1],
    uid: fields[2],
    gid: fields[3],
    mtime: fields[5],
    data: data.subarray(span.dataStart, span.dataStart + size),
  };
}

/**
 * Newc stores every numeric field as eight hexadecimal digits. Archives written
 * by earlier releases of this plugin used octal, so a header whose hexadecimal
 * mode has no file-type bits is parsed as legacy octal instead.
 *
 * @param {Buffer} data
 * @param {number} offset
 * @param {8 | 16} [preferred]
 * @returns {{ fields: CpioFields; radix: 8 | 16 }}
 */
function decodeFields(
  data: Buffer,
  offset: number,
  preferred?: 8 | 16,
): { fields: CpioFields; radix: 8 | 16 } {
  const radix: 8 | 16 = preferred ?? detectRadix(data, offset);
  /**
   * @param {number} index
   * @returns {number}
   */
  const parse: (index: number) => number = (index: number): number => parseField(
    rawField(
      data,
      offset,
      index,
    ),
    radix,
  );
  const fields: CpioFields = [
    parse(0),
    parse(1),
    parse(2),
    parse(3),
    parse(4),
    parse(5),
    parse(6),
    parse(7),
    parse(8),
    parse(9),
    parse(10),
    parse(11),
    parse(12),
  ];
  return { fields, radix };
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @returns {16 | 8}
 */
function detectRadix(data: Buffer, offset: number): 8 | 16 {
  const modeText: string = rawField(
    data,
    offset,
    1,
  );
  const hexMode: number = parseField(modeText, 16);
  if ((hexMode & 0xf000) !== 0) return 16;
  const octalMode: number = parseField(modeText, 8);
  if (hexMode !== 0 || octalMode !== 0) {
    if ((octalMode & 0o170000) !== 0) return 8;
    throw new FsError("Invalid cpio mode field.", "archive");
  }
  return zeroModeRadix(data, offset);
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @returns {16 | 8}
 */
function zeroModeRadix(data: Buffer, offset: number): 8 | 16 {
  const nameText: string = rawField(
    data,
    offset,
    11,
  );
  const hexName: number = parseField(nameText, 16);
  if (nameFits(
    data,
    offset,
    hexName,
  )) return 16;
  const octalName: number | undefined = /^[0-7]{8}$/.test(nameText) ? Number.parseInt(nameText, 8) : undefined;
  if (octalName !== undefined && nameFits(
    data,
    offset,
    octalName,
  )) return 8;
  throw new FsError("Truncated cpio name.", "archive");
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @param {number} index
 * @returns {string}
 */
function rawField(data: Buffer, offset: number, index: number): string {
  return data.subarray(offset + 6 + index * 8, offset + 14 + index * 8).toString("ascii");
}

/**
 * @param {Buffer} data
 * @param {number} offset
 * @param {number} size
 * @returns {boolean}
 */
function nameFits(data: Buffer, offset: number, size: number): boolean {
  const start: number = offset + 110;
  return size >= 1 && start + size <= data.length && data[start + size - 1] === 0;
}

/**
 * @param {string} text
 * @param {16 | 8} radix
 * @returns {number}
 */
function parseField(text: string, radix: 8 | 16): number {
  const valid: boolean = radix === 16 ? /^[0-9a-fA-F]{8}$/.test(text) : /^[0-7]{8}$/.test(text);
  if (!valid) throw new FsError("Invalid cpio numeric field.", "archive");
  return Number.parseInt(text, radix);
}

/** Encode one newc numeric field, rejecting values the format cannot hold.
 *
 * @param {number} value
 * @returns {string}
 */
export function hexField(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new FsError(`cpio field out of range: ${String(value)}`, "invalid");
  }
  return value.toString(16).padStart(8, "0");
}

/**
 * @param {number} value
 * @returns {number}
 */
function align4(value: number): number {
  return (4 - (value % 4)) % 4;
}

/**
 * @param {number} value
 * @returns {Buffer}
 */
function pad4(value: number): Buffer {
  return Buffer.alloc(align4(value), 0);
}
