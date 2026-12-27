import { expect, it } from 'vitest';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SortTool } from '@/tools/sort-tool.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { TWO } from '@/core/support/numbers/two.js';

it('sorts stdin and NUL-separated records', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SortTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('b\na\n'),
    );
    expect(textToolSupport.text(piped)).toBe('a\nb\n');
    expect(piped.metadata).toEqual({ lines: TWO });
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
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('sort');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe('filter');
    expect(tool.schema.type).toBe('object');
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
