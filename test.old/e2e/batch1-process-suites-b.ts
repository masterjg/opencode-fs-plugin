import {
  type Live,
  LIVE_CHECKS,
  liveCase,
  livePid,
  type Step,
  type Suite,
} from './batch1-process-support.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { killTool } from '../../src/tools/kill.js';
import { NUMBER_999999 } from '../numbers.js';
import { pgrepTool } from '../../src/tools/pgrep.js';
import type { RunSpecResult } from '../helpers.js';

const UID: string = String(process.getuid?.() ?? ZERO);
type StepExtra = DeepReadonly<Omit<Step, 'input' | 'spec'>>;

const stepFor = function stepFor(
  spec: AnySpec,
): (input: unknown, extra: StepExtra) => Step {
  return (input: unknown, extra: StepExtra): Step => ({
    ...extra,
    input,
    spec,
  });
};
const pgrepRun = stepFor(pgrepTool);
const killRun = stepFor(killTool);
const dryInput = (live: DeepReadonly<Live>): { dryRun: boolean; pids: number[] } => ({
  dryRun: true,
  pids: [livePid(live)],
});
const termInput = (live: DeepReadonly<Live>): { pids: number[]; signal: string } => ({
  pids: [livePid(live)],
  signal: 'TERM',
});
const matchedBoth: StepExtra = { expect: { metadata: { matched: ONE } } };

/** Process suite rows for pgrep and kill. */
export const SUITE_PGREP: readonly Suite[] = [
  {
    cases: [
      liveCase('finds processes by command line', [
        pgrepRun({ full: true, pattern: 'sleep 60' }, { check: LIVE_CHECKS.found }),
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(Number(result.result.stdout.toString().trim())).toBeGreaterThanOrEqual(ONE);
          },
          input: { ...{ count: true, full: true }, pattern: 'sleep 60' },
          spec: pgrepTool,
        },
        pgrepRun({ ...{ full: true, newest: true }, pattern: 'sleep 60' }, matchedBoth),
        pgrepRun({ ...{ full: true, oldest: true }, pattern: 'sleep 60' }, matchedBoth),
        pgrepRun({ ...{ delimiter: ' ', full: true }, pattern: 'sleep' }, { expect: { stdoutContains: ' ' } }),
        pgrepRun({ ...{ full: true, ignoreCase: true }, pattern: 'SLEEP 60' }, { check: LIVE_CHECKS.found }),
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.metadata.matched).toBeGreaterThanOrEqual(ONE);
          },
          input: { ...{ full: true, pattern: 'sleep 60' }, user: UID },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.exitCode).toBe(ONE);
          },
          input: { pattern: 'definitely-not-running-xyz' },
          spec: pgrepTool,
        },
        pgrepRun({ pattern: '[' }, { code: 'invalid' }),
        pgrepRun({ ...{ newest: true, oldest: true }, pattern: 'x' }, { code: 'invalid' }),
      ]),
      liveCase('supports dry runs and real signals', [
        killRun(dryInput, { check: LIVE_CHECKS.dry }),
        killRun(termInput, { check: LIVE_CHECKS.terminated }),
        killRun({ pids: [NUMBER_999999] }, { code: 'not-found' }),
        killRun({ pids: [ONE] }, { code: '*' }),
      ]),
    ],
    title: 'pgrep and kill',
  },
];
