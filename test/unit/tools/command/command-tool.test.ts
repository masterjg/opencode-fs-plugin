import { expect, it } from 'vitest';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { CommandHandler } from '@/tools/command/command-handler.js';
import type { CommandInput } from '@/tools/command/command-input.js';
import type { CommandResult } from '@/tools/command/command-result.js';
import { CommandSchema } from '@/tools/command/command-schema.js';
import { CommandTool } from '@/tools/command-tool.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TEN } from '@/core/support/numbers/ten.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

const MIN_TIMEOUT_MS = TEN * TEN;
const BELOW_MIN_TIMEOUT_MS = MIN_TIMEOUT_MS - ONE;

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
