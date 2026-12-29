import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { RangeSelector as HeadRangeSelector } from '@/tools/text/read/head/range-selector.js';
import { HeadTool } from '@/tools/text/read/head-tool.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

const HEADER_A = '==> a.txt <==\na\n';
const HEADER_B = '==> b.txt <==\nb\n';

const makeSelector = (): HeadRangeSelector => new HeadRangeSelector(
  new BufferedStreamReader(new ErrnoErrorNormalizer()),
);

it('exposes head tool metadata and schema', (): void => {
  toolMetadataSupport.assert(
    new HeadTool(),
    'head',
    false,
    'filter',
    '`head` semantics',
  );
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

it('heads multi-file headers with verbose and quiet flags', async (): Promise<void> => {
  await textToolSupport.withHeaderFixture(async (fixture): Promise<void> => {
    const tool = new HeadTool();
    const multi = textToolSupport.text(
      await textToolSupport.invoke(tool, fixture, {
        lines: ONE,
        paths: ['a.txt', 'b.txt'],
      }),
    );
    expect(multi).toBe(`${HEADER_A}\n${HEADER_B}`);
    const verbose = textToolSupport.text(
      await textToolSupport.invoke(tool, fixture, {
        lines: ONE,
        paths: ['a.txt'],
        verbose: true,
      }),
    );
    expect(verbose).toBe(HEADER_A);
    const quiet = textToolSupport.text(
      await textToolSupport.invoke(tool, fixture, {
        lines: ONE,
        paths: ['a.txt', 'b.txt'],
        quiet: true,
      }),
    );
    expect(quiet).toBe('a\nb\n');
  });
});

it('rejects invalid head options and missing input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new HeadTool();
    await textToolSupport.rejects(
      tool,
      fixture,
      { bytes: TWO, lines: ONE },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { bytes: TWO, skip: ONE },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { lines: ONE },
    );
  });
});
