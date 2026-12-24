import {
  EIGHT,
  ELEVEN,
  FIVE,
  FOUR,
  FOURTEEN,
  NINE,
  NUMBER_110,
  ONE,
  SEVEN,
  SIX,
  SIXTEEN,
  TEN,
  THREE,
  TWELVE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { HEX_F000, OCTAL_170000 } from '../core/numbers-base.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { Buf } from '../core/readonly.js';
import type { CpioFields } from './cpio-types.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
export * from './cpio-fields-exports-0.js';
const rawField = (data: Buf, offset: number, index: number): string => {
  const shift: number = index * EIGHT;
  const start: number = offset + SIX + shift;
  const end: number = offset + FOURTEEN + shift;
  return data.subarray(start, end).toString('ascii');
};
export const nameFits = (data: Buf, offset: number, size: number): boolean => {
  const start: number = offset + NUMBER_110;
  return size >= ONE && start + size <= data.length && data[start + size - ONE] === ZERO;
};
const parseField = (text: string, radix: typeof EIGHT | typeof SIXTEEN): number => {
  const valid: boolean = radix === SIXTEEN ? (/^[0-9a-fA-F]{8}$/u).test(text) : (/^[0-7]{8}$/u).test(text);
  if (!valid) {
    throw new FsError('Invalid cpio numeric field.', 'archive');
  }
  return Number.parseInt(text, radix);
};
const zeroModeRadix = (data: Buf, offset: number): typeof EIGHT | typeof SIXTEEN => {
  const nameText: string = rawField(
    data,
    offset,
    ELEVEN,
  );
  const hexName: number = parseField(nameText, SIXTEEN);
  if (nameFits(
    data,
    offset,
    hexName,
  )) {
    return SIXTEEN;
  }
  const octalName: number | undefined = (/^[0-7]{8}$/u).test(nameText) ? Number.parseInt(nameText, 8) : NO_VALUE;
  if (typeof octalName !== 'undefined' && nameFits(
    data,
    offset,
    octalName,
  )) {
    return EIGHT;
  }
  throw new FsError('Truncated cpio name.', 'archive');
};
const detectRadix = (data: Buf, offset: number): typeof EIGHT | typeof SIXTEEN => {
  const modeText: string = rawField(
    mk(data, /mtf/u),
    offset,
    mk(ONE, /m1ga/u),
  );
  const hexMode: number = parseField(modeText, SIXTEEN);
  if (bitwiseAnd(hexMode, HEX_F000) !== ZERO) {
    return SIXTEEN;
  }
  const octalMode: number = parseField(modeText, EIGHT);
  if (hexMode !== ZERO || octalMode !== ZERO) {
    if (bitwiseAnd(octalMode, OCTAL_170000) !== ZERO) {
      return EIGHT;
    }
    throw new FsError('Invalid cpio mode field.', 'archive');
  }
  return zeroModeRadix(data, offset);
};
export const decodeFields = (
  data: Buf,
  offset: number,
  preferred?: typeof EIGHT | typeof SIXTEEN,
): { fields: CpioFields; radix: typeof EIGHT | typeof SIXTEEN } => {
  const radix: typeof EIGHT | typeof SIXTEEN = preferred ?? detectRadix(data, offset);
  const parse: (index: number) => number = (index: number): number => parseField(rawField(
    data,
    offset,
    index,
  ), radix);
  const fields: CpioFields = [
    parse(ZERO),
    parse(ONE),
    parse(TWO),
    mk(parse(THREE), /m1gi/u),
    parse(FOUR),
    parse(FIVE),
    mk(parse(SIX), /mu0/u),
    parse(SEVEN),
    mk(parse(EIGHT), /m1gr/u),
    parse(NINE),
    mk(parse(TEN), /m1h1/u),
    parse(ELEVEN),
    parse(TWELVE),
  ];
  return { fields, radix };
};
