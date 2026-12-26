import {
  commandSandbox,
  parsed,
  runNode,
  runPipe,
  runProbe,
} from './command-support-cli-runner.js';
import type { RunSpecOptions, RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withEnv } from './command-support-cli-env.js';

type RunInvoke<T> = (
  sandbox: DeepReadonly<Sandbox>,
  argument: T,
  options: DeepReadonly<RunSpecOptions>,
) => Promise<RunSpecResult<unknown>>;
type FreshRun<T> = (
  argument: T,
  options?: DeepReadonly<RunSpecOptions>,
) => Promise<RunSpecResult<unknown>>;
type PipeInput = Parameters<typeof runPipe> extends readonly [unknown, ...infer Rest]
  ? Rest extends readonly [infer Input, ...unknown[]]
    ? Input
    : never
  : never;

const freshRun = function freshRun<T>(invoke: RunInvoke<T>): FreshRun<T> {
  return async (
    argument: T,
    options: DeepReadonly<RunSpecOptions> = {},
  ): Promise<RunSpecResult<unknown>> => {
    const sandbox: DeepReadonly<Sandbox> = await commandSandbox();
    return await invoke(
      sandbox,
      argument,
      options,
    );
  };
};

/** Runs a Node script in a fresh command sandbox. */
export const runFreshNode = freshRun<string>(runNode);

/** Runs a pipeline in a fresh command sandbox. */
export const runFreshPipe = freshRun<PipeInput>(runPipe);

/** Runs a bare command in a fresh command sandbox. */
export const runFreshProbe = freshRun<string>(runProbe);

/** Runs a probe command and returns its parsed JSON body. */
export const probeResult = async function probeResult(
  command: string,
  paths: readonly string[],
): Promise<Record<string, unknown>> {
  return parsed(await runFreshProbe(command, { allowCommands: [command], commandPaths: paths }));
};

/** Runs a Node script in a fresh sandbox with temporary environment overrides. */
export const runEnvNode = async function runEnvNode(
  overrides: Readonly<Record<string, string>>,
  script: string,
  options?: DeepReadonly<RunSpecOptions>,
): Promise<RunSpecResult<unknown>> {
  const run = async (): Promise<RunSpecResult<unknown>> => await runFreshNode(script, options);
  return await withEnv(overrides, run);
};
