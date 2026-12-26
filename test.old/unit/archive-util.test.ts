import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineSuite, type Row } from './format-row-types.js';
import { OCTAL_644, OCTAL_777 } from '../../src/core/numbers-base.js';
import type { ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeSandbox } from '../helpers.js';
import { materializeArchiveEntry } from '../../src/core/archive-util.js';
import type { MaterializedEntry } from '../../src/core/archive-types.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { ONE } from '../../src/core/numbers.js';
import { openEntry } from '../../src/tools/zip-entry.js';
import { PermissionGate } from '../../src/core/permissions.js';
import { requireToolInput } from '../../src/core/archive-common.js';
import type { RunContext } from '../../src/core/types.js';

/** Builds a minimal run context for archive materialization. */
const makeContext = (sb: DeepReadonly<Sandbox>): RunContext => {
  const gate: PermissionGate = new PermissionGate(
    { ...{ agent: 'worker', id: 'call_test' }, ...{ messageID: 'msg_test', sessionID: 'ses_test' } },
    'fs_pipe',
    (full: string): string => sb.resource(full),
    async (): Promise<void> => await Promise.resolve(),
  );
  return {
    ...{ commandEnvFiles: [], commandEnvVars: {} },
    ...{ commandPaths: [], concurrency: ONE },
    ...{ permission: gate, permissionFor: (): PermissionGate => gate },
    ...{ sandbox: sb, signal: new AbortController().signal },
    ...{ tmpdir: '/tmp/opencode' },
  };
};

/** Builds one resolved target. */
const target = (root: string, name: string): ResolvedTarget => {
  const full: string = path.join(root, name);
  return { ...{ full, outside: false }, ...{ realAncestor: root, requested: name } };
};

const ROWS: readonly Row[] = [
  ['writes an empty file when no payload is supplied', async (): Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-archive-util-');
    const entry: MaterializedEntry = {
      ...{ kind: 'file', mode: OCTAL_644 },
      ...{ target: target(root, 'file') },
    };
    await materializeArchiveEntry(makeContext(sb), entry);
    expect(await fs.readFile(path.join(root, 'file'), 'utf8')).toBe('');
  }],
  ['rejects an empty symlink target', async (): Promise<void> => {
    const created = await makeSandbox('fs-archive-util-');
    const entry: MaterializedEntry = {
      kind: 'symlink',
      mode: OCTAL_777,
      target: target(created.root, 'link'),
    };
    await expect(
      materializeArchiveEntry(makeContext(created.sb), entry),
    ).rejects.toThrow();
  }],
  ['rejects non-string inline input and invalid ZIP entries', async (): Promise<void> => {
    await expect(requireToolInput({ input: ONE }, {})).rejects.toMatchObject({ code: 'invalid' });
    const invalid: unknown = {};
    await expect(Reflect.apply(
      openEntry,
      NO_VALUE,
      [invalid, invalid],
    )).rejects.toMatchObject({ code: 'archive' });
  }],
];

defineSuite('archive materialization', ROWS);
