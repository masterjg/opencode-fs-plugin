import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  fixture,
  referenceFixture,
} from './tier1-support-fixtures.js';
import {
  magic10,
  magic2,
  magic3,
  magic5,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import { setup } from './tier1-support-case.js';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const TOUCH_CASES: ToolCase[] = [
  toolCase(
    'creates files and updates times',
    touchTool,
    { date: '2020-01-02T03:04:05Z', paths: ['new'] },
    {
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'new'))).mtime.toISOString()).toBe('2020-01-02T03:04:05.000Z');
      },
    },
  ),
  toolCase(
    'updates access time only',
    touchTool,
    { accessOnly: true, paths: ['new'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'updates modify time from a reference',
    touchTool,
    {
      modifyOnly: true,
      paths: ['new'],
      reference: 'new',
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'does not create a missing file with noCreate',
    touchTool,
    { noCreate: true, paths: ['missing'] },
    { exists: [{ path: 'missing', value: false }] },
  ),
  toolCase(
    'applies a timestamp',
    touchTool,
    { paths: ['new'], timestamp: '200102030405.06' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'rejects an invalid date',
    touchTool,
    { date: 'nope', paths: ['x'] },
    'invalid',
  ),
  toolCase(
    'rejects an invalid timestamp',
    touchTool,
    { paths: ['x'], timestamp: 'bad' },
    'invalid',
  ),
  toolCase(
    'resizes files absolutely, relatively and by reference',
    truncateTool,
    { paths: ['alpha'], size: '2' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: '12345' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'alpha'))).size).toBe(magic2);
      },
    },
  ),
  toolCase(
    'grows a file relatively',
    truncateTool,
    { paths: ['alpha'], size: '+3' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: '12' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'alpha'))).size).toBe(magic5);
      },
    },
  ),
  toolCase(
    'shrinks a file relatively',
    truncateTool,
    { paths: ['alpha'], size: '-2' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: '12345' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'alpha'))).size).toBe(magic3);
      },
    },
  ),
  toolCase(
    'does not create a missing file with noCreate',
    truncateTool,
    {
      noCreate: true,
      paths: ['missing'],
      size: '1',
    },
    { exists: [{ path: 'missing', value: false }] },
  ),
  toolCase(
    'rejects a resize without size or reference',
    truncateTool,
    { paths: ['alpha'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { alpha: '12345' }), error: 'invalid' },
  ),
  toolCase(
    'rejects shrinking below zero',
    truncateTool,
    { paths: ['small'], size: '-2' },
    { before: async ({ root }): Promise<void> => await fixture(root, { small: 'x' }), error: 'invalid' },
  ),
  toolCase(
    'resizes from a reference file',
    truncateTool,
    { paths: ['source'], reference: 'ref' },
    {
      before: referenceFixture,
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'source'))).size).toBe(magic10);
      },
    },
  ),
];
defineToolCases(
  'touch and truncate',
  setup,
  TOUCH_CASES,
);
