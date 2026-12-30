import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { Formatter as CatLineFormatter } from '@/tools/text/read/cat/line/formatter.js';
import { Numberer as CatLineNumberer } from '@/tools/text/read/cat/line/numberer.js';
import { Renderer as CatLineRenderer } from '@/tools/text/read/cat/line/renderer.js';
import { CatTool } from '@/tools/text/read/cat-tool.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

const REQUESTED_PATH_COUNT = 2;

const SAMPLE_LINE_NUMBER = 7;

/**
 * Handles the reader operation.
 *
 * @returns The resulting value.
 */
const reader = (): BufferedStreamReader => new BufferedStreamReader(new ErrnoErrorNormalizer());

/**
 * Handles the renderer operation.
 *
 * @returns The resulting value.
 */
const renderer = (): CatLineRenderer => new CatLineRenderer(
  new CatLineFormatter(),
  new CatLineNumberer(),
);

it('exposes cat tool metadata and schema', (): void => {
  const tool = new CatTool();
  expect(tool.name).toBe('cat');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toContain('`cat` semantics');
  expect(tool.schema).toBeDefined();
});

it('decorates cat lines with tabs, nonprinting chars, and ends', (): void => {
  const formatter = new CatLineFormatter();
  expect(formatter.format(
    'a\tb',
    true,
    {},
  )).toBe('a\tb');
  expect(formatter.format(
    'a\tb',
    false,
    { showTabs: true },
  )).toBe('a^Ib');
  expect(formatter.format(
    'x',
    true,
    { showEnds: true },
  )).toBe('x$');
  expect(formatter.format(
    'x',
    false,
    { showEnds: true },
  )).toBe('x');
  const controls = 'a\u0001\t\u000b\u007f\u001f';
  expect(formatter.format(
    controls,
    true,
    { showNonPrinting: true },
  )).toBe('a^A\t^K^?^_');
});

it('decides cat line numbering modes', (): void => {
  const formatter = new CatLineFormatter();
  expect(formatter.shouldNumber('a', {})).toBe(false);
  expect(formatter.shouldNumber('a', { number: true })).toBe(true);
  expect(formatter.shouldNumber('', { numberNonBlank: true })).toBe(false);
  expect(formatter.shouldNumber('a', { numberNonBlank: true })).toBe(true);
  expect(formatter.shouldNumber('', { number: true, numberNonBlank: true })).toBe(false);
});

it('prefixes cat line numbers with fixed width', (): void => {
  expect(new CatLineNumberer().number('name', SAMPLE_LINE_NUMBER)).toBe('     7\tname');
});

it('renders numbered, squeezed, and non-terminated cat lines', async (): Promise<void> => {
  const squeezed = await renderer().render(
    reader().lines(reader().singleChunk(Buffer.from('a\n\n\nb'))),
    { number: true, squeezeBlank: true },
  );
  expect(squeezed).toEqual([
    '     1\ta\n',
    '     2\t\n',
    '     3\tb',
  ]);
  const unsqueezed = await renderer().render(
    reader().lines(reader().singleChunk(Buffer.from('x\n\n'))),
    { squeezeBlank: false },
  );
  expect(unsqueezed).toEqual(['x\n', '\n']);
});

it('concatenates raw files, stdin, and path aliases with permissions', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    await fixture.write('b.txt', 'beta');
    const tool = new CatTool();
    const multiple = await textToolSupport.invoke(
      tool,
      fixture,
      { paths: ['a.txt', 'b.txt'] },
    );
    expect(textToolSupport.text(multiple)).toBe('alphabeta');
    expect(multiple.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    expect(fixture.permission.requests[SequenceIndexes.first]).toHaveLength(REQUESTED_PATH_COUNT);
    const aliased = await textToolSupport.invoke(
      tool,
      fixture,
      { path: 'a.txt' },
    );
    expect(textToolSupport.text(aliased)).toBe('alpha');
    expect(aliased.metadata).toEqual({ paths: ['a.txt'] });
  });
});

it('reads cat stdin and formats selected lines', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new CatTool();
    const raw = await textToolSupport.invoke(tool, fixture, {}, {
      stdin: textToolSupport.stdin(fixture, 'stdin'),
    });
    expect(textToolSupport.text(raw)).toBe('stdin');
    expect(raw.metadata).toEqual({ paths: [] });
    const formatted = await textToolSupport.invoke(
      tool,
      fixture,
      {
        number: true,
        showEnds: true,
        showTabs: true,
      },
      { stdin: textToolSupport.stdin(fixture, 'a\tb') },
    );
    expect(textToolSupport.text(formatted)).toBe('     1\ta^Ib');
  });
});

it('rejects cat without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new CatTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
