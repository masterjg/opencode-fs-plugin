import {
  FOUR,
  HUNDRED,
  NUMBER_50,
  ONE,
  ZERO,
} from '../../src/core/numbers.js';
import {
  harness,
  type Scenario,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import { seedFor, toolHarness } from './tool-fault-mapping-failures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_5000 } from '../numbers.js';
import { runSpec } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';
import { tarTool } from '../../src/tools/tar.js';
import { zipTool } from '../../src/tools/zip.js';

const abortingHandle = function abortingHandle(
  controller: DeepReadonly<AbortController>,
): { then: (...callbacks: readonly unknown[]) => void } {
  return {
    then: (...callbacks: readonly unknown[]): void => {
      controller.abort();
      const reject: unknown = callbacks[ONE];
      if (typeof reject === 'function') {
        Reflect.apply(
          reject,
          NO_VALUE,
          [harness.errno('ENOENT')],
        );
      }
    },
  };
};

const emptyHandle = {
  close: async (): Promise<void> => await Promise.resolve(),
  read: async (): Promise<{ buffer: Buffer; bytesRead: number }> => await Promise.resolve({
    buffer: Buffer.alloc(ZERO),
    bytesRead: ZERO,
  }),
};

interface TailCase {
  readonly content: string;
  readonly faults: readonly { op: string; value: unknown }[];
  readonly name: string;
  readonly signal?: DeepReadonly<AbortSignal>;
  readonly timeoutMs: number;
}

const BROKEN_TAR = { archive: 'broken.tar', mode: 'list' };
const BAD_TGZ = { archive: 'bad.tgz', mode: 'list' };
const GUARD_ZIP_EMPTY = {
  archive: 'guard.zip',
  input: 'x',
  member: '',
};

const UNSAFE_MEMBERS: readonly string[] = '/absolute a\u0000b ../up'.split(' ');

type TailSandbox = DeepReadonly<Sandbox>;

const runTail = async (
  root: string,
  sb: TailSandbox,
  {
    content,
    faults,
    name,
    signal,
    timeoutMs,
  }: DeepReadonly<TailCase>,
): Promise<void> => {
  await seedFor(root)([[name, content]]);
  faults.forEach((entry): void => {
    harness.add({ ...{ op: entry.op, path: name }, ...{ value: entry.value } });
  });
  const options = signal === NO_VALUE ? {} : { signal };
  const result = await runSpec(tailTool, {
    follow: true,
    intervalMs: NUMBER_50,
    paths: [name],
    timeoutMs,
  }, sb, options);
  expect(result.result.stdout.toString()).toBe(content);
};

const memberFailure = async (member: string, sb: DeepReadonly<Sandbox>): Promise<void> => {
  const tarInput = {
    archive: 'guard.tar',
    input: 'x',
    member,
    mode: 'create',
  };
  const zipInput = {
    archive: 'guard.zip',
    input: 'x',
    member,
  };
  await toolHarness(tarTool).check(sb, [tarInput, 'archive']);
  await toolHarness(zipTool).check(sb, [zipInput, 'archive']);
};

const unsafeNameCase = async function unsafeNameCase(sb: DeepReadonly<Sandbox>): Promise<void> {
  await eachSequential(UNSAFE_MEMBERS, async (member: string): Promise<void> => {
    await memberFailure(member, sb);
  });
  await toolHarness(zipTool).check(sb, [GUARD_ZIP_EMPTY, 'invalid']);
};

export const SZ_SCENARIOS_C: Scenario[] = [
  scenarioOf('maps tar archive read and gzip failures', async ({ root, sb }): Promise<void> => {
    await seedFor(root)([['broken.tar', 'x']]);
    await toolHarness(tarTool).fail(sb, [[BROKEN_TAR, 'readFile:broken.tar']]);
    await seedFor(root)([['bad.tgz', 'not gzip']]);
    await toolHarness(tarTool).check(sb, [BAD_TGZ, 'io']);
  }),
  scenarioOf(
    'rejects unsafe tar and zip stream member names',
    async ({ sb }): Promise<void> => await unsafeNameCase(sb),
  ),
  scenarioOf('skips a zero-byte follow read and checks abort before delaying', async ({ root, sb }): Promise<void> => {
    const controller: AbortController = new AbortController();
    await runTail(root, sb, {
      content: 'seed\n',
      faults: [{ op: 'stat', value: abortingHandle(controller) }],
      name: 'abort.log',
      signal: controller.signal,
      timeoutMs: NUMBER_5000,
    });
    await runTail(root, sb, {
      content: '',
      faults: [{ op: 'stat', value: { size: FOUR } }, { op: 'open', value: emptyHandle }],
      name: 'empty.log',
      timeoutMs: HUNDRED,
    });
  }),
];
