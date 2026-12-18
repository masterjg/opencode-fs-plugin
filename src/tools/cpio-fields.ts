import type { CpioFields, DecodedMember, Entry, MemberSpan } from "./cpio-types.js";
import { EIGHT, ELEVEN, FIVE, FOUR, FOURTEEN, NINE, NUMBER_110, ONE, SEVEN, SIX, SIXTEEN, TEN, THREE, TWELVE, TWO, ZERO } from "../core/numbers.js";
import { HEX_F000, OCTAL_170000 } from "../core/numbers-base.js";
import { bitwiseAnd } from "../core/bitwise.js";
import type { DeepReadonly } from "../core/readonly.js";
import { FsError } from "../core/errors.js";
import { NO_VALUE } from "../core/absent.js";

/**
 * Rejects a truncated header or a non-newc magic value.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 */
export const assertHeaderStart = (((data: (DeepReadonly<Buffer>), offset: (number)): void => {
  if (offset + NUMBER_110 > data.length) {throw new FsError("Truncated cpio header.", "archive");}
  if (data.subarray(offset, offset + SIX).toString("ascii") !== "070701") {
    throw new FsError("Unsupported cpio format.", "archive");
  }
}));

/**
 * Ends decoding at the trailer and rejects trailing non-zero bytes.
 *
 * @param data - Archive bytes.
 * @param end - Offset just past the trailer name.
 * @param radix - Radix used by the trailer header.
 * @returns The terminal decoded member.
 */
export const trailerMember = (((data: (DeepReadonly<Buffer>), end: (number), radix: (typeof EIGHT | typeof SIXTEEN)): DecodedMember => {
  if (data.subarray(end).some((byte: (number)) : boolean => byte !== ZERO)) {
    throw new FsError("Trailing cpio data.", "archive");
  }
  return ({
    entry: NO_VALUE,
    next: end,
    radix,
  });
}));

/**
 * Validates that the next member offset advances without passing the end.
 * Both bounds are checked before the offset is returned.
 *
 * @param length - Archive length.
 * @param offset - Current member offset.
 * @param next - Proposed next offset.
 * @returns The validated next offset.
 */
export const nextMemberOffset = (((length: (number), offset: (number), next: (number)): number => {
  if (next > length || next <= offset) {throw new FsError("Truncated cpio member.", "archive");}
  return (next);
}));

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
export const entryFrom = (((name: (string), fields: (CpioFields), data: (DeepReadonly<Buffer>), span: (MemberSpan), size: (number)): Entry => {
  const [, mode, uid, gid, , mtime] = fields;
  return ({
    data: data.subarray(span.dataStart, span.dataStart + size),
    gid,
    mode,
    mtime,
    name,
    uid,
  });
}));

/** Slices one eight-byte numeric field as ASCII text.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param index - Field index in newc order.
 * @returns The raw field text.
 */
const rawField = (((data: (DeepReadonly<Buffer>), offset: (number), index: (number)): string => data.subarray(offset + SIX + index * EIGHT, offset + FOURTEEN + index * EIGHT).toString("ascii")));

/**
 * Checks that a declared name length fits and ends with a NUL byte.
 * The length includes that terminator.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @param size - Declared name length.
 * @returns Whether the name fits.
 */
export const nameFits = (((data: (DeepReadonly<Buffer>), offset: (number), size: (number)): boolean => {
  const start: number = offset + NUMBER_110;
  return (size >= ONE && start + size <= data.length && data[start + size - ONE] === ZERO);
}));

/** Parses one eight-digit numeric field in the requested radix.
 *
 * @param text - Raw field text.
 * @param radix - Field radix.
 * @returns The parsed value.
 */
const parseField = (((text: (string), radix: (typeof EIGHT | typeof SIXTEEN)): number => {
  const valid: boolean = radix === SIXTEEN ? /^[0-9a-fA-F]{8}$/u.test(text) : /^[0-7]{8}$/u.test(text);
  if (!valid) {throw new FsError("Invalid cpio numeric field.", "archive");}
  return (Number.parseInt(text, radix));
}));

/**
 * Detects the radix when the mode field is zero.
 * The name size decides between hexadecimal and legacy octal.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The field radix.
 */
const zeroModeRadix = (((data: (DeepReadonly<Buffer>), offset: (number)): typeof EIGHT | typeof SIXTEEN => {
  const nameText: string = rawField(data, offset, ELEVEN);
  const hexName: number = parseField(nameText, SIXTEEN);
  if (nameFits(data, offset, hexName)) {return (SIXTEEN);}
  const octalName: number | undefined = /^[0-7]{8}$/u.test(nameText) ? Number.parseInt(nameText, 8) : NO_VALUE;
  if (typeof octalName !== "undefined" && nameFits(data, offset, octalName)) {return (EIGHT);}
  throw new FsError("Truncated cpio name.", "archive");
}));

/** Detects the radix from the mode field and name size.
 *
 * @param data - Archive bytes.
 * @param offset - Header offset.
 * @returns The field radix.
 */
const detectRadix = (((data: (DeepReadonly<Buffer>), offset: (number)): typeof EIGHT | typeof SIXTEEN => {
  const modeText: string = rawField(data, offset, ONE);
  const hexMode: number = parseField(modeText, SIXTEEN);
  if (bitwiseAnd(hexMode, HEX_F000) !== ZERO) {return (SIXTEEN);}
  const octalMode: number = parseField(modeText, EIGHT);
  if (hexMode !== ZERO || octalMode !== ZERO) {
    if (bitwiseAnd(octalMode, OCTAL_170000) !== ZERO) {return (EIGHT);}
    throw new FsError("Invalid cpio mode field.", "archive");
  }
  return (zeroModeRadix(data, offset));
}));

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
export const decodeFields = (((
  data: (DeepReadonly<Buffer>),
  offset: (number),
  preferred?: (typeof EIGHT | typeof SIXTEEN),
): { fields: CpioFields; radix: typeof EIGHT | typeof SIXTEEN } => {
  const radix: typeof EIGHT | typeof SIXTEEN = preferred ?? detectRadix(data, offset);
  /**
   * Parses one field at the requested index.
   *
   * @param index - Field index in newc order.
   * @returns The numeric field value.
   */
  const parse: (index: (number)) => number = (((index: (number)): number => parseField(rawField(data, offset, index), radix)));
  const fields: CpioFields = [
    parse(ZERO),
    parse(ONE),
    parse(TWO),
    parse(THREE),
    parse(FOUR),
    parse(FIVE),
    parse(SIX),
    parse(SEVEN),
    parse(EIGHT),
    parse(NINE),
    parse(TEN),
    parse(ELEVEN),
    parse(TWELVE),
  ];
  return ({ fields, radix });
}));
