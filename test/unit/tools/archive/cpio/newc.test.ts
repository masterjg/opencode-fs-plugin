import { expect, it } from 'vitest';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { cpioFixtureSupport } from '@support/tools/archive/cpio-fixture-support.js';
import { CpioDecoder as NewcCpioDecoder } from '@/tools/archive/cpio/newc/cpio-decoder.js';
import { CpioEncoder as NewcCpioEncoder } from '@/tools/archive/cpio/newc/cpio-encoder.js';

const REGULAR_FILE_MODE = 0o100644;

const HEADER_LENGTH = 110;

const MEMBER_INODE = 1;

const MEMBER_LINK_COUNT = 1;

const UNSET_FIELD_VALUE = 0;

const ZERO_FILL_BYTE = 0;

const ENCODE_TIMESTAMP = 0;

const NON_ZERO_BYTE = 1;

const {
  align4,
  headerFields,
} = cpioFixtureSupport;

/**
 * Handles the member operation.
 *
 * @param name The name input.
 * @param data The data input.
 * @returns The resulting value.
 */
const member = (name: string, data: string): ArchiveMember => ({
  data: Buffer.from(data),
  gid: UNSET_FIELD_VALUE,
  mode: REGULAR_FILE_MODE,
  mtime: UNSET_FIELD_VALUE,
  name,
  uid: UNSET_FIELD_VALUE,
});

/**
 * Handles the member fields operation.
 *
 * @param nameSize The name size input.
 * @param size The size input.
 * @returns The resulting value.
 */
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

/**
 * Handles the trailer fields operation.
 *
 * @param nameSize The name size input.
 * @returns The resulting value.
 */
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

/**
 * Handles the legacy archive operation.
 *
 * @param name The name input.
 * @param content The content input.
 * @returns The resulting value.
 */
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
