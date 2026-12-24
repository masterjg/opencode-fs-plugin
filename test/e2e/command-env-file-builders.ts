import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRun,
  type CommandInput,
  runCommand,
  runNode,
  runPipeScript,
} from './command-support-cli-runner.js';
import {
  expectMetadataClean,
  expectRawStdout,
  expectStdout,
  parsedJson,
  source,
  writeFileAt,
} from './command-support-cli-fixture.js';
import type { RunSpecOptions, RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { EnvContext } from './command-env-a-builders.js';
import type { EnvFileSource } from '../../src/core/env-file.js';
import { expect } from 'vitest';
import { jsonOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_42 } from '../numbers.js';
import { ONE } from '../../src/core/numbers.js';
import { resolveCommandEnvFiles } from '../../src/tools/command.js';

type Sb = EnvContext['sb'];
type RunOutcome = DeepReadonly<RunSpecResult<unknown>>;
type FileRun = (
  sb: Sb,
  script: string,
  file: string,
) => Promise<RunSpecResult<unknown>>;
type FileCheck = (result: RunOutcome, expected: string) => void;

const envFileCase = function envFileCase(
  prepare: (root: string, content: string) => Promise<string>,
  run: FileRun,
  check: FileCheck,
): (
  content: string,
  script: string,
  expected: string,
) => CaseRun {
  return (content: string, script: string, expected: string): CaseRun => async (context: EnvContext): Promise<void> => {
    const file = await prepare(context.root, content);
    check(await run(
      context.sb,
      script,
      file,
    ), expected);
  };
};

const symlinkFile = async (root: string, content: string): Promise<string> => {
  const target = await writeFileAt(path.join(root, 'real.env'), content);
  const link = path.join(root, '.env');
  await fs.symlink(target, link);
  return link;
};

const plainFile = async function plainFile(root: string, content: string): Promise<string> {
  return await writeFileAt(path.join(root, '.env'), content);
};

const fileOptions = function fileOptions(file: string): RunSpecOptions {
  return { commandEnvFiles: [source(file)] };
};

const fileRun = function fileRun(
  run: (
    sb: Sb,
    script: string,
    options: DeepReadonly<RunSpecOptions>,
  ) => Promise<RunSpecResult<unknown>>,
): FileRun {
  return async (sb: Sb, script: string, file: string): Promise<RunSpecResult<unknown>> => await run(
    sb,
    script,
    fileOptions(file),
  );
};

const fileRunners = { node: fileRun(runNode), pipe: fileRun(runPipeScript) };

export const symlinkEnvCase = envFileCase(
  symlinkFile,
  fileRunners.node,
  expectStdout,
);
export const pipeFileEnvCase = envFileCase(
  plainFile,
  fileRunners.pipe,
  expectRawStdout,
);

const expectEnvResolution = function expectEnvResolution(inputs: readonly string[], files: readonly string[]): void {
  const expected = files.map((file: string, index: number): { index: number; path: string } => ({
    index,
    path: path.resolve('/project', file),
  }));
  expect(resolveCommandEnvFiles(inputs, '/project')).toEqual(expected);
};

export const envResolutionCase = async (): Promise<void> => {
  await Promise.resolve();
  expect(resolveCommandEnvFiles(NO_VALUE, '/project')).toEqual([]);
  expectEnvResolution([
    'a.env',
    '/abs/b.env',
    'a.env',
    './a.env',
  ], ['a.env', '/abs/b.env']);
  expectEnvResolution([
    'x.env',
    'y.env',
    'x.env',
  ], ['x.env', 'y.env']);
  const invalid: readonly unknown[] = [
    'nope',
    null,
    NUMBER_42,
    [''],
    [ONE],
    ['a\0b'],
  ];
  for (const raw of invalid) {
    expect((): EnvFileSource[] => resolveCommandEnvFiles(raw, '/project')).toThrow(/commandEnvFiles/u);
  }
};

type SecretFileSpec = Readonly<{
  content: string;
  script: string;
  secret: string;
}>;

export const secretFileEnvCase = (spec: SecretFileSpec): CaseRun => async (context: EnvContext): Promise<void> => {
  const file = await plainFile(context.root, spec.content);
  const result = await fileRunners.node(
    context.sb,
    spec.script,
    file,
  );
  expectMetadataClean(result, spec.secret);
  expectStdout(result, spec.secret);
};

type EnvRun = (context: EnvContext) => Promise<RunSpecResult<unknown>>;

const runCommandOn = (input: CommandInput, options: DeepReadonly<RunSpecOptions>): EnvRun => {
  const run = async (context: EnvContext): Promise<RunSpecResult<unknown>> => await runCommand(
    context.sb,
    input,
    options,
  );
  return run;
};

export const commandJsonEnvCase = (
  input: CommandInput,
  options: DeepReadonly<RunSpecOptions>,
  expected: unknown,
): CaseRun => async (context: EnvContext): Promise<void> => {
  const run = runCommandOn(input, options);
  expect(parsedJson(await run(context))).toEqual(expected);
};

export const commandSecretEnvCase = (
  input: CommandInput,
  spec: Readonly<{ options: DeepReadonly<RunSpecOptions>; secret: string }>,
): CaseRun => async (context: EnvContext): Promise<void> => {
  const result = await runCommandOn(input, spec.options)(context);
  expect(jsonOf(result.result.stdout.toString())).toMatchObject({ stdout: 'ok' });
  expectMetadataClean(result, spec.secret);
};
