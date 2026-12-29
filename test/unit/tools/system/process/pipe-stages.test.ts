import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { pipeFixtureSupport } from '@support/tools/system/process/pipe-fixture-support.js';
import { ToolResolver as PipeStageToolResolver } from '@/tools/system/pipe/stage/tool-resolver.js';
import { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import { contextSupport as processContextSupport } from '@support/tools/system/process/context-support.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequentialPipeStagesRunner } from '@/tools/system/pipe/sequential-pipe-stages-runner.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DD_BYTE_COUNT = 3;
const NO_INPUT_BYTES = 0;
const NUMBERED_INPUT_BYTE_COUNT = 1;
const NUMBERED_OUTPUT_BYTE_COUNT = 3;
const PLAIN_INPUT_BYTE_COUNT = 3;
const PLAIN_OUTPUT_BYTE_COUNT = 4;

it('registers and resolves pipe tools', (): void => {
  const defaults = new PipeToolRegistry();
  expect(defaults.resolve('cat')?.name).toBe('cat');
  expect(defaults.resolve('sort')?.name).toBe('sort');
  expect(defaults.resolve('head')?.name).toBe('head');
  expect(defaults.resolve('tail')?.name).toBe('tail');
  const empty = new PipeToolRegistry([]);
  expect(empty.all()).toEqual([]);
  expect(empty.resolve('plain')).toBeUndefined();
  const disabled = pipeFixtureSupport.makeTool(
    'disabled',
    async (): Promise<ToolResult> => await Promise.resolve(
      new BufferResultFactory().text('none'),
    ),
    false,
  );
  const catalog = new PipeToolRegistry([
    pipeFixtureSupport.plainTool,
    pipeFixtureSupport.numberedTool,
    disabled,
  ]);
  expect(catalog.all().map((tool: Ro<AnyTool>): string => tool.name)).toEqual(['plain', 'numbered']);
  expect(catalog.resolve('plain')).toBeDefined();
  expect(catalog.resolve('disabled')).toBeUndefined();
  expect(new PipeStageToolResolver().resolve(catalog, 'plain').name).toBe('plain');
  expect((): unknown => new PipeStageToolResolver().resolve(catalog, 'missing')).toThrow('Unknown pipe stage');
});

it('runs an empty pipeline and a source stage', async (): Promise<void> => {
  const catalog = new PipeToolRegistry([pipeFixtureSupport.plainTool]);
  const runner = new SequentialPipeStagesRunner(catalog);
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const empty = await runner.run(
      ctx,
      [],
      NO_VALUE,
    );
    expect(empty).toEqual({ data: NO_VALUE, stages: [] });
    const plain = await runner.run(
      ctx,
      [{ tool: 'plain' }],
      NO_VALUE,
    );
    expect(plain.data?.toString('utf8')).toBe('last');
    expect(plain.stages).toEqual([{
      bytesIn: NO_INPUT_BYTES,
      bytesOut: PLAIN_OUTPUT_BYTE_COUNT,
      exitCode: ExitCodes.success,
      tool: 'plain',
    }]);
    const args = await runner.run(
      ctx,
      [{ args: {}, tool: 'plain' }],
      NO_VALUE,
    );
    expect(args.data?.toString('utf8')).toBe('last');
  });
});

it('runs dd as a pipe stage', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const runner = new SequentialPipeStagesRunner(new PipeToolRegistry());
    const chain = await runner.run(
      ctx,
      [{ tool: 'dd' }],
      Buffer.from('abc'),
    );
    expect(chain.data?.toString('utf8')).toBe('abc');
    expect(chain.stages).toEqual([{
      bytesIn: DD_BYTE_COUNT,
      bytesOut: DD_BYTE_COUNT,
      exitCode: ExitCodes.success,
      tool: 'dd',
    }]);
  });
});

it('threads buffers through sequential stages with summaries', async (): Promise<void> => {
  const catalog = new PipeToolRegistry([pipeFixtureSupport.plainTool, pipeFixtureSupport.numberedTool]);
  const runner = new SequentialPipeStagesRunner(catalog);
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const chain = await runner.run(
      ctx,
      [{ tool: 'numbered' }, { tool: 'plain' }],
      Buffer.from('x'),
    );
    expect(chain.data?.toString('utf8')).toBe('last');
    expect(chain.stages).toEqual([
      {
        bytesIn: NUMBERED_INPUT_BYTE_COUNT,
        bytesOut: NUMBERED_OUTPUT_BYTE_COUNT,
        exitCode: ExitCodes.failure,
        tool: 'numbered',
      },
      {
        bytesIn: PLAIN_INPUT_BYTE_COUNT,
        bytesOut: PLAIN_OUTPUT_BYTE_COUNT,
        exitCode: ExitCodes.success,
        tool: 'plain',
      },
    ]);
  });
});

it('rejects invalid stage arguments, unknown tools, and aborted signals', async (): Promise<void> => {
  const catalog = new PipeToolRegistry([pipeFixtureSupport.plainTool]);
  const runner = new SequentialPipeStagesRunner(catalog);
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    await expect(runner.run(
      ctx,
      [{ args: { bad: true }, tool: 'plain' }],
      NO_VALUE,
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(runner.run(
      ctx,
      [{ tool: 'missing' }],
      NO_VALUE,
    ))
      .rejects.toMatchObject({ code: 'unsupported' });
    const aborted = {
      ...ctx,
      signal: AbortSignal.abort(),
    };
    await expect(runner.run(
      aborted,
      [{ tool: 'plain' }],
      NO_VALUE,
    ))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});
