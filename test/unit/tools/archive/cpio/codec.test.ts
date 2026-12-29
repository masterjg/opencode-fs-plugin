import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { FieldRecordParser as CpioFieldRecordParser } from '@/tools/archive/cpio/records/field-record-parser.js';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { HexFieldFormatter as CpioHexFieldFormatter } from '@/tools/archive/cpio/records/hex-field-formatter.js';
import { CpioDecoder as NewcCpioDecoder } from '@/tools/archive/cpio/newc/cpio-decoder.js';
import { CpioEncoder as NewcCpioEncoder } from '@/tools/archive/cpio/newc/cpio-encoder.js';
import { CpioHeaderEncoder as NewcCpioHeaderEncoder } from '@/tools/archive/cpio/newc/cpio-header-encoder.js';
import { NumberCpioFieldParser } from '@/tools/archive/cpio/records/number-cpio-field-parser.js';
import { NumberRadices } from '@/core/support/number-radices.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const LARGEST_SINGLE_HEX_DIGIT = 15;
const FRACTIONAL_FORMAT_VALUE = 1.5;
const NEGATIVE_FORMAT_VALUE = -1;
const OVERFLOW_FORMAT_VALUE = 0x100000000;
const REGULAR_FILE_MODE = 0o100644;
const HEADER_LENGTH = 110;
const NAME_INDEX = 11;
const MODE_INDEX = 1;
const NAME_SIZE = 5;
const MEMBER_INODE = 1;
const MEMBER_LINK_COUNT = 1;
const UNSET_FIELD_VALUE = 0;
const ZERO_FILL_BYTE = 0;
const VALUE_OF_HEXADECIMAL_TEN = 16;
const VALUE_OF_OCTAL_TEN = 8;
const ENCODED_HEADER_FIELD_VALUE = 1;
const ENCODE_TIMESTAMP = 0;
const NON_ZERO_BYTE = 1;
const OCTAL_ENCODED_NAME_BYTES = 8;
const SPARE_BODY_BYTES = 10;
const SHORT_NAME_BODY_BYTES = 2;
const UNTERMINATED_NAME_BODY_BYTES = 6;
const NAME_LAST_BYTE_OFFSET = NAME_SIZE - SequenceIndexes.next;
const formatter = new CpioHexFieldFormatter();
const {
  align4,
  blankFields,
  headerFields,
  rawHeader,
} = cpioFixtureSupport;
const member = (name: string, data: string): ArchiveMember => ({
  data: Buffer.from(data),
  gid: UNSET_FIELD_VALUE,
  mode: REGULAR_FILE_MODE,
  mtime: UNSET_FIELD_VALUE,
  name,
  uid: UNSET_FIELD_VALUE,
});
const memberFields = (nameSize: number, size: number): number[] => [
  MEMBER_INODE,
  REGULAR_FILE_MODE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  MEMBER_LINK_COUNT,
  UNSET_FIELD_VALUE,
  size,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  nameSize,
  UNSET_FIELD_VALUE,
];
const trailerFields = (nameSize: number): number[] => [
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  MEMBER_LINK_COUNT,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  UNSET_FIELD_VALUE,
  nameSize,
  UNSET_FIELD_VALUE,
];
const legacyArchive = (name: string, content: string): Buffer => {
  const nameBytes = Buffer.from(`${name}\0`, 'utf8');
  const data = Buffer.from(content);
  const trailer = Buffer.from('TRAILER!!!\0', 'utf8');
  return Buffer.concat([
    headerFields(memberFields(nameBytes.length, data.length)),
    nameBytes,
    Buffer.alloc(align4(nameBytes.length), ZERO_FILL_BYTE),
    data,
    Buffer.alloc(align4(data.length), ZERO_FILL_BYTE),
    headerFields(trailerFields(trailer.length)),
    trailer,
    Buffer.alloc(align4(trailer.length), ZERO_FILL_BYTE),
  ]);
};
it('formats and parses cpio hex and octal fields', (): void => {
  expect(formatter.format(LARGEST_SINGLE_HEX_DIGIT)).toBe('0000000f');
  expect(() => formatter.format(FRACTIONAL_FORMAT_VALUE)).toThrow('out of range');
  expect(() => formatter.format(NEGATIVE_FORMAT_VALUE)).toThrow('out of range');
  expect(() => formatter.format(OVERFLOW_FORMAT_VALUE)).toThrow('out of range');
  const parser = new NumberCpioFieldParser();
  expect(parser.parse('00000010', NumberRadices.hexadecimal)).toBe(VALUE_OF_HEXADECIMAL_TEN);
  expect(parser.parse('00000010', NumberRadices.octal)).toBe(VALUE_OF_OCTAL_TEN);
  expect(() => parser.parse('zzzzzzzz', NumberRadices.hexadecimal)).toThrow('Invalid cpio numeric field');
  expect(() => parser.parse('00000008', NumberRadices.octal)).toThrow('Invalid cpio numeric field');
  expect(new NewcCpioHeaderEncoder().encode([ENCODED_HEADER_FIELD_VALUE])
    .toString('ascii'))
    .toBe('07070100000001');
});
it('encodes and decodes newc members with trailer and padding', (): void => {
  const encoder = new NewcCpioEncoder();
  const members: ArchiveMember[] = [member('a.txt', 'hi'), member('b.txt', 'odd')];
  const encoded = encoder.encode(members, ENCODE_TIMESTAMP);
  const decoded = new NewcCpioDecoder().decode(encoded);
  const [first, second] = decoded.entries;
  expect(first?.name).toBe('a.txt');
  expect(second?.name).toBe('b.txt');
  expect(first?.data.toString()).toBe('hi');
  expect(encoder.encode([]).length > CollectionSizes.empty).toBe(true);
  const legacyDecoded = new NewcCpioDecoder().decode(legacyArchive('legacy.txt', 'hello'));
  const [legacy] = legacyDecoded.entries;
  expect(legacyDecoded.entries).toHaveLength(CollectionSizes.single);
  expect(legacy?.data.toString()).toBe('hello');
  const trailing = Buffer.concat([encoded, Buffer.from([NON_ZERO_BYTE])]);
  expect(() => new NewcCpioDecoder().decode(trailing)).toThrow('Trailing cpio data');
  expect(() => new NewcCpioDecoder().decode(Buffer.alloc(HEADER_LENGTH))).toThrow('Unsupported cpio format');
});
it('detects hex and octal cpio radix fields', (): void => {
  const parser = new CpioFieldRecordParser();
  const hexFields = blankFields();
  hexFields[MODE_INDEX] = '000081a4';
  expect(parser.parse(rawHeader(hexFields), SequenceIndexes.first).radix).toBe(NumberRadices.hexadecimal);
  const octalFields = blankFields();
  octalFields[MODE_INDEX] = '00040755';
  expect(parser.parse(rawHeader(octalFields), SequenceIndexes.first).radix).toBe(NumberRadices.octal);
  expect(parser.parse(
    rawHeader(blankFields()),
    SequenceIndexes.first,
    NumberRadices.hexadecimal,
  ).radix).toBe(NumberRadices.hexadecimal);
  expect(parser.parse(
    rawHeader(blankFields()),
    SequenceIndexes.first,
    NumberRadices.octal,
  ).radix).toBe(NumberRadices.octal);
});
it('detects radix from zero modes using name sizes', (): void => {
  const parser = new CpioFieldRecordParser();
  const zeroOctal = blankFields();
  zeroOctal[NAME_INDEX] = '00000010';
  const octalBody = Buffer.concat([rawHeader(zeroOctal), Buffer.alloc(OCTAL_ENCODED_NAME_BYTES)]);
  expect(parser.parse(octalBody, SequenceIndexes.first).radix).toBe(NumberRadices.octal);
  const zeroHex = blankFields();
  zeroHex[NAME_INDEX] = '00000005';
  const hexBody = Buffer.concat([rawHeader(zeroHex), Buffer.alloc(NAME_SIZE)]);
  expect(parser.parse(hexBody, SequenceIndexes.first).radix).toBe(NumberRadices.hexadecimal);
});
it('rejects invalid cpio modes and truncated names', (): void => {
  const parser = new CpioFieldRecordParser();
  const badMode = blankFields();
  badMode[MODE_INDEX] = '00000755';
  expect(() => parser.parse(rawHeader(badMode), SequenceIndexes.first)).toThrow('Invalid cpio mode field');
  const notOctal = blankFields();
  notOctal[NAME_INDEX] = 'ffffffff';
  expect(() => parser.parse(rawHeader(notOctal), SequenceIndexes.first)).toThrow('Truncated cpio name');
  const zeroMode = blankFields();
  zeroMode[NAME_INDEX] = '00000010';
  expect(() => parser.parse(rawHeader(zeroMode), SequenceIndexes.first)).toThrow('Truncated cpio name');
});
it('checks cpio name fit boundaries', (): void => {
  const parser = new CpioFieldRecordParser();
  const header = rawHeader(blankFields());
  const spare = Buffer.alloc(HEADER_LENGTH + SPARE_BODY_BYTES);
  expect(parser.nameFits(
    spare,
    SequenceIndexes.first,
    CollectionSizes.empty,
  )).toBe(false);
  const short = Buffer.alloc(HEADER_LENGTH + SHORT_NAME_BODY_BYTES);
  expect(parser.nameFits(
    short,
    SequenceIndexes.first,
    NAME_SIZE,
  )).toBe(false);
  const nonTerminated = Buffer.concat([header, Buffer.alloc(UNTERMINATED_NAME_BODY_BYTES)]);
  nonTerminated[HEADER_LENGTH + NAME_LAST_BYTE_OFFSET] = NON_ZERO_BYTE;
  expect(parser.nameFits(
    nonTerminated,
    SequenceIndexes.first,
    NAME_SIZE,
  )).toBe(false);
  const fitting = Buffer.alloc(HEADER_LENGTH + NAME_SIZE);
  expect(parser.nameFits(
    fitting,
    SequenceIndexes.first,
    NAME_SIZE,
  )).toBe(true);
});
