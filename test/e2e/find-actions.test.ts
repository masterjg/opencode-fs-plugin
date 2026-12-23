import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type {
  CaseContext,
} from '../cases.js';
import { findTool } from '../../src/tools/find.js';
import { setup } from './find-actions-support.js';

describe('find actions', (): void => {
  it('requires recursive for a matched directory', async (): Promise<void> => {
    const { root, sb }: CaseContext = await setup();
    const pending: Promise<RunSpecResult<unknown>> = runSpec(
      findTool,
      {
        action: 'delete',
        name: 'sub',
        paths: ['dir'],
      },
      sb,
    );
    await expect(pending).rejects.toMatchObject({ code: 'not-file' });
    expect(await pathExists(path.join(
      root,
      'dir',
      'sub',
    ))).toBe(true);
  });
});
