import * as fs from 'node:fs/promises';
import {
  magic100,
  magic1000,
  magic3,
  magic30,
  magic50,
  magic5000,
  magic600,
} from '../magic-numbers.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';

/** One scheduled file mutation for a follow row. */
export interface Mutation {
  readonly append: boolean;
  readonly content: string;
  readonly delayMs: number;
}

/** One row of the bounded-follow parity table. */
export interface Row {
  readonly data?: {
    readonly body?: string;
    readonly expected?: readonly string[];
    readonly file?: string;
    readonly mutation?: Mutation;
    readonly seed?: string;
  };
  readonly kind: 'stream' | 'guard' | 'header';
  readonly name: string;
  readonly watch?: Readonly<Record<string, number>>;
}

/**
 * Builds the follow options with their defaults.
 *
 * @param watch - Optional watch settings.
 * @returns Raw follow options.
 */
export const watchOptions = function watchOptions(watch: Row['watch']): Record<string, unknown> {
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const maxBytes: number | undefined = settings.maxBytes;
  return {
    intervalMs: settings.intervalMs ?? magic50,
    timeoutMs: settings.timeoutMs ?? magic600,
    ...maxBytes === NO_VALUE ? {} : { maxBytes },
  };
};

/**
 * Asserts the streamed output.
 *
 * @param result - Completed run.
 * @param watch - Optional watch settings.
 * @param expected - Substrings that must appear.
 * @returns Nothing.
 */
export const assertStream = function assertStream(
  result: DeepReadonly<RunSpecResult<unknown>>,
  watch: Row['watch'],
  expected: readonly string[] | undefined,
): void {
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const output: string = result.result.stdout.toString();
  for (const text of expected ?? []) {
    expect(output).toContain(text);
  }
  if (settings.belowLength !== NO_VALUE) {
    expect(result.result.stdout.length).toBeLessThan(settings.belowLength);
  }
};

/**
 * Schedules one file mutation for a follow row.
 *
 * @param file - Absolute file path.
 * @param mutation - Mutation to apply.
 */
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

/**
 * Runs a follow request with the row's watch options.
 *
 * @param sandbox - Sandbox for the run.
 * @param name - Followed file name.
 * @param watch - Optional watch settings.
 * @param signal - Abort signal.
 * @returns The completed run.
 */
export const runFollow = async function runFollow(
  sandbox: DeepReadonly<Sandbox>,
  name: string,
  watch: Row['watch'],
  signal: DeepReadonly<AbortSignal>,
): Promise<Awaited<ReturnType<typeof runSpec>>> {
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

export const ROWS: readonly Row[] = [
  {
    data: {
      expected: ['start', 'later'],
      file: 'app.log',
      mutation: {
        append: true,
        content: 'later\n',
        delayMs: magic100,
      },
      seed: 'start\n',
    },
    kind: 'stream',
    name: 'returns initial content and appended data',
  },
  {
    data: {
      expected: ['created'],
      file: 'late.log',
      mutation: {
        append: false,
        content: 'created\n',
        delayMs: magic100,
      },
    },
    kind: 'stream',
    name: 'starts when the followed file appears',
  },
  { kind: 'guard', name: 'rejects follow without exactly one file and aborts promptly' },
  {
    data: {
      expected: ['new'],
      file: 'trunc.log',
      mutation: {
        append: false,
        content: 'new\n',
        delayMs: magic100,
      },
      seed: '0123456789\n',
    },
    kind: 'stream',
    name: 'handles truncation and maxBytes',
    watch: { belowLength: magic30, maxBytes: magic3 },
  },
  {
    data: { body: 'start\n', file: 'verbose.log' },
    kind: 'header',
    name: 'supports verbose headers and an already-aborted signal',
  },
  {
    data: {
      expected: ['start'],
      file: 'abort.log',
      seed: 'start\n',
    },
    kind: 'stream',
    name: 'stops a long interval when aborted',
    watch: {
      abortAfterMs: magic100,
      intervalMs: magic1000,
      timeoutMs: magic5000,
    },
  },
];
