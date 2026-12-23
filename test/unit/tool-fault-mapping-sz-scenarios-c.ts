import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
  magic100,
  magic4,
  magic50,
  magic5000,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { tailTool } from '../../src/tools/tail.js';
import { tarTool } from '../../src/tools/tar.js';
import { zipTool } from '../../src/tools/zip.js';

const tarCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'broken.tar');
  await harness.fault(tarTool, { archive: 'broken.tar', mode: 'list' }, sb, {
    code: 'EACCES',
    op: 'readFile',
    path: 'broken.tar',
  });
  await harness.put(
    root,
    'bad.tgz',
    'not gzip',
  );
  await harness.fail(
    tarTool,
    { archive: 'bad.tgz', mode: 'list' },
    sb,
    'io',
  );
};

const unsafeMemberFailure = async function unsafeMemberFailure(
  member: string,
  sb: DeepReadonly<Sandbox>,
): Promise<void> {
  await harness.fail(
    tarTool,
    {
      archive: 'guard.tar',
      input: 'x',
      member,
      mode: 'create',
    },
    sb,
    'archive',
  );
  await harness.fail(
    zipTool,
    {
      archive: 'guard.zip',
      input: 'x',
      member,
    },
    sb,
    'archive',
  );
};

const unsafeArchiveCase = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const unsafe: string[] = [
    '/absolute',
    'a\u0000b',
    '../up',
  ];
  await eachSequential(unsafe, async (member: string): Promise<void> => {
    await unsafeMemberFailure(member, sb);
  });
  await harness.fail(
    zipTool,
    {
      archive: 'guard.zip',
      input: 'x',
      member: '',
    },
    sb,
    'invalid',
  );
};

const abortingHandle = function abortingHandle(
  controller: DeepReadonly<AbortController>,
): { then: (...callbacks: readonly unknown[]) => void } {
  return {
    then: (...callbacks: readonly unknown[]): void => {
      controller.abort();
      const reject: unknown = callbacks[magic1];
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

const tailAbortRun = async function tailAbortRun(root: string, sb: DeepReadonly<Sandbox>): Promise<void> {
  await harness.put(
    root,
    'abort.log',
    'seed\n',
  );
  const controller: AbortController = new AbortController();
  harness.add({
    op: 'stat',
    path: 'abort.log',
    value: abortingHandle(controller),
  });
  const aborted = await runSpec(
    tailTool,
    {
      follow: true,
      intervalMs: magic50,
      paths: ['abort.log'],
      timeoutMs: magic5000,
    },
    sb,
    { signal: controller.signal },
  );
  expect(aborted.result.stdout.toString()).toBe('seed\n');
};

const emptyHandle = {
  close: async (): Promise<void> => {
    await Promise.resolve();
  },
  read: async (): Promise<{ buffer: Buffer; bytesRead: number }> => {
    await Promise.resolve();
    return { buffer: Buffer.alloc(magic0), bytesRead: magic0 };
  },
};

const tailEmptyRun = async function tailEmptyRun(root: string, sb: DeepReadonly<Sandbox>): Promise<void> {
  await harness.put(
    root,
    'empty.log',
    '',
  );
  harness.add({
    op: 'stat',
    path: 'empty.log',
    value: { size: magic4 },
  });
  harness.add({
    op: 'open',
    path: 'empty.log',
    value: emptyHandle,
  });
  const empty = await runSpec(
    tailTool,
    {
      follow: true,
      intervalMs: magic50,
      paths: ['empty.log'],
      timeoutMs: magic100,
    },
    sb,
  );
  expect(empty.result.stdout.toString()).toBe('');
};

const tailCase = async function tailCase({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await tailAbortRun(root, sb);
  await tailEmptyRun(root, sb);
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SZ_SCENARIOS_C: readonly Scenario[] = [
  scenarioOf('maps tar archive read and gzip failures', tarCase),
  scenarioOf('rejects unsafe tar and zip stream member names', unsafeArchiveCase),
  scenarioOf('skips a zero-byte follow read and checks abort before delaying', tailCase),
];
