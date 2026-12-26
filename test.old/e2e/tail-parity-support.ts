import * as fs from 'node:fs/promises';
import type { Mutation, Row } from './misc-tail-rows.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_50 } from '../../src/core/numbers.js';
import { NUMBER_600 } from '../numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';

const watchOptions = (watch: Row['watch']): Record<string, unknown> => {
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const result: Record<string, unknown> = {
    intervalMs: settings.intervalMs ?? NUMBER_50,
    timeoutMs: settings.timeoutMs ?? NUMBER_600,
  };
  if (settings.maxBytes !== NO_VALUE) {
    result.maxBytes = settings.maxBytes;
  }
  return result;
};

type ResultView = DeepReadonly<RunSpecResult<unknown>>;
type Watch = Row['watch'];
type FollowResult = Awaited<ReturnType<typeof runSpec>>;

export const assertStream = (...args: readonly [
  ResultView,
  Watch,
readonly string[] | undefined,
]): void => {
  const [
    result,
    watch,
    expected,
  ] = args;
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const output: string = result.result.stdout.toString();
  for (const text of expected ?? []) {
    expect(output).toContain(text);
  }
  if (settings.belowLength !== NO_VALUE) {
    expect(result.result.stdout.length).toBeLessThan(settings.belowLength);
  }
};

export const scheduleMutation = function scheduleMutation(file: string, mutation: DeepReadonly<Mutation>): void {
  setTimeout((): void => {
    const pending: Promise<void> = mutation.append
      ? fs.appendFile(file, mutation.content)
      : fs.writeFile(file, mutation.content);
    pending.catch((error: unknown): void => {
      throw errorOf(error);
    });
  }, mutation.delayMs);
};

type FollowArgs = readonly [
  DeepReadonly<Sandbox>,
  string,
  Watch,
  DeepReadonly<AbortSignal>,
];

export const runFollow = async function runFollow(...args: FollowArgs): Promise<FollowResult> {
  const [
    sandbox,
    name,
    watch,
    signal,
  ] = args;
  return await runSpec(
    tailTool,
    {
      follow: true,
      paths: [name],
      ...watchOptions(watch),
    },
    sandbox,
    { signal },
  );
};

