import { expect, it } from 'vitest';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { PartReader as CpioHeaderPartReader } from '@/tools/archive/cpio/header/part-reader.js';
import { RecordDecoder as CpioMemberRecordDecoder } from '@/tools/archive/cpio/member/record-decoder.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const HEADER_LENGTH = 110;
const NAME_BYTES = 2;
const BLOCK = 4;
const SMALL = 10;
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
    Buffer.alloc(THREE),
  ]);
  expect(parts.read(
    body,
    ZERO,
    NAME_BYTES,
    ZERO,
    false,
  ).span.dataStart)
    .toBe(HEADER_LENGTH + NAME_BYTES);
  expect(parts.read(
    body,
    ZERO,
    NAME_BYTES,
    ZERO,
    true,
  ).span.dataStart)
    .toBe(HEADER_LENGTH + NAME_BYTES + align4(NAME_BYTES));
});

it('rejects truncated cpio names', (): void => {
  const parts = new CpioHeaderPartReader();
  expect(() => parts.read(
    Buffer.alloc(HEADER_LENGTH),
    ZERO,
    ONE,
    ZERO,
    false,
  ))
    .toThrow('Truncated cpio name');
});

it('rejects truncated cpio member data', (): void => {
  const parts = new CpioHeaderPartReader();
  const header = rawHeader(blankFields());
  expect(() => parts.read(
    Buffer.concat([header, Buffer.from([ZERO])]),
    ZERO,
    ONE,
    ZERO,
    false,
  )).toThrow('Truncated cpio member');
  const longBody = Buffer.concat([
    header,
    Buffer.from([ZERO]),
    Buffer.alloc(BLOCK),
  ]);
  expect(() => parts.read(
    longBody,
    ZERO,
    ONE,
    SMALL,
    false,
  ))
    .toThrow('Truncated cpio member');
});

it('rejects truncated and unsupported cpio headers', (): void => {
  const decoder = new CpioMemberRecordDecoder();
  expect(() => decoder.decode(
    Buffer.alloc(SMALL),
    ZERO,
    false,
  ))
    .toThrow('Truncated cpio header');
  expect(() => decoder.decode(
    Buffer.alloc(HEADER_LENGTH),
    ZERO,
    false,
  ))
    .toThrow('Unsupported cpio format');
});

it('rejects invalid cpio modes on zero modes', (): void => {
  const decoder = new CpioMemberRecordDecoder();
  const body = Buffer.concat([
    headerWith(NAME_INDEX, '00000001'),
    Buffer.from([ZERO]),
    Buffer.alloc(ONE),
  ]);
  expect(() => decoder.decode(
    body,
    ZERO,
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
    Buffer.from([ONE]),
  ]);
  expect(() => decoder.decode(
    body,
    ZERO,
    false,
  )).toThrow('Truncated cpio member');
});
