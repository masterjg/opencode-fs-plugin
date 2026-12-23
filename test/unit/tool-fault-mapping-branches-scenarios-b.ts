import * as os from 'node:os';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { idTool } from '../../src/tools/id.js';
import { lnTool } from '../../src/tools/ln.js';
import { namedKey70 } from '../named-keys.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';

const withoutIds = async function withoutIds(run: () => Promise<void>): Promise<void> {
  const originalUid: (() => number) | undefined = process.getuid;
  const originalGid: (() => number) | undefined = process.getgid;
  Reflect.set(
    process,
    'getuid',
    NO_VALUE,
  );
  Reflect.set(
    process,
    'getgid',
    NO_VALUE,
  );
  try {
    await run();
  } finally {
    Reflect.set(
      process,
      'getuid',
      originalUid,
    );
    Reflect.set(
      process,
      'getgid',
      originalGid,
    );
  }
};

const lnLstatFailure = async function lnLstatFailure(fixture: DeepReadonly<CaseContext>): Promise<void> {
  await harness.files(fixture.root, { [namedKey70]: 'x' });
  await harness.fault(
    lnTool,
    {
      destination: 'dest',
      source: 'a.txt',
      symbolic: true,
    },
    fixture.sb,
    {
      code: 'EACCES',
      op: 'lstat',
      path: 'dest',
    },
  );
};

const lnUnlinkFailures = async function lnUnlinkFailures(fixture: DeepReadonly<CaseContext>): Promise<void> {
  await harness.put(fixture.root, 'taken');
  const input = {
    destination: 'taken',
    force: true,
    source: 'a.txt',
    symbolic: true,
  };
  await harness.fault(lnTool, input, fixture.sb, {
    code: 'EACCES',
    op: 'unlink',
    path: 'taken',
  });
  await harness.fault(lnTool, input, fixture.sb, {
    code: 'ENOENT',
    op: 'unlink',
    path: 'taken',
  }, 'exists');
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SCENARIOS_B: readonly Scenario[] = [
  scenarioOf('falls back to numeric ids and an unreadable group table', async ({ sb }): Promise<void> => {
    const full = await harness.runFault(idTool, {}, sb, {
      code: 'EACCES',
      op: 'readFile',
      path: '/etc/group',
    });
    expect(full.result.metadata.uid).toBe(os.userInfo().uid);
    await withoutIds(async (): Promise<void> => {
      const fallback = await runSpec(
        idTool,
        { only: 'group' },
        sb,
      );
      expect(fallback.result.metadata.gid).toBe(os.userInfo().gid);
    });
  }),
  scenarioOf('maps ln destination stat and unlink failures', async (fixture): Promise<void> => {
    await lnLstatFailure(fixture);
    await lnUnlinkFailures(fixture);
  }),
];
