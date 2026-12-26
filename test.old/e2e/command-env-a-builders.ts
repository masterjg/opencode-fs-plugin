import * as path from 'node:path';
import {
  type CaseRun,
  type CommandInput,
  nodeStage,
  parsed,
  runCommand,
  runNodeRaw,
  runPipe,
  runPipeScript,
} from './command-support-cli-runner.js';
import {
  expectMetadataClean,
  expectRawStdout,
  expectStdout,
  failure,
  makeCommandPath,
} from './command-support-cli-fixture.js';
import {
  jsonRecordOf,
  stringOf,
  withProperty,
} from '../values.js';
import { runEnvNode, runFreshNode } from './command-support-cli-fresh.js';
import type { RunSpecOptions, RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NUMBER_42 } from '../numbers.js';
import { ONE } from '../../src/core/numbers.js';

export type EnvContext = CaseRun extends (context: infer Context) => Promise<void> ? Context : never;
type Vars = Readonly<Record<string, string>>;
type Options = DeepReadonly<RunSpecOptions>;
type Input = CommandInput;

type PipeEnvInput = Readonly<{
  expected: string;
  script: string;
  vars: Vars;
}>;

export const pipeEnvCase = ({
  expected,
  script,
  vars,
}: PipeEnvInput): CaseRun => async ({ sb }: EnvContext): Promise<void> => {
  const result = await runPipeScript(
    sb,
    script,
    { commandEnvVars: vars },
  );
  expectRawStdout(result, expected);
};

export const pipeStagesCase = ({
  expected,
  script,
  stageEnv,
  vars,
}: Readonly<{
  expected: string;
  script: string;
  stageEnv: Vars;
  vars: Vars;
}>): CaseRun => async ({ sb }: EnvContext): Promise<void> => {
  const stages = [nodeStage(script, stageEnv), { tool: 'cat' }];
  expectRawStdout(await runPipe(
    sb,
    { stages },
    { commandEnvVars: vars },
  ), expected);
};

export const envOverrideCase = (
  overrides: Vars,
  script: string,
  options: Options,
  expected: string,
): CaseRun => async (): Promise<void> => {
  expectStdout(await runEnvNode(
    overrides,
    script,
    options,
  ), expected);
};

export const proxyEnvCase = function proxyEnvCase(script: string): CaseRun {
  return async (): Promise<void> => {
    const result = await runEnvNode(
      { ...withProperty('HTTP_PROXY', 'http://parent.invalid:1') },
      script,
      {
        commandEnvVars: {
          ...withProperty('HOME', '/fs-command-configured-home'),
          ...withProperty('HTTP_PROXY', 'http://configured.invalid:2'),
        },
      },
    );
    const seen: Record<string, unknown> = jsonRecordOf(stringOf(parsed(result).stdout), 'environment output');
    const activeProxy: boolean = parsed(result).networkMode === 'proxy';
    expect(seen).toEqual({
      home: '/fs-command-configured-home',
      proxy: activeProxy ? 'http://127.0.0.1:3128' : 'http://configured.invalid:2',
    });
  };
};

export const tmpdirEnvCase = (prefix: string): CaseRun => async (): Promise<void> => {
  const tmpdir = await makeCommandPath(prefix);
  const result = await runFreshNode("process.stdout.write(process.env.TMPDIR ?? '')", {
    commandEnvVars: { ...withProperty('FS_TEST_MARKER', 'configured') },
    tmpdir,
  });
  const seen: string = stringOf(parsed(result).stdout);
  expect(seen.startsWith(`${tmpdir}${path.sep}fs-exec-`)).toBe(true);
  expect(seen.endsWith(path.sep)).toBe(false);
};

const invalidEnvPairs = function invalidEnvPairs(
  secret: string,
): readonly (readonly [string, unknown])[] {
  return [
    ...Object.entries({
      ...withProperty('1BAD', 'x'),
      ...withProperty('PATH', '/tmp/bin'),
      ...withProperty('TMPDIR', '/tmp'),
    }),
    ['TOPSECRET\nKEY', 'x'],
    ['TOPSECRET\nKEY', NUMBER_42],
    ['FS_BAD', ONE],
    ['FS_SECRET', secret],
  ];
};

export const invalidEnvCase = (secret: string): CaseRun => async ({ sb }: EnvContext): Promise<void> => {
  const invalid: readonly unknown[] = [
    'nope',
    null,
    [],
    ...invalidEnvPairs(secret).map(
      ([key, value]: readonly [string, unknown]): Record<string, unknown> => ({ [key]: value }),
    ),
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
};

export const commandStdoutSecretCase = (
  input: Input,
  secret: string,
): CaseRun => async (context: EnvContext): Promise<void> => {
  const result = await runCommand(context.sb, input);
  expectStdout(result, secret);
  expectMetadataClean(result, secret);
};
