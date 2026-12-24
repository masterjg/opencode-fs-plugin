import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectCount,
  lines,
} from './find-parity-support.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { applyFixture } from './misc-fixtures.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { mv } from '../magic-numbers.js';

type ResultView = DeepReadonly<RunSpecResult<unknown>>;
type ContextView = DeepReadonly<CaseContext>;

export const inodeCountsTwo = async (result: ResultView, context: ContextView): Promise<void> => {
  expect(result).toBeDefined();
  const inode = await fs.lstat(path.join(context.root, 'a.txt'));
  const outcome = await runSpec(
    findTool,
    { inum: inode.ino, paths: ['.'] },
    context.sb,
  );
  expectCount(outcome, mv('magic2'));
};

export const tmpfsOnly = async (result: ResultView, { root }: ContextView): Promise<void> => {
  const stats = await fs.statfs(root);
  if (stats.type === mv('magic0x01021994')) {
    expect(lines(result).length).toBeGreaterThan(mv('magic0'));
  }
};

export const seedReference = async function seedReference(context: ContextView): Promise<void> {
  await applyFixture(context.root, { reference: 'old' });
  const stamp: number = mv('magic1577836800');
  await fs.utimes(
    path.join(context.root, 'reference'),
    stamp,
    stamp,
  );
};
