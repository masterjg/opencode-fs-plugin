import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  magic0,
  magic1,
  magic2,
  magic4,
  magic5,
  magic8,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { pipeTool } from '../../src/tools/pipe.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/**
 * Creates an empty sandbox.
 *
 * @returns The sandbox context.
 */
const setup: () => Promise<{ root: string; sb: Sandbox }> = async (): Promise<{ root: string; sb: Sandbox }> =>
  await makeSandbox('fs-batch1-pipe-');

const FIXTURES: {
  readonly file: (
    name: string,
    value: DeepReadonly<string | Buffer>,
  ) => (context: DeepReadonly<{ root: string; sb: Sandbox }>) => Promise<void>;
} = {
  file:
    (
      name: string,
      value: DeepReadonly<string | Buffer>,
    ): (context: DeepReadonly<{ root: string; sb: Sandbox }>) => Promise<void> =>
      async ({ root }: DeepReadonly<{ root: string; sb: Sandbox }>): Promise<void> => {
        await fs.writeFile(path.resolve(root, name), value);
      },
};

const CHECKS: {
  readonly logged: (
    result: DeepReadonly<RunSpecResult<never>>,
    context: DeepReadonly<{ root: string; sb: Sandbox }>,
  ) => Promise<void>;
} = {
  logged: async (
    result: DeepReadonly<RunSpecResult<never>>,
    { sb }: DeepReadonly<{ root: string; sb: Sandbox }>,
  ): Promise<void> => {
    expect(result).toBeDefined();
    const list: Awaited<ReturnType<typeof runSpec>> = await runSpec(
      cpioTool,
      { archive: 'stream.cpio', mode: 'list' },
      sb,
    );
    expect(list.result.stdout.toString()).toBe('log\n');
  },
};

const PIPE_CASES = [
  toolCase(
    'chains rev and tac',
    pipeTool,
    { input: 'a\nb\n', stages: [{ tool: 'rev' }, { tool: 'tac' }] },
    { stdoutEquals: 'b\na\n' },
  ),
  toolCase(
    'chains nl and fold',
    pipeTool,
    {
      input: 'a\nb\n',
      stages: [
        { args: { separator: ':', width: magic2 }, tool: 'nl' },
        { args: { width: magic4 }, tool: 'fold' },
      ],
    },
    { stdoutContains: ' 1:a' },
  ),
  toolCase(
    'encodes base64',
    pipeTool,
    { input: 'hello', stages: [{ args: { wrap: magic0 }, tool: 'base64' }] },
    { stdoutEquals: 'aGVsbG8=\n' },
  ),
  toolCase(
    'decodes base64',
    pipeTool,
    { input: 'aGVsbG8=', stages: [{ args: { decode: true }, tool: 'base64' }] },
    { stdoutEquals: 'hello' },
  ),
  toolCase(
    'dumps binary text through od and grep',
    pipeTool,
    {
      stages: [
        { args: { paths: ['data'] }, tool: 'cat' },
        { args: { width: magic8 }, tool: 'od' },
        { args: { pattern: 'hello' }, tool: 'grep' },
      ],
    },
    { before: FIXTURES.file('data', Buffer.from('hello\0world\n')), stdoutContains: 'hello' },
  ),
  toolCase(
    'extracts strings',
    pipeTool,
    {
      stages: [
        { args: { paths: ['data'] }, tool: 'cat' },
        { args: { minLength: magic5 }, tool: 'strings' },
      ],
    },
    { before: FIXTURES.file('data', Buffer.from('hello\0world\n')), stdoutEquals: 'hello\nworld\n' },
  ),
  toolCase(
    'feeds dd',
    pipeTool,
    {
      stages: [
        { args: { paths: ['source'] }, tool: 'cat' },
        { args: { blockSize: magic4, count: magic1 }, tool: 'dd' },
      ],
    },
    { before: FIXTURES.file('source', '0123456789'), stdoutEquals: '0123' },
  ),
  toolCase(
    'feeds cpio',
    pipeTool,
    {
      stages: [
        { args: { paths: ['log'] }, tool: 'cat' },
        {
          args: {
            archive: 'stream.cpio',
            member: 'log',
            mode: 'create',
          },
          tool: 'cpio',
        },
      ],
    },
    { before: FIXTURES.file('log', 'data\n'), check: CHECKS.logged },
  ),
];

const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [['new pipe stages', PIPE_CASES]];

for (const suite of SUITES) {
  defineToolCases(
    suite[magic0],
    setup,
    suite[magic1],
  );
}
