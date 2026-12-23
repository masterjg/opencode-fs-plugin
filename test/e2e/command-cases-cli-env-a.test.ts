import * as path from 'node:path';
import {
  type CaseRow,
  commandCase,
  commandSandbox,
  nodeStage,
  parsed,
  register,
  runCommand,
  runNode,
  runNodeRaw,
  runPipe,
} from './command-support-cli-runner.js';
import {
  expectMetadataClean,
  failure,
  makeCommandPath,
  withEnv,
} from './command-support-cli-fixture.js';
import {
  jsonOf,
  jsonRecordOf,
  stringOf,
} from '../values.js';
import { magic1, magic42 } from '../magic-numbers.js';
import {
  namedKey18,
  namedKey37,
  namedKey38,
  namedKey39,
  namedKey45,
  namedKey46,
  namedKey47,
  namedKey48,
  namedKey49,
  namedKey50,
  namedKey51,
  namedKey52,
  namedKey53,
  namedKey55,
  namedKey58,
  namedKey62,
  namedKey63,
} from '../named-keys.js';
import type { RunSpecOptions, RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';

const withEnvNode = async (
  overrides: Readonly<Record<string, string>>,
  script: string,
  options: DeepReadonly<RunSpecOptions>,
): Promise<RunSpecResult<unknown>> =>
  await withEnv(
    overrides,
    async (): Promise<RunSpecResult<unknown>> => await runNode(
      await commandSandbox(),
      script,
      options,
    ),
  );

const ROWS: readonly CaseRow[] = [
  commandCase(
    'command environment',
    'passes configured entries to the child and accepts an empty value',
    async ({ sb }): Promise<void> => {
      const script
        = 'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER, empty: process.env.FS_TEST_EMPTY }))';
      const result = await runCommand(
        sb,
        { args: ['-e', script], command: 'node' },
        { commandEnvVars: { [namedKey48]: '', [namedKey50]: 'configured-value' } },
      );
      expect(jsonOf(stringOf(parsed(result).stdout))).toEqual({ empty: '', marker: 'configured-value' });
    },
  ),
  commandCase(
    'command environment',
    'does not automatically add configured values to result metadata',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(
        sb,
        { args: ['-e', "process.stdout.write('ok')"], command: 'node' },
        { commandEnvVars: { [namedKey39]: 'fs-config-secret-9c1f' } },
      );
      expect(jsonOf(result.result.stdout.toString())).toMatchObject({ stdout: 'ok' });
      expectMetadataClean(result, 'fs-config-secret-9c1f');
    },
  ),
  commandCase(
    'command environment',
    'overlays per-call entries on configured values and keeps unrelated ones',
    async ({ sb }): Promise<void> => {
      const script
        = 'process.stdout.write(JSON.stringify({ marker: process.env.FS_TEST_MARKER, keep: process.env.FS_TEST_KEEP, only: process.env.FS_TEST_ONLY, empty: process.env.FS_TEST_EMPTY }))';
      const result = await runCommand(
        sb,
        {
          args: ['-e', script],
          command: 'node',
          envVars: {
            [namedKey48]: '',
            [namedKey50]: 'call-value',
            [namedKey51]: 'call-only',
          },
        },
        {
          commandEnvVars: {
            [namedKey48]: 'configured',
            [namedKey49]: 'keep-value',
            [namedKey50]: 'configured-value',
          },
        },
      );
      expect(jsonOf(stringOf(parsed(result).stdout))).toEqual({
        empty: '',
        keep: 'keep-value',
        marker: 'call-value',
        only: 'call-only',
      });
    },
  ),
  commandCase(
    'command environment',
    'passes configured entries into a pipe command stage',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(
        sb,
        { stages: [nodeStage("process.stdout.write(process.env.FS_PIPE_MARKER ?? 'missing')"), { tool: 'cat' }] },
        { commandEnvVars: { [namedKey45]: 'piped-env' } },
      );
      expect(result.result.stdout.toString()).toBe('piped-env');
    },
  ),
  commandCase(
    'command environment',
    'overlays per-call entries in a pipe command stage',
    async ({ sb }): Promise<void> => {
      const stages = [
        nodeStage('process.stdout.write(process.env.FS_PIPE_MARKER + ":" + process.env.FS_PIPE_ONLY)', {
          [namedKey45]: 'call',
          [namedKey46]: 'only',
        }),
        { tool: 'cat' },
      ];
      const result = await runPipe(
        sb,
        { stages },
        { commandEnvVars: { [namedKey45]: 'global' } },
      );
      expect(result.result.stdout.toString()).toBe('call:only');
    },
  ),
  commandCase(
    'command environment',
    'does not forward unrelated parent environment variables',
    async (): Promise<void> => {
      const result = await withEnvNode(
        { [namedKey52]: 'parent-secret' },
        'process.stdout.write(process.env.FS_TEST_PARENT_ONLY ?? "missing")',
        { commandEnvVars: { [namedKey50]: 'configured' } },
      );
      expect(parsed(result).stdout).toBe('missing');
    },
  ),
  commandCase(
    'command environment',
    'overrides preset values while procage owns active proxy variables',
    async (): Promise<void> => {
      const script = 'process.stdout.write(JSON.stringify({ proxy: process.env.HTTP_PROXY, home: process.env.HOME }))';
      const result = await withEnvNode({ [namedKey55]: 'http://parent.invalid:1' }, script, {
        commandEnvVars: { [namedKey53]: '/fs-command-configured-home', [namedKey55]: 'http://configured.invalid:2' },
      });
      const seen: Record<string, unknown> = jsonRecordOf(stringOf(parsed(result).stdout), 'environment output');
      const activeProxy: boolean = parsed(result).networkMode === 'proxy';
      expect(seen).toEqual({
        home: '/fs-command-configured-home',
        proxy: activeProxy ? 'http://127.0.0.1:3128' : 'http://configured.invalid:2',
      });
    },
  ),
  commandCase(
    'command environment',
    'keeps TMPDIR tool-managed under the configured temp root',
    async (): Promise<void> => {
      const tmpdir = await makeCommandPath('fs-command-env-tmp-');
      const result = await runNode(await commandSandbox(), "process.stdout.write(process.env.TMPDIR ?? '')", {
        commandEnvVars: { [namedKey50]: 'configured' },
        tmpdir,
      });
      const seen: string = stringOf(parsed(result).stdout);
      expect(seen.startsWith(`${tmpdir}${path.sep}fs-exec-`)).toBe(true);
      expect(seen.endsWith(path.sep)).toBe(false);
    },
  ),
  commandCase(
    'command environment',
    'rejects invalid per-call entries without running or leaking values',
    async ({ sb }): Promise<void> => {
      const secret = 's3cret-call\0value';
      const invalid: readonly unknown[] = [
        'nope',
        null,
        [],
        { [namedKey58]: '/tmp/bin' },
        { [namedKey62]: '/tmp' },
        { [namedKey18]: 'x' },
        { [namedKey63]: 'x' },
        { [namedKey63]: magic42 },
        { [namedKey37]: magic1 },
        { [namedKey47]: secret },
      ];
      await eachSequential(invalid, async (envVars: unknown): Promise<void> => {
        const { message } = await failure(
          async (): Promise<RunSpecResult<unknown>> => await runNodeRaw(
            sb,
            "process.stdout.write('ran')",
            envVars,
          ),
        );
        expect(message).toMatch(/envVars/u);
        expect(message).not.toContain('s3cret');
        expect(message).not.toContain('1BAD');
        expect(message).not.toContain('TOPSECRET');
      });
    },
  ),
  commandCase(
    'command environment',
    'does not add per-call values to result metadata',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(sb, {
        args: ['-e', "process.stdout.write(process.env.FS_CALL_SECRET ?? 'missing')"],
        command: 'node',
        envVars: { [namedKey38]: 'fs-call-secret-4a7d' },
      });
      expect(parsed(result).stdout).toBe('fs-call-secret-4a7d');
      expectMetadataClean(result, 'fs-call-secret-4a7d');
    },
  ),
];

register(ROWS);
