import {
  arrayOf,
  recordOf,
  withProperty,
} from '../values.js';
import {
  type CaseRun,
  nodeStage,
  type RunContext,
  runPipe,
} from './command-support-cli-runner.js';
import { failure, withEnv } from './command-support-cli-fixture.js';
import { isSafeExecName, resolveCommandEnvVars } from '../../src/tools/command.js';
import { NUMBER_2000000, NUMBER_42 } from '../numbers.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { runFreshNode } from './command-support-cli-fresh.js';

/** Builds one named hook array without repeating the array declaration shape. */
const syncHook = function syncHook(body: () => void): CaseRun {
  return async (): Promise<void> => {
    body();
    await Promise.resolve();
  };
};

export const commandHooks: readonly CaseRun[] = [
  async ({ sb }: RunContext): Promise<void> => {
    const result = await runPipe(sb, { stages: [nodeStage('process.exit(3)'), { tool: 'cat' }] });
    const metadata: Record<string, unknown> = recordOf(result.result.metadata, 'metadata');
    const stages: unknown[] = arrayOf(metadata.stages, 'stages');
    expect(stages).toContainEqual(expect.objectContaining({ exitCode: ONE, tool: 'command' }));
  },
  async ({ sb }: RunContext): Promise<void> => {
    const result = await runPipe(sb, {
      input: 'x'.repeat(NUMBER_2000000),
      stages: [nodeStage('process.stdin.pipe(process.stdout)'), { tool: 'cat' }],
    });
    expect(result.result.stdout.length > ZERO).toBe(true);
  },

  syncHook((): void => {
    expect(isSafeExecName('uv')).toBe(true);
    expect(isSafeExecName('node-22.1_x')).toBe(true);
    expect(isSafeExecName('../node')).toBe(false);
    expect(isSafeExecName('-node')).toBe(false);
  }),
  async (): Promise<void> => {
    await withEnv({ ...withProperty('PATH', NO_VALUE) }, async (): Promise<void> => {
      await expect(runFreshNode('')).rejects.toMatchObject({ code: 'not-found' });
    });
  },

  syncHook((): void => {
    expect(resolveCommandEnvVars(NO_VALUE)).toEqual({});
  }),
  syncHook((): void => {
    const raw: Record<string, string> = {
      ...{ ...withProperty('FS_A', '1') },
      ...{ ...withProperty('LC_ALL', 'C') },
      ...{ ...withProperty('_FS_B2', '') },
    };
    expect(resolveCommandEnvVars(raw)).toEqual(raw);
  }),
  syncHook((): void => {
    const invalid: readonly unknown[] = [
      null,
      [],
      'nope',
      NUMBER_42,
      true,
    ];
    for (const value of invalid) {
      expect((): Record<string, string> => resolveCommandEnvVars(value)).toThrow(/must be an object/u);
    }
  }),
  async function namesHook(): Promise<void> {
    const names: readonly string[] = '1BAD,BAD-NAME,BAD NAME,A=B,A\0B'.split(',');
    await eachSequential(names, async (name): Promise<void> => {
      const { message } = await failure((): Record<string, string> => resolveCommandEnvVars({ [name]: 'x' }));
      expect(message).toMatch(/invalid environment variable name/u);
      expect(message).not.toContain(name);
    });
    expect((): Record<string, string> => resolveCommandEnvVars({ ...withProperty('?', 'x') })).toThrow(
      /invalid environment variable name/u,
    );
  },
  syncHook((): void => {
    for (const name of ['PATH', 'TMPDIR']) {
      expect((): Record<string, string> => resolveCommandEnvVars({ [name]: 'x' })).toThrow(
        new RegExp(`cannot set ${name}`, 'u'),
      );
    }
  }),
  async (): Promise<void> => {
    const invalid: readonly unknown[] = [
      ONE,
      null,
      true,
      {},
    ];
    for (const value of invalid) {
      expect((): Record<string, string> => resolveCommandEnvVars({ ...withProperty('FS_BAD', value) })).toThrow(
        /must be a string/u,
      );
    }
    const { message } = await failure(
      (): Record<string, string> => resolveCommandEnvVars({ ...withProperty('FS_SECRET', 's3cret\0value') }),
    );
    expect(message).toMatch(/NUL/u);
    expect(message).not.toContain('s3cret');
  },
];
