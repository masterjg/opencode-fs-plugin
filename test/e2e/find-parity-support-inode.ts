import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expectCount, lines } from './find-parity-support.js';
import { NUMBER_1577836800, NUMBER_16914836 } from '../numbers.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import { TWO, ZERO } from '../../src/core/numbers.js';
import { applyFixture } from './misc-fixtures.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';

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
  expectCount(outcome, TWO);
};

export const tmpfsOnly = async (result: ResultView, { root }: ContextView): Promise<void> => {
  const stats = await fs.statfs(root);
  if (stats.type === NUMBER_16914836) {
    expect(lines(result).length).toBeGreaterThan(ZERO);
  }
};

export const seedReference = async function seedReference(context: ContextView): Promise<void> {
  await applyFixture(context.root, { reference: 'old' });
  const stamp: number = NUMBER_1577836800;
  await fs.utimes(
    path.join(context.root, 'reference'),
    stamp,
    stamp,
  );
};
