import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  currentUid,
  decodeMutationCases,
  expectMode,
  expectSymlink,
  type FixtureView,
  linkAt,
  linkTo,
  makeTraversalTree,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  expectResource,
  expectResources,
  expectSingleChown,
  noExternal,
  runChownBoundary,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  OCTAL_600,
  OCTAL_700,
  OCTAL_755,
} from '../../src/core/numbers-base.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { modeAt } from './security-path-support-modes.js';
import { NUMBER_416 } from '../numbers.js';
import type { Stats } from 'node:fs';

const Q1: unknown = [
  { name: 'gates chmod on the real external target', run: ZERO },
  { name: 'follows an in-root chmod symlink without an external gate', run: ONE },
  { name: 'never follows traversal symlinks in recursive chmod', run: TWO },
  { name: 'gates chmod references before reading them', run: THREE },
  { name: 'gates chown on the real external target', run: FOUR },
];

export const MUTATION_CASES_A: readonly MutationCase[] = decodeMutationCases(Q1, [
  async function externalChmod(fixture: FixtureView): Promise<void> {
    const root: string = fixture.root;
    const { external, outside } = fixture;
    await linkAt(fixture, 'link');
    const input = { mode: '600', paths: ['link'] };
    const run: GatedRun = await modeAt(fixture, [external, outside])(input, OCTAL_600);
    expectResource(run, ['fs_chmod', external]);
    await expectSymlink(path.join(root, 'link'));
  },
  async (fixture): Promise<void> => {
    const target: string = path.join(fixture.root, 'target');
    await fs.writeFile(target, 'x');
    await fs.chmod(target, NUMBER_416);
    await linkTo(fixture, ['in-link', target]);
    const run: GatedRun = await runWithBoundary(fixture)(chmodTool, { mode: '600', paths: ['in-link'] });
    await expectMode(target, OCTAL_600);
    noExternal(run);
    expectResource(run, ['fs_chmod', 'target']);
  },
  async function traversalChmod(fixture: FixtureView): Promise<void> {
    const tree: string = await makeTraversalTree(fixture);
    const input = { ...{ mode: '700', paths: ['tree'] }, ...{ recursive: true } };
    const run: GatedRun = await runWithBoundary(fixture)(chmodTool, input);
    await expectMode(tree, OCTAL_700);
    await expectMode(path.join(tree, 'file'), OCTAL_700);
    await expectMode(fixture.external, NUMBER_416);
    noExternal(run);
    await fs.unlink(path.join(tree, 'external-link'));
    const noFollow = { ...{ mode: '755', noDereference: true }, ...{ paths: ['tree'], recursive: true } };
    await runWithBoundary(fixture)(chmodTool, noFollow);
    await expectMode(path.join(tree, 'file'), OCTAL_755);
  },
  async function referenceChmod(fixture: FixtureView): Promise<void> {
    const root: string = fixture.root;
    const { external, outside } = fixture;
    await fs.chmod(external, OCTAL_600);
    const local: string = path.join(root, 'local');
    await fs.writeFile(local, 'x');
    await fs.chmod(local, NUMBER_416);
    await linkAt(fixture, 'reference');
    const input = { paths: ['local'], reference: 'reference' };
    const run: GatedRun = await modeAt(fixture, [local, outside])(input, OCTAL_600);
    expectResources(
      run,
      'fs_chmod',
      [external, 'local'],
    );
  },
  async (fixture): Promise<void> => {
    const uid: number = currentUid();
    const before: Stats = await fs.lstat(fixture.external);
    await linkAt(fixture, 'link');
    const { allowedMark, run } = await runChownBoundary(fixture, [before, { paths: ['link'], uid }]);
    expect(run.result?.metadata).toMatchObject({ changed: ONE });
    expectSingleChown(run)(allowedMark, [['chown', fixture.external], [uid, before.gid]]);
    const ownership: number = (await fs.lstat(fixture.external)).uid;
    expect(ownership).toBe(uid);
  },
]);
