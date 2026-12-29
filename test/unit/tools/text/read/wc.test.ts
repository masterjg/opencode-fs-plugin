import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { CountWc } from '@/tools/text/read/wc/count-wc.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { WcTool } from '@/tools/text/read/wc-tool.js';

const ALPHA_CHARS = 5;
const OUTPUT_ROW_COUNT = 3;
const SAMPLE_BYTES = 14;
const SAMPLE_LINE_COUNT = 2;
const SAMPLE_MAX_LINE = 7;
const SAMPLE_WORD_COUNT = 3;
const WHITESPACE_SAMPLE_BYTE_COUNT = 4;
const WHITESPACE_SAMPLE_CHAR_COUNT = 4;
const WHITESPACE_SAMPLE_LINE_COUNT = 1;
const WHITESPACE_SAMPLE_MAX_LINE = 3;

it('counts empty, whitespace, ascii, unicode, and unterminated text', (): void => {
  const counter = new CountWc();
  expect(counter.count(Buffer.from(''))).toEqual({
    bytes: CollectionSizes.empty,
    chars: CollectionSizes.empty,
    lines: CollectionSizes.empty,
    maxLine: CollectionSizes.empty,
    words: CollectionSizes.empty,
  });
  expect(counter.count(Buffer.from('   \n'))).toEqual({
    bytes: WHITESPACE_SAMPLE_BYTE_COUNT,
    chars: WHITESPACE_SAMPLE_CHAR_COUNT,
    lines: WHITESPACE_SAMPLE_LINE_COUNT,
    maxLine: WHITESPACE_SAMPLE_MAX_LINE,
    words: CollectionSizes.empty,
  });
  expect(counter.count(Buffer.from('one two\nthree\n'))).toEqual({
    bytes: SAMPLE_BYTES,
    chars: SAMPLE_BYTES,
    lines: SAMPLE_LINE_COUNT,
    maxLine: SAMPLE_MAX_LINE,
    words: SAMPLE_WORD_COUNT,
  });
  expect(counter.count(Buffer.from('é two')).chars).toBe(ALPHA_CHARS);
});

it('counts stdin with default columns', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new WcTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('a b\nc\n'),
    );
    expect(textToolSupport.text(piped)).toBe('      2       3       6\n');
  });
});

it('counts multiple files and appends a total row', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.txt', 'alpha beta\n');
    await fixture.write('b.txt', 'one\n');
    const files = await textToolSupport.run(
      new WcTool(),
      ctx,
      { paths: ['a.txt', 'b.txt'] },
    );
    const rows = textToolSupport.text(files).trimEnd()
      .split('\n');
    expect(rows).toHaveLength(OUTPUT_ROW_COUNT);
    expect(rows.at(SequenceIndexes.previous)).toContain('total');
  });
});

it('supports character and line flags without defaults', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    const tool = new WcTool();
    await fixture.write('a.txt', 'é\nxx\n');
    const charsOnly = await textToolSupport.run(
      tool,
      ctx,
      { chars: true, paths: ['a.txt'] },
    );
    expect(textToolSupport.text(charsOnly)).toBe('      5 a.txt\n');
    const linesOnly = await textToolSupport.run(
      tool,
      ctx,
      { lines: true, paths: ['a.txt'] },
    );
    expect(textToolSupport.text(linesOnly)).toBe('      2 a.txt\n');
  });
});

it('supports all columns and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.txt', 'é\nxx\n');
    const tool = new WcTool();
    const all = await textToolSupport.run(tool, ctx, {
      bytes: true,
      chars: true,
      lines: true,
      maxLineLength: true,
      paths: ['a.txt'],
      words: true,
    });
    expect(textToolSupport.text(all)).toBe('      2       2       6       5       2 a.txt\n');
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('wc');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe('sink');
    expect(tool.schema.type).toBe('object');
  });
});
