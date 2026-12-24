import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  intactReferent,
  sameContents,
  symlinkTarget,
  victimSurvives,
} from './fs-mutation-support-asserts.js';
import {
  kindOf,
  modeOf,
  type MutationRun,
  read,
  seed,
  seeded,
} from './fs-mutation-support-fixtures.js';
import {
  namedKey150,
  namedKey152,
  namedKey155,
  namedKey91,
  namedKey92,
  namedKey93,
} from '../named-keys.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';

aroundEach(installMutationRuntime);

const Q1: string = `
{"title":"cp destination hardening","rows":[{"before":0,"code":"invalid","input":{"destination":"dest",\
"recursive":true,"sources":["src"]},"name":"fails closed on an existing symlink inside a recursive \
destination","spec":"cp","verify":0},{"before":1,"code":"invalid","input":{"destination":"dest",\
"recursive":true,"sources":["src"]},"name":"fails closed on an existing file symlink inside a recursive \
destination","spec":"cp","verify":1},{"before":2,"code":"invalid","input":{"destination":"dest",\
"recursive":true,"sources":["src"]},"name":"rejects a hard-link alias nested inside a recursive \
destination","spec":"cp","verify":2},{"before":3,"code":"invalid","input":{"archive":true,\
"destination":"link","sources":["link"]},"name":"rejects an archived symlink copied onto itself",\
"spec":"cp","verify":3},{"before":4,"code":"invalid","input":{"archive":true,"destination":"target",\
"sources":["link"]},"name":"rejects copying an archived symlink onto its referent","spec":"cp",\
"verify":4},{"before":5,"input":{"destination":"link","sources":["src"]},"name":"denies an outside target \
reached through a destination symlink","options":{"deny":true},"spec":"cp","throws":"permission denied by \
test","verify":5},{"before":6,"code":"io","input":{"destination":"loop","sources":["src"]},\
"name":"rejects a destination symlink loop without writing","spec":"cp","verify":6},{"before":7,\
"code":"invalid","input":{"destination":"beta","sources":["alpha"]},"name":"rejects a hard-link alias of \
the source before writing","spec":"cp","verify":7}]}
`;

const beforeHooks: readonly MutationRun[] = [
  async function chmodOutside(context): Promise<void> {
    const { root, outside } = context;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await fs.chmod(outside, mv('magic0o750'));
    await fs.chmod(victim, mv('magic0o640'));
    await seed(root, {
      ...{ [namedKey91]: null, [namedKey93]: { symlink: outside } },
      ...{ [namedKey152]: null, [namedKey155]: 'inside' },
    });
  },
  async ({ root, outside }): Promise<void> => {
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await seed(root, {
      ...{ [namedKey91]: null, [namedKey92]: { symlink: victim } },
      ...{ [namedKey150]: 'inside', src: null },
    });
  },
  seeded({ ...{ [namedKey91]: null, [namedKey92]: { hardlink: 'src/a' } }, ...{ [namedKey150]: 'safe', src: null } }),
  seeded({ link: { symlink: 'target' }, target: 'target' }),
  seeded({ link: { symlink: 'target' }, target: 'keep' }),
  async function outsideLink({ root, outside }): Promise<void> {
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'original');
    await seed(root, { link: { symlink: victim }, src: 'replacement' });
  },
  seeded({ loop: { symlink: 'loop' }, src: 'src' }),
  seeded({ alpha: 'safe', beta: { hardlink: 'alpha' } }),
];

const verifyHooks: readonly MutationRun[] = [
  async (context): Promise<void> => {
    const { root, outside } = context;
    expect(await read(outside, 'victim')).toBe('outside');
    expect(await modeOf(outside, 'victim')).toBe(mv('magic0o640'));
    expect(await modeOf(outside, '')).toBe(mv('magic0o750'));
    expect(await read(root, 'src/sub/file')).toBe('inside');
    expect(await pathExists(path.join(outside, 'file'))).toBe(false);
  },
  victimSurvives,
  sameContents({ [namedKey92]: 'safe', [namedKey150]: 'safe' }),
  symlinkTarget('link', 'target'),
  intactReferent,
  async ({ root, outside }): Promise<void> => {
    expect(await kindOf(root, 'link')).toBe('symlink');
    expect(await read(outside, 'victim')).toBe('original');
  },
  sameContents({ src: 'src' }),
  sameContents({ alpha: 'safe', beta: 'safe' }),
];

defineRejectSuite([Q1, { before: beforeHooks, verify: verifyHooks }]);
