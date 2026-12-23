import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  fixture,
  modeBits,
} from './tier1-support-fixtures.js';
import {
  magic0o600,
  magic0o755,
} from '../magic-numbers.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { expect } from 'vitest';
import { namedKey100 } from '../named-keys.js';
import { setup } from './tier1-support-case.js';

defineToolCases('chmod', setup, [
  toolCase(
    'changes modes recursively and by reference',
    chmodTool,
    {
      changes: true,
      mode: '600',
      paths: ['alpha'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'alpha'))).mode)).toBe(magic0o600);
      },
    },
  ),
  toolCase(
    'changes modes recursively',
    chmodTool,
    {
      mode: 'u=rwx,go=rx',
      paths: ['dir'],
      recursive: true,
      verbose: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dir: null, [namedKey100]: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'dir/b'))).mode)).toBe(magic0o755);
      },
    },
  ),
  toolCase(
    'rejects a change without a mode or reference',
    chmodTool,
    { paths: ['alpha'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'x' }), error: 'invalid' },
  ),
  toolCase(
    'rejects an invalid mode',
    chmodTool,
    { mode: 'bad', paths: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'x' }),
      error: 'invalid',
    },
  ),
  toolCase(
    'changes modes by reference',
    chmodTool,
    { paths: ['dir/b'], reference: 'alpha' },
    {
      before: async ({ root }): Promise<void> => {
        await fixture(root, {
          alpha: 'x',
          dir: null,
          [namedKey100]: 'x',
        });
        await fs.chmod(path.join(root, 'alpha'), magic0o600);
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'dir/b'))).mode)).toBe(magic0o600);
      },
    },
  ),
]);
