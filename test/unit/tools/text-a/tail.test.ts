import { expect, it } from 'vitest';
import { ONE } from '@/core/support/numbers/one.js';
import { TailBufferSlicer } from '@/tools/tail/tail-follow-buffer.js';
import { TailRangeSelector } from '@/tools/tail/select-tail-range.js';
import { TailTool } from '@/tools/tail-tool.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { textToolSupport } from '@support/tools/text-a/text-tool-support.js';
import { TWO } from '@/core/support/numbers/two.js';

const THREE_LINES = 3;

it('exposes tail tool metadata and schema', (): void => {
  const tool = new TailTool();
  expect(tool.name).toBe('tail');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('`tail` semantics');
  expect(tool.schema).toBeDefined();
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

it('tails multiple files with headers', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const result = await textToolSupport.invoke(new TailTool(), fixture, {
      lines: ONE,
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(result))
      .toBe('==> a.txt <==\na\n==> b.txt <==\nb\n');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
    expect(fixture.permission.requests).toHaveLength(ONE);
  });
});

it('suppresses quiet headers and adds verbose single-file headers', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const tool = new TailTool();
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
    await expect(textToolSupport.invoke(tool, fixture, {
      bytes: ONE,
      lines: ONE,
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(tool, fixture, {
      lines: ONE,
      paths: ['missing.txt'],
    })).rejects.toMatchObject({ code: 'not-found' });
    await expect(textToolSupport.invoke(
      tool,
      fixture,
      { lines: ONE },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
