import { expect, it } from 'vitest';
import { DedupeUniqLines } from '@/tools/text/transform/uniq/dedupe-uniq-lines.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { UniqTool } from '@/tools/text/transform/uniq-tool.js';

const EXPECTED_LINE_COUNT = 2;

const NO_SKIP_COUNT = 0;

const SKIP_CHAR_COUNT = 2;

const SKIP_FIELD_COUNT = 1;

it('deduplicates with counts, repeated, unique, and case-insensitive options', async (): Promise<void> => {
  const deduper = new DedupeUniqLines();

  const reader = textToolSupport.makeReader();

  const lines = reader.lines(reader.singleChunk(Buffer.from('a\na\nb\n')));

  const counted = await deduper.dedupe({ count: true }, lines);
  expect(counted).toEqual(['      2 a', '      1 b']);
  const repeated = await deduper.dedupe(
    { repeated: true },
    reader.lines(reader.singleChunk(Buffer.from('a\na\nb\n'))),
  );
  expect(repeated).toEqual(['a']);
  const unique = await deduper.dedupe(
    { uniqueOnly: true },
    reader.lines(reader.singleChunk(Buffer.from('a\na\nb\n'))),
  );
  expect(unique).toEqual(['b']);
  const cased = await deduper.dedupe(
    { count: true, ignoreCase: true },
    reader.lines(reader.singleChunk(Buffer.from('A\na\nB\n'))),
  );
  expect(cased).toEqual(['      2 A', '      1 B']);
});

it('skips fields and characters with zero-value and nonzero variants', async (): Promise<void> => {
  const deduper = new DedupeUniqLines();

  const reader = textToolSupport.makeReader();

  const fields = await deduper.dedupe(
    { skipFields: SKIP_FIELD_COUNT },
    reader.lines(reader.singleChunk(Buffer.from('f a\nf a\nf b\n'))),
  );
  expect(fields).toEqual(['f a', 'f b']);
  const chars = await deduper.dedupe(
    { skipChars: SKIP_CHAR_COUNT },
    reader.lines(reader.singleChunk(Buffer.from('xxa\nxxa\nxxb\n'))),
  );
  expect(chars).toEqual(['xxa', 'xxb']);
  const zeros = await deduper.dedupe(
    { skipChars: NO_SKIP_COUNT, skipFields: NO_SKIP_COUNT },
    reader.lines(reader.singleChunk(Buffer.from('a\na\n'))),
  );
  expect(zeros).toEqual(['a']);
});

it('executes uniq through stdin and files', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    const tool = new UniqTool();

    const piped = await textToolSupport.run(
      tool,
      ctx,
      { count: true },
      textToolSupport.stdin('x\nx\n'),
    );
    expect(textToolSupport.text(piped)).toBe('      2 x\n');
    await fixture.write('a.txt', 'y\ny\nz\n');
    const files = await textToolSupport.run(
      tool,
      ctx,
      { paths: ['a.txt'] },
    );
    expect(textToolSupport.text(files)).toBe('y\nz\n');
    expect(files.metadata).toEqual({ lines: EXPECTED_LINE_COUNT });
    toolMetadataSupport.assert(
      tool,
      'uniq',
      false,
      'filter',
    );
  });
});
