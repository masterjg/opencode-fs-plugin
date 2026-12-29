import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { FieldRecordParser as CpioFieldRecordParser } from '@/tools/archive/cpio/records/field-record-parser.js';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { HexFieldFormatter as CpioHexFieldFormatter } from '@/tools/archive/cpio/records/hex-field-formatter.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { FIVE } from '@/core/support/numbers/digits/five.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { CpioDecoder as NewcCpioDecoder } from '@/tools/archive/cpio/newc/cpio-decoder.js';
import { CpioEncoder as NewcCpioEncoder } from '@/tools/archive/cpio/newc/cpio-encoder.js';
import { CpioHeaderEncoder as NewcCpioHeaderEncoder } from '@/tools/archive/cpio/newc/cpio-header-encoder.js';
import { NumberCpioFieldParser } from '@/tools/archive/cpio/records/number-cpio-field-parser.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const FIFTEEN = 15;
const FRACTION = 1.5;
const NEGATIVE_ONE = -1;
const OVERFLOW = 0x100000000;
const OCTAL_FILE_MODE = 0o100644;
const HEADER_LENGTH = 110;
const NAME_INDEX = 11;
const NAME_SIZE = 5;

const formatter = new CpioHexFieldFormatter();
const {
  align4,
  blankFields,
  headerFields,
  rawHeader,
} = cpioFixtureSupport;

const member = (name: string, data: string): ArchiveMember => ({
  data: Buffer.from(data),
  gid: ZERO,
  mode: OCTAL_FILE_MODE,
  mtime: ZERO,
  name,
  uid: ZERO,
});

const memberFields = (nameSize: number, size: number): number[] => [
  ONE,
  OCTAL_FILE_MODE,
  ZERO,
  ZERO,
  ONE,
  ZERO,
  size,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  nameSize,
  ZERO,
];

const trailerFields = (nameSize: number): number[] => [
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  ONE,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  ZERO,
  nameSize,
  ZERO,
];

const legacyArchive = (name: string, content: string): Buffer => {
  const nameBytes = Buffer.from(`${name}\0`, 'utf8');
  const data = Buffer.from(content);
  const trailer = Buffer.from('TRAILER!!!\0', 'utf8');
  return Buffer.concat([
    headerFields(memberFields(nameBytes.length, data.length)),
    nameBytes,
    Buffer.alloc(align4(nameBytes.length), ZERO),
    data,
    Buffer.alloc(align4(data.length), ZERO),
    headerFields(trailerFields(trailer.length)),
    trailer,
    Buffer.alloc(align4(trailer.length), ZERO),
  ]);
};

it('formats and parses cpio hex and octal fields', (): void => {
  expect(formatter.format(FIFTEEN)).toBe('0000000f');
  expect(() => formatter.format(FRACTION)).toThrow('out of range');
  expect(() => formatter.format(NEGATIVE_ONE)).toThrow('out of range');
  expect(() => formatter.format(OVERFLOW)).toThrow('out of range');
  const parser = new NumberCpioFieldParser();
  expect(parser.parse('00000010', SIXTEEN)).toBe(SIXTEEN);
  expect(parser.parse('00000010', EIGHT)).toBe(EIGHT);
  expect(() => parser.parse('zzzzzzzz', SIXTEEN)).toThrow('Invalid cpio numeric field');
  expect(() => parser.parse('00000008', EIGHT)).toThrow('Invalid cpio numeric field');
  expect(new NewcCpioHeaderEncoder().encode([ONE])
    .toString('ascii'))
    .toBe('07070100000001');
});

it('encodes and decodes newc members with trailer and padding', (): void => {
  const encoder = new NewcCpioEncoder();
  const members: ArchiveMember[] = [member('a.txt', 'hi'), member('b.txt', 'odd')];
  const encoded = encoder.encode(members, ZERO);
  const decoded = new NewcCpioDecoder().decode(encoded);
  const [first, second] = decoded.entries;
  expect(first?.name).toBe('a.txt');
  expect(second?.name).toBe('b.txt');
  expect(first?.data.toString()).toBe('hi');
  expect(encoder.encode([]).length > ZERO).toBe(true);
  const legacyDecoded = new NewcCpioDecoder().decode(legacyArchive('legacy.txt', 'hello'));
  const [legacy] = legacyDecoded.entries;
  expect(legacyDecoded.entries).toHaveLength(ONE);
  expect(legacy?.data.toString()).toBe('hello');
  const trailing = Buffer.concat([encoded, Buffer.from([ONE])]);
  expect(() => new NewcCpioDecoder().decode(trailing)).toThrow('Trailing cpio data');
  expect(() => new NewcCpioDecoder().decode(Buffer.alloc(HEADER_LENGTH)))
    .toThrow('Unsupported cpio format');
});

it('detects hex and octal cpio radix fields', (): void => {
  const parser = new CpioFieldRecordParser();
  const hexFields = blankFields();
  hexFields[ONE] = '000081a4';
  expect(parser.parse(rawHeader(hexFields), ZERO).radix).toBe(SIXTEEN);
  const octalFields = blankFields();
  octalFields[ONE] = '00040755';
  expect(parser.parse(rawHeader(octalFields), ZERO).radix).toBe(EIGHT);
  expect(parser.parse(
    rawHeader(blankFields()),
    ZERO,
    SIXTEEN,
  ).radix).toBe(SIXTEEN);
  expect(parser.parse(
    rawHeader(blankFields()),
    ZERO,
    EIGHT,
  ).radix).toBe(EIGHT);
});

it('detects radix from zero modes using name sizes', (): void => {
  const parser = new CpioFieldRecordParser();
  const zeroOctal = blankFields();
  zeroOctal[NAME_INDEX] = '00000010';
  const octalBody = Buffer.concat([rawHeader(zeroOctal), Buffer.alloc(EIGHT)]);
  expect(parser.parse(octalBody, ZERO).radix).toBe(EIGHT);
  const zeroHex = blankFields();
  zeroHex[NAME_INDEX] = '00000005';
  const hexBody = Buffer.concat([rawHeader(zeroHex), Buffer.alloc(FIVE)]);
  expect(parser.parse(hexBody, ZERO).radix).toBe(SIXTEEN);
});

it('rejects invalid cpio modes and truncated names', (): void => {
  const parser = new CpioFieldRecordParser();
  const badMode = blankFields();
  badMode[ONE] = '00000755';
  expect(() => parser.parse(rawHeader(badMode), ZERO)).toThrow('Invalid cpio mode field');
  const notOctal = blankFields();
  notOctal[NAME_INDEX] = 'ffffffff';
  expect(() => parser.parse(rawHeader(notOctal), ZERO)).toThrow('Truncated cpio name');
  const zeroMode = blankFields();
  zeroMode[NAME_INDEX] = '00000010';
  expect(() => parser.parse(rawHeader(zeroMode), ZERO)).toThrow('Truncated cpio name');
});

it('checks cpio name fit boundaries', (): void => {
  const parser = new CpioFieldRecordParser();
  const header = rawHeader(blankFields());
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + TEN),
    ZERO,
    ZERO,
  )).toBe(false);
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + TWO),
    ZERO,
    NAME_SIZE,
  )).toBe(false);
  const nonTerminated = Buffer.concat([header, Buffer.alloc(SIX)]);
  nonTerminated[HEADER_LENGTH + FOUR] = ONE;
  expect(parser.nameFits(
    nonTerminated,
    ZERO,
    NAME_SIZE,
  )).toBe(false);
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + FIVE),
    ZERO,
    NAME_SIZE,
  )).toBe(true);
});
