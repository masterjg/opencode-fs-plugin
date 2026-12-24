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

/** Builds one saved-resource expectation. */
const saved = (resource: string, action?: string): RequestExpectation => ({
  ...action === NO_VALUE ? {} : { action },
  resources: [resource],
  save: [resource],
});

type Run = GateCase['run'];
type Gate = DeepReadonly<GateHarness>['gate'];
type Row = readonly [
  action: string,
  name: string,
  run: Run,
  exactCount?: boolean,
];

const trustedHostCase = async (gate: Gate, host: string, action?: string): Promise<GateExpectations> => {
  await gate.assertTrusted([host]);
  return [saved(host, action)];
};

const outsideFixture = async (
  sb: DeepReadonly<Sandbox>,
): Promise<{
  dir: string;
  file: string;
  target: ResolvedTarget;
}> => {
  const outside: { dir: string; file: string } = await makeOutside();
  runtimeRoots().push(outside.dir);
  const target: ResolvedTarget = await sb.resolveExisting(outside.file);
  return {
    dir: outside.dir,
    file: outside.file,
    target,
  };
};

const unameCase: Run = async ({ gate }): Promise<GateExpectations> => await trustedHostCase(gate, '*');

const pipeCase = async function pipeCase({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> {
  await gate.assert([]);
  return [saved('*', 'fs_pipe')];
};

const mktempCase = async ({ gate }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
  await gate.assertTrusted(['/tmp/opencode/*']);
  await gate.assertTrusted([]);
  return [saved('/tmp/opencode/*', 'fs_mktemp'), saved('*')];
};

const pathCase: Run = async ({ gate, sb }): Promise<GateExpectations> => {
  const target: ResolvedTarget = await sb.resolveForCreate('dir/file');
  await gate.assert([{ boundary: target.full, target }]);
  return [saved('dir/file', 'fs_cp')];
};

const dedupeCase: Run = async ({ gate, sb }: DeepReadonly<GateHarness>): Promise<GateExpectations> => {
  const outside: { dir: string; file: string } = await makeOutside();
  runtimeRoots().push(outside.dir);
  const first: ResolvedTarget = await sb.resolveExisting(outside.file);
  const second: ResolvedTarget = await sb.resolveExisting(outside.file);
  await gate.assert([{ boundary: outside.dir, target: first }, { boundary: outside.dir, target: second }]);
  return [NO_VALUE, saved(outside.file)];
};

const tarCase = async function tarCase(
  { gate, sb }: DeepReadonly<GateHarness>,
): Promise<GateExpectations> {
  const target = await sb.resolveForCreate('archive.tar');
  const resource = { ...{ boundary: target.full, resource: 'archive.tar' }, ...{ target } };
  await gate.assert([resource]);
  return [saved('archive.tar', 'fs_tar')];
};

const gateRow = (
  action: string,
  name: string,
  run: Run,
): Row => [
  action,
  name,
  run,
];

const rows: readonly Row[] = [
  [
    'fs_cp',
    'asserts internal paths relative to the project',
    pathCase,
    true,
  ],
  [
    'fs_rm',
    'asserts external boundaries and repository save roots',
    async ({ gate, sb }): Promise<GateExpectations> => {
      const outside = await outsideFixture(sb);
      await fs.mkdir(path.join(outside.dir, '.git'));
      await gate.assert([{ boundary: outside.dir, target: outside.target }]);
      return [saved(`${outside.dir}/*`, 'external_directory'), saved(outside.file, 'fs_rm')];
    },
    true,
  ],
  [
    'fs_cp',
    'deduplicates resources and boundaries',
    dedupeCase,
    true,
  ],
  gateRow(
    'fs_pipe',
    'asserts a wildcard action for an empty target list',
    pipeCase,
  ),
  [
    'fs_mktemp',
    'asserts trusted tool paths without an external gate',
    mktempCase,
  ],
  [
    'fs_command_network',
    'saves an exact trusted host instead of a wildcard',
    async ({ gate }): Promise<GateExpectations> => await trustedHostCase(
      gate,
      'registry.npmjs.org',
      'fs_command_network',
    ),
  ],
  [
    'fs_uname',
    'keeps a caller-supplied wildcard resource as a wildcard save',
    unameCase,
  ],
  [
    'fs_tar',
    'saves an exact path resource from assert',
    tarCase,
  ],
];

const toGateCase = ([
  action,
  name,
  run,
  exactCount,
]: Row): GateCase => {
  if (exactCount === NO_VALUE) {
    return {
      action,
      name,
      run,
    };
  }
  return {
    action,
    exactCount,
    name,
    run,
  };
};

export const GATE_CASES: readonly GateCase[] = rows.map(toGateCase);
