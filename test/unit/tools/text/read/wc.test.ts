import { expect, it } from 'vitest';
import { CountWc } from '@/tools/text/read/wc/count-wc.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { WcTool } from '@/tools/text/read/wc-tool.js';

const SAMPLE_BYTES = 14;
const SAMPLE_MAX_LINE = 7;
const ALPHA_CHARS = 5;

it('counts empty, whitespace, ascii, unicode, and unterminated text', (): void => {
  const counter = new CountWc();
  expect(counter.count(Buffer.from(''))).toEqual({
    bytes: Digits.zero,
    chars: Digits.zero,
    lines: Digits.zero,
    maxLine: Digits.zero,
    words: Digits.zero,
  });
  expect(counter.count(Buffer.from('   \n'))).toEqual({
    bytes: Digits.four,
    chars: Digits.four,
    lines: Digits.one,
    maxLine: Digits.three,
    words: Digits.zero,
  });
  expect(counter.count(Buffer.from('one two\nthree\n'))).toEqual({
    bytes: SAMPLE_BYTES,
    chars: SAMPLE_BYTES,
    lines: Digits.two,
    maxLine: SAMPLE_MAX_LINE,
    words: Digits.three,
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
    expect(rows).toHaveLength(Digits.three);
    expect(rows.at(-Digits.one)).toContain('total');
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
