import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  assertStream,
  type Row,
  ROWS,
  runFollow,
  scheduleMutation,
} from './tail-parity-support.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic100,
  magic1000,
  magic50,
  magic5000,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';

interface Fixture {
  readonly root: string;
  readonly sb: Sandbox;
}

type RowContext = DeepReadonly<{ readonly fixture: Fixture; readonly row: Row }>;

/**
 * Runs one seeded-file row.
 *
 * @param options - Row context.
 * @returns Resolves after the assertions.
 */
const runStream = async function runStream(options: RowContext): Promise<void> {
  const { fixture, row } = options;
  const data = row.data ?? {};
  const watch: Readonly<Record<string, number>> = row.watch ?? {};
  const name: string = data.file ?? '';
  const file: string = path.join(fixture.root, name);
  if (data.seed !== NO_VALUE) {
    await fs.writeFile(file, data.seed);
  }
  const controller: AbortController = new AbortController();
  if (data.mutation !== NO_VALUE) {
    scheduleMutation(file, data.mutation);
  }
  const abortAfterMs: number | undefined = watch.abortAfterMs;
  if (abortAfterMs !== NO_VALUE) {
    setTimeout((): void => controller.abort(), abortAfterMs);
  }
  const result = await runFollow(
    fixture.sb,
    name,
    watch,
    controller.signal,
  );
  assertStream(
    result,
    watch,
    data.expected,
  );
};

/**
 * Checks follow rejects invalid and missing arguments.
 *
 * @param sb - Sandbox for the runs.
 */
const expectFollowGuards = async function expectFollowGuards(sb: DeepReadonly<Sandbox>): Promise<void> {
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
};

/**
 * Runs the follow argument guard row.
 *
 * @param sb - Sandbox for the runs.
 * @returns Resolves after the assertions.
 */
const runGuard = async function runGuard(sb: DeepReadonly<Sandbox>): Promise<void> {
  await expectFollowGuards(sb);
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

/**
 * Runs the verbose-header follow row.
 *
 * @param fixture - Sandbox fixture.
 * @param row - Header row.
 */
const runHeader = async function runHeader(
  fixture: DeepReadonly<Fixture>,
  row: DeepReadonly<Row>,
): Promise<void> {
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
};

/**
 * Runs one bounded-follow row against a fresh sandbox.
 *
 * @param row - Table row.
 */
const runRow = async function runRow(row: DeepReadonly<Row>): Promise<void> {
  const fixture: Fixture = await makeSandbox('fs-tail-parity-');
  if (row.kind === 'guard') {
    await runGuard(fixture.sb);
    return;
  }
  if (row.kind === 'stream') {
    await runStream({ fixture, row });
    return;
  }
  await runHeader(fixture, row);
};

describe('bounded tail follow', (): void => {
  for (const row of ROWS) {
    it(row.name, async (): Promise<void> => await runRow(row));
  }
});
