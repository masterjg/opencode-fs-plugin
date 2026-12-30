import { expect, it } from 'vitest';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { PartReader as CpioHeaderPartReader } from '@/tools/archive/cpio/header/part-reader.js';
import { RecordDecoder as CpioMemberRecordDecoder } from '@/tools/archive/cpio/member/record-decoder.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const HEADER_LENGTH = 110;

const NAME_BYTES = 2;

const CPIO_ALIGNMENT_BYTES = 4;

const TRUNCATED_MEMBER_BYTES = 10;

const SHORT_HEADER_BYTES = 10;

const BODY_TRAILER_BYTES = 3;

const MINIMAL_NAME_BYTES = 1;

const MEMBER_PADDING_BYTES = 1;

const EMPTY_MEMBER_SIZE = 0;

const ZERO_PAYLOAD_BYTE = 0;

const ONE_PAYLOAD_BYTE = 1;

const NAME_INDEX = 11;

const SIZE_INDEX = 6;

const MODE_INDEX = 1;

const FILE_MODE = '000081a4';

const TWO_NAMES = '00000002';

const {
  align4,
  blankFields,
  rawHeader,
} = cpioFixtureSupport;

/**
 * Handles the header with operation.
 *
 * @param index The index input.
 * @param value The value input.
 * @returns The resulting value.
 */
const headerWith = (index: number, value: string): Buffer => {
  const fields = blankFields();
  fields[index] = value;
  return rawHeader(fields);
};

it('computes GNU and legacy cpio header member spans', (): void => {
  const parts = new CpioHeaderPartReader();
  const header = rawHeader(blankFields());
  const body = Buffer.concat([
    header,
    Buffer.from('a\0'),
    Buffer.alloc(BODY_TRAILER_BYTES),
  ]);
  expect(parts.read(
    body,
    SequenceIndexes.first,
    NAME_BYTES,
    EMPTY_MEMBER_SIZE,
    false,
  ).span.dataStart)
    .toBe(HEADER_LENGTH + NAME_BYTES);
  expect(parts.read(
    body,
    SequenceIndexes.first,
    NAME_BYTES,
    EMPTY_MEMBER_SIZE,
    true,
  ).span.dataStart)
    .toBe(HEADER_LENGTH + NAME_BYTES + align4(NAME_BYTES));
});

it('rejects truncated cpio names', (): void => {
  const parts = new CpioHeaderPartReader();
  expect(() => parts.read(
    Buffer.alloc(HEADER_LENGTH),
    SequenceIndexes.first,
    MINIMAL_NAME_BYTES,
    EMPTY_MEMBER_SIZE,
    false,
  ))
    .toThrow('Truncated cpio name');
});

it('rejects truncated cpio member data', (): void => {
  const parts = new CpioHeaderPartReader();
  const header = rawHeader(blankFields());
  expect(() => parts.read(
    Buffer.concat([header, Buffer.from([ZERO_PAYLOAD_BYTE])]),
    SequenceIndexes.first,
    MINIMAL_NAME_BYTES,
    EMPTY_MEMBER_SIZE,
    false,
  )).toThrow('Truncated cpio member');
  const longBody = Buffer.concat([
    header,
    Buffer.from([ZERO_PAYLOAD_BYTE]),
    Buffer.alloc(CPIO_ALIGNMENT_BYTES),
  ]);
  expect(() => parts.read(
    longBody,
    SequenceIndexes.first,
    MINIMAL_NAME_BYTES,
    TRUNCATED_MEMBER_BYTES,
    false,
  ))
    .toThrow('Truncated cpio member');
});

it('rejects truncated and unsupported cpio headers', (): void => {
  const decoder = new CpioMemberRecordDecoder();
  expect(() => decoder.decode(
    Buffer.alloc(SHORT_HEADER_BYTES),
    SequenceIndexes.first,
    false,
  ))
    .toThrow('Truncated cpio header');
  expect(() => decoder.decode(
    Buffer.alloc(HEADER_LENGTH),
    SequenceIndexes.first,
    false,
  ))
    .toThrow('Unsupported cpio format');
});

it('rejects invalid cpio modes on zero modes', (): void => {
  const decoder = new CpioMemberRecordDecoder();
  const body = Buffer.concat([
    headerWith(NAME_INDEX, '00000001'),
    Buffer.from([ZERO_PAYLOAD_BYTE]),
    Buffer.alloc(MEMBER_PADDING_BYTES),
  ]);
  expect(() => decoder.decode(
    body,
    SequenceIndexes.first,
    false,
  )).toThrow('Invalid cpio mode field');
});

it('rejects truncated cpio member payloads', (): void => {
  const decoder = new CpioMemberRecordDecoder();
  const fields = blankFields();
  fields[MODE_INDEX] = FILE_MODE;
  fields[NAME_INDEX] = TWO_NAMES;
  fields[SIZE_INDEX] = '00000001';
  const body = Buffer.concat([
    rawHeader(fields),
    Buffer.from('a\0'),
    Buffer.from([ONE_PAYLOAD_BYTE]),
  ]);
  expect(() => decoder.decode(
    body,
    SequenceIndexes.first,
    false,
  )).toThrow('Truncated cpio member');
});
