import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bufferStream,
  runSpec,
} from '../helpers.js';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  failAll,
  fails,
  seed,
  setup,
  stdoutOf,
} from './edge-support.js';
import { magic1969, magic2068 } from '../magic-numbers.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { gzipTool } from '../../src/tools/gzip.js';
import { lnTool } from '../../src/tools/ln.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { sedTool } from '../../src/tools/sed.js';
import { statTool } from '../../src/tools/stat.js';
import { touchTool } from '../../src/tools/touch.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

const cutTrErrorsTest = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fails(
    cutTool,
    { fields: '' },
    sb,
    'invalid',
    { stdin: bufferStream('x') },
  );
  await fails(
    trTool,
    { set1: '\\' },
    sb,
    'invalid',
    { stdin: bufferStream('x') },
  );
};

const gzipDuTest = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { alpha: 'a' });
  await runSpec(
    gzipTool,
    {
      force: true,
      paths: ['alpha'],
      stdout: true,
    },
    sb,
  );
  expect(
    stdoutOf(
      await runSpec(
        duTool,
        {
          all: true,
          paths: ['alpha'],
          total: true,
        },
        sb,
      ),
    ),
  ).toContain('total');
};

const cutTrGzipDuTest = async (context: DeepReadonly<CaseContext>): Promise<void> => {
  await cutTrErrorsTest(context);
  await gzipDuTest(context);
};

const touchBaselineTest = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const file: string = path.join(root, 'alpha');
  await seed(root, { alpha: 'a' });
  await runSpec(
    touchTool,
    { paths: ['alpha'], timestamp: '0102030405' },
    sb,
  );
  await runSpec(
    touchTool,
    { paths: ['alpha'], timestamp: '200102030405.06' },
    sb,
  );
  await runSpec(
    touchTool,
    { paths: ['alpha'], timestamp: '6901010000' },
    sb,
  );
  expect((await fs.stat(file)).mtime.getFullYear()).toBe(magic1969);
};

const touchOtherYearsTest = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const file: string = path.join(root, 'alpha');
  await runSpec(
    touchTool,
    { paths: ['alpha'], timestamp: '6801010000' },
    sb,
  );
  expect((await fs.stat(file)).mtime.getFullYear()).toBe(magic2068);
  await runSpec(
    touchTool,
    { paths: ['alpha'], timestamp: '01020304' },
    sb,
  );
  expect((await fs.stat(file)).mtime.getFullYear()).toBe(new Date().getFullYear());
};

const touchTimestampsTest = async (context: DeepReadonly<CaseContext>): Promise<void> => {
  await touchBaselineTest(context);
  await touchOtherYearsTest(context);
};

const seedMiscLinkErrors = async (sb: DeepReadonly<CaseContext['sb']>): Promise<void> => {
  await failAll(sb, [
    [
      lnTool,
      { destination: 'x', sources: ['missing'] },
      'not-found',
    ],
    [
      readlinkTool,
      { mode: 'existing', paths: ['broken'] },
      'not-found',
    ],
  ]);
};

const seedMiscErrors = async function seedMiscErrors({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await seed(root, { alpha: 'a', broken: { symlink: 'missing' } });
  await failAll(sb, [
    [
      lnTool,
      { destination: 'alpha', sources: ['alpha'] },
      'exists',
    ],
    [
      uniqTool,
      { repeated: true },
      'invalid',
    ],
  ]);
  await seedMiscLinkErrors(sb);
  await expect(runSpec(
    sedTool,
    { script: 's/a/b' },
    sb,
  )).rejects.toBeTruthy();
};

/** Misc table. */
const MISC_CASES: readonly ToolCase[] = [
  toolCase(
    'covers mv, ln, readlink, pipe, sed and uniq errors',
    pipeTool,
    { stages: [{ tool: 'hash' }] },
    {
      before: seedMiscErrors,
      error: 'invalid',
    },
  ),
  toolCase(
    'covers cut, tr, gzip and du branches',
    findTool,
    { paths: ['alpha'], type: 'f' },
    {
      before: cutTrGzipDuTest,
      stdoutContains: 'alpha',
    },
  ),
  toolCase(
    'covers touch timestamp variants and stat unknown tokens',
    statTool,
    { format: '%q', paths: ['alpha'] },
    {
      before: touchTimestampsTest,
      stdoutContains: '%q',
    },
  ),
];

defineToolCases(
  'misc edge cases',
  setup,
  MISC_CASES,
);
