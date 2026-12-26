import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  failer,
  type Hook,
  runnerFor,
  seed,
  setup,
  stdinFailer,
  stdoutOf,
} from './edge-support.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { NUMBER_1969, NUMBER_2068 } from '../numbers.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { CaseContext } from '../cases.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineFixtureSuite } from './edge-suite.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { gzipTool } from '../../src/tools/gzip.js';
import { lnTool } from '../../src/tools/ln.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { sedTool } from '../../src/tools/sed.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

type Ctx = DeepReadonly<CaseContext>;

/** Stamps a file and returns the resulting mtime year. */
const stampTouch = async (context: Ctx, timestamp: string): Promise<number> => {
  await runnerFor(touchTool)(context.sb, { paths: ['alpha'], timestamp });
  const stats: Stats = await fs.stat(path.join(context.root, 'alpha'));
  return stats.mtime.getFullYear();
};

const miscErrorHook: Hook = async (context: Ctx): Promise<void> => {
  const { root, sb } = context;
  await seed(root, { alpha: 'a', broken: { symlink: 'missing' } });
  await failer(sb, 'exists')(lnTool, { destination: 'alpha', sources: ['alpha'] });
  await failer(sb, 'invalid')(uniqTool, { repeated: true });
  const rejectNotFound = failer(sb, 'not-found');
  const missing = { destination: 'x', sources: ['missing'] };
  await rejectNotFound(lnTool, missing);
  const brokenLink = { mode: 'existing', paths: ['broken'] };
  await rejectNotFound(readlinkTool, brokenLink);
  await expect(runnerFor(sedTool)(sb, { script: 's/a/b' })).rejects.toBeTruthy();
};

const miscBinaryHook = async function miscBinaryHook({ root, sb }: Ctx): Promise<void> {
  const rejectStdin = stdinFailer(sb);
  await rejectStdin(cutTool, { fields: '' });
  await rejectStdin(trTool, { set1: '\\' });
  await seed(root, { alpha: 'a' });
  await runnerFor(gzipTool)(sb, { ...{ force: true, paths: ['alpha'] }, ...{ stdout: true } });
  const duInput = { ...{ all: true, paths: ['alpha'] }, ...{ total: true } };
  expect(stdoutOf(await runnerFor(duTool)(sb, duInput))).toContain('total');
};

const miscTouchHook: Hook = async function miscTouchHook(context: Ctx): Promise<void> {
  await seed(context.root, { alpha: 'a' });
  await stampTouch(context, '0102030405');
  await stampTouch(context, '200102030405.06');
  const lastYear: number = await stampTouch(context, '6901010000');
  expect(lastYear).toBe(NUMBER_1969);
  expect(await stampTouch(context, '6801010000')).toBe(NUMBER_2068);
  expect(await stampTouch(context, '01020304')).toBe(new Date().getFullYear());
};

/** Misc table. */
const Q1: unknown = fixtureSuite('misc edge cases', [
  {
    expect: stateExpect({ before: ZERO, error: 'invalid' }),
    input: { stages: [{ tool: 'hash' }] },
    name: 'covers mv, ln, readlink, pipe, sed and uniq errors',
    tool: 'pipe',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'alpha' }),
    input: { paths: ['alpha'], type: 'f' },
    name: 'covers cut, tr, gzip and du branches',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: TWO, stdoutContains: '%q' }),
    input: { format: '%q', paths: ['alpha'] },
    name: 'covers touch timestamp variants and stat unknown tokens',
    tool: 'stat',
  },
]);
defineFixtureSuite(Q1, { ...{ before: [...[miscErrorHook, miscBinaryHook], miscTouchHook] }, setup });
