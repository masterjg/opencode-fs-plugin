import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRun,
  parsed,
  runNode,
  runNodeWith,
} from './command-support-cli-runner.js';
import {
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
import { twoFileSources } from './command-env-support.js';

type Vars = Readonly<Record<string, string>>;

export interface OverlaySpec {
  readonly commandEnvVars: Vars;
  readonly envVars: Readonly<Record<string, unknown>>;
  readonly expected: unknown;
  readonly first: string;
  readonly script: string;
  readonly second: string;
}

const writeEnvFiles = async function writeEnvFiles(
  root: string,
  pair: readonly [string, string],
): Promise<{ readonly one: string; readonly two: string }> {
  const [first, second] = pair;
  return {
    one: await writeFileAt(path.join(root, '.env'), first),
    two: await writeFileAt(path.join(root, '.env.local'), second),
  };
};

type EnvSourceList = readonly EnvFileSource[];
type EnvResult = DeepReadonly<RunSpecResult<unknown>>;

const runWithEnvFiles = async function runWithEnvFiles(
  context: EnvContext,
  pair: readonly [string, string],
  run: (commandEnvFiles: EnvSourceList) => Promise<EnvResult>,
): Promise<EnvResult> {
  const { one, two } = await writeEnvFiles(context.root, pair);
  return await run(twoFileSources(one, two));
};

export const overlayEnvCase = function overlayEnvCase(spec: DeepReadonly<OverlaySpec>): CaseRun {
  return async (context: EnvContext): Promise<void> => {
    const run = async (commandEnvFiles: EnvSourceList): Promise<EnvResult> => await runNodeWith(
      context.sb,
      spec.script,
      { envVars: spec.envVars },
      { commandEnvFiles, commandEnvVars: spec.commandEnvVars },
    );
    const result = await runWithEnvFiles(
      context,
      [spec.first, spec.second],
      run,
    );
    expect(parsedJson(result)).toEqual(spec.expected);
  };
};

export const twoFileOrderCase = (
  first: string,
  second: string,
  script: string,
  commandEnvVars: Vars,
  expected: string,
): CaseRun => async (context: EnvContext): Promise<void> => {
  const run = async (commandEnvFiles: EnvSourceList): Promise<EnvResult> => await runNode(
    context.sb,
    script,
    { commandEnvFiles, commandEnvVars },
  );
  const result = await runWithEnvFiles(
    context,
    [first, second],
    run,
  );
  expectStdout(result, expected);
};

type RotateField = 'expectedFirst' | 'expectedSecond' | 'first' | 'second' | 'script';
type RotateEnv = Readonly<Record<RotateField, string>>;

export const rotateEnvCase = (request: RotateEnv): CaseRun => async ({ root, sb }: EnvContext): Promise<void> => {
  const {
    expectedFirst,
    expectedSecond,
    first,
    script,
    second,
  } = request;
  const file = await writeFileAt(path.join(root, '.env'), first);
  const options: RunSpecOptions = { commandEnvFiles: [source(file)] };
  const read = async (): Promise<unknown> => parsed(await runNode(
    sb,
    script,
    options,
  )).stdout;
  expect(await read()).toBe(expectedFirst);
  await fs.writeFile(file, second);
  expect(await read()).toBe(expectedSecond);
};

