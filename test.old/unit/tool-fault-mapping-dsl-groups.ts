import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  faultFor,
  harness,
  type Row,
  row,
  rowGroup,
} from './tool-fault-mapping-harness.js';
import { NUMBER_200, NUMBER_4660 } from '../numbers.js';
import {
  ONE,
  THREE,
  ZERO,
} from '../../src/core/numbers.js';
import { queueCancelRedirect, queueOk } from './tool-fault-mapping-fixtures.js';
import type { CaseContext } from '../cases.js';
import { cpTool } from '../../src/tools/cp.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { dfTool } from '../../src/tools/df.js';
import { findTool } from '../../src/tools/find.js';
import type { Prepare } from './tool-fault-mapping-row-types.js';
import { seedFor } from './tool-fault-mapping-failures.js';

type FaultRowGroup = readonly [string, readonly Row[]];

const CP_PLAN_INPUT = { destination: 'missing.txt', sources: ['source.txt'] };
const CP_INODES_INPUT = { destination: 'target.txt', sources: ['source.txt'] };
const CURL_START = { url: 'http://example.invalid/start' };
const FIND_FSTYPE = { fstype: '0x1234', paths: ['.'] };
const FIND_LNAME = { lname: 'target', paths: ['.'] };
const FIND_PRINTF = { paths: ['.'], printf: '%l\n' };
const DF_INPUT = { paths: ['.'] };

const preparePlan = async function preparePlan({ root }: Readonly<DeepReadonly<CaseContext>>): Promise<void> {
  await seedFor(root)([['source.txt', 'x']]);
  const missing: string = path.join(root, 'missing.txt');
  harness.add(faultFor(
    'lstat',
    missing,
    'EACCES',
    ONE,
  ));
};

const prepareInodes: Prepare = async ({ root }: Readonly<DeepReadonly<CaseContext>>): Promise<void> => {
  await seedFor(root)([['source.txt', 'source'], ['target.txt', 'target']]);
  const target: string = path.join(root, 'target.txt');
  harness.addFault(
    'lstat',
    target,
    'EACCES',
    THREE,
  );
};

const prepareRedirect = function prepareRedirect(): void {
  queueCancelRedirect('http://example.invalid/next', 'x');
  queueOk(['done']);
};

const prepareStatfs = async function prepareStatfs(context: Readonly<{ root: string }>): Promise<void> {
  const { root } = context;
  await seedFor(root)([['a', 'a']]);
  const blocks: number = ONE;
  const value: Record<string, number> = harness.statfs(
    NUMBER_4660,
    blocks,
    blocks,
  );
  harness.add({ ...{ op: 'statfs', path: root }, ...{ value } });
};

const prepareStatfsFail: Prepare = function prepareStatfsFail({ root }): void {
  harness.addFault('statfs', root);
};

const symlinkPrepare = (target: string): Prepare => async ({ root }): Promise<void> => {
  await fs.symlink(target, path.join(root, 'link'));
  harness.addFault('readlink', path.join(root, 'link'));
};

const SYMLINK_PREPARE = symlinkPrepare('target');
const ACCESS_EXPECT = { error: 'access' };
const CURL_EXPECT = {
  before: prepareRedirect,
  metadata: { status: NUMBER_200 },
  stdoutEquals: 'done',
};

const ROWS: readonly Row[] = [
  [
    'maps a destination lstat failure while planning a copy',
    cpTool,
    { ...CP_PLAN_INPUT },
    { ...ACCESS_EXPECT },
    preparePlan,
  ],
  [
    'cancels a redirect body and buffers a Buffer chunk',
    curlTool,
    CURL_START,
    CURL_EXPECT,
  ],
  row(
    'maps a destination lstat failure while checking inodes',
    cpTool,
    CP_INODES_INPUT,
    { error: 'access' },
    prepareInodes,
  ),
  [
    'renders an unknown filesystem type by its numeric magic',
    findTool,
    FIND_FSTYPE,
    { metadata: { found: ONE } },
    prepareStatfs,
  ],
  [
    'maps a statfs failure to an access error',
    dfTool,
    DF_INPUT,
    { before: prepareStatfsFail, error: 'access' },
  ],
  [
    'treats an unreadable symlink target as empty for -lname',
    findTool,
    FIND_LNAME,
    { before: SYMLINK_PREPARE, metadata: { found: ZERO } },
  ],
  [
    'treats an unreadable symlink target as empty for -printf %l',
    findTool,
    FIND_PRINTF,
    { ...{ before: SYMLINK_PREPARE }, ...{ stdoutEquals: '\n' } },
  ],
];

export const DSL_GROUPS: readonly FaultRowGroup[] = [
  rowGroup('injected tool faults', ...ROWS),
];
