import { expect, it } from 'vitest';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SortTool } from '@/tools/text/transform/sort-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

it('sorts stdin and NUL-separated records', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SortTool();
    const sorted = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('b\na\n'),
    );
    expect(textToolSupport.text(sorted)).toBe('a\nb\n');
    expect(sorted.metadata).toEqual({ lines: TWO });
    const nul = await textToolSupport.run(
      tool,
      ctx,
      { zeroTerminated: true },
      textToolSupport.stdin('b\0a\0'),
    );
    expect(textToolSupport.text(nul)).toBe('a\0b\0');
  });
});

it('sorts files by keys and reverses stdin', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('f.txt', 'c 2\na 10\nb 1\n');
    const tool = new SortTool();
    const keyed = await textToolSupport.run(
      tool,
      ctx,
      { keys: ['2,2n'], paths: ['f.txt'] },
    );
    expect(textToolSupport.text(keyed)).toBe('b 1\nc 2\na 10\n');
    const reversed = await textToolSupport.run(
      tool,
      ctx,
      { reverse: true },
      textToolSupport.stdin('a\nb\n'),
    );
    expect(textToolSupport.text(reversed)).toBe('b\na\n');
    toolMetadataSupport.assert(
      tool,
      'sort',
      false,
      'filter',
    );
  });
});

it('deduplicates normalized equal keys when unique is enabled', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SortTool();
    const nonPrinting = await textToolSupport.run(
      tool,
      ctx,
      { ignoreNonPrinting: true, unique: true },
      textToolSupport.stdin('a\u0001b\nab\n'),
    );
    expect(textToolSupport.text(nonPrinting).trimEnd()
      .split('\n')).toHaveLength(ONE);
    const cased = await textToolSupport.run(
      tool,
      ctx,
      { ignoreCase: true, unique: true },
      textToolSupport.stdin('Foo\nfoo\nBar\n'),
    );
    const lines = textToolSupport.text(cased).trimEnd()
      .split('\n');
    expect(lines).toHaveLength(TWO);
  });
});

it('checks sortedness with check and quiet modes', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SortTool();
    const disorder = await textToolSupport.run(
      tool,
      ctx,
      { check: true },
      textToolSupport.stdin('b\na\n'),
    );
    expect(disorder.exitCode).toBe(ONE);
    expect(textToolSupport.text(disorder)).toBe('sort: disorder at line 2\n');
    expect(disorder.metadata).toEqual({ checked: false, line: TWO });
    const quiet = await textToolSupport.run(
      tool,
      ctx,
      { checkQuiet: true },
      textToolSupport.stdin('a\nb\n'),
    );
    expect(textToolSupport.text(quiet)).toBe('');
    expect(quiet.metadata).toEqual({ checked: true });
    expect(quiet.exitCode).toBe(NO_VALUE);
  });
});
