import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import { expectDenied, expectRequested } from './fs-mutation-support-asserts.js';
import {
  kindOf,
  outsideOf,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import { cpTool } from '../../src/tools/cp.js';
import { defineFixtureSuite } from './edge-suite.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { pathExists } from '../helpers.js';
import { Q1 } from './fs-mutation-hardening.test-data.js';
import { runnerFor } from './edge-support.js';
import { withProperty } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';

aroundEach(installMutationRuntime);

type RequestShape = Readonly<{ action: string; resources: readonly string[] }>;

const isCpRequest = (request: RequestShape, target: string): boolean => request.action === 'fs_cp'
  && request.resources.includes(target);

const beforeHooks: readonly BeforeHook[] = [
  seeded({
    ...{ link: { symlink: 'target' }, ...withProperty('dir-link', { symlink: 'real-dir' }) },
    ...{ ...withProperty('real-dir', null), src: 'new' },
    target: 'old',
  }),
  seeded({ ...{ existing: 'keep', link: { symlink: 'target' } }, target: 'target' }),
  async function outsideVictim({ root }): Promise<void> {
    const victim: string = path.join(outsideOf(root), 'victim');
    await fs.writeFile(victim, 'victim');
    await seed(root, {
      ...{ link: { symlink: 'target' }, link2: { symlink: victim } },
      target: 'target',
    });
  },
  seeded({ src: 'src' }),
  seeded({ dangling: { symlink: 'missing-target' } }),
  async ({ root }): Promise<void> => {
    await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'src' });
  },
  async function governedDangling({ root, sb }): Promise<void> {
    await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'made' });
    await expectDenied({
      input: { destination: 'dangling', sources: ['src'] },
      sb,
      spec: cpTool,
    });
    expect(await pathExists(path.join(outsideOf(root), 'created.txt'))).toBe(false);
  },
];

const checkKind = (name: string, kind: string): CheckHook => async (result, { root }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await kindOf(root, name)).toBe(kind);
};

const runCp = runnerFor(cpTool);

const checkDirLink: CheckHook = async (result, { root, sb }): Promise<void> => {
  const link: string = path.join(root, 'link');
  expect(await fs.readlink(link)).toBe('target');
  expect(await kindOf(root, 'link')).toBe('symlink');
  await runCp(sb, { destination: 'dir-link', sources: ['src'] });
  expect(await read(root, 'real-dir/src')).toBe('new');
  expect(result).toBeDefined();
};

const checkOutsideVictim = async (result: unknown, { root }: { readonly root: string }): Promise<void> => {
  expect(result).toBeDefined();
  expect(await read(outsideOf(root), 'victim')).toBe('victim');
};

const checkOutsideGone = async (
  result: unknown,
  { root }: { readonly root: string },
): Promise<void> => {
  const outside: string = outsideOf(root);
  expect(await kindOf(root, 'dangling')).toBe('symlink');
  expect(await pathExists(path.join(outside, 'created.txt'))).toBe(false);
  expect(result).toBeDefined();
};

const checkGovernedDangling: CheckHook = async (result, { root }): Promise<void> => {
  const outside: string = outsideOf(root);
  const target: string = path.join(outside, 'created.txt');
  expect(await read(outside, 'created.txt')).toBe('made');
  expect(await kindOf(root, 'dangling')).toBe('symlink');
  expectRequested(
    result,
    'external_directory',
    [`${outside}/*`],
  );
  expect(
    result.requests.some(
      (request: RequestShape): boolean => isCpRequest(request, target),
    ),
  ).toBe(true);
};

const checkHooks: readonly CheckHook[] = [
  checkDirLink,
  checkKind('existing', 'file'),
  checkOutsideVictim,
  checkKind('dangling', 'symlink'),
  checkOutsideGone,
  checkGovernedDangling,
];

defineFixtureSuite(Q1, {
  ...{ before: beforeHooks, check: checkHooks },
  ...{ setup, values: [ZERO] },
});
