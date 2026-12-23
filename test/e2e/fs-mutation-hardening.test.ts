import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { type CaseContext, toolCase } from '../cases.js';
import {
  expectDenied,
  expectRequested,
  intactReferent,
  sameContents,
  symlinkTarget,
  victimSurvives,
} from './fs-mutation-support-asserts.js';
import {
  kindOf,
  modeOf,
  outsideOf,
  read,
  seed,
} from './fs-mutation-support-fixtures.js';
import {
  magic0,
  magic0o640,
  magic0o750,
} from '../magic-numbers.js';
import {
  namedKey131,
  namedKey150,
  namedKey152,
  namedKey155,
  namedKey91,
  namedKey92,
  namedKey93,
  namedKey96,
} from '../named-keys.js';
import { pathExists, runSpec } from '../helpers.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineTableGroups } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';

aroundEach(installMutationRuntime);

defineTableGroups([
  {
    cases: [
      toolCase(
        'follows an internal destination symlink without replacing the link',
        cpTool,
        { destination: 'link', sources: ['src'] },
        {
          before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> =>
            await seed(root, {
              link: { symlink: 'target' },
              [namedKey96]: { symlink: 'real-dir' },
              [namedKey131]: null,
              src: 'new',
              target: 'old',
            }),
          check: async (result, { root, sb }): Promise<void> => {
            expect(result).toBeDefined();
            expect(await kindOf(root, 'link')).toBe('symlink');
            expect(await fs.readlink(path.join(root, 'link'))).toBe('target');
            await runSpec(
              cpTool,
              { destination: 'dir-link', sources: ['src'] },
              sb,
            );
            expect(await read(root, 'real-dir/src')).toBe('new');
          },
          file: { content: 'new', path: 'target' },
        },
      ),
      toolCase(
        'skips an existing destination with archive noClobber',
        cpTool,
        {
          archive: true,
          destination: 'existing',
          noClobber: true,
          sources: ['link'],
        },
        {
          before: async ({ root }): Promise<void> =>
            await seed(root, {
              existing: 'keep',
              link: { symlink: 'target' },
              target: 'target',
            }),
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect(await kindOf(root, 'existing')).toBe('file');
          },
          file: { content: 'keep', path: 'existing' },
          metadata: { copied: magic0 },
        },
      ),
      toolCase(
        'replaces an internal destination symlink without touching its outside referent',
        cpTool,
        {
          archive: true,
          destination: 'link2',
          sources: ['link'],
        },
        {
          before: async ({ root }): Promise<void> => {
            await fs.writeFile(path.join(outsideOf(root), 'victim'), 'victim');
            await seed(root, {
              link: { symlink: 'target' },
              link2: { symlink: path.join(outsideOf(root), 'victim') },
              target: 'target',
            });
          },
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect(await read(outsideOf(root), 'victim')).toBe('victim');
          },
          file: { content: 'target', path: 'target' },
          symlink: { path: 'link2', target: 'target' },
        },
      ),
      toolCase(
        'still creates a missing destination under noClobber',
        cpTool,
        {
          destination: 'new',
          noClobber: true,
          sources: ['src'],
        },
        {
          before: async ({ root }): Promise<void> => await seed(root, { src: 'src' }),
          file: { content: 'src', path: 'new' },
        },
      ),
      toolCase(
        'copies a dangling archived symlink without a referent check',
        cpTool,
        {
          archive: true,
          destination: 'copy',
          sources: ['dangling'],
        },
        {
          before: async ({ root }): Promise<void> => await seed(root, { dangling: { symlink: 'missing-target' } }),
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect(await kindOf(root, 'dangling')).toBe('symlink');
          },
          symlink: { path: 'copy', target: 'missing-target' },
        },
      ),
      toolCase(
        "does not create a noClobber destination's dangling symlink referent",
        cpTool,
        {
          destination: 'dangling',
          noClobber: true,
          sources: ['src'],
        },
        {
          before: async ({ root }): Promise<void> =>
            await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'src' }),
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect(await pathExists(path.join(outsideOf(root), 'created.txt'))).toBe(false);
            expect(await kindOf(root, 'dangling')).toBe('symlink');
          },
          metadata: { copied: magic0 },
        },
      ),
      toolCase(
        'gates and writes a dangling destination symlink target outside',
        cpTool,
        { destination: 'dangling', sources: ['src'] },
        {
          before: async ({ root, sb }): Promise<void> => {
            await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'made' });
            await expectDenied(
              sb,
              cpTool,
              { destination: 'dangling', sources: ['src'] },
            );
            expect(await pathExists(path.join(outsideOf(root), 'created.txt'))).toBe(false);
          },
          check: async (result, { root }): Promise<void> => {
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
                (request: DeepReadonly<{ action: string; resources: readonly string[] }>): boolean =>
                  request.action === 'fs_cp' && request.resources.includes(target),
              ),
            ).toBe(true);
          },
        },
      ),
    ],
    title: 'cp destination hardening',
  },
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
        before: async ({ root }): Promise<void> =>
          await seed(root, {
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
        before: async ({ root }): Promise<void> => await seed(root, { a: 'safe', b: { hardlink: 'a' } }),
        code: 'invalid',
        input: { destination: 'b', sources: ['a'] },
        name: 'rejects a hard-link alias of the source before writing',
        spec: cpTool,
        verify: sameContents({ a: 'safe', b: 'safe' }),
      },
    ],
    title: 'cp destination hardening',
  },
]);
