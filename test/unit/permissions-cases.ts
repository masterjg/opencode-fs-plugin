import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  PermissionAssertInput,
  PermissionGate,
} from '../../src/core/permissions.js';
import type { ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeOutside } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeRoots } from '../setup-runtime.js';

export interface RequestExpectation {
  readonly action?: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
}

export type GateExpectations = readonly (RequestExpectation | undefined)[];

export interface GateHarness {
  readonly gate: PermissionGate;
  readonly requests: PermissionAssertInput[];
  readonly sb: Sandbox;
}

export interface GateCase {
  readonly action: string;

  /** Whether the original test also asserted the total request count. */
  readonly exactCount?: boolean;
  readonly name: string;

  /** Runs the gate calls and returns the request fields to assert, by index. */
  readonly run: (harness: DeepReadonly<GateHarness>) => Promise<GateExpectations>;
}

export const GATE_CASES: readonly GateCase[] = [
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
