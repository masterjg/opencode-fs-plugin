import * as os from 'node:os';
import {
  harness,
  type Scenario,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import { seedFor, toolHarness } from './tool-fault-mapping-failures.js';
import { expect } from 'vitest';
import { idTool } from '../../src/tools/id.js';
import { lnTool } from '../../src/tools/ln.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { withProperty } from '../values.js';

const ID_GROUP = { only: 'group' };
const LN_SYMBOLIC = {
  destination: 'dest',
  source: 'a.txt',
  symbolic: true,
};
const LN_FORCE = {
  destination: 'taken',
  force: true,
  source: 'a.txt',
  symbolic: true,
};

const withoutIds = async (
  body: () => Promise<void>,
): Promise<void> => {
  const globals: readonly (readonly [string, unknown])[] = [
    ['getuid', process.getuid],
    ['getgid', process.getgid],
  ];
  for (const [name] of globals) {
    Reflect.set(
      process,
      name,
      NO_VALUE,
    );
  }
  try {
    await body();
  } finally {
    for (const [name, value] of globals) {
      Reflect.set(
        process,
        name,
        value,
      );
    }
  }
};

export const SCENARIOS_B: Scenario[] = [
  scenarioOf('falls back to numeric ids and an unreadable group table', async ({ sb }): Promise<void> => {
    const full = await toolHarness(idTool).fault(sb, [{}, 'readFile:/etc/group']);
    expect(full.result.metadata.uid).toBe(os.userInfo().uid);
    await withoutIds(async (): Promise<void> => {
      const fallback = await toolHarness(idTool).run(sb, ID_GROUP);
      expect(fallback.result.metadata.gid).toBe(os.userInfo().gid);
    });
  }),
  scenarioOf('maps ln destination stat and unlink failures', async (fixture): Promise<void> => {
    await harness.files(fixture.root, { ...withProperty('a.txt', 'x') });
    await toolHarness(lnTool).fail(fixture.sb, [[LN_SYMBOLIC, 'lstat:dest']]);
    await seedFor(fixture.root)([['taken', 'x']]);
    await toolHarness(lnTool).fail(fixture.sb, [[LN_FORCE, 'unlink:taken']]);
    await toolHarness(lnTool).fail(fixture.sb, [[LN_FORCE, 'unlink:taken:ENOENT:0:exists']]);
  }),
];
