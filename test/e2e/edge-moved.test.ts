import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  MOVED,
  seed,
  shmSetup,
  TRASH_DATA,
} from './edge-support.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import { expect } from 'vitest';
import { mvTool } from '../../src/tools/mv.js';
import {
  pathExists,
} from '../helpers.js';
import { trashTool } from '../../src/tools/trash.js';

/** Cross-device table. */
const MOVED_CASES = [
  toolCase(
    'falls back to copy-and-remove across filesystems',
    mvTool,
    { destination: MOVED, sources: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => {
        runtimeRoots().push(MOVED);
        await fs.rm(MOVED, { force: true });
        await seed(root, { alpha: 'a' });
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(await pathExists(path.join(root, 'alpha'))).toBe(false);
        expect(await fs.readFile(MOVED, 'utf8')).toBe('a');
        await fs.rm(MOVED, { force: true });
      },
    },
  ),
  toolCase(
    'reports cross-device trash failures',
    trashTool,
    { paths: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => {
        runtimeRoots().push(TRASH_DATA);
        await fs.rm(TRASH_DATA, { force: true, recursive: true });
        runtimeEnv().XDG_DATA_HOME = TRASH_DATA;
        await seed(root, { alpha: 'a' });
      },
      error: 'cross-device',
    },
  ),
] satisfies readonly ToolCase[];

defineToolCases(
  'mv and trash cross-device paths',
  shmSetup,
  MOVED_CASES,
);
