import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  decodeMutationCases,
  expectSize,
  expectUnchanged,
  type FixtureView,
  isoMtime,
  linkAt,
  linkTo,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  expectDanglingCreation,
  expectResource,
  expectResources,
  noExternal,
  runWithBoundary,
} from './security-path-support-gating.js';
import { type GatedRun, runGated } from '../gated.js';
import { expect } from 'vitest';
import { expectReferenceTruncate } from './security-path-support-modes.js';
import { mv } from '../magic-numbers.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const Q1: string = `
  W3sibmFtZSI6InJlc29sdmVzIGluLXJvb3QgZGFuZ2xpbmcgc3ltbGlua3MgYW5kIHJlamVjdHMgbGluayBjeWNsZXMiLCJydW4i
  OjB9LHsibmFtZSI6ImdhdGVzIHRydW5jYXRlIHJlZmVyZW5jZXMgYmVmb3JlIHJlYWRpbmcgdGhlaXIgc2l6ZSIsInJ1biI6MX0s
  eyJuYW1lIjoiZ2F0ZXMgdG91Y2ggb24gdGhlIHJlYWwgZXh0ZXJuYWwgdGFyZ2V0IiwicnVuIjoyfSx7Im5hbWUiOiJnYXRlcyB0
  b3VjaCBjcmVhdGlvbiB0aHJvdWdoIGEgZGFuZ2xpbmcgZXh0ZXJuYWwgc3ltbGluayIsInJ1biI6M31d
`;

export const MUTATION_CASES_E: readonly MutationCase[] = decodeMutationCases(Q1, [
  async (fixture): Promise<void> => {
    const target: string = path.join(fixture.root, 'created');
    await linkTo(fixture, ['dangling', target]);
    const created: GatedRun = await runWithBoundary(fixture)(truncateTool, { paths: ['dangling'], size: '1' });
    await expectSize(target, mv('magic1'));
    noExternal(created);
    await fs.symlink('cycle2', path.join(fixture.root, 'cycle1'));
    await fs.symlink('cycle1', path.join(fixture.root, 'cycle2'));
    const cycleInput = { paths: ['cycle1'], size: '1' };
    const cycle: GatedRun = await runGated(
      truncateTool,
      cycleInput,
      fixture.sb,
    );
    expect(cycle.error).toMatchObject({ code: 'io' });
  },
  async function truncateReference(fixture: FixtureView): Promise<void> {
    const local: string = path.join(fixture.root, 'local');
    await fs.writeFile(local, '1234');
    await linkAt(fixture, 'reference');
    const before: Stats = await fs.lstat(local);
    const run: GatedRun = await expectReferenceTruncate(fixture, [
      before,
      mv('magic8'),
      local,
    ]);
    expectResources(
      run,
      'fs_truncate',
      [fixture.external, 'local'],
    );
  },
  async (fixture): Promise<void> => {
    await linkAt(fixture, 'link');
    const before: Stats = await fs.lstat(fixture.external);
    await runWithBoundary(fixture, fixture.outside)(touchTool, { paths: ['link'] });
    await expectUnchanged(fixture.external, [before, ['atimeMs', 'mtimeMs']]);
    const dated = { date: '@1000000000', paths: ['link'] };
    const run: GatedRun = await runWithBoundary(fixture)(touchTool, dated);
    expect(await isoMtime(fixture.external)).toBe('2001-09-09T01:46:40.000Z');
    expectResource(run, ['fs_touch', fixture.external]);
  },
  async (fixture): Promise<void> => {
    const missing: string = path.join(fixture.outside, 'touched.txt');
    await expectDanglingCreation({
      ...{ action: 'fs_touch', allowed: { paths: ['dangling'] } },
      ...{ denied: { paths: ['dangling'] }, fixture },
      ...{ missing, spec: touchTool },
    });
  },
]);
