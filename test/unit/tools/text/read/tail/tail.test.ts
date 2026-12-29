import { expect, it } from 'vitest';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import { RangeSelector as TailRangeSelector } from '@/tools/text/read/tail/range-selector.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

const THREE_LINES = 3;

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
  expect(() => selector.assertOptions({ bytes: ONE, lines: ONE }))
    .toThrow('tail accepts either lines or bytes, not both.');
  expect(() => selector.assertOptions({ lines: ONE })).not.toThrow();
  expect(() => selector.assertOptions({})).not.toThrow();
  expect(selector.needsHeader(TWO, {})).toBe(true);
  expect(selector.needsHeader(ONE, {})).toBe(false);
  expect(selector.needsHeader(ONE, { verbose: true })).toBe(true);
  expect(selector.needsHeader(TWO, { quiet: true })).toBe(false);
  const input = { bytes: TWO, lines: THREE_LINES };
  expect(selector.rangeFor(input)).toEqual({ count: TWO, input });
  expect(selector.rangeFor({ lines: THREE_LINES }).count).toBe(THREE_LINES);
  expect(selector.rangeFor({}).count).toBe(TEN);
});

it('slices tail bytes and lines with optional start offsets', (): void => {
  const slicer = new TailBufferSlicer();
  expect(slicer.slice(Buffer.from('abcdef'), { count: TWO, input: { bytes: TWO } }).toString('utf8'))
    .toBe('ef');
  expect(slicer.slice(Buffer.from('a\nb\nc\n'), { count: TWO, input: {} }).toString('utf8'))
    .toBe('b\nc\n');
  expect(slicer.slice(Buffer.from('a\nb\nc'), { count: TWO, input: {} }).toString('utf8'))
    .toBe('b\nc');
  expect(slicer.slice(Buffer.from('a\nb\nc'), {
    count: ONE,
    input: { fromStart: true },
  }).toString('utf8')).toBe('a\nb\nc');
});

it('tails stdin lines with default and explicit counts', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new TailTool();
    const defaults = await textToolSupport.invoke(
      tool,
      fixture,
      { lines: TWO },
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
      lines: ONE,
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(result))
      .toBe('==> a.txt <==\na\n\n==> b.txt <==\nb\n');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
    expect(fixture.permission.requests).toHaveLength(ONE);
    const quiet = await textToolSupport.invoke(tool, fixture, {
      lines: ONE,
      paths: ['a.txt', 'b.txt'],
      quiet: true,
    });
    expect(textToolSupport.text(quiet)).toBe('a\nb\n');
    const verbose = await textToolSupport.invoke(tool, fixture, {
      lines: ONE,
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
      bytes: TWO,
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
      { bytes: ONE, lines: ONE },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: ONE, paths: ['missing.txt'] },
      'not-found',
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: ONE },
    );
  });
});
