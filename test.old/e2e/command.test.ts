import {
  type CaseRun,
  nodeStage,
  parsed,
  runCommand,
  runCommandRows,
  type RunContext,
  runNode,
  runNodeWith,
  runPipe,
} from './command-support-cli-runner.js';
import {
  HUNDRED,
  NUMBER_124,
  ONE,
  THREE,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_1000000, NUMBER_500 } from '../numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectStdout } from './command-support-cli-fixture.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { Q1 } from './command.test-data.js';

const isWildcardCommand = (request: PermissionAssertInput): boolean => request.action === 'fs_command'
  && request.resources.includes('*');

type SandboxArg = Parameters<typeof runNodeWith> extends readonly [infer SandboxValue, ...unknown[]]
  ? SandboxValue
  : never;
type RunInput = Parameters<typeof runNodeWith> extends readonly [
  unknown,
  unknown,
  infer Input,
  ...unknown[],
]
  ? Input
  : never;

type JsonRunSpec = Readonly<{ input: RunInput; script: string }>;
type TimeoutRunSpec = Readonly<{ script: string; timeoutMs: number }>;
type JsonExpectSpec = { readonly expected: DeepReadonly<Record<string, unknown>> } & JsonRunSpec;

const runJson = async (sb: SandboxArg, spec: JsonRunSpec): Promise<Record<string, unknown>> => {
  const result = await runNodeWith(
    sb,
    spec.script,
    spec.input,
  );
  return parsed(result);
};

const expectTimeout = async (sb: SandboxArg, spec: TimeoutRunSpec): Promise<void> => {
  const output = await runJson(sb, { input: { timeoutMs: spec.timeoutMs }, script: spec.script });
  expect(output).toMatchObject({
    exitCode: NUMBER_124,
    timedOut: true,
  });
};

const expectJson = async function expectJson(sb: SandboxArg, spec: JsonExpectSpec): Promise<void> {
  const run = runJson(sb, spec);
  expect(await run).toMatchObject(spec.expected);
};

const runParsed = async (
  sb: SandboxArg,
  script: string,
): Promise<Record<string, unknown>> => parsed(await runNode(sb, script));

const jsonCase = function jsonCase(
  script: string,
  input: RunInput,
  expected: DeepReadonly<Record<string, unknown>>,
): CaseRun {
  return async ({ sb }: RunContext): Promise<void> => {
    await expectJson(sb, {
      expected,
      input,
      script,
    });
  };
};

const timeoutCase = (script: string, timeoutMs: number): CaseRun => async ({ sb }: RunContext): Promise<void> => {
  await expectTimeout(sb, { script, timeoutMs });
};

const Q1H: readonly CaseRun[] = [
  async ({ sb }): Promise<void> => {
    const result = await runCommand(sb, { args: ['-e', "process.stdout.write('ok')"], command: 'node' });
    expect(parsed(result)).toMatchObject({
      ...{ command: 'node', exitCode: ZERO },
      ...{ stderr: '', stdout: 'ok' },
      ...{ timedOut: false },
    });
    expect(result.requests).toContainEqual(expect.objectContaining({ action: 'fs_command', resources: ['node'] }));
  },
  async ({ sb }): Promise<void> => {
    const result = await runCommand(sb, { args: ['-e', "console.error('bad'); process.exit(3)"], command: 'node' });
    expect(parsed(result)).toMatchObject({ ...{ exitCode: THREE, stderr: 'bad\n' }, ...{ stdout: '' } });
    expect(result.result.exitCode).toBe(ONE);
  },
  async ({ sb }): Promise<void> => {
    const args: string[] = [
      '-e',
      "console.log(process.argv.slice(1).join('|'))",
      'a;b',
      'c|d',
      '$HOME',
    ];
    expectStdout(await runCommand(sb, { args, command: 'node' }), 'a;b|c|d|$HOME\n');
  },
  jsonCase(
    'process.stdin.pipe(process.stdout)',
    { stdin: 'hello' },
    { stdout: 'hello' },
  ),
  timeoutCase('setTimeout(() => {}, 10000)', HUNDRED),
  async ({ sb }): Promise<void> => {
    const seen: Record<string, unknown> = await runParsed(
      sb,
      "process.stdout.write('abc'); setTimeout(() => process.stdout.write('def'), 10)",
    );
    expect(seen.stdout).toBe('abcdef');
  },
  async ({ sb }): Promise<void> => {
    await expect(runCommand(sb, { args: ['a\0b'], command: 'node' })).rejects.toMatchObject({ code: 'invalid' });
  },
  async ({ sb }): Promise<void> => {
    expect(await runParsed(sb, "process.kill(process.pid, 'SIGTERM')")).toMatchObject({
      exitCode: ONE,
      signal: 'SIGTERM',
    });
  },
  async ({ sb }): Promise<void> => {
    expect((await runParsed(sb, "process.stderr.write('abcdef')")).stderr).toBe('abcdef');
  },
  timeoutCase("process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)", NUMBER_500),
  jsonCase(
    'process.exit(0)',
    { stdin: 'x'.repeat(NUMBER_1000000) },
    { exitCode: ZERO },
  ),
  async ({ sb }): Promise<void> => {
    await expect(
      runCommand(
        sb,
        { command: 'missing-exec-command' },
        { allowCommands: ['missing-exec-command'] },
      ),
    ).rejects.toMatchObject({ code: 'not-found' });
  },
  async ({ sb }): Promise<void> => {
    const result = await runPipe(sb, { stages: [nodeStage("process.stdout.write('abc')"), { tool: 'cat' }] });
    expect(result.result.stdout.toString()).toBe('abc');
    expect(result.requests.some(isWildcardCommand)).toBe(false);
  },
];
runCommandRows(Q1, Q1H);
