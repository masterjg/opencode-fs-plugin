import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { installMutationRuntime, mutationState } from './fs-mutation-support-runtime.js';
import { intactReferent, sameContents } from './fs-mutation-support-asserts.js';
import {
  type MutationRun,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import {
  namedKey149,
  namedKey151,
  namedKey152,
  namedKey153,
  namedKey154,
  namedKey89,
  namedKey90,
  namedKey93,
  namedKey94,
} from '../named-keys.js';
import type { BeforeHook } from '../json-cases.js';
import { defineJsonSuite } from './edge-suite.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

aroundEach(installMutationRuntime);

const Q1: string = `
{"title":"mv destination hardening","cases":[{"input":{"destination":"moved","sources":["dangling"]},\
"name":"moves a dangling symlink without a referent check","tool":"mv","expect":{"before":{"$before":0},\
"exists":[{"path":"dangling","value":false}],"symlink":{"path":"moved","target":"missing-target"}}},\
{"input":{"destination":"beta","force":true,"sources":["alpha"]},"name":"still replaces an existing file \
with force","tool":"mv","expect":{"before":{"$before":1},"exists":[{"path":"alpha","value":false}],\
"file":{"content":"a","path":"beta"}}},{"input":{"destination":"dest","sources":["source"]},\
"name":"completes a mocked cross-device move onto a regular destination","tool":"mv",\
"expect":{"before":{"$before":2},"exists":[{"path":"source","value":false}],"file":{"content":"new",\
"path":"dest"}}}]}
`;

const casesBefore: readonly BeforeHook[] = [
  seeded({ dangling: { symlink: 'missing-target' } }),
  seeded({ alpha: 'a', beta: 'b' }),
  async function renameFailure({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { dest: 'old', source: 'new' });
  },
];
defineJsonSuite(Q1, { before: casesBefore, setup });

const Q2: string = `
{"title":"mv destination hardening","rows":[{"before":0,"code":"invalid","input":{"destination":"target",\
"sources":["link"]},"name":"rejects moving a symlink onto its referent","spec":"mv","verify":0},\
{"before":1,"code":"not-empty","input":{"destination":"dest","force":true,"sources":["source"]},\
"name":"fails instead of deleting a nonempty destination directory","spec":"mv","verify":1},{"before":2,\
"code":"invalid","input":{"destination":"destlink","sources":["source"]},"name":"refuses a cross-device \
move onto a destination symlink","spec":"mv","verify":2},{"before":3,"code":"cross-device",\
"input":{"destination":"dest","noClobber":true,"sources":["source"]},"name":"keeps the source when a \
cross-device noClobber destination appears during the move","spec":"mv","verify":3},{"before":4,\
"code":"cross-device","contains":"partial destination","input":{"destination":"dest","sources":["src"],\
"update":true},"name":"keeps a source when a cross-device update skips a nested entry","spec":"mv",\
"verify":4},{"before":5,"code":"invalid","input":{"destination":"src/moved","sources":["src"]},\
"name":"refuses a destination under the source directory before any fallback","spec":"mv","verify":5}]}
`;

/** Sets both timestamps for each relative path below a root. */
const stampTimes = async function stampTimes(root: string, relatives: readonly string[], time: number): Promise<void> {
  await Promise.all(relatives.map(async (relative: string): Promise<void> => {
    const date: Date = new Date(time);
    await fs.utimes(
      path.join(root, relative),
      date,
      date,
    );
  }));
};

const beforeHooks: readonly MutationRun[] = [
  seeded({ link: { symlink: 'target' }, target: 'keep' }),
  seeded({ ...{ [namedKey89]: null, [namedKey90]: 'keep' }, ...{ [namedKey149]: 'inside', source: null } }),
  async function symlinkDestination({ root, outside }): Promise<void> {
    mutationState().renameError = true;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'victim');
    await seed(root, { destlink: { symlink: victim }, source: 'source' });
  },
  async function racedDestination({ root }): Promise<void> {
    mutationState().renameError = true;
    mutationState().beforeRename = async (source: string, target: string): Promise<void> => {
      expect(source).toBeDefined();
      await fs.writeFile(target, 'raced');
    };
    await seed(root, { source: 'source' });
  },
  async function partialDestination({ root }): Promise<void> {
    await seed(root, {
      ...{ [namedKey93]: null, [namedKey94]: 'dest-a' },
      ...{ [namedKey152]: null, [namedKey153]: 'source-a' },
      ...{ [namedKey154]: 'source-b' },
    });
    const future: number = Date.now() + mv('magic120000');
    await stampTimes(
      root,
      [
        'dest/src/sub/a',
        'src',
        'src/sub',
      ],
      future,
    );
    mutationState().renameError = true;
  },
  async function destinationUnderSource({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { [namedKey151]: 'keep', src: null });
  },
];

const verifyHooks: readonly MutationRun[] = [
  intactReferent,
  sameContents({ [namedKey90]: 'keep', [namedKey149]: 'inside' }),
  async function verifySymlinkCase({ root, outside }): Promise<void> {
    expect(await read(root, 'source')).toBe('source');
    expect(await read(outside, 'victim')).toBe('victim');
  },
  sameContents({ dest: 'raced', source: 'source' }),
  sameContents({ ...{ [namedKey94]: 'dest-a', [namedKey153]: 'source-a' }, ...{ [namedKey154]: 'source-b' } }),
  async function verifyNestedCase({ root }): Promise<void> {
    expect(await read(root, 'src/file')).toBe('keep');
    expect(await pathExists(path.join(root, 'src/moved'))).toBe(false);
  },
];

defineRejectSuite([Q2, { before: beforeHooks, verify: verifyHooks }]);
