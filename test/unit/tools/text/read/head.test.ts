import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Input as HeadInput } from '@/tools/text/read/head/input.js';
import { RangeSelector as HeadRangeSelector } from '@/tools/text/read/head/range-selector.js';
import { HeadTool } from '@/tools/text/read/head-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const HEADER_A = '==> a.txt <==\na\n';

const HEADER_B = '==> b.txt <==\nb\n';

const PAIR_BYTE_COUNT = 2;

const PAIR_LINE_COUNT = 2;

const SINGLE_LINE_COUNT = 1;

const SINGLE_LINE_SKIP = 1;

const THREE_BYTE_COUNT = 3;

const QUIET_OPTIONS = {
  lines: SINGLE_LINE_COUNT,
  paths: ['a.txt', 'b.txt'],
  quiet: true,
};

/**
 * Creates the selector.
 *
 * @returns The resulting value.
 */
const makeSelector = (): HeadRangeSelector => new HeadRangeSelector(
  new BufferedStreamReader(new ErrnoErrorNormalizer()),
);

const tool = new HeadTool();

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
  expect(() => selector.assertOptions({ bytes: PAIR_BYTE_COUNT, lines: SINGLE_LINE_COUNT }))
    .toThrow('head accepts either lines or bytes, not both.');
  expect(() => selector.assertOptions({ bytes: PAIR_BYTE_COUNT, skip: SINGLE_LINE_SKIP }))
    .toThrow('head skip applies to lines, not bytes.');
  expect(() => selector.assertOptions({ lines: SINGLE_LINE_COUNT, skip: SINGLE_LINE_SKIP })).not.toThrow();
  expect(() => selector.assertOptions({})).not.toThrow();
});

it('heads lines and skipped ranges from stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const skipped = await textToolSupport.invoke(tool, fixture, {
      lines: PAIR_LINE_COUNT,
      skip: SINGLE_LINE_SKIP,
    }, { stdin: textToolSupport.stdin(fixture, 'a\nb\nc') });
    expect(textToolSupport.text(skipped)).toBe('b\nc');
    const counted = await textToolSupport.invoke(tool, fixture, {
      lines: PAIR_LINE_COUNT,
    }, { stdin: textToolSupport.stdin(fixture, 'a\nb\nc\n') });
    expect(textToolSupport.text(counted)).toBe('a\nb\n');
  });
});

it('heads bytes and default lines from files', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a\nb\nc\n');
    const defaults = await textToolSupport.invoke(tool, fixture, {
      paths: ['a.txt'],
    });
    expect(textToolSupport.text(defaults)).toBe('a\nb\nc\n');
    expect(defaults.metadata).toEqual({ paths: ['a.txt'] });
    const bytes = await textToolSupport.invoke(tool, fixture, {
      bytes: THREE_BYTE_COUNT,
      paths: ['a.txt'],
    });
    expect(textToolSupport.text(bytes)).toBe('a\nb');
  });
});

it('heads multi-file headers with verbose and quiet flags', async (): Promise<void> => {
  await textToolSupport.withHeaderFixture(async (fixture): Promise<void> => {
    const multi = textToolSupport.text(
      await textToolSupport.invoke(tool, fixture, {
        lines: SINGLE_LINE_COUNT,
        paths: ['a.txt', 'b.txt'],
      }),
    );
    expect(multi).toBe(`${HEADER_A}\n${HEADER_B}`);
    const verbose = textToolSupport.text(
      await textToolSupport.invoke(tool, fixture, {
        lines: SINGLE_LINE_COUNT,
        paths: ['a.txt'],
        verbose: true,
      }),
    );
    expect(verbose).toBe(HEADER_A);
    const quiet = textToolSupport.text(await textToolSupport.invoke(
      tool,
      fixture,
      QUIET_OPTIONS,
    ));
    expect(quiet).toBe('a\nb\n');
  });
});

it('rejects invalid head options and missing input', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const invalidInputs: readonly HeadInput[] = [
      { bytes: PAIR_BYTE_COUNT, lines: SINGLE_LINE_COUNT },
      { bytes: PAIR_BYTE_COUNT, skip: SINGLE_LINE_SKIP },
      { lines: SINGLE_LINE_COUNT },
    ];
    await Promise.all(invalidInputs.map(async (input: HeadInput): Promise<void> => {
      await textToolSupport.rejects(
        tool,
        fixture,
        input,
      );
    }));
  });
});
