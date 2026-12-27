import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { HeadRangeSelector } from '@/tools/head/select-head-range.js';
import { HeadTool } from '@/tools/head-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { textToolSupport } from '@support/tools/text-a/text-tool-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';

const HEADER_A = '==> a.txt <==\na\n';
const HEADER_B = '==> b.txt <==\nb\n';

const makeSelector = (): HeadRangeSelector => new HeadRangeSelector(
  new BufferedStreamReader(new ErrnoErrorNormalizer()),
);

it('exposes head tool metadata and schema', (): void => {
  const tool = new HeadTool();
  expect(tool.name).toBe('head');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('`head` semantics');
  expect(tool.schema).toBeDefined();
});

it('validates head count option combinations', (): void => {
  const selector = makeSelector();
  expect(() => selector.assertOptions({ bytes: TWO, lines: ONE }))
    .toThrow('head accepts either lines or bytes, not both.');
  expect(() => selector.assertOptions({ bytes: TWO, skip: ONE }))
    .toThrow('head skip applies to lines, not bytes.');
  expect(() => selector.assertOptions({ lines: ONE, skip: ONE })).not.toThrow();
  expect(() => selector.assertOptions({})).not.toThrow();
});

it('heads lines and skipped ranges from stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new HeadTool();
    const skipped = await textToolSupport.invoke(tool, fixture, {
      lines: TWO,
      skip: ONE,
    }, { stdin: textToolSupport.stdin(fixture, 'a\nb\nc') });
    expect(textToolSupport.text(skipped)).toBe('b\nc');
    const counted = await textToolSupport.invoke(tool, fixture, {
      lines: TWO,
    }, { stdin: textToolSupport.stdin(fixture, 'a\nb\nc\n') });
    expect(textToolSupport.text(counted)).toBe('a\nb\n');
  });
});

it('heads bytes and default lines from files', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\nb\nc\n');
    const tool = new HeadTool();
    const defaults = await textToolSupport.invoke(tool, fixture, {
      paths: ['a.txt'],
    });
    expect(textToolSupport.text(defaults)).toBe('a\nb\nc\n');
    expect(defaults.metadata).toEqual({ paths: ['a.txt'] });
    const bytes = await textToolSupport.invoke(tool, fixture, {
      bytes: THREE,
      paths: ['a.txt'],
    });
    expect(textToolSupport.text(bytes)).toBe('a\nb');
  });
});

it('heads verbose and quiet multi-file headers', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const tool = new HeadTool();
    const multi = await textToolSupport.invoke(tool, fixture, {
      lines: ONE,
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(multi)).toBe(`${HEADER_A}${HEADER_B}`);
    const verbose = await textToolSupport.invoke(tool, fixture, {
      lines: ONE,
      paths: ['a.txt'],
      verbose: true,
    });
    expect(textToolSupport.text(verbose)).toBe(HEADER_A);
  });
});

it('suppresses multi-file headers under quiet', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\n');
    await fixture.write('b.txt', 'b\n');
    const result = await textToolSupport.invoke(new HeadTool(), fixture, {
      lines: ONE,
      paths: ['a.txt', 'b.txt'],
      quiet: true,
    });
    expect(textToolSupport.text(result)).toBe('a\nb\n');
  });
});

it('rejects invalid head options and missing input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new HeadTool();
    await expect(textToolSupport.invoke(
      tool,
      fixture,
      { bytes: TWO, lines: ONE },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(
      tool,
      fixture,
      { bytes: TWO, skip: ONE },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(
      tool,
      fixture,
      { lines: ONE },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
