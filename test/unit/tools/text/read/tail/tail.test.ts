import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import { RangeSelector as TailRangeSelector } from '@/tools/text/read/tail/range-selector.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const DEFAULT_LINE_COUNT = 10;
const REQUESTED_LINE_COUNT = 3;
const SINGLE_BYTE_COUNT = 1;
const SINGLE_LINE_COUNT = 1;
const TWO_BYTE_COUNT = 2;
const TWO_LINE_COUNT = 2;

it('exposes tail tool metadata and schema', (): void => {
  toolMetadataSupport.assert(
    new TailTool(),
    'tail',
    false,
    'filter',
    '`tail` semantics',
  );
});

it('validates tail options and resolves ranges', (): void => {
  const selector = new TailRangeSelector();
  expect(() => selector.assertOptions({ bytes: SINGLE_BYTE_COUNT, lines: SINGLE_LINE_COUNT }))
    .toThrow('tail accepts either lines or bytes, not both.');
  expect(() => selector.assertOptions({ lines: SINGLE_LINE_COUNT })).not.toThrow();
  expect(() => selector.assertOptions({})).not.toThrow();
  expect(selector.needsHeader(TWO_LINE_COUNT, {})).toBe(true);
  expect(selector.needsHeader(SINGLE_LINE_COUNT, {})).toBe(false);
  expect(selector.needsHeader(SINGLE_LINE_COUNT, { verbose: true })).toBe(true);
  expect(selector.needsHeader(TWO_LINE_COUNT, { quiet: true })).toBe(false);
  const input = { bytes: TWO_BYTE_COUNT, lines: REQUESTED_LINE_COUNT };
  expect(selector.rangeFor(input)).toEqual({ count: TWO_BYTE_COUNT, input });
  expect(selector.rangeFor({ lines: REQUESTED_LINE_COUNT }).count).toBe(REQUESTED_LINE_COUNT);
  expect(selector.rangeFor({}).count).toBe(DEFAULT_LINE_COUNT);
});

it('slices tail bytes and lines with optional start offsets', (): void => {
  const slicer = new TailBufferSlicer();
  const sliced = slicer.slice(
    Buffer.from('abcdef'),
    { count: TWO_BYTE_COUNT, input: { bytes: TWO_BYTE_COUNT } },
  );
  expect(sliced.toString('utf8')).toBe('ef');
  expect(slicer.slice(Buffer.from('a\nb\nc\n'), { count: TWO_LINE_COUNT, input: {} }).toString('utf8'))
    .toBe('b\nc\n');
  expect(slicer.slice(Buffer.from('a\nb\nc'), { count: TWO_LINE_COUNT, input: {} }).toString('utf8'))
    .toBe('b\nc');
  expect(slicer.slice(Buffer.from('a\nb\nc'), {
    count: SINGLE_LINE_COUNT,
    input: { fromStart: true },
  }).toString('utf8')).toBe('a\nb\nc');
});

it('tails stdin lines with default and explicit counts', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new TailTool();
    const defaults = await textToolSupport.invoke(
      tool,
      fixture,
      { lines: TWO_LINE_COUNT },
      { stdin: textToolSupport.stdin(fixture, 'a\nb\nc\n') },
    );
    expect(textToolSupport.text(defaults)).toBe('b\nc\n');
    expect(defaults.metadata).toEqual({ paths: [] });
    const all = await textToolSupport.invoke(tool, fixture, {}, {
      stdin: textToolSupport.stdin(fixture, 'x\ny\n'),
    });
    expect(textToolSupport.text(all)).toBe('x\ny\n');
  });
});

it('tails multi-file headers with quiet and verbose flags', async (): Promise<void> => {
  await textToolSupport.withHeaderFixture(async (fixture): Promise<void> => {
    const tool = new TailTool();
    const result = await textToolSupport.invoke(tool, fixture, {
      lines: SINGLE_LINE_COUNT,
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(result))
      .toBe('==> a.txt <==\na\n\n==> b.txt <==\nb\n');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    const quiet = await textToolSupport.invoke(tool, fixture, {
      lines: SINGLE_LINE_COUNT,
      paths: ['a.txt', 'b.txt'],
      quiet: true,
    });
    expect(textToolSupport.text(quiet)).toBe('a\nb\n');
    const verbose = await textToolSupport.invoke(tool, fixture, {
      lines: SINGLE_LINE_COUNT,
      paths: ['a.txt'],
      verbose: true,
    });
    expect(textToolSupport.text(verbose)).toBe('==> a.txt <==\na\n');
  });
});

it('tails bytes from one file without a header', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'abcd');
    const result = await textToolSupport.invoke(new TailTool(), fixture, {
      bytes: TWO_BYTE_COUNT,
      paths: ['data.txt'],
    });
    expect(textToolSupport.text(result)).toBe('cd');
    expect(result.metadata).toEqual({ paths: ['data.txt'] });
  });
});

it('rejects invalid tail options, missing files, and empty input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new TailTool();
    await textToolSupport.rejects(
      tool,
      fixture,
      { bytes: SINGLE_BYTE_COUNT, lines: SINGLE_LINE_COUNT },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: SINGLE_LINE_COUNT, paths: ['missing.txt'] },
      'not-found',
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: SINGLE_LINE_COUNT },
    );
  });
});
