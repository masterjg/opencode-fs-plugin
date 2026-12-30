import { expect, it } from 'vitest';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { Handler as CommandHandler } from '@/tools/system/command/surface/handler.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import { Schema as CommandSchema } from '@/tools/system/command/surface/schema.js';
import { CommandTool } from '@/tools/system/command-tool.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

const MIN_TIMEOUT_MS = 100;

const TIMEOUT_MARGIN_MS = 1;

const BELOW_MIN_TIMEOUT_MS = MIN_TIMEOUT_MS - TIMEOUT_MARGIN_MS;

/**
 * Parses input with the command input schema.
 *
 * @param input The input argument.
 * @returns The resulting value.
 */
const parseWith = (input: unknown): unknown => new TypeBoxSchemaParser().parse(
  new CommandSchema().schema,
  input,
  'command input',
);

it('accepts a complete command input', (): void => {
  expect(parseWith({
    args: ['-x'],
    command: 'node',
    cwd: 'sub',
    envVars: commandFixtures.env([['FS_MODE', 'yes']]),
    stdin: 'input',
    timeoutMs: MIN_TIMEOUT_MS,
  })).toBeDefined();
});

it('rejects invalid command input fields', (): void => {
  expect((): unknown => parseWith({ command: 'node', timeoutMs: BELOW_MIN_TIMEOUT_MS })).toThrow();
  expect((): unknown => parseWith({ command: '' })).toThrow();
  expect((): unknown => parseWith({ command: 'node', extra: true })).toThrow();
});

it('delegates handler execution to the command executor', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const result: CommandResult = {
      metadata: { command: 'cmd' },
      stdout: Buffer.from('ok'),
    };
    const calls: Ro<CommandInput>[] = [];
    const executor = {
      /**
       * Executes the configured value.
       *
       * @param innerCtx The inner ctx input.
       * @param input The input argument.
       * @param innerIo The inner io input.
       * @returns The resulting value.
       */
      execute: async (
        innerCtx: Ro<RunContext>,
        input: Ro<CommandInput>,
        innerIo: Ro<IO>,
      ): Promise<CommandResult> => {
        await Promise.resolve();
        expect(innerCtx).toBe(ctx);
        expect(innerIo).toBeDefined();
        calls.push(input);
        return result;
      },
    };
    const output: ToolResult = await new CommandHandler(executor).execute(
      ctx,
      { command: 'cmd' },
      {},
    );
    expect(output).toBe(result);
    expect(calls).toEqual([{ command: 'cmd' }]);
  });
});

it('exposes tool metadata matching the command specification', (): void => {
  const tool = new CommandTool();
  expect(tool.name).toBe('command');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('procage sandbox');
  expect(tool.description).toContain('fs_command_network');
  expect(tool.schema.type).toBe('object');
});

it('runs through the wired handler and fails invalid command names', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const tool = new CommandTool();
    await expect(tool.run(
      ctx,
      { command: '/bin/echo' },
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
  });
});
