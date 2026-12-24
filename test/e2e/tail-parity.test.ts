import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  assertStream,
  runFollow,
  scheduleMutation,
} from './tail-parity-support.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  HUNDRED,
  NUMBER_50,
  THOUSAND,
  ZERO,
} from '../../src/core/numbers.js';
import { makeSandbox, runSpec } from '../helpers.js';
import { type Row, ROWS } from './misc-tail-rows.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_5000 } from '../numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';

interface Fixture {
  readonly root: string;
  readonly sb: Sandbox;
}

const runStream = async function runStream(
  fixture: DeepReadonly<Fixture>,
  row: DeepReadonly<Row>,
): Promise<void> {
  const data = row.data ?? {};
  const watch: Readonly<Record<string, number>> = row.watch ?? {};
  const name: string = data.file ?? '';
  const controller: AbortController = new AbortController();
  const file: string = path.join(fixture.root, name);
  if (typeof data.seed === 'string') {
    await fs.writeFile(file, data.seed);
  }
  if (data.mutation !== NO_VALUE) {
    scheduleMutation(file, data.mutation);
  }
  if (typeof watch.abortAfterMs === 'number') {
    setTimeout((): void => controller.abort(), watch.abortAfterMs);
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

const expectFollowGuards = async function expectFollowGuards(sb: DeepReadonly<Sandbox>): Promise<void> {
  await expect(
    runSpec(
      tailTool,
      { ...{ follow: true, paths: [] }, ...{ timeoutMs: HUNDRED } },
      sb,
    ),
  ).rejects.toMatchObject({ code: 'invalid' });
  await expect(runSpec(
    tailTool,
    { paths: ['missing.log'] },
    sb,
  )).rejects.toMatchObject({ code: 'not-found' });
};

type AbortInput = Readonly<Record<string, unknown>>;
type AbortSandbox = DeepReadonly<Sandbox>;
type AbortSignalView = DeepReadonly<AbortSignal>;

const followOptions = (
  target: string,
  timeoutMs: number,
): Readonly<Record<string, unknown>> => ({
  follow: true,
  intervalMs: NUMBER_50,
  paths: [target],
  timeoutMs,
});

const runAborted = async (sb: AbortSandbox, input: AbortInput, signal: AbortSignalView): Promise<void> => {
  const { result } = await runSpec(
    tailTool,
    input,
    sb,
    { signal },
  );
  expect(result.stdout.length).toBe(ZERO);
};

const runGuard = async (sb: DeepReadonly<Sandbox>): Promise<void> => {
  await expectFollowGuards(sb);
  const controller: AbortController = new AbortController();
  setTimeout((): void => controller.abort(), HUNDRED);
  const before: number = Date.now();
  await runAborted(
    sb,
    followOptions('missing.log', NUMBER_5000),
    controller.signal,
  );
  expect(Date.now() - before).toBeLessThan(THOUSAND);
};

const runHeader = async (fixture: DeepReadonly<Fixture>, row: DeepReadonly<Row>): Promise<void> => {
  const name: string = row.data?.file ?? '';
  await fs.writeFile(path.join(fixture.root, name), row.data?.body ?? '');
  const verbose: Awaited<ReturnType<typeof runSpec>> = await runSpec(
    tailTool,
    { ...followOptions(name, HUNDRED), verbose: true },
    fixture.sb,
  );
  expect(verbose.result.stdout.toString()).toContain(`==> ${name} <==`);
  const controller: AbortController = new AbortController();
  controller.abort();
  await runAborted(
    fixture.sb,
    { follow: true, paths: [name] },
    controller.signal,
  );
};

const runRow = async (row: DeepReadonly<Row>): Promise<void> => {
  const fixture: Fixture = await makeSandbox('fs-tail-parity-');
  if (row.kind === 'guard') {
    await runGuard(fixture.sb);
    return;
  }
  if (row.kind === 'stream') {
    await runStream(fixture, row);
    return;
  }
  await runHeader(fixture, row);
};

type TailTest = readonly [name: string, run: () => Promise<void>];

const tailTestOf = (row: DeepReadonly<Row>): TailTest => [
  row.name,
  async (): Promise<void> => await runRow(row),
];

const TAIL_TESTS: readonly TailTest[] = ROWS.map(tailTestOf);

describe('bounded tail follow', (): void => {
  TAIL_TESTS.forEach(([name, run]: readonly [string, () => Promise<void>]): void => {
    it(name, run);
  });
});
