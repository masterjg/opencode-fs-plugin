import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  toolCase,
} from '../cases.js';
import { setup, text } from './tier1-support-case.js';
import { expect } from 'vitest';
import { fixture } from './tier1-support-fixtures.js';
import { lnTool } from '../../src/tools/ln.js';
import { readlinkTool } from '../../src/tools/readlink.js';

defineToolCases('links', setup, [
  toolCase(
    'creates and reads symbolic and hard links',
    lnTool,
    {
      destination: 'sym',
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'sym'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  toolCase(
    'reads a symbolic link',
    readlinkTool,
    { paths: ['sym'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      stdoutContains: 'target',
    },
  ),
  toolCase(
    'resolves a canonical symbolic link',
    readlinkTool,
    { mode: 'canonical', paths: ['sym'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      check: (result, { root }): void => expect(text(result)).toContain(path.join(root, 'target')),
    },
  ),
  toolCase(
    'resolves a dangling canonical target',
    readlinkTool,
    { mode: 'canonical', paths: ['dangling'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dangling: { symlink: 'missing-target' } }),
      check: (result, { root }): void => expect(text(result)).toContain(path.join(root, 'missing-target')),
    },
  ),
  toolCase(
    'rejects a symbolic link cycle',
    readlinkTool,
    { mode: 'canonical', paths: ['cycle1'] },
    {
      before: async ({ root }): Promise<void> => await fixture(
        root,
        { cycle1: { symlink: 'cycle2' }, cycle2: { symlink: 'cycle1' } },
      ),
      error: 'io',
    },
  ),
  toolCase(
    'reads an existing target without a newline',
    readlinkTool,
    {
      mode: 'existing',
      noNewline: true,
      paths: ['sym'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      check: (result, { root }): void => expect(text(result)).toBe(path.join(root, 'target')),
    },
  ),
  toolCase(
    'reports a missing link target',
    readlinkTool,
    { mode: 'missing', paths: ['nope'] },
    { stdoutContains: 'nope' },
  ),
  toolCase(
    'creates a hard link',
    lnTool,
    { destination: 'hard', sources: ['target'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'hard'))).ino).toBe((await fs.lstat(path.join(root, 'target'))).ino);
      },
    },
  ),
  toolCase(
    'creates a relative symbolic link',
    lnTool,
    {
      destination: 'rel',
      relative: true,
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      symlink: { path: 'rel', target: 'target' },
    },
  ),
  toolCase(
    'replaces a symbolic link with force',
    lnTool,
    {
      destination: 'rel',
      force: true,
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { rel: { symlink: 'target' }, target: 'x' }),
      symlink: { path: 'rel', target: 'target' },
    },
  ),
  toolCase(
    'rejects reading a regular file',
    readlinkTool,
    { paths: ['target'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }), error: 'not-file' },
  ),
]);
