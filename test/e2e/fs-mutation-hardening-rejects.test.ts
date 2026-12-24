import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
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
import { NUMBER_416, NUMBER_488 } from '../numbers.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { pathExists } from '../helpers.js';
import { withProperty } from '../values.js';

aroundEach(installMutationRuntime);

const Q1: unknown = {
  rows: [
    {
      before: ZERO,
      code: 'invalid',
      input: {
        destination: 'dest',
        recursive: true,
        sources: ['src'],
      },
      name: 'fails closed on an existing symlink inside a recursive destination',
      spec: 'cp',
      verify: ZERO,
    },
    {
      before: ONE,
      code: 'invalid',
      input: {
        destination: 'dest',
        recursive: true,
        sources: ['src'],
      },
      name: 'fails closed on an existing file symlink inside a recursive destination',
      spec: 'cp',
      verify: ONE,
    },
    {
      before: TWO,
      code: 'invalid',
      input: {
        destination: 'dest',
        recursive: true,
        sources: ['src'],
      },
      name: 'rejects a hard-link alias nested inside a recursive destination',
      spec: 'cp',
      verify: TWO,
    },
    {
      before: THREE,
      code: 'invalid',
      input: {
        archive: true,
        destination: 'link',
        sources: ['link'],
      },
      name: 'rejects an archived symlink copied onto itself',
      spec: 'cp',
      verify: THREE,
    },
    {
      before: FOUR,
      code: 'invalid',
      input: {
        archive: true,
        destination: 'target',
        sources: ['link'],
      },
      name: 'rejects copying an archived symlink onto its referent',
      spec: 'cp',
      verify: FOUR,
    },
    {
      before: FIVE,
      input: { destination: 'link', sources: ['src'] },
      name: 'denies an outside target reached through a destination symlink',
      options: { deny: true },
      spec: 'cp',
      throws: 'permission denied by test',
      verify: FIVE,
    },
    {
      before: SIX,
      code: 'io',
      input: { destination: 'loop', sources: ['src'] },
      name: 'rejects a destination symlink loop without writing',
      spec: 'cp',
      verify: SIX,
    },
    {
      before: SEVEN,
      code: 'invalid',
      input: { destination: 'beta', sources: ['alpha'] },
      name: 'rejects a hard-link alias of the source before writing',
      spec: 'cp',
      verify: SEVEN,
    },
  ],
  title: 'cp destination hardening',
};

const beforeHooks: readonly MutationRun[] = [
  async function chmodOutside(context): Promise<void> {
    const { root, outside } = context;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await fs.chmod(outside, NUMBER_488);
    await fs.chmod(victim, NUMBER_416);
    await seed(root, {
      ...{ ...withProperty('dest/src', null), ...withProperty('dest/src/sub', { symlink: outside }) },
      ...{ ...withProperty('src/sub', null), ...withProperty('src/sub/file', 'inside') },
    });
  },
  async ({ root, outside }): Promise<void> => {
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'outside');
    await seed(root, {
      ...{ ...withProperty('dest/src', null), ...withProperty('dest/src/a', { symlink: victim }) },
      ...{ ...withProperty('src/a', 'inside'), src: null },
    });
  },
  seeded({
    ...{ ...withProperty('dest/src', null), ...withProperty('dest/src/a', { hardlink: 'src/a' }) },
    ...{ ...withProperty('src/a', 'safe'), src: null },
  }),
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
    expect(await modeOf(outside, 'victim')).toBe(NUMBER_416);
    expect(await modeOf(outside, '')).toBe(NUMBER_488);
    expect(await read(root, 'src/sub/file')).toBe('inside');
    expect(await pathExists(path.join(outside, 'file'))).toBe(false);
  },
  victimSurvives,
  sameContents({ ...withProperty('dest/src/a', 'safe'), ...withProperty('src/a', 'safe') }),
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
