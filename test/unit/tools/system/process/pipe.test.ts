import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { pipeFixtureSupport } from '@support/tools/system/process/pipe-fixture-support.js';
import { Handler as PipeHandler } from '@/tools/system/pipe/handler.js';
import { PipeTool } from '@/tools/system/pipe-tool.js';
import { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import { contextSupport as processContextSupport } from '@support/tools/system/process/context-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const CATALOG = new PipeToolRegistry([pipeFixtureSupport.plainTool]);
const HANDLER = new PipeHandler(CATALOG);
const PLAIN_INPUT_BYTE_COUNT = 3;
const PLAIN_OUTPUT_BYTE_COUNT = 4;
const WRITE_REQUEST_COUNT = 2;

it('exposes pipe tool metadata and runs an empty stage list', async (): Promise<void> => {
  const tool = new PipeTool();
  toolMetadataSupport.assert(
    tool,
    'pipe',
    true,
    false,
    'Linux-style pipeline',
  );
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const result = await tool.run(
      ctx,
      { input: 'hi', stages: [] },
      {},
    );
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
        bytesIn: PLAIN_INPUT_BYTE_COUNT,
        bytesOut: PLAIN_OUTPUT_BYTE_COUNT,
        exitCode: ExitCodes.success,
        tool: 'plain',
      }],
    });
    expect(await ctx.runtime.fs.readFile(target.full, 'utf8')).toBe('last');
    expect(permission.requests).toHaveLength(CollectionSizes.single);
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
    expect(permission.requests).toHaveLength(WRITE_REQUEST_COUNT);
  });
});

it('runs default registry tools through a pipe', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const handler = new PipeHandler();
    const result = await handler.execute(ctx, {
      input: 'abc\n',
      stages: [{ tool: 'rev' }],
    });
    expect(result.stdout.toString('utf8')).toBe('cba\n');
  });
});

it('fails when a pipe has no output data', async (): Promise<void> => {
  const handler = new PipeHandler();
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    await expect(handler.execute(ctx, { stages: [] })).rejects.toMatchObject({ code: 'io' });
  });
});
