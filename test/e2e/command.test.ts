import { arrayOf, recordOf } from '../values.js';
import {
  type CaseRow,
  nodeStage,
  parsed,
  register,
  runCommand,
  runNode,
  runNodeWith,
  runPipe,
} from './command-support-cli-runner.js';
import {
  magic0,
  magic1,
  magic100,
  magic1000000,
  magic124,
  magic2000000,
  magic3,
  magic500,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';

const ROWS: readonly CaseRow[] = [
  [
    'command',
    'runs a permitted command and returns JSON',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(sb, { args: ['-e', "process.stdout.write('ok')"], command: 'node' });
      expect(parsed(result)).toMatchObject({
        command: 'node',
        exitCode: magic0,
        stderr: '',
        stdout: 'ok',
        timedOut: false,
      });
      expect(result.requests).toContainEqual(expect.objectContaining({ action: 'fs_command', resources: ['node'] }));
    },
  ],
  [
    'command',
    'captures stderr and a non-zero exit code',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(sb, { args: ['-e', "console.error('bad'); process.exit(3)"], command: 'node' });
      expect(parsed(result)).toMatchObject({
        exitCode: magic3,
        stderr: 'bad\n',
        stdout: '',
      });
      expect(result.result.exitCode).toBe(magic1);
    },
  ],
  [
    'command',
    'passes arguments verbatim without a shell',
    async ({ sb }): Promise<void> => {
      const result = await runCommand(sb, {
        args: [
          '-e',
          "console.log(process.argv.slice(1).join('|'))",
          'a;b',
          'c|d',
          '$HOME',
        ],
        command: 'node',
      });
      expect(parsed(result).stdout).toBe('a;b|c|d|$HOME\n');
    },
  ],
  [
    'command',
    'feeds direct stdin',
    async ({ sb }): Promise<void> => {
      expect(parsed(await runNodeWith(
        sb,
        'process.stdin.pipe(process.stdout)',
        { stdin: 'hello' },
      )).stdout).toBe(
        'hello',
      );
    },
  ],
  [
    'command',
    'times out and kills the process',
    async ({ sb }): Promise<void> => {
      expect(parsed(await runNodeWith(
        sb,
        'setTimeout(() => {}, 10000)',
        { timeoutMs: magic100 },
      ))).toMatchObject({
        exitCode: magic124,
        timedOut: true,
      });
    },
  ],
  [
    'command',
    'returns the full stdout',
    async ({ sb }): Promise<void> => {
      expect(
        parsed(await runNode(sb, "process.stdout.write('abc'); setTimeout(() => process.stdout.write('def'), 10)"))
          .stdout,
      ).toBe('abcdef');
    },
  ],
  [
    'command',
    'rejects NUL bytes in arguments',
    async ({ sb }): Promise<void> => {
      await expect(runCommand(sb, { args: ['a\0b'], command: 'node' })).rejects.toMatchObject({ code: 'invalid' });
    },
  ],
  [
    'command',
    'returns exit code 1 when the child is killed by a signal',
    async ({ sb }): Promise<void> => {
      expect(parsed(await runNode(sb, "process.kill(process.pid, 'SIGTERM')"))).toMatchObject({
        exitCode: magic1,
        signal: 'SIGTERM',
      });
    },
  ],
  [
    'command',
    'returns the full stderr',
    async ({ sb }): Promise<void> => {
      expect(parsed(await runNode(sb, "process.stderr.write('abcdef')")).stderr).toBe('abcdef');
    },
  ],
  [
    'command',
    'forces SIGKILL when the child ignores SIGTERM',
    async ({ sb }): Promise<void> => {
      const script = "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)";
      expect(parsed(await runNodeWith(
        sb,
        script,
        { timeoutMs: magic500 },
      ))).toMatchObject({
        exitCode: magic124,
        timedOut: true,
      });
    },
  ],
  [
    'command',
    'survives a child closing stdin before the write completes',
    async ({ sb }): Promise<void> => {
      expect(parsed(await runNodeWith(
        sb,
        'process.exit(0)',
        { stdin: 'x'.repeat(magic1000000) },
      ))).toMatchObject({
        exitCode: magic0,
      });
    },
  ],
  [
    'command',
    'reports a missing executable',
    async ({ sb }): Promise<void> => {
      await expect(
        runCommand(
          sb,
          { command: 'missing-exec-command' },
          { allowCommands: ['missing-exec-command'] },
        ),
      ).rejects.toMatchObject({ code: 'not-found' });
    },
  ],
  [
    'command',
    'works as a pipe source',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(sb, { stages: [nodeStage("process.stdout.write('abc')"), { tool: 'cat' }] });
      expect(result.result.stdout.toString()).toBe('abc');
      expect(
        result.requests.some(
          (request: PermissionAssertInput): boolean =>
            request.action === 'fs_command' && request.resources.includes('*'),
        ),
      ).toBe(false);
    },
  ],
  [
    'command',
    'maps a piped non-zero exit to 1',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(sb, { stages: [nodeStage('process.exit(3)'), { tool: 'cat' }] });
      const metadata: Record<string, unknown> = recordOf(result.result.metadata, 'metadata');
      const stages: unknown[] = arrayOf(metadata.stages, 'stages');
      expect(stages).toContainEqual(expect.objectContaining({ exitCode: magic1, tool: 'command' }));
    },
  ],
  [
    'command',
    'applies stdin backpressure in a pipe',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(sb, {
        input: 'x'.repeat(magic2000000),
        stages: [nodeStage('process.stdin.pipe(process.stdout)'), { tool: 'cat' }],
      });
      expect(result.result.stdout.length).toBeGreaterThan(magic0);
    },
  ],
];

register(ROWS);
