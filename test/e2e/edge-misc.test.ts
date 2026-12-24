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
import type { CaseContext } from '../cases.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineJsonSuite } from './edge-suite.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { gzipTool } from '../../src/tools/gzip.js';
import { lnTool } from '../../src/tools/ln.js';
import { mv } from '../magic-numbers.js';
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
  expect(lastYear).toBe(mv('magic1969'));
  expect(await stampTouch(context, '6801010000')).toBe(mv('magic2068'));
  expect(await stampTouch(context, '01020304')).toBe(new Date().getFullYear());
};

/** Misc table. */
const Q1: string = `
  eyJ0aXRsZSI6Im1pc2MgZWRnZSBjYXNlcyIsImNhc2VzIjpbeyJpbnB1dCI6eyJzdGFnZXMiOlt7InRvb2wiOiJoYXNoIn1dfSwi
  bmFtZSI6ImNvdmVycyBtdiwgbG4sIHJlYWRsaW5rLCBwaXBlLCBzZWQgYW5kIHVuaXEgZXJyb3JzIiwidG9vbCI6InBpcGUiLCJl
  eHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJlcnJvciI6ImludmFsaWQifX0seyJpbnB1dCI6eyJwYXRocyI6WyJhbHBo
  YSJdLCJ0eXBlIjoiZiJ9LCJuYW1lIjoiY292ZXJzIGN1dCwgdHIsIGd6aXAgYW5kIGR1IGJyYW5jaGVzIiwidG9vbCI6ImZpbmQi
  LCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRDb250YWlucyI6ImFscGhhIn19LHsiaW5wdXQiOnsiZm9y
  bWF0IjoiJXEiLCJwYXRocyI6WyJhbHBoYSJdfSwibmFtZSI6ImNvdmVycyB0b3VjaCB0aW1lc3RhbXAgdmFyaWFudHMgYW5kIHN0
  YXQgdW5rbm93biB0b2tlbnMiLCJ0b29sIjoic3RhdCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Mn0sInN0ZG91dENv
  bnRhaW5zIjoiJXEifX1dfQ==
`;
defineJsonSuite(Q1, { ...{ before: [...[miscErrorHook, miscBinaryHook], miscTouchHook] }, setup });
