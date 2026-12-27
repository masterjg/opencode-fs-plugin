import { expect, it } from 'vitest';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';
import { pipeFixtureSupport } from '@support/tools/process/pipe-fixture-support.js';
import { PipeHandler } from '@/tools/pipe/pipe-handler.js';
import { PipeTool } from '@/tools/pipe-tool.js';
import { PipeToolRegistry } from '@/tools/pipe/pipe-registry.js';
import { processContextSupport } from '@support/tools/process/process-context-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const CATALOG = new PipeToolRegistry([pipeFixtureSupport.plainTool]);
const HANDLER = new PipeHandler(CATALOG);

it('exposes pipe tool metadata and runs an empty stage list', async (): Promise<void> => {
  const tool = new PipeTool();
  expect(tool.name).toBe('pipe');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('Linux-style pipeline');
  expect(tool.schema).toMatchObject({ type: 'object' });
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const result = await tool.run(ctx, { input: 'hi', stages: [] });
    expect(result.stdout.toString('utf8')).toBe('hi');
    expect(result.metadata).toEqual({ output: null, stages: [] });
  });
});

it('writes final pipe output through the sandbox', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx, permission }): Promise<void> => {
    const target = await ctx.sandbox.resolveForWrite('out.txt');
    const result = await HANDLER.execute(ctx, {
      input: 'abc',
      output: 'out.txt',
      stages: [{ tool: 'plain' }],
    });
    expect(result.metadata).toEqual({
      output: 'out.txt',
      stages: [{
        bytesIn: THREE,
        bytesOut: FOUR,
        exitCode: ZERO,
        tool: 'plain',
      }],
    });
    expect(await ctx.runtime.fs.readFile(target.full, 'utf8')).toBe('last');
    expect(permission.requests).toHaveLength(ONE);
  });
});

it('appends final pipe output and propagates permission checks', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx, permission }): Promise<void> => {
    const target = await ctx.sandbox.resolveForWrite('out.txt');
    await HANDLER.execute(ctx, {
      output: 'out.txt',
      stages: [{ tool: 'plain' }],
    });
    const second = await HANDLER.execute(ctx, {
      append: true,
      output: 'out.txt',
      stages: [{ tool: 'plain' }],
    });
    expect(second.metadata).toMatchObject({ output: 'out.txt' });
    expect(await ctx.runtime.fs.readFile(target.full, 'utf8')).toBe('lastlast');
    expect(permission.requests).toHaveLength(TWO);
  });
});

it('fails when a pipe has no output data', async (): Promise<void> => {
  const handler = new PipeHandler();
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    await expect(handler.execute(ctx, { stages: [] })).rejects.toMatchObject({ code: 'io' });
  });
});
