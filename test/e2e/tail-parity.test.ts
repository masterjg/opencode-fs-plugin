import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic100,
  magic1000,
  magic3,
  magic30,
  magic50,
  magic5000,
  magic600,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';

interface Fixture {
  readonly root: string;
  readonly sb: Sandbox;
}

/** One row of the bounded-follow parity table. */
interface Row {
  readonly data?: {
    readonly body?: string;
    readonly expected?: readonly string[];
    readonly file?: string;
    readonly mutation?: {
      readonly append: boolean;
      readonly content: string;
      readonly delayMs: number;
    };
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
const watchOptions = function watchOptions(watch: Row['watch']): Record<string, unknown> {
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
const assertStream = function assertStream(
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
 * Runs one seeded-file row.
 *
 * @param fixture - Sandbox fixture.
 * @param row - Table row of kind `stream`.
 * @returns Resolves after the assertions.
 */
const runStream = async function runStream({
  fixture,
  row,
}: DeepReadonly<{ readonly fixture: Fixture; readonly row: Row }>): Promise<void> {
  const data = row.data ?? {};
  const watch: Readonly<Record<string, number>> = row.watch ?? {};
  const name: string = data.file ?? '';
  const file: string = path.join(fixture.root, name);
  if (data.seed !== NO_VALUE) {
    await fs.writeFile(file, data.seed);
  }
  const controller: AbortController = new AbortController();
  const { mutation } = data;
  if (mutation !== NO_VALUE) {
    setTimeout((): void => {
      const pending: Promise<void> = mutation.append
        ? fs.appendFile(file, mutation.content)
        : fs.writeFile(file, mutation.content);
      pending.catch((error: unknown): void => {
        throw errorOf(error);
      });
    }, mutation.delayMs);
  }
  const abortAfterMs: number | undefined = watch.abortAfterMs;
  if (abortAfterMs !== NO_VALUE) {
    setTimeout((): void => controller.abort(), abortAfterMs);
  }
  const result: Awaited<ReturnType<typeof runSpec>> = await runSpec(
    tailTool,
    {
      follow: true,
      paths: [name],
      ...watchOptions(watch),
    },
    fixture.sb,
    { signal: controller.signal },
  );
  assertStream(
    result,
    watch,
    data.expected,
  );
};

/**
 * Runs the follow argument guard row.
 *
 * @param sb - Sandbox for the runs.
 * @returns Resolves after the assertions.
 */
const runGuard = async function runGuard(sb: DeepReadonly<Sandbox>): Promise<void> {
  await expect(
    runSpec(
      tailTool,
      {
        follow: true,
        paths: [],
        timeoutMs: magic100,
      },
      sb,
    ),
  ).rejects.toMatchObject({ code: 'invalid' });
  await expect(runSpec(
    tailTool,
    { paths: ['missing.log'] },
    sb,
  )).rejects.toMatchObject({ code: 'not-found' });
  const controller: AbortController = new AbortController();
  setTimeout((): void => controller.abort(), magic100);
  const before: number = Date.now();
  const aborted: Awaited<ReturnType<typeof runSpec>> = await runSpec(
    tailTool,
    {
      follow: true,
      intervalMs: magic50,
      paths: ['missing.log'],
      timeoutMs: magic5000,
    },
    sb,
    { signal: controller.signal },
  );
  expect(Date.now() - before).toBeLessThan(magic1000);
  expect(aborted.result.stdout.length).toBe(magic0);
};

const ROWS: readonly Row[] = [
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

describe('bounded tail follow', (): void => {
  for (const row of ROWS) {
    it(row.name, async (): Promise<void> => {
      const fixture: Fixture = await makeSandbox('fs-tail-parity-');
      if (row.kind === 'guard') {
        await runGuard(fixture.sb);
        return;
      }
      if (row.kind === 'stream') {
        await runStream({ fixture, row });
        return;
      }
      const name: string = row.data?.file ?? '';
      await fs.writeFile(path.join(fixture.root, name), row.data?.body ?? '');
      const verbose: Awaited<ReturnType<typeof runSpec>> = await runSpec(
        tailTool,
        {
          follow: true,
          intervalMs: magic50,
          paths: [name],
          timeoutMs: magic100,
          verbose: true,
        },
        fixture.sb,
      );
      expect(verbose.result.stdout.toString()).toContain(`==> ${name} <==`);
      const controller: AbortController = new AbortController();
      controller.abort();
      const aborted: Awaited<ReturnType<typeof runSpec>> = await runSpec(
        tailTool,
        { follow: true, paths: [name] },
        fixture.sb,
        { signal: controller.signal },
      );
      expect(aborted.result.stdout.length).toBe(magic0);
    });
  }
});
