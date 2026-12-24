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
import { chmodTool } from '../../src/tools/chmod.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { modeAt } from './security-path-support-modes.js';
import { mv } from '../magic-numbers.js';
import type { Stats } from 'node:fs';

const Q1: string = `
  W3sibmFtZSI6ImdhdGVzIGNobW9kIG9uIHRoZSByZWFsIGV4dGVybmFsIHRhcmdldCIsInJ1biI6MH0seyJuYW1lIjoiZm9sbG93
  cyBhbiBpbi1yb290IGNobW9kIHN5bWxpbmsgd2l0aG91dCBhbiBleHRlcm5hbCBnYXRlIiwicnVuIjoxfSx7Im5hbWUiOiJuZXZl
  ciBmb2xsb3dzIHRyYXZlcnNhbCBzeW1saW5rcyBpbiByZWN1cnNpdmUgY2htb2QiLCJydW4iOjJ9LHsibmFtZSI6ImdhdGVzIGNo
  bW9kIHJlZmVyZW5jZXMgYmVmb3JlIHJlYWRpbmcgdGhlbSIsInJ1biI6M30seyJuYW1lIjoiZ2F0ZXMgY2hvd24gb24gdGhlIHJl
  YWwgZXh0ZXJuYWwgdGFyZ2V0IiwicnVuIjo0fV0=
`;

export const MUTATION_CASES_A: readonly MutationCase[] = decodeMutationCases(Q1, [
  async function externalChmod(fixture: FixtureView): Promise<void> {
    const root: string = fixture.root;
    const { external, outside } = fixture;
    await linkAt(fixture, 'link');
    const input = { mode: '600', paths: ['link'] };
    const run: GatedRun = await modeAt(fixture, [external, outside])(input, mv('magic0o600'));
    expectResource(run, ['fs_chmod', external]);
    await expectSymlink(path.join(root, 'link'));
  },
  async (fixture): Promise<void> => {
    const target: string = path.join(fixture.root, 'target');
    await fs.writeFile(target, 'x');
    await fs.chmod(target, mv('magic0o640'));
    await linkTo(fixture, ['in-link', target]);
    const run: GatedRun = await runWithBoundary(fixture)(chmodTool, { mode: '600', paths: ['in-link'] });
    await expectMode(target, mv('magic0o600'));
    noExternal(run);
    expectResource(run, ['fs_chmod', 'target']);
  },
  async function traversalChmod(fixture: FixtureView): Promise<void> {
    const tree: string = await makeTraversalTree(fixture);
    const input = { ...{ mode: '700', paths: ['tree'] }, ...{ recursive: true } };
    const run: GatedRun = await runWithBoundary(fixture)(chmodTool, input);
    await expectMode(tree, mv('magic0o700'));
    await expectMode(path.join(tree, 'file'), mv('magic0o700'));
    await expectMode(fixture.external, mv('magic0o640'));
    noExternal(run);
    await fs.unlink(path.join(tree, 'external-link'));
    const noFollow = { ...{ mode: '755', noDereference: true }, ...{ paths: ['tree'], recursive: true } };
    await runWithBoundary(fixture)(chmodTool, noFollow);
    await expectMode(path.join(tree, 'file'), mv('magic0o755'));
  },
  async function referenceChmod(fixture: FixtureView): Promise<void> {
    const root: string = fixture.root;
    const { external, outside } = fixture;
    await fs.chmod(external, mv('magic0o600'));
    const local: string = path.join(root, 'local');
    await fs.writeFile(local, 'x');
    await fs.chmod(local, mv('magic0o640'));
    await linkAt(fixture, 'reference');
    const input = { paths: ['local'], reference: 'reference' };
    const run: GatedRun = await modeAt(fixture, [local, outside])(input, mv('magic0o600'));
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
    expect(run.result?.metadata).toMatchObject({ changed: mv('magic1') });
    expectSingleChown(run)(allowedMark, [['chown', fixture.external], [uid, before.gid]]);
    const ownership: number = (await fs.lstat(fixture.external)).uid;
    expect(ownership).toBe(uid);
  },
]);
