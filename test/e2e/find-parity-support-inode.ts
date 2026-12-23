import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expectCount, lines } from './find-parity-support.js';
import {
  magic0,
  magic0x01021994,
  magic1577836800,
  magic2,
} from '../magic-numbers.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { Stats, StatsFs } from 'node:fs';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';

/**
 * Re-runs the inode predicate with the fixture inode value.
 *
 * @param placeholder - Result of the placeholder run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
type InodeCheck = (
  placeholder: DeepReadonly<RunSpecResult<unknown>>,
  context: DeepReadonly<CaseContext>,
) => Promise<void>;

export const inodeCountsTwo: InodeCheck = async (
  placeholder: DeepReadonly<RunSpecResult<unknown>>,
  context: DeepReadonly<CaseContext>,
): Promise<void> => {
  expect(placeholder).toBeDefined();
  const inode: Stats = await fs.lstat(path.join(context.root, 'a.txt'));
  const result: RunSpecResult<unknown> = await runSpec(
    findTool,
    { inum: inode.ino, paths: ['.'] },
    context.sb,
  );
  expectCount(result, magic2);
};

/**
 * Asserts the tmpfs predicate only when the fixture lives on tmpfs.
 *
 * @param result - Result of the tmpfs run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
export const tmpfsOnly = async (
  result: DeepReadonly<RunSpecResult<unknown>>,
  { root }: DeepReadonly<CaseContext>,
): Promise<void> => {
  const stats: StatsFs = await fs.statfs(root);
  if (stats.type === magic0x01021994) {
    expect(lines(result).length).toBeGreaterThan(magic0);
  }
};

/**
 * Seeds an old reference file for newerXY predicates.
 *
 * @param context - Fixture context.
 * @returns Resolves once the reference exists.
 */
export const seedReference = async (context: DeepReadonly<CaseContext>): Promise<void> => {
  const reference: string = path.join(context.root, 'reference');
  await fs.writeFile(reference, 'old');
  await fs.utimes(
    reference,
    magic1577836800,
    magic1577836800,
  );
};
