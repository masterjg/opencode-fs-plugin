import {
  type Live,
  LIVE_CHECKS,
  liveCase,
  livePid,
  type Suite,
} from './batch1-process-support.js';
import {
  magic0,
  magic1,
  magic999999,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import {
  expect,
} from 'vitest';
import { killTool } from '../../src/tools/kill.js';
import { pgrepTool } from '../../src/tools/pgrep.js';
import type { RunSpecResult } from '../helpers.js';

const UID: string = String(process.getuid?.() ?? magic0);

/** Process suite rows for pgrep and kill. */
export const SUITE_PGREP: readonly Suite[] = [
  {
    cases: [
      liveCase('finds processes by command line', [
        {
          check: LIVE_CHECKS.found,
          input: { full: true, pattern: 'sleep 60' },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(Number(result.result.stdout.toString().trim())).toBeGreaterThanOrEqual(magic1);
          },
          input: {
            count: true,
            full: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { metadata: { matched: magic1 } },
          input: {
            full: true,
            newest: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { metadata: { matched: magic1 } },
          input: {
            full: true,
            oldest: true,
            pattern: 'sleep 60',
          },
          spec: pgrepTool,
        },
        {
          expect: { stdoutContains: ' ' },
          input: {
            delimiter: ' ',
            full: true,
            pattern: 'sleep',
          },
          spec: pgrepTool,
        },
        {
          check: LIVE_CHECKS.found,
          input: {
            full: true,
            ignoreCase: true,
            pattern: 'SLEEP 60',
          },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.metadata.matched).toBeGreaterThanOrEqual(magic1);
          },
          input: {
            full: true,
            pattern: 'sleep 60',
            user: UID,
          },
          spec: pgrepTool,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.exitCode).toBe(magic1);
          },
          input: { pattern: 'definitely-not-running-xyz' },
          spec: pgrepTool,
        },
        {
          code: 'invalid',
          input: { pattern: '[' },
          spec: pgrepTool,
        },
        {
          code: 'invalid',
          input: {
            newest: true,
            oldest: true,
            pattern: 'x',
          },
          spec: pgrepTool,
        },
      ]),
      liveCase('supports dry runs and real signals', [
        {
          check: LIVE_CHECKS.dry,
          input: (live: DeepReadonly<Live>): { dryRun: boolean; pids: number[] } => ({
            dryRun: true,
            pids: [livePid(live)],
          }),
          spec: killTool,
        },
        {
          check: LIVE_CHECKS.terminated,
          input: (live: DeepReadonly<Live>): { pids: number[]; signal: string } => ({
            pids: [livePid(live)],
            signal: 'TERM',
          }),
          spec: killTool,
        },
        {
          code: 'not-found',
          input: { pids: [magic999999] },
          spec: killTool,
        },
        {
          code: '*',
          input: { pids: [magic1] },
          spec: killTool,
        },
      ]),
    ],
    title: 'pgrep and kill',
  },
];
