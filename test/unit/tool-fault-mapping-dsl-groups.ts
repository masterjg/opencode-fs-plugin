import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Row,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic0x1234,
  magic1,
  magic200,
  magic3,
  magic302,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import { cpTool } from '../../src/tools/cp.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { dfTool } from '../../src/tools/df.js';
import { findTool } from '../../src/tools/find.js';

type FaultRowGroup = readonly [string, readonly Row[]];

export const DSL_GROUPS: readonly FaultRowGroup[] = [
  [
    'injected tool faults',
    [
      [
        'maps a destination lstat failure while planning a copy',
        cpTool,
        { destination: 'missing.txt', sources: ['source.txt'] },
        'access',
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
          await harness.put(root, 'source.txt');
          harness.add({
            code: 'EACCES',
            op: 'lstat',
            path: path.join(root, 'missing.txt'),
            skip: magic1,
          });
        },
      ],
      [
        'cancels a redirect body and buffers a Buffer chunk',
        curlTool,
        { url: 'http://example.invalid/start' },
        {
          before: (): void => {
            harness.queue(
              magic302,
              new Headers({ location: 'http://example.invalid/next' }),
              harness.cancelBody([Buffer.from('x')]),
            );
            harness.queue(
              magic200,
              new Headers(),
              harness.body([Buffer.from('done')]),
            );
          },
          metadata: { status: magic200 },
          stdoutEquals: 'done',
        },
      ],
      [
        'maps a destination lstat failure while checking inodes',
        cpTool,
        { destination: 'target.txt', sources: ['source.txt'] },
        'access',
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
          await harness.put(
            root,
            'source.txt',
            'source',
          );
          await harness.put(
            root,
            'target.txt',
            'target',
          );
          harness.add({
            code: 'EACCES',
            op: 'lstat',
            path: path.join(root, 'target.txt'),
            skip: magic3,
          });
        },
      ],
      [
        'renders an unknown filesystem type by its numeric magic',
        findTool,
        { fstype: '0x1234', paths: ['.'] },
        { metadata: { found: magic1 } },
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
          await harness.put(
            root,
            'a',
            'a',
          );
          harness.add({
            op: 'statfs',
            path: root,
            value: harness.statfs(
              magic0x1234,
              magic1,
              magic1,
            ),
          });
        },
      ],
      [
        'maps a statfs failure to an access error',
        dfTool,
        { paths: ['.'] },
        {
          before: ({ root }: DeepReadonly<CaseContext>): void => {
            harness.add({
              code: 'EACCES',
              op: 'statfs',
              path: root,
            });
          },
          error: 'access',
        },
      ],
      [
        'treats an unreadable symlink target as empty for -lname',
        findTool,
        { lname: 'target', paths: ['.'] },
        { metadata: { found: magic0 } },
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
          await fs.symlink('target', path.join(root, 'link'));
          harness.add({
            code: 'EACCES',
            op: 'readlink',
            path: path.join(root, 'link'),
          });
        },
      ],
      [
        'treats an unreadable symlink target as empty for -printf %l',
        findTool,
        { paths: ['.'], printf: '%l\n' },
        {
          before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
            await fs.symlink('target', path.join(root, 'link'));
            harness.add({
              code: 'EACCES',
              op: 'readlink',
              path: path.join(root, 'link'),
            });
          },
          stdoutEquals: '\n',
        },
      ],
    ],
  ],
];
