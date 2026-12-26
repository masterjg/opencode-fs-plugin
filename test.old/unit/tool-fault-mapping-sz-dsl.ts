import {
  faultFor,
  harness,
  type Row,
  row,
  rowGroup,
} from './tool-fault-mapping-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { findmntTool } from '../../src/tools/findmnt.js';
import type { Prepare } from './tool-fault-mapping-row-types.js';
import { seedFor } from './tool-fault-mapping-failures.js';
import { statTool } from '../../src/tools/stat.js';
import { syncTool } from '../../src/tools/sync.js';
import { unzipTool } from '../../src/tools/zip.js';

const SYNC_INPUT = { paths: ['sync.txt'] };
const STAT_MOUNT = { format: '%m', paths: ['mount.txt'] };
const STAT_SPACE = { filesystem: true, paths: ['space.txt'] };
const UNZIP_INPUT = { archive: 'broken.zip', mode: 'list' };

const prepareSync = async ({ root }: DeepReadonly<{ root: string }>): Promise<void> => {
  await seedFor(root)([['sync.txt', 'x']]);
  harness.addFault('open', 'sync.txt');
};

const prepareMount: Prepare = async function prepareMount({ root }: DeepReadonly<{ root: string }>): Promise<void> {
  await harness.put(root, 'mount.txt');
  harness.addFault('readFile', '/proc/self/mountinfo');
};

const prepareSpace = async (context: Readonly<{ root: string }>): Promise<void> => {
  const { root } = context;
  await seedFor(root)([['space.txt', 'x']]);
  harness.add(faultFor('statfs', 'space.txt'));
};

const prepareZip: Prepare = async (context: Readonly<{ root: string }>): Promise<void> => {
  const { root } = context;
  harness.addFault('readFile', 'broken.zip');
  await seedFor(root)([['broken.zip', 'x']]);
};

const prepareMountInfo = function prepareMountInfo(): void {
  harness.addFault(
    'readFile',
    '/proc/self/mountinfo',
    'EIO',
  );
};

const MOUNT_EXPECT = { before: prepareMount, stdoutEquals: '/' };
const ZIP_EXPECT = { before: prepareZip, error: 'access' };

const SZ_ROWS: readonly Row[] = [
  row(
    'maps a sync open failure',
    syncTool,
    { ...SYNC_INPUT },
    'access',
    prepareSync,
  ),
  row(
    'falls back to the root mount when mountinfo is unreadable',
    statTool,
    STAT_MOUNT,
    { ...MOUNT_EXPECT },
  ),
  [
    'maps a statfs failure to an access error',
    statTool,
    { ...STAT_SPACE },
    { error: 'access' },
    prepareSpace,
  ],
  [
    'maps an unreadable zip archive',
    unzipTool,
    { ...UNZIP_INPUT },
    ZIP_EXPECT,
  ],
  [
    'maps a mountinfo read failure',
    findmntTool,
    {},
    'io',
    prepareMountInfo,
  ],
];

export const DSL_GROUPS: readonly (readonly [string, readonly Row[]])[] = [
  rowGroup('s-z tool fault coverage', ...SZ_ROWS),
];
