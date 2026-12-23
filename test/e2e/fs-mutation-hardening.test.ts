import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { type CaseContext, toolCase } from '../cases.js';
import {
  expectDenied,
  expectRequested,
} from './fs-mutation-support-asserts.js';
import {
  kindOf,
  outsideOf,
  read,
  seed,
} from './fs-mutation-support-fixtures.js';
import {
  namedKey131,
  namedKey96,
} from '../named-keys.js';
import { pathExists, runSpec } from '../helpers.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineTableGroups } from './fs-mutation-support-tables.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import {
  magic0,
} from '../magic-numbers.js';
aroundEach(installMutationRuntime);

const seedDanglingOutside = async (root: string): Promise<void> => {
  await seed(root, { dangling: { symlink: path.join(outsideOf(root), 'created.txt') }, src: 'src' });
};

type RequestShape = DeepReadonly<{ action: string; resources: readonly string[] }>;

const isCpRequest = (request: RequestShape, target: string): boolean => request.action === 'fs_cp'
  && request.resources.includes(target);

defineTableGroups([
  {
    cases: [
      toolCase(
        'follows an internal destination symlink without replacing the link',
        cpTool,
        { destination: 'link', sources: ['src'] },
        {
          before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seed(root, {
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
          before: async ({ root }): Promise<void> => await seed(root, {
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
          before: async ({ root }): Promise<void> => await seedDanglingOutside(root),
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
                (request: RequestShape): boolean => isCpRequest(request, target),
              ),
            ).toBe(true);
          },
        },
      ),
    ],
    title: 'cp destination hardening',
  },
]);
