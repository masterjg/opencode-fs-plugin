import type { ArchiveMember } from "../core/archive-util.js";
import { FsError } from "../core/errors.js";

/** One newc cpio archive member. */
export type Entry = ArchiveMember;

interface DecodedMember {
  readonly next: number;
  readonly radix: 8 | 16;
  readonly entry: Entry | undefined;
}

interface MemberSpan {
  readonly dataPadding: number;
  readonly dataStart: number;
}

/**
 * Serializes members as a newc cpio archive, trailer included.
 *
 * @param entries - Members to encode, in output order.
 * @returns Archive bytes.
 */
export function encode(entries: readonly Entry[]): Buffer {
  const chunks: Buffer[] = [];
  let inode: number = 1;
  for (const entry of entries) {
    const name: Buffer<ArrayBuffer> = Buffer.from(`${entry.name}\0`, "utf8");
    const head: number[] = [inode++, entry.mode, entry.uid, entry.gid, 1, entry.mtime, entry.data.length];
    appendNewcMember(chunks, newcFields(head, name.length), name, entry.data);
  }
  const trailer: Buffer<ArrayBuffer> = Buffer.from("TRAILER!!!\0", "utf8");
  const trailerHead: number[] = [0, 0, 0, 0, 1, Math.floor(Date.now() / 1000), 0];
  appendNewcMember(chunks, newcFields(trailerHead, trailer.length), trailer, Buffer.alloc(0));
  return Buffer.concat(chunks);
}

/**
 * Appends one header, name, and payload with newc alignment padding.
 * Name and payload padding are both relative to the archive start.
 *
 * @param chunks - Output chunks.
 * @param fields - Thirteen encoded header fields.
 * @param name - NUL-terminated member name.
 * @param data - Member payload.
 */
const appendNewcMember = (chunks: Buffer[], fields: number[], name: Buffer, data: Buffer): void => {
  chunks.push(encodeHeader(fields), name, pad4(110 + name.length), data, pad4(data.length));
};

/** Appends the newc fields that follow the file size.
 *
 * @param head - Inode through file size, in newc order.
 * @param nameSize - Encoded member name length, including the NUL byte.
 * @returns All thirteen newc header fields.
 */
const newcFields = (head: readonly number[], nameSize: number): number[] => {
  return [...head, 0, 0, 0, 0, nameSize, 0];
};

/**
 * Encodes one newc header from thirteen numeric fields.
 *
 * @param fields - Numeric header fields in newc order.
 * @returns The 110-byte ASCII header.
 */
function encodeHeader(fields: readonly number[]): Buffer {
  return Buffer.from([
    "070701",
    ...fields.map((value: number) : string => hexField(value)),
  ].join(""), "ascii");
}

/**
 * Parses a newc archive, retrying the legacy octal field layout when the first
 * pass fails.
 *
 * @param data - Archive bytes.
 * @returns Decoded members.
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
 * Decodes members with one name-padding convention.
 *
 * @param data - Archive bytes.
 * @param legacyNamePadding - Whether to pad names relative to their own length.
 * @returns Decoded members.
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

type CpioFields = readonly [number, number, number, number, number, number, number, number, number, number, number, number, number];

/**
 * Decodes one member header, payload span, and next offset.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @param preferred - Radix fixed by an earlier member, when known.
 * @returns The decoded member.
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
  const nameStart: number = offset + 110;
  if (!nameFits(data, offset, nameSize)) throw new FsError("Truncated cpio name.", "archive");
  const name: string = data.subarray(nameStart, nameStart + nameSize - 1).toString("utf8");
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
 * Rejects a truncated header or a non-newc magic value.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 */
function assertHeaderStart(data: Buffer, offset: number): void {
  if (offset + 110 > data.length) throw new FsError("Truncated cpio header.", "archive");
  if (data.subarray(offset, offset + 6).toString("ascii") !== "070701") {
    throw new FsError("Unsupported cpio format.", "archive");
  }
}

/**
 * Ends decoding at the trailer and rejects trailing non-zero bytes.
 *
 * @param data - Archive bytes.
 * @param end - Offset just past the trailer name.
 * @param radix - Radix used by the trailer header.
 * @returns The terminal decoded member.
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
 * Validates that the next member offset advances without passing the end.
 * Both bounds are checked before the offset is returned.
 *
 * @param length - Archive length.
 * @param offset - Current member offset.
 * @param next - Proposed next offset.
 * @returns The validated next offset.
 */
const nextMemberOffset = (length: number, offset: number, next: number): number => {
  if (next > length || next <= offset) throw new FsError("Truncated cpio member.", "archive");
  return next;
};

/**
 * Computes the payload location and its trailing alignment padding.
 * It also validates that the payload fits inside the archive.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param nameSize - Encoded name length.
 * @param size - Payload length.
 * @param legacyNamePadding - Whether to use legacy name padding.
 * @returns The payload span.
 */
const memberSpan = (data: Buffer, offset: number, nameSize: number, size: number, legacyNamePadding: boolean): MemberSpan => {
  const nameStart: number = offset + 110;
  const namePadding: number = legacyNamePadding ? align4(nameSize) : align4(nameStart + nameSize);
  const dataStart: number = nameStart + nameSize + namePadding;
  if (dataStart > data.length || dataStart + size > data.length) {
    throw new FsError("Truncated cpio member.", "archive");
  }
  const dataPadding: number = legacyNamePadding ? align4(size) : align4(dataStart + size);
  return { dataStart, dataPadding };
};

/**
 * Builds a member record from decoded header fields.
 *
 * @param name - Member name.
 * @param fields - Decoded newc fields.
 * @param data - Archive bytes.
 * @param span - Payload location.
 * @param size - Payload length.
 * @returns The member record.
 */
function entryFrom(name: string, fields: CpioFields, data: Buffer, span: MemberSpan, size: number): Entry {
  const [, mode, uid, gid, , mtime] = fields;
  return {
    name,
    mode,
    mtime,
    uid,
    gid,
    data: data.subarray(span.dataStart, span.dataStart + size),
  };
}

/**
 * Newc stores every numeric field as eight hexadecimal digits. Archives written
 * by earlier releases of this plugin used octal, so a header whose hexadecimal
 * mode has no file-type bits is parsed as legacy octal instead.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param preferred - Radix fixed by an earlier member, when known.
 * @returns Decoded fields and the radix used.
 */
function decodeFields(
  data: Buffer,
  offset: number,
  preferred?: 8 | 16,
): { fields: CpioFields; radix: 8 | 16 } {
  const radix: 8 | 16 = preferred ?? detectRadix(data, offset);
  /**
   * Parses one field at the requested index.
   *
   * @param index - Field index in newc order.
   * @returns The numeric field value.
   */
  const parse: (index: number) => number = (index: number): number => parseField(
    rawField(
      data,
      offset,
      index,
    ),
    radix,
  );
  const fields: CpioFields = Array.from(
    { length: 13 },
    (_value: unknown, index: number) : number => parse(index),
  ) as unknown as CpioFields;
  return { fields, radix };
}

/** Detects the radix from the mode field and name size.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The field radix.
 */
const detectRadix = (data: Buffer, offset: number): 8 | 16 => {
  const modeText: string = rawField(data, offset, 1);
  const hexMode: number = parseField(modeText, 16);
  if ((hexMode & 0xf000) !== 0) return 16;
  const octalMode: number = parseField(modeText, 8);
  if (hexMode !== 0 || octalMode !== 0) {
    if ((octalMode & 0o170000) !== 0) return 8;
    throw new FsError("Invalid cpio mode field.", "archive");
  }
  return zeroModeRadix(data, offset);
};

/**
 * Detects the radix when the mode field is zero.
 * The name size decides between hexadecimal and legacy octal.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The field radix.
 */
function zeroModeRadix(data: Buffer, offset: number): 8 | 16 {
  const nameText: string = rawField(data, offset, 11);
  const hexName: number = parseField(nameText, 16);
  if (nameFits(data, offset, hexName)) return 16;
  const octalName: number | undefined = /^[0-7]{8}$/.test(nameText) ? Number.parseInt(nameText, 8) : undefined;
  if (octalName !== undefined && nameFits(data, offset, octalName)) return 8;
  throw new FsError("Truncated cpio name.", "archive");
}

/** Slices one eight-byte numeric field as ASCII text.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param index - Field index in newc order.
 * @returns The raw field text.
 */
const rawField = (data: Buffer, offset: number, index: number): string => {
  return data.subarray(offset + 6 + index * 8, offset + 14 + index * 8).toString("ascii");
};

/**
 * Checks that a declared name length fits and ends with a NUL byte.
 * The length includes that terminator.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param size - Declared name length.
 * @returns Whether the name fits.
 */
const nameFits = (data: Buffer, offset: number, size: number): boolean => {
  const start: number = offset + 110;
  return size >= 1 && start + size <= data.length && data[start + size - 1] === 0;
};

/** Parses one eight-digit numeric field in the requested radix.
 *
 * @param text - Raw field text.
 * @param radix - Field radix.
 * @returns The parsed value.
 */
const parseField = (text: string, radix: 8 | 16): number => {
  const valid: boolean = radix === 16 ? /^[0-9a-fA-F]{8}$/.test(text) : /^[0-7]{8}$/.test(text);
  if (!valid) throw new FsError("Invalid cpio numeric field.", "archive");
  return Number.parseInt(text, radix);
};

/**
 * Encodes one newc numeric field, rejecting values the format cannot hold.
 *
 * @param value - Numeric field value.
 * @returns Eight lowercase hexadecimal digits.
 */
export function hexField(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new FsError(`cpio field out of range: ${String(value)}`, "invalid");
  }
  return value.toString(16).padStart(8, "0");
}

/** Computes the padding needed to reach the next four-byte boundary.
 *
 * @param value - Byte length to align.
 * @returns Padding length in bytes.
 */
const align4 = (value: number): number => {
  return (4 - (value % 4)) % 4;
};

/**
 * Allocates zero padding to the next four-byte boundary.
 * The returned buffer is always shorter than four bytes.
 *
 * @param value - Byte length to align.
 * @returns Zero-filled padding bytes.
 */
const pad4 = (value: number): Buffer => {
  return Buffer.alloc(align4(value), 0);
};
