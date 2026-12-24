import {
  type Live,
  LIVE_CHECKS,
  liveCase,
  livePid,
  type Step,
  type Suite,
} from './batch1-process-support.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import {
  expect,
} from 'vitest';
import { killTool } from '../../src/tools/kill.js';
import { mv } from '../magic-numbers.js';
import { pgrepTool } from '../../src/tools/pgrep.js';
import type { RunSpecResult } from '../helpers.js';

const UID: string = String(process.getuid?.() ?? mv('magic0'));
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
const matchedBoth: StepExtra = { expect: { metadata: { matched: mv('magic1') } } };

/** Process suite rows for pgrep and kill. */
export const SUITE_PGREP: readonly Suite[] = [
  {
    cases: [
      liveCase('finds processes by command line', [
        pgrepRun({ full: true, pattern: 'sleep 60' }, { check: LIVE_CHECKS.found }),
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(Number(result.result.stdout.toString().trim())).toBeGreaterThanOrEqual(mv('magic1'));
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
            expect(result.result.metadata.matched).toBeGreaterThanOrEqual(mv('magic1'));
          },
          input: { ...{ full: true, pattern: 'sleep 60' }, user: UID },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.exitCode).toBe(mv('magic1'));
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
        killRun({ pids: [mv('magic999999')] }, { code: 'not-found' }),
        killRun({ pids: [mv('magic1')] }, { code: '*' }),
      ]),
    ],
    title: 'pgrep and kill',
  },
];
