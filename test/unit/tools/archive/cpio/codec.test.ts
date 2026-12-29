import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { FieldRecordParser as CpioFieldRecordParser } from '@/tools/archive/cpio/records/field-record-parser.js';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { HexFieldFormatter as CpioHexFieldFormatter } from '@/tools/archive/cpio/records/hex-field-formatter.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { CpioDecoder as NewcCpioDecoder } from '@/tools/archive/cpio/newc/cpio-decoder.js';
import { CpioEncoder as NewcCpioEncoder } from '@/tools/archive/cpio/newc/cpio-encoder.js';
import { CpioHeaderEncoder as NewcCpioHeaderEncoder } from '@/tools/archive/cpio/newc/cpio-header-encoder.js';
import { NumberCpioFieldParser } from '@/tools/archive/cpio/records/number-cpio-field-parser.js';
import { Values } from '@/core/support/numbers/values.js';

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
  gid: Digits.zero,
  mode: OCTAL_FILE_MODE,
  mtime: Digits.zero,
  name,
  uid: Digits.zero,
});

const memberFields = (nameSize: number, size: number): number[] => [
  Digits.one,
  OCTAL_FILE_MODE,
  Digits.zero,
  Digits.zero,
  Digits.one,
  Digits.zero,
  size,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  nameSize,
  Digits.zero,
];

const trailerFields = (nameSize: number): number[] => [
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.one,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  Digits.zero,
  nameSize,
  Digits.zero,
];

const legacyArchive = (name: string, content: string): Buffer => {
  const nameBytes = Buffer.from(`${name}\0`, 'utf8');
  const data = Buffer.from(content);
  const trailer = Buffer.from('TRAILER!!!\0', 'utf8');
  return Buffer.concat([
    headerFields(memberFields(nameBytes.length, data.length)),
    nameBytes,
    Buffer.alloc(align4(nameBytes.length), Digits.zero),
    data,
    Buffer.alloc(align4(data.length), Digits.zero),
    headerFields(trailerFields(trailer.length)),
    trailer,
    Buffer.alloc(align4(trailer.length), Digits.zero),
  ]);
};

it('formats and parses cpio hex and octal fields', (): void => {
  expect(formatter.format(FIFTEEN)).toBe('0000000f');
  expect(() => formatter.format(FRACTION)).toThrow('out of range');
  expect(() => formatter.format(NEGATIVE_ONE)).toThrow('out of range');
  expect(() => formatter.format(OVERFLOW)).toThrow('out of range');
  const parser = new NumberCpioFieldParser();
  expect(parser.parse('00000010', Values.sixteen)).toBe(Values.sixteen);
  expect(parser.parse('00000010', Digits.eight)).toBe(Digits.eight);
  expect(() => parser.parse('zzzzzzzz', Values.sixteen)).toThrow('Invalid cpio numeric field');
  expect(() => parser.parse('00000008', Digits.eight)).toThrow('Invalid cpio numeric field');
  expect(new NewcCpioHeaderEncoder().encode([Digits.one])
    .toString('ascii'))
    .toBe('07070100000001');
});

it('encodes and decodes newc members with trailer and padding', (): void => {
  const encoder = new NewcCpioEncoder();
  const members: ArchiveMember[] = [member('a.txt', 'hi'), member('b.txt', 'odd')];
  const encoded = encoder.encode(members, Digits.zero);
  const decoded = new NewcCpioDecoder().decode(encoded);
  const [first, second] = decoded.entries;
  expect(first?.name).toBe('a.txt');
  expect(second?.name).toBe('b.txt');
  expect(first?.data.toString()).toBe('hi');
  expect(encoder.encode([]).length > Digits.zero).toBe(true);
  const legacyDecoded = new NewcCpioDecoder().decode(legacyArchive('legacy.txt', 'hello'));
  const [legacy] = legacyDecoded.entries;
  expect(legacyDecoded.entries).toHaveLength(Digits.one);
  expect(legacy?.data.toString()).toBe('hello');
  const trailing = Buffer.concat([encoded, Buffer.from([Digits.one])]);
  expect(() => new NewcCpioDecoder().decode(trailing)).toThrow('Trailing cpio data');
  expect(() => new NewcCpioDecoder().decode(Buffer.alloc(HEADER_LENGTH)))
    .toThrow('Unsupported cpio format');
});

it('detects hex and octal cpio radix fields', (): void => {
  const parser = new CpioFieldRecordParser();
  const hexFields = blankFields();
  hexFields[Digits.one] = '000081a4';
  expect(parser.parse(rawHeader(hexFields), Digits.zero).radix).toBe(Values.sixteen);
  const octalFields = blankFields();
  octalFields[Digits.one] = '00040755';
  expect(parser.parse(rawHeader(octalFields), Digits.zero).radix).toBe(Digits.eight);
  expect(parser.parse(
    rawHeader(blankFields()),
    Digits.zero,
    Values.sixteen,
  ).radix).toBe(Values.sixteen);
  expect(parser.parse(
    rawHeader(blankFields()),
    Digits.zero,
    Digits.eight,
  ).radix).toBe(Digits.eight);
});

it('detects radix from zero modes using name sizes', (): void => {
  const parser = new CpioFieldRecordParser();
  const zeroOctal = blankFields();
  zeroOctal[NAME_INDEX] = '00000010';
  const octalBody = Buffer.concat([rawHeader(zeroOctal), Buffer.alloc(Digits.eight)]);
  expect(parser.parse(octalBody, Digits.zero).radix).toBe(Digits.eight);
  const zeroHex = blankFields();
  zeroHex[NAME_INDEX] = '00000005';
  const hexBody = Buffer.concat([rawHeader(zeroHex), Buffer.alloc(Digits.five)]);
  expect(parser.parse(hexBody, Digits.zero).radix).toBe(Values.sixteen);
});

it('rejects invalid cpio modes and truncated names', (): void => {
  const parser = new CpioFieldRecordParser();
  const badMode = blankFields();
  badMode[Digits.one] = '00000755';
  expect(() => parser.parse(rawHeader(badMode), Digits.zero)).toThrow('Invalid cpio mode field');
  const notOctal = blankFields();
  notOctal[NAME_INDEX] = 'ffffffff';
  expect(() => parser.parse(rawHeader(notOctal), Digits.zero)).toThrow('Truncated cpio name');
  const zeroMode = blankFields();
  zeroMode[NAME_INDEX] = '00000010';
  expect(() => parser.parse(rawHeader(zeroMode), Digits.zero)).toThrow('Truncated cpio name');
});

it('checks cpio name fit boundaries', (): void => {
  const parser = new CpioFieldRecordParser();
  const header = rawHeader(blankFields());
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + Values.ten),
    Digits.zero,
    Digits.zero,
  )).toBe(false);
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + Digits.two),
    Digits.zero,
    NAME_SIZE,
  )).toBe(false);
  const nonTerminated = Buffer.concat([header, Buffer.alloc(Digits.six)]);
  nonTerminated[HEADER_LENGTH + Digits.four] = Digits.one;
  expect(parser.nameFits(
    nonTerminated,
    Digits.zero,
    NAME_SIZE,
  )).toBe(false);
  expect(parser.nameFits(
    Buffer.alloc(HEADER_LENGTH + Digits.five),
    Digits.zero,
    NAME_SIZE,
  )).toBe(true);
});
