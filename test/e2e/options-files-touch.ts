import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  fixture,
  type Table,
} from './options-support.js';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

export const TOUCH_TABLES: readonly Table[] = [
  [
    'touch and truncate cover no-follow, references and no-create',
    async (): Promise<CaseContext> => await fixture({ alpha: '12345', ref: '123' }, async ({ root }): Promise<void> => {
      await fs.symlink('alpha', path.join(root, 'link'));
    }),
    [
      toolCase(
        'touches a symlink without following',
        touchTool,
        { noDereference: true, paths: ['link'] },
        {},
      ),
      toolCase(
        'touches access time from a reference',
        touchTool,
        {
          accessOnly: true,
          paths: ['alpha'],
          reference: 'alpha',
        },
        {},
      ),
      toolCase(
        'touches a partial timestamp',
        touchTool,
        { paths: ['alpha'], timestamp: '01020304' },
        {},
      ),
      toolCase(
        'touches the end-of-century timestamp',
        touchTool,
        { paths: ['alpha'], timestamp: '9912312359' },
        {},
      ),
      toolCase(
        'skips a missing path without create',
        touchTool,
        { noCreate: true, paths: ['missing'] },
        {},
      ),
      toolCase(
        'truncates a symlink without following',
        truncateTool,
        {
          noDereference: true,
          paths: ['alpha'],
          size: '1',
        },
        {},
      ),
      toolCase(
        'truncates to a reference size',
        truncateTool,
        { paths: ['alpha'], reference: 'ref' },
        {},
      ),
      toolCase(
        'skips a missing path without create',
        truncateTool,
        {
          noCreate: true,
          paths: ['missing'],
          size: '1',
        },
        {},
      ),
      toolCase(
        'grows a file by a relative size',
        truncateTool,
        { paths: ['alpha'], size: '+1' },
        {},
      ),
    ],
  ],
];
