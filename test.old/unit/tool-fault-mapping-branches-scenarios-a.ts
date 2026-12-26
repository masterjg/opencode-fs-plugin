import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  harness,
  type Scenario,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { seedFor, toolHarness } from './tool-fault-mapping-failures.js';
import { expect } from 'vitest';
import { expectFiles } from './tool-fault-mapping-branches-dsl.js';
import { grepTool } from '../../src/tools/grep.js';
import { pathExists } from '../helpers.js';
import { withProperty } from '../values.js';

const GREP_MISSING = { paths: ['missing.txt'], pattern: 'x' };
const GREP_PAIR = { paths: ['a.txt', 'b.txt'], pattern: 'hit' };
const GREP_SILENT_MISSING = {
  noMessages: true,
  paths: ['missing.txt'],
  pattern: 'x',
};
const GREP_SILENT = {
  noMessages: true,
  paths: ['a.txt', 'b.txt'],
  pattern: 'hit',
};
const GZIP_ONE = { paths: ['one.txt'] };
const GZIP_TWO = { keep: true, paths: ['two.txt'] };
const GUNZIP_TWO = { paths: ['two.txt.gz'] };
const GZIP_SRC = { keep: true, paths: ['src.txt'] };
const GUNZIP_SRC_KEEP = { keep: true, paths: ['src.txt.gz'] };
const GUNZIP_SRC_STDOUT = {
  keep: true,
  paths: ['src.txt.gz'],
  stdout: true,
};

export const SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('maps grep resolve failures and the silent flag', async ({ sb }): Promise<void> => {
    await toolHarness(grepTool).check(sb, [GREP_MISSING, 'not-found']);
    const silent = await toolHarness(grepTool).run(sb, GREP_SILENT_MISSING);
    expect(silent.result.exitCode).toBe(ONE);
    expect(silent.result.stdout.toString()).toBe('');
  }),
  scenarioOf('skips unreadable grep targets with and without the silent flag', async ({ root, sb }): Promise<void> => {
    await harness.files(root, { ...withProperty('a.txt', 'hit\n'), ...withProperty('b.txt', 'hit\n') });
    const silent = await toolHarness(grepTool).fault(sb, [GREP_SILENT, 'readFile:a.txt']);
    expect(silent.result.exitCode).toBe(ZERO);
    expect(silent.result.stdout.toString()).toBe('b.txt:hit\n');
    await toolHarness(grepTool).fail(sb, [[GREP_PAIR, 'readFile:a.txt']]);
  }),
  scenarioOf('ignores a failing source unlink after gzip and gunzip', async ({ root, sb }): Promise<void> => {
    await fs.writeFile(path.join(root, 'one.txt'), 'payload');
    const compressed = await toolHarness(gzipTool).fault(sb, [GZIP_ONE, 'unlink:one.txt']);
    expect(compressed.result.metadata.files).toEqual(['one.txt']);
    await expectFiles(root, ['one.txt', 'one.txt.gz']);
    await seedFor(root)([['two.txt', 'payload']]);
    await toolHarness(gzipTool).run(sb, GZIP_TWO);
    await fs.rm(path.join(root, 'two.txt'));
    const decompressed = await toolHarness(gunzipTool).fault(sb, [GUNZIP_TWO, 'unlink:two.txt.gz']);
    expect(decompressed.result.metadata.files).toEqual(['two.txt.gz']);
    await expectFiles(root, ['two.txt', 'two.txt.gz']);
  }),
  scenarioOf('maps an unreadable gunzip source and keeps a decompressed file', async ({ root, sb }): Promise<void> => {
    await fs.writeFile(path.join(root, 'src.txt'), 'hello');
    await toolHarness(gzipTool).run(sb, GZIP_SRC);
    await fs.rm(path.join(root, 'src.txt'));
    const kept = await toolHarness(gunzipTool).run(sb, GUNZIP_SRC_KEEP);
    expect(kept.result.metadata.files).toEqual(['src.txt.gz']);
    expect(await pathExists(path.join(root, 'src.txt'))).toBe(true);
    expect(await pathExists(path.join(root, 'src.txt.gz'))).toBe(true);
    const stdout = await toolHarness(gunzipTool).run(sb, GUNZIP_SRC_STDOUT);
    expect(stdout.result.stdout.toString()).toBe('hello');
    await toolHarness(gunzipTool).fail(sb, [[GUNZIP_SRC_KEEP, 'readFile:src.txt.gz']]);
  }),
];
