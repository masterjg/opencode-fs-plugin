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
  read,
  seed,
} from './fs-mutation-support-fixtures.js';
import {
  magic0o640,
  magic0o750,
} from '../magic-numbers.js';
import {
  namedKey150,
  namedKey152,
  namedKey155,
  namedKey91,
  namedKey92,
  namedKey93,
} from '../named-keys.js';
import { cpTool } from '../../src/tools/cp.js';
import { defineTableGroups } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { pathExists } from '../helpers.js';

aroundEach(installMutationRuntime);

defineTableGroups([
  {
    rejects: [
      {
        before: async ({ root, outside }): Promise<void> => {
          await fs.chmod(outside, magic0o750);
          await fs.writeFile(path.join(outside, 'victim'), 'outside');
          await fs.chmod(path.join(outside, 'victim'), magic0o640);
          await seed(root, {
            [namedKey91]: null,
            [namedKey93]: { symlink: outside },
            [namedKey152]: null,
            [namedKey155]: 'inside',
          });
        },
        code: 'invalid',
        input: {
          destination: 'dest',
          recursive: true,
          sources: ['src'],
        },
        name: 'fails closed on an existing symlink inside a recursive destination',
        spec: cpTool,
        verify: async ({ root, outside }): Promise<void> => {
          expect(await read(outside, 'victim')).toBe('outside');
          expect(await modeOf(outside, 'victim')).toBe(magic0o640);
          expect(await modeOf(outside, '')).toBe(magic0o750);
          expect(await pathExists(path.join(outside, 'file'))).toBe(false);
          expect(await read(root, 'src/sub/file')).toBe('inside');
        },
      },
      {
        before: async ({ root, outside }): Promise<void> => {
          await fs.writeFile(path.join(outside, 'victim'), 'outside');
          await seed(root, {
            [namedKey91]: null,
            [namedKey92]: { symlink: path.join(outside, 'victim') },
            [namedKey150]: 'inside',
            src: null,
          });
        },
        code: 'invalid',
        input: {
          destination: 'dest',
          recursive: true,
          sources: ['src'],
        },
        name: 'fails closed on an existing file symlink inside a recursive destination',
        spec: cpTool,
        verify: victimSurvives,
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, {
          [namedKey91]: null,
          [namedKey92]: { hardlink: 'src/a' },
          [namedKey150]: 'safe',
          src: null,
        }),
        code: 'invalid',
        input: {
          destination: 'dest',
          recursive: true,
          sources: ['src'],
        },
        name: 'rejects a hard-link alias nested inside a recursive destination',
        spec: cpTool,
        verify: sameContents({ [namedKey92]: 'safe', [namedKey150]: 'safe' }),
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, { link: { symlink: 'target' }, target: 'target' }),
        code: 'invalid',
        input: {
          archive: true,
          destination: 'link',
          sources: ['link'],
        },
        name: 'rejects an archived symlink copied onto itself',
        spec: cpTool,
        verify: symlinkTarget('link', 'target'),
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, { link: { symlink: 'target' }, target: 'keep' }),
        code: 'invalid',
        input: {
          archive: true,
          destination: 'target',
          sources: ['link'],
        },
        name: 'rejects copying an archived symlink onto its referent',
        spec: cpTool,
        verify: intactReferent,
      },
      {
        before: async ({ root, outside }): Promise<void> => {
          await fs.writeFile(path.join(outside, 'victim'), 'original');
          await seed(root, { link: { symlink: path.join(outside, 'victim') }, src: 'replacement' });
        },
        input: { destination: 'link', sources: ['src'] },
        name: 'denies an outside target reached through a destination symlink',
        options: { deny: true },
        spec: cpTool,
        throws: 'permission denied by test',
        verify: async ({ root, outside }): Promise<void> => {
          expect(await read(outside, 'victim')).toBe('original');
          expect(await kindOf(root, 'link')).toBe('symlink');
        },
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, { loop: { symlink: 'loop' }, src: 'src' }),
        code: 'io',
        input: { destination: 'loop', sources: ['src'] },
        name: 'rejects a destination symlink loop without writing',
        spec: cpTool,
        verify: sameContents({ src: 'src' }),
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, { alpha: 'safe', beta: { hardlink: 'alpha' } }),
        code: 'invalid',
        input: { destination: 'beta', sources: ['alpha'] },
        name: 'rejects a hard-link alias of the source before writing',
        spec: cpTool,
        verify: sameContents({ alpha: 'safe', beta: 'safe' }),
      },
    ],
    title: 'cp destination hardening',
  },
]);
