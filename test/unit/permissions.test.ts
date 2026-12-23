import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { makeOutside, makeSandbox } from '../helpers.js';
import {
  type PermissionAssertInput,
  type PermissionContext,
  PermissionGate,
} from '../../src/core/permissions.js';
import type { ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeRoots } from '../setup-runtime.js';

interface RequestExpectation {
  readonly action?: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
}

type GateExpectations = readonly (RequestExpectation | undefined)[];

interface GateHarness {
  readonly gate: PermissionGate;
  readonly requests: PermissionAssertInput[];
  readonly sb: Sandbox;
}

interface GateCase {
  readonly action: string;

  /** Whether the original test also asserted the total request count. */
  readonly exactCount?: boolean;
  readonly name: string;

  /** Runs the gate calls and returns the request fields to assert, by index. */
  readonly run: (harness: DeepReadonly<GateHarness>) => Promise<GateExpectations>;
}

const GATE_CONTEXT: PermissionContext = {
  agent: 'a',
  id: 'i',
  messageID: 'm',
  sessionID: 's',
};

/**
 * Creates a sandbox with a gate that records permission requests.
 *
 * @param action - Permission action asserted by the gate.
 * @returns The sandbox, gate, and recorded requests.
 */
const makeGate = async (action: string): Promise<GateHarness> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-plugin-gate-');
  const requests: PermissionAssertInput[] = [];
  const gate: PermissionGate = new PermissionGate(
    GATE_CONTEXT,
    action,
    sb.resource.bind(sb),
    async (request: PermissionAssertInput): Promise<void> => {
      await Promise.resolve();
      requests.push(request);
    },
  );
  return {
    gate,
    requests,
    sb,
  };
};

/**
 * Applies the per-index request assertions for one case.
 *
 * @param requests - Recorded permission requests.
 * @param expected - Expected fields per request index; `undefined` skips it.
 */
const expectRequests = (requests: readonly PermissionAssertInput[], expected: GateExpectations): void => {
  expected.forEach((item: RequestExpectation | undefined, index: number): void => {
    if (item !== NO_VALUE) {
      expect(requests[index]).toMatchObject(item);
    }
  });
};

/**
 * Builds the permission gate case table.
 *
 * @returns One row per original test.
 */
const GATE_CASES: readonly GateCase[] = [
  {
    action: 'fs_cp',
    exactCount: true,
    name: 'asserts internal paths relative to the project',
    run: async ({ gate, sb }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      const target: ResolvedTarget = await sb.resolveForCreate('dir/file');
      await gate.assert([{ boundary: target.full, target }]);
      return [
        {
          action: 'fs_cp',
          resources: ['dir/file'],
          save: ['dir/file'],
        },
      ];
    },
  },
  {
    action: 'fs_rm',
    exactCount: true,
    name: 'asserts external boundaries and repository save roots',
    run: async ({ gate, sb }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      const outside: { dir: string; file: string } = await makeOutside();
      await fs.mkdir(path.join(outside.dir, '.git'));
      runtimeRoots().push(outside.dir);
      const target: ResolvedTarget = await sb.resolveExisting(outside.file);
      await gate.assert([{ boundary: outside.dir, target }]);
      return [
        {
          action: 'external_directory',
          resources: [`${outside.dir}/*`],
          save: [`${outside.dir}/*`],
        },
        {
          action: 'fs_rm',
          resources: [outside.file],
          save: [outside.file],
        },
      ];
    },
  },

  {
    action: 'fs_cp',
    exactCount: true,
    name: 'deduplicates resources and boundaries',
    run: async ({ gate, sb }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      const first: ResolvedTarget = await sb.resolveExisting(outside.file);
      const second: ResolvedTarget = await sb.resolveExisting(outside.file);
      await gate.assert([
        { boundary: outside.dir, target: first },
        { boundary: outside.dir, target: second },
      ]);
      return [NO_VALUE, { resources: [outside.file], save: [outside.file] }];
    },
  },
  {
    action: 'fs_pipe',
    name: 'asserts a wildcard action for an empty target list',
    run: async ({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      await gate.assert([]);
      return [
        {
          action: 'fs_pipe',
          resources: ['*'],
          save: ['*'],
        },
      ];
    },
  },
  {
    action: 'fs_mktemp',
    name: 'asserts trusted tool paths without an external gate',
    run: async ({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      await gate.assertTrusted(['/tmp/opencode/*']);

      // An empty list is a deliberate wildcard, not a broadening of a list.
      await gate.assertTrusted([]);
      return [
        {
          action: 'fs_mktemp',
          resources: ['/tmp/opencode/*'],
          save: ['/tmp/opencode/*'],
        },
        { resources: ['*'], save: ['*'] },
      ];
    },
  },

  {
    action: 'fs_command_network',
    name: 'saves an exact trusted host instead of a wildcard',
    run: async ({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      await gate.assertTrusted(['registry.npmjs.org']);
      return [
        {
          action: 'fs_command_network',
          resources: ['registry.npmjs.org'],
          save: ['registry.npmjs.org'],
        },
      ];
    },
  },
  {
    action: 'fs_uname',
    name: 'keeps a caller-supplied wildcard resource as a wildcard save',
    run: async ({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      await gate.assertTrusted(['*']);
      return [{ resources: ['*'], save: ['*'] }];
    },
  },
  {
    action: 'fs_tar',
    name: 'saves an exact path resource from assert',
    run: async ({ gate, sb }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
      const target: ResolvedTarget = await sb.resolveForCreate('archive.tar');
      await gate.assert([
        {
          boundary: target.full,
          resource: 'archive.tar',
          target,
        },
      ]);
      return [
        {
          action: 'fs_tar',
          resources: ['archive.tar'],
          save: ['archive.tar'],
        },
      ];
    },
  },
];

const runGateCase = async (item: GateCase): Promise<void> => {
  const harness: GateHarness = await makeGate(item.action);
  const expected: GateExpectations = await item.run(harness);
  if (item.exactCount ?? false) {
    expect(harness.requests).toHaveLength(expected.length);
  }
  expectRequests(harness.requests, expected);
};

describe('PermissionGate', (): void => {
  GATE_CASES.forEach((item: GateCase): void => {
    it(item.name, async (): Promise<void> => await runGateCase(item));
  });
});
