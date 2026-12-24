import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import type { BeforeHook, CheckHook } from '../json-cases.js';
import { expectDenied, expectRequested } from './fs-mutation-support-asserts.js';
import {
  kindOf,
  outsideOf,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import { namedKey131, namedKey96 } from '../named-keys.js';
import { cpTool } from '../../src/tools/cp.js';
import { defineJsonSuite } from './edge-suite.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { runnerFor } from './edge-support.js';

aroundEach(installMutationRuntime);

type RequestShape = Readonly<{ action: string; resources: readonly string[] }>;

const isCpRequest = (request: RequestShape, target: string): boolean => request.action === 'fs_cp'
  && request.resources.includes(target);

const Q1: string = `
{"title":"cp destination hardening","cases":[{"input":{"destination":"link","sources":["src"]},\
"name":"follows an internal destination symlink without replacing the link","tool":"cp",\
"expect":{"before":{"$before":0},"check":{"$check":0},"file":{"content":"new","path":"target"}}},\
{"input":{"archive":true,"destination":"existing","noClobber":true,"sources":["link"]},"name":"skips an \
existing destination with archive noClobber","tool":"cp","expect":{"before":{"$before":1},\
"check":{"$check":1},"file":{"content":"keep","path":"existing"},"metadata":{"copied":{"$value":0}}}},\
{"input":{"archive":true,"destination":"link2","sources":["link"]},"name":"replaces an internal \
destination symlink without touching its outside referent","tool":"cp","expect":{"before":{"$before":2},\
"check":{"$check":2},"file":{"content":"target","path":"target"},"symlink":{"path":"link2",\
"target":"target"}}},{"input":{"destination":"new","noClobber":true,"sources":["src"]},"name":"still \
creates a missing destination under noClobber","tool":"cp","expect":{"before":{"$before":3},\
"file":{"content":"src","path":"new"}}},{"input":{"archive":true,"destination":"copy",\
"sources":["dangling"]},"name":"copies a dangling archived symlink without a referent check","tool":"cp",\
"expect":{"before":{"$before":4},"check":{"$check":3},"symlink":{"path":"copy",\
"target":"missing-target"}}},{"input":{"destination":"dangling","noClobber":true,"sources":["src"]},\
"name":"does not create a noClobber destination's dangling symlink referent","tool":"cp",\
"expect":{"before":{"$before":5},"check":{"$check":4},"metadata":{"copied":{"$value":0}}}},\
{"input":{"destination":"dangling","sources":["src"]},"name":"gates and writes a dangling destination \
symlink target outside","tool":"cp","expect":{"before":{"$before":6},"check":{"$check":5}}}]}
`;

const beforeHooks: readonly BeforeHook[] = [
  seeded({
    ...{ link: { symlink: 'target' }, [namedKey96]: { symlink: 'real-dir' } },
    ...{ [namedKey131]: null, src: 'new' },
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

defineJsonSuite(Q1, {
  ...{ before: beforeHooks, check: checkHooks },
  ...{ setup, values: [mv('magic0')] },
});
