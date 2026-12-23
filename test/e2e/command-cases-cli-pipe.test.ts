import {
  arrayOf,
  recordOf,
} from '../values.js';
import {
  type CaseRow,
  nodeStage,
  register,
  runPipe,
} from './command-support-cli-runner.js';
import {
  magic0,
  magic1,
  magic2000000,
} from '../magic-numbers.js';
import { expect } from 'vitest';

const ROWS: readonly CaseRow[] = [
  [
    'command',
    'maps a piped non-zero exit to 1',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(sb, { stages: [nodeStage('process.exit(3)'), { tool: 'cat' }] });
      const metadata: Record<string, unknown> = recordOf(result.result.metadata, 'metadata');
      const stages: unknown[] = arrayOf(metadata.stages, 'stages');
      expect(stages).toContainEqual(expect.objectContaining({ exitCode: magic1, tool: 'command' }));
    },
  ],
  [
    'command',
    'applies stdin backpressure in a pipe',
    async ({ sb }): Promise<void> => {
      const result = await runPipe(sb, {
        input: 'x'.repeat(magic2000000),
        stages: [nodeStage('process.stdin.pipe(process.stdout)'), { tool: 'cat' }],
      });
      expect(result.result.stdout.length).toBeGreaterThan(magic0);
    },
  ],
];

register(ROWS);
