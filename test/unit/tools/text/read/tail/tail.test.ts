import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import { RangeSelector as TailRangeSelector } from '@/tools/text/read/tail/range-selector.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { Values } from '@/core/support/numbers/values.js';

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
  expect(() => selector.assertOptions({ bytes: Digits.one, lines: Digits.one }))
    .toThrow('tail accepts either lines or bytes, not both.');
  expect(() => selector.assertOptions({ lines: Digits.one })).not.toThrow();
  expect(() => selector.assertOptions({})).not.toThrow();
  expect(selector.needsHeader(Digits.two, {})).toBe(true);
  expect(selector.needsHeader(Digits.one, {})).toBe(false);
  expect(selector.needsHeader(Digits.one, { verbose: true })).toBe(true);
  expect(selector.needsHeader(Digits.two, { quiet: true })).toBe(false);
  const input = { bytes: Digits.two, lines: THREE_LINES };
  expect(selector.rangeFor(input)).toEqual({ count: Digits.two, input });
  expect(selector.rangeFor({ lines: THREE_LINES }).count).toBe(THREE_LINES);
  expect(selector.rangeFor({}).count).toBe(Values.ten);
});

it('slices tail bytes and lines with optional start offsets', (): void => {
  const slicer = new TailBufferSlicer();
  expect(slicer.slice(Buffer.from('abcdef'), { count: Digits.two, input: { bytes: Digits.two } }).toString('utf8'))
    .toBe('ef');
  expect(slicer.slice(Buffer.from('a\nb\nc\n'), { count: Digits.two, input: {} }).toString('utf8'))
    .toBe('b\nc\n');
  expect(slicer.slice(Buffer.from('a\nb\nc'), { count: Digits.two, input: {} }).toString('utf8'))
    .toBe('b\nc');
  expect(slicer.slice(Buffer.from('a\nb\nc'), {
    count: Digits.one,
    input: { fromStart: true },
  }).toString('utf8')).toBe('a\nb\nc');
});

it('tails stdin lines with default and explicit counts', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new TailTool();
    const defaults = await textToolSupport.invoke(
      tool,
      fixture,
      { lines: Digits.two },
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
      lines: Digits.one,
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(result))
      .toBe('==> a.txt <==\na\n\n==> b.txt <==\nb\n');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
    expect(fixture.permission.requests).toHaveLength(Digits.one);
    const quiet = await textToolSupport.invoke(tool, fixture, {
      lines: Digits.one,
      paths: ['a.txt', 'b.txt'],
      quiet: true,
    });
    expect(textToolSupport.text(quiet)).toBe('a\nb\n');
    const verbose = await textToolSupport.invoke(tool, fixture, {
      lines: Digits.one,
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
      bytes: Digits.two,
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
      { bytes: Digits.one, lines: Digits.one },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: Digits.one, paths: ['missing.txt'] },
      'not-found',
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: Digits.one },
    );
  });
});
