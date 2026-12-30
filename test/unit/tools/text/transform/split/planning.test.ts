import { expect, it } from 'vitest';
import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { ChunkPlanner as SplitChunkPlanner } from '@/tools/text/transform/split/chunk-planner.js';

const CHUNK_BYTE_SIZE = 2;

const NAME_COUNT = 27;

const OVER_CAPACITY = 11;

const PAIR_LINE_CHUNK_SIZE = 2;

const SINGLE_LINE_CHUNK_SIZE = 1;

const SINGLE_SUFFIX_LENGTH = 1;

const THREE_CHUNK_COUNT = 3;

const TWO_CHUNK_COUNT = 2;

const TWO_SUFFIX_LENGTH = 2;

/**
 * Allocates an empty buffer for split boundary cases.
 *
 * @returns The resulting value.
 */
const emptyBuffer = (): Buffer => Buffer.alloc(CollectionSizes.empty);

/**
 * Splits text into chunks at the requested line size.
 *
 * @param planner The planner input.
 * @param text The text input.
 * @param size The size input.
 * @returns The resulting value.
 */
const linesOf = async function linesOf(
  planner: SplitChunkPlanner,
  text: string,
  size: number,
): Promise<string[]> {
  const chunks = await planner.lines(Buffer.from(text), size);
  return chunks.map((chunk: Buf): string => chunk.toString());
};

it('plans byte chunks and line chunks', async (): Promise<void> => {
  const planner = new SplitChunkPlanner();
  const bytes = planner.bytes(Buffer.from('abcde'), CHUNK_BYTE_SIZE);
  expect(bytes.map((chunk: Buf): string => chunk.toString())).toEqual([
    'ab',
    'cd',
    'e',
  ]);
  expect(planner.bytes(emptyBuffer(), CHUNK_BYTE_SIZE)).toEqual([emptyBuffer()]);
  expect(await linesOf(
    planner,
    'a\nb\n',
    SINGLE_LINE_CHUNK_SIZE,
  )).toEqual(['a\n', 'b\n']);
  expect(await linesOf(
    planner,
    'a\nb',
    PAIR_LINE_CHUNK_SIZE,
  )).toEqual(['a\nb']);
  expect(await linesOf(
    planner,
    'a\nb\nc\n',
    PAIR_LINE_CHUNK_SIZE,
  )).toEqual(['a\nb\n', 'c\n']);
  expect(await linesOf(
    planner,
    '',
    SINGLE_LINE_CHUNK_SIZE,
  )).toEqual(['']);
});

it('builds alphabetic and numeric chunk names', (): void => {
  const planner = new SplitChunkPlanner();
  const alphabetic = planner.names(TWO_CHUNK_COUNT, {
    additional: '--',
    numeric: false,
    prefix: 'p',
    suffixLength: SINGLE_SUFFIX_LENGTH,
  });
  expect(alphabetic).toEqual(['pa--', 'pb--']);
  expect(planner.names(TWO_CHUNK_COUNT, {
    additional: '',
    numeric: true,
    prefix: '',
    suffixLength: TWO_SUFFIX_LENGTH,
  })).toEqual(['00', '01']);
  expect(planner.names(NAME_COUNT, {
    additional: '',
    numeric: false,
    prefix: '',
    suffixLength: TWO_SUFFIX_LENGTH,
  }).at(SequenceIndexes.previous)).toBe('ba');
});

it('validates chunk capacity for alphabetic and numeric suffixes', (): void => {
  const planner = new SplitChunkPlanner();
  expect(() => planner.validateCapacity(
    TWO_CHUNK_COUNT,
    SINGLE_SUFFIX_LENGTH,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    THREE_CHUNK_COUNT,
    SINGLE_SUFFIX_LENGTH,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    OVER_CAPACITY,
    SINGLE_SUFFIX_LENGTH,
    true,
  )).toThrow();
});
