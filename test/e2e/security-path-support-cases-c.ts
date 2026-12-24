import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Before,
  currentUid,
  decodeMutationCases,
  expectUid,
  expectUnchanged,
  type FixtureView,
  linkTo,
  type MutationRun,
} from './security-path-support-fixtures.js';
import { chownCallsSince, chownMark } from './security-path-support-chown.js';
import {
  expectDirectoryModes,
  expectTreeReferenceBoundaries,
  expectTreeTouchBoundaries,
} from './security-path-support-c-tree-helpers.js';
import { type GatedRun, runGated } from '../gated.js';
import { chownTool } from '../../src/tools/chown.js';
import { expect } from 'vitest';
import { expectNoDereferenceLinkChown } from './security-path-support-c-link-helpers.js';
import { expectNoDereferenceTargetChown } from './security-path-support-c-helpers.js';
import { mv } from '../magic-numbers.js';
import { runWithBoundary } from './security-path-support-gating.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const Q1: string = `
  W3sibmFtZSI6InJlc29sdmVzIHBhcmVudCBzeW1saW5rcyBmb3Igbm9EZXJlZmVyZW5jZSBtdXRhdGlvbnMiLCJydW4iOjB9LHsi
  bmFtZSI6ImdhdGVzIG5vRGVyZWZlcmVuY2UgdG91Y2ggYW5kIHRydW5jYXRlIHRocm91Z2ggYSBwYXJlbnQgc3ltbGluayIsInJ1
  biI6MX0seyJuYW1lIjoicmVmdXNlcyBjaG93biBvbiB0aGUgc2FuZGJveCByb290IGJlZm9yZSBwZXJtaXNzaW9uIG9yIG11dGF0
  aW9uIiwicnVuIjoyfSx7Im5hbWUiOiJ1c2VzIGRpcmVjdG9yeSB0YXJnZXRzIGFuZCBjb25zZXJ2YXRpdmUgcmVmZXJlbmNlIGJv
  dW5kYXJpZXMiLCJydW4iOjN9XQ==
`;

/** Runs the denied no-dereference touch and checks unchanged state. */
const denyNoDerefTouch: (
  fixture: FixtureView,
  before: Before,
) => Promise<GatedRun> = async (
  fixture,
  before,
): Promise<GatedRun> => {
  const input = { noDereference: true, paths: ['aliasdir/target.txt'] };
  const run: GatedRun = await runWithBoundary(fixture, fixture.outside)(touchTool, input);
  expect(run.requests[mv('magic0')]?.resources).toEqual([`${fixture.outside}/*`]);
  await expectUnchanged(fixture.external, [before, ['atimeMs', 'mtimeMs']]);
  return run;
};

/** Runs the denied no-dereference truncate and checks unchanged state. */
const denyNoDerefTruncate: (
  fixture: FixtureView,
  before: Before,
) => Promise<void> = async (
  fixture,
  before,
): Promise<void> => {
  const input = { ...{ noDereference: true, paths: ['aliasdir/target.txt'] }, ...{ size: '0' } };
  const run: GatedRun = await runWithBoundary(fixture, fixture.outside)(truncateTool, input);
  expect(run.requests[mv('magic0')]?.resources).toEqual([`${fixture.outside}/*`]);
  await expectUnchanged(fixture.external, [before, [
    'size',
    'mode',
    'mtimeMs',
  ]]);
};

const pool = [
  async (fixture): Promise<void> => {
    const uid: number = currentUid();
    const before: Stats = await fs.lstat(fixture.external);
    await linkTo(fixture, ['aliasdir', fixture.outside]);
    await expectNoDereferenceTargetChown(fixture, [uid, before]);
    await expectNoDereferenceLinkChown(fixture, [uid, before]);
  },
  async function noDerefTouchTruncate(fixture: FixtureView): Promise<void> {
    await linkTo(fixture, ['aliasdir', fixture.outside]);
    await denyNoDerefTouch(fixture, await fs.lstat(fixture.external));
    await denyNoDerefTruncate(fixture, await fs.lstat(fixture.external));
    expect(await fs.readFile(fixture.external, 'utf8')).toBe('external');
  },
  async function rootChownDenied(fixture: FixtureView): Promise<void> {
    const uid: number = currentUid();
    const before: Stats = await fs.lstat(fixture.root);
    const mark: number = chownMark();
    const run: GatedRun = await runGated(
      chownTool,
      { paths: ['.'], uid },
      fixture.sb,
    );
    expect(run.error).toHaveProperty('code', 'outside');
    expect(run.requests).toHaveLength(mv('magic0'));
    expect(chownCallsSince(mark)).toEqual([]);
    await expectUid(fixture.root, before.uid);
  },
  async function directoryModes(fixture: FixtureView): Promise<void> {
    const local: string = path.join(fixture.root, 'local');
    await fs.writeFile(local, '1234');
    await fs.chmod(local, mv('magic0o640'));
    await expectDirectoryModes(fixture, local);
    await expectTreeReferenceBoundaries({ fixture, local });
    const touchOptions = { fixture, local };
    await expectTreeTouchBoundaries(touchOptions);
  },
] satisfies readonly MutationRun[];

export const MUTATION_CASES_C = decodeMutationCases(Q1, pool);
