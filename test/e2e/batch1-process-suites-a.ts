import {
  arrayOf,
  jsonOf,
  recordOf,
  stringOf,
} from '../values.js';
import { magic0, magic1 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { psTool } from '../../src/tools/ps.js';
import type { RunSpecResult } from '../helpers.js';
import type { Suite } from './batch1-process-support.js';

const UID: string = String(process.getuid?.() ?? magic0);

/** Process suite rows for ps. */
export const SUITE_PS: readonly Suite[] = [
  {
    cases: [
      {
        name: 'lists the current process as a table and JSON',
        steps: [
          {
            expect: { metadata: { processes: magic1 }, stdoutContains: String(process.pid) },
            input: { noHeader: true, pids: [process.pid] },
            spec: psTool,
          },
          {
            check: (result: DeepReadonly<RunSpecResult<never>>): void => {
              const rows: Record<string, unknown>[] = arrayOf(jsonOf(result.result.stdout.toString()), 'rows').map(
                (entry: unknown): Record<string, unknown> => recordOf(entry, 'row'),
              );
              const first: Record<string, unknown> = recordOf(rows[magic0], 'row');
              expect(first).toMatchObject({ pid: process.pid });
              expect(stringOf(first.command, 'command')).toContain('node');
            },
            input: { format: 'json', pids: [process.pid] },
            spec: psTool,
          },
        ],
      },
      {
        name: 'filters by user and command, sorts and limits',
        steps: [
          {
            expect: { metadata: { processes: magic1 } },
            input: {
              limit: magic1,
              noHeader: true,
              user: UID,
            },
            spec: psTool,
          },
          {
            expect: { metadata: { processes: magic1 } },
            input: {
              command: 'node',
              noHeader: true,
              pids: [process.pid],
            },
            spec: psTool,
          },
          {
            expect: { stdoutContains: String(process.pid) },
            input: {
              noHeader: true,
              pids: [process.pid],
              sortBy: 'rss',
            },
            spec: psTool,
          },
          {
            expect: { stdoutContains: String(process.pid) },
            input: {
              noHeader: true,
              pids: [process.pid],
              sortBy: 'start',
            },
            spec: psTool,
          },
          {
            code: 'invalid',
            input: { command: '[' },
            spec: psTool,
          },
        ],
      },
    ],
    title: 'ps',
  },
];
