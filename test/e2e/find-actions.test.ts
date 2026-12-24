import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  pathExists,
  runSpec,
} from '../helpers.js';
import { findTool } from '../../src/tools/find.js';
import { makeEntries } from './misc-fixtures.js';
import { namedKey105 } from '../named-keys.js';

describe('find actions', (): void => {
  it('requires recursive for a matched directory', async (): Promise<void> => {
    const { root, sb } = await makeEntries('fs-find-actions-', { [namedKey105]: null });
    await expect(runSpec(
      findTool,
      {
        action: 'delete',
        name: 'sub',
        paths: ['dir'],
      },
      sb,
    )).rejects.toMatchObject({ code: 'not-file' });
    expect(await pathExists(path.join(
      root,
      'dir',
      'sub',
    ))).toBe(true);
  });
});
