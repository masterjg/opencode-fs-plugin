import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CheckFn,
  type Hook,
  MOVED,
  seed,
  shmSetup,
  TRASH_DATA,
} from './edge-support.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import { defineFixtureSuite } from './edge-suite.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';

const moveHook: Hook = async ({ root }): Promise<void> => {
  runtimeRoots().push(MOVED);
  await fs.rm(MOVED, { force: true });
  await seed(root, { alpha: 'a' });
};

const trashHook: Hook = async (context): Promise<void> => {
  runtimeRoots().push(TRASH_DATA);
  await fs.rm(TRASH_DATA, { force: true, recursive: true });
  runtimeEnv().XDG_DATA_HOME = TRASH_DATA;
  await seed(context.root, { alpha: 'a' });
};

const movedCheck: CheckFn = async (result, { root }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await pathExists(path.join(root, 'alpha'))).toBe(false);
  expect(await fs.readFile(MOVED, 'utf8')).toBe('a');
  await fs.rm(MOVED, { force: true });
};

/** Cross-device table. */
const Q1: unknown = fixtureSuite('mv and trash cross-device paths', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: { destination: hookValue(ZERO), sources: ['alpha'] },
    name: 'falls back to copy-and-remove across filesystems',
    tool: 'mv',
  },
  {
    expect: stateExpect({ before: ONE, error: 'cross-device' }),
    input: { paths: ['alpha'] },
    name: 'reports cross-device trash failures',
    tool: 'trash',
  },
]);
defineFixtureSuite(Q1, {
  ...{ before: [moveHook, trashHook], check: [movedCheck] },
  ...{ setup: shmSetup, values: [MOVED] },
});
