import {
  arrayOf,
  jsonOf,
  recordOf,
  stringOf,
} from '../values.js';
import type { Step, Suite } from './batch1-process-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { psTool } from '../../src/tools/ps.js';
import type { RunSpecResult } from '../helpers.js';

const UID: string = String(process.getuid?.() ?? mv('magic0'));
const PID: number = process.pid;
type ReadonlyStep = DeepReadonly<Step>;

const psRun = (input: unknown, expected: ReadonlyStep['expect'] = {}): Step => ({
  expect: expected,
  input,
  spec: psTool,
});
const psSorted = function psSorted(sortBy: string): Step {
  return psRun({ ...{ noHeader: true, pids: [PID] }, sortBy }, { stdoutContains: String(PID) });
};

/** Process suite rows for ps. */
export const SUITE_PS: readonly Suite[] = [
  {
    cases: [
      {
        name: 'lists the current process as a table and JSON',
        steps: [
          psRun(
            { noHeader: true, pids: [PID] },
            { metadata: { processes: mv('magic1') }, stdoutContains: String(PID) },
          ),
          {
            check: (result: DeepReadonly<RunSpecResult<never>>): void => {
              const rows: Record<string, unknown>[] = arrayOf(jsonOf(result.result.stdout.toString()), 'rows').map(
                (entry: unknown): Record<string, unknown> => recordOf(entry, 'row'),
              );
              const first: Record<string, unknown> = recordOf(rows[mv('magic0')], 'row');
              expect(first).toMatchObject({ pid: PID });
              expect(stringOf(first.command, 'command')).toContain('node');
            },
            input: { format: 'json', pids: [PID] },
            spec: psTool,
          },
        ],
      },
      {
        name: 'filters by user and command, sorts and limits',
        steps: [
          psRun({
            limit: mv('magic1'),
            noHeader: true,
            user: UID,
          }, { metadata: { processes: mv('magic1') } }),
          psRun({
            command: 'node',
            noHeader: true,
            pids: [PID],
          }, { metadata: { processes: mv('magic1') } }),
          psSorted('rss'),
          psSorted('start'),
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
