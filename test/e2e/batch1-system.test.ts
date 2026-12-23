import * as os from 'node:os';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { magic0, magic1 } from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { dateTool } from '../../src/tools/date.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { findmntTool } from '../../src/tools/findmnt.js';
import { functionOf } from '../values.js';
import { idTool } from '../../src/tools/id.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import type { ToolSpec } from '../../src/core/types.js';
import { unameTool } from '../../src/tools/uname.js';
import { uptimeTool } from '../../src/tools/uptime.js';

/** Describe and test titles for each probe key. */
const TITLES = (<const>{
  date: ['date', 'formats parsed dates'],
  identity: ['id, uname and uptime', 'prints identity fields'],
  mountpoint: ['findmnt and mountpoint', 'detects mount points and quiet failures'],
  mounts: ['findmnt and mountpoint', 'lists mounts with filters'],
  system: ['id, uname and uptime', 'prints uname and uptime fields'],
}) satisfies Record<string, readonly [string, string]>;

type ProbeKey = keyof typeof TITLES;

/** One asserted tool invocation, tagged with its owning probe key. */
interface Probe {

  /** Test that the invocation belongs to. */
  readonly key: ProbeKey;

  /** Runs the tool and applies its assertions. */
  readonly run: (sb: DeepReadonly<Sandbox>) => Promise<void>;
}

/**
 * Builds one probe row from an expected success or an expected error code.
 *
 * @param key - Owning test key.
 * @param spec - Tool under test.
 * @param input - Raw tool input, or a factory resolved with the test sandbox.
 * @param expectation - Assertions for a successful run, or the expected error code.
 * @returns The probe row.
 */
const probe = function probe<I>(
  key: ProbeKey,
  spec: DeepReadonly<ToolSpec<I>>,
  input: unknown,
  expectation: ((result: DeepReadonly<Pick<RunSpecResult<I>, 'result' | 'requests'>>) => void) | string,
): Probe {
  return {
    key,
    run: async (sb: DeepReadonly<Sandbox>): Promise<void> => {
      const raw: unknown = typeof input === 'function' ? functionOf(input)(sb) : input;
      const pending: Promise<RunSpecResult<I>> = runSpec(
        spec,
        raw,
        sb,
      );
      if (typeof expectation === 'string') {
        await expect(pending).rejects.toMatchObject({ code: expectation });
        return;
      }
      expectation(await pending);
    },
  };
};

const ROWS: readonly Probe[] = [
  probe('identity', idTool, {}, (renamed1): void =>
    expect(renamed1.result.stdout.toString()).toContain(`uid=${process.getuid?.() ?? magic0}`)),
  probe('identity', idTool, { only: 'user' }, (renamed2): void =>
    expect(renamed2.result.stdout.toString().trim()).toBe(String(process.getuid?.() ?? magic0))),
  probe('identity', idTool, { only: 'group' }, (renamed3): void =>
    expect(renamed3.result.stdout.toString().trim()).toBe(String(process.getgid?.() ?? magic0))),
  probe('identity', idTool, { only: 'groups' }, (renamed4): void =>
    expect(renamed4.result.stdout.toString().trim()
      .split(' ').length).toBeGreaterThan(magic0)),
  probe('system', unameTool, {}, (renamed5): void =>
    expect(renamed5.result.stdout.toString()).toContain(os.hostname())),
  probe('system', unameTool, { kernel: true }, (renamed6): void =>
    expect(renamed6.result.stdout.toString().trim()).toBe(os.type())),
  probe('system', unameTool, { machine: true }, (renamed7): void =>
    expect(renamed7.result.stdout.toString().trim()).toBe(os.machine())),
  probe('system', uptimeTool, {}, (renamed8): void =>
    expect(renamed8.result.stdout.toString()).toMatch(/^\d+\.\d{2} seconds/u)),
  probe('system', uptimeTool, { loadAverage: true, pretty: true }, (renamed9): void =>
    expect(renamed9.result.stdout.toString()).toMatch(/^up .*load average: /u)),
  probe('date', dateTool, { utc: true, value: '@0' }, (renamed10): void =>
    expect(renamed10.result.stdout.toString()).toBe('1970-01-01T00:00:00.000Z\n')),
  probe('date', dateTool, { format: 'unix', value: '@0' }, (renamed11): void =>
    expect(renamed11.result.stdout.toString()).toBe('0\n')),
  probe('date', dateTool, { format: 'rfc', value: '@0' }, (renamed12): void =>
    expect(renamed12.result.stdout.toString()).toContain('Thu, 01 Jan 1970')),
  probe('date', dateTool, { format: 'date', value: '@0' }, (renamed13): void =>
    expect(renamed13.result.stdout.toString().length).toBeGreaterThan(magic0)),
  probe('date', dateTool, { value: '2020-01-02T03:04:05Z' }, (renamed14): void =>
    expect(renamed14.result.stdout.toString()).toMatch(/^2020-01-0[12]T/u)),
  probe(
    'date',
    dateTool,
    { value: 'not-a-date' },
    'invalid',
  ),
  probe('mounts', findmntTool, { noHeader: true }, (renamed15): void =>
    expect(renamed15.result.metadata.mounts).toBeGreaterThan(magic0)),
  probe('mounts', findmntTool, { noHeader: true, paths: ['/'] }, (renamed16): void =>
    expect(renamed16.result.stdout.toString()).toContain('/')),
  probe('mounts', findmntTool, { fsType: 'proc', noHeader: true }, (renamed17): void =>
    expect(renamed17.result.metadata.mounts).toBeGreaterThan(magic0)),
  probe('mounts', findmntTool, { fsType: 'definitely-not-a-fs', noHeader: true }, (renamed18): void =>
    expect(renamed18.result.stdout.toString()).toBe('')),
  probe('mountpoint', mountpointTool, { paths: ['/'] }, (renamed19): void =>
    expect(renamed19.result.stdout.toString()).toContain('/ is a mountpoint')),
  probe(
    'mountpoint',
    mountpointTool,
    (sb: DeepReadonly<Sandbox>): { paths: string[] } => ({ paths: [sb.root] }),
    (renamed20): void => {
      expect(renamed20.result.stdout.toString()).toContain('is not a mountpoint');
      expect(renamed20.result.exitCode).toBe(magic1);
    },
  ),
  probe(
    'mountpoint',
    mountpointTool,
    (sb: DeepReadonly<Sandbox>): { paths: string[]; quiet: boolean } => ({ paths: [sb.root], quiet: true }),
    (renamed21): void => {
      expect(renamed21.result.stdout.toString()).toBe('');
      expect(renamed21.result.exitCode).toBe(magic1);
    },
  ),
  probe(
    'mountpoint',
    mountpointTool,
    { paths: ['missing'] },
    'not-found',
  ),
];

for (const [key, [group, test]] of Object.entries(TITLES)) {
  describe(group, (): void => {
    it(test, async (): Promise<void> => {
      const { sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-batch1-system-');
      await eachSequential(ROWS, async (row): Promise<void> => {
        if (row.key === key) {
          await row.run(sb);
        }
      });
    });
  });
}
