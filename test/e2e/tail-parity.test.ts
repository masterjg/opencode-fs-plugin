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
  makeSandbox,
  runSpec,
} from '../helpers.js';
import {
  type Row,
  ROWS,
} from './misc-tail-rows.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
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
      { ...{ follow: true, paths: [] }, ...{ timeoutMs: mv('magic100') } },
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
  intervalMs: mv('magic50'),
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
  expect(result.stdout.length).toBe(mv('magic0'));
};

const runGuard = async (sb: DeepReadonly<Sandbox>): Promise<void> => {
  await expectFollowGuards(sb);
  const controller: AbortController = new AbortController();
  setTimeout((): void => controller.abort(), mv('magic100'));
  const before: number = Date.now();
  await runAborted(
    sb,
    followOptions('missing.log', mv('magic5000')),
    controller.signal,
  );
  expect(Date.now() - before).toBeLessThan(mv('magic1000'));
};

const runHeader = async (fixture: DeepReadonly<Fixture>, row: DeepReadonly<Row>): Promise<void> => {
  const name: string = row.data?.file ?? '';
  await fs.writeFile(path.join(fixture.root, name), row.data?.body ?? '');
  const verbose: Awaited<ReturnType<typeof runSpec>> = await runSpec(
    tailTool,
    { ...followOptions(name, mv('magic100')), verbose: true },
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
