import { expect, it } from 'vitest';
import { arFixtureSupport } from '@support/tools/archive/ar-fixture-support.js';
import { HeaderParser as ArHeaderParser } from '@/tools/archive/ar/header-parser.js';
import { MemberDecoder as ArMemberDecoder } from '@/tools/archive/ar/member-decoder.js';
import { CollectionSizes } from '@/core/collection-sizes.js';

it('parses ar headers and validates envelope fields', (): void => {
  const parser = new ArHeaderParser();
  expect(parser.parse(arFixtureSupport.blankHeader())).toEqual(arFixtureSupport.defaultHeader);
  expect(parser.parse(arFixtureSupport.blankHeader(arFixtureSupport.explicitOverrides)))
    .toEqual(arFixtureSupport.explicitHeader);
  expect(() => parser.parse(arFixtureSupport.blankHeader({ end: 'xx' })))
    .toThrow('Corrupt ar header');
  expect(() => parser.parse(arFixtureSupport.blankHeader({ size: '' })))
    .toThrow('Invalid ar size field');
  expect(() => parser.parse(arFixtureSupport.blankHeader({ mtime: 'xx' })))
    .toThrow('Invalid ar mtime field');
  expect(() => parser.parse(arFixtureSupport.blankHeader({ mode: '9' })))
    .toThrow('Invalid ar mode field');
});

it('rejects non-ar archives and skips symbol-table names', (): void => {
  const decoder = new ArMemberDecoder();
  expect(() => decoder.decode(Buffer.from('not ar'))).toThrow('Not an ar archive');
  expect(decoder.decode(arFixtureSupport.magic)).toEqual([]);
  const skipped = Buffer.concat([
    arFixtureSupport.magic,
    ...arFixtureSupport.skippedMembers.map(arFixtureSupport.encoded),
  ]);
  expect(decoder.decode(skipped)).toEqual([]);
});

it('decodes ar members and rejects truncated payloads', (): void => {
  const decoder = new ArMemberDecoder();
  const payload = Buffer.concat([
    arFixtureSupport.magic,
    arFixtureSupport.encoded('real.txt'),
    Buffer.from('x', 'ascii'),
  ]);
  expect(decoder.decode(payload)).toHaveLength(CollectionSizes.single);
  const truncated = Buffer.concat([
    arFixtureSupport.magic,
    arFixtureSupport.encodedSize(
      'trunc.txt',
      arFixtureSupport.actualPayloadBytes + arFixtureSupport.declaredSizeExcess,
    ),
    Buffer.from('ab', 'ascii'),
  ]);
  expect(() => decoder.decode(truncated)).toThrow('Truncated ar member');
});
