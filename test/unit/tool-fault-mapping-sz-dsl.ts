import {
  fileFaultRow,
  harness,
  type Row,
} from './tool-fault-mapping-harness.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { findmntTool } from '../../src/tools/findmnt.js';
import { statTool } from '../../src/tools/stat.js';
import { syncTool } from '../../src/tools/sync.js';
import { unzipTool } from '../../src/tools/zip.js';

export const DSL_GROUPS: readonly (readonly [string, readonly Row[]])[] = [
  [
    's-z tool fault coverage',
    [
      fileFaultRow('maps a sync open failure', syncTool, { paths: ['sync.txt'] }, 'sync.txt', {
        code: 'EACCES',
        op: 'open',
        path: 'sync.txt',
      }),
      [
        'falls back to the root mount when mountinfo is unreadable',
        statTool,
        { format: '%m', paths: ['mount.txt'] },
        {
          before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
            await harness.put(root, 'mount.txt');
            harness.add({
              code: 'EACCES',
              op: 'readFile',
              path: '/proc/self/mountinfo',
            });
          },
          stdoutEquals: '/',
        },
      ],
      fileFaultRow(
        'maps a statfs failure to an access error',
        statTool,
        { filesystem: true, paths: ['space.txt'] },
        'space.txt',
        {
          code: 'EACCES',
          op: 'statfs',
          path: 'space.txt',
        },
      ),
      [
        'maps an unreadable zip archive',
        unzipTool,
        { archive: 'broken.zip', mode: 'list' },
        {
          before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
            harness.add({
              code: 'EACCES',
              op: 'readFile',
              path: 'broken.zip',
            });
            await harness.put(root, 'broken.zip');
          },
          error: 'access',
        },
      ],
      [
        'maps a mountinfo read failure',
        findmntTool,
        {},
        'io',
        (): void => {
          harness.add({
            code: 'EIO',
            op: 'readFile',
            path: '/proc/self/mountinfo',
          });
        },
      ],
    ],
  ],
];
