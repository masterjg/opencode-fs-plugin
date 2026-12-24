import type { AbortCounters, AbortFlags } from './command-abort-support-state.js';
import { isRecord, recordOf } from '../values.js';
import {
  NUMBER_130,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { tableRowsOf } from './command-data-tables.js';

interface RejectedRun {
  counts?: AbortCounters;
  error: string;
  flags: AbortFlags;
  name: string;
  pattern?: RegExp;
}

interface RawRejectedRun extends Omit<RejectedRun, 'pattern'> {
  pattern?: string;
}

interface CompletedRun {
  body: Record<string, unknown>;
  counts?: AbortCounters;
  flags: AbortFlags;
  name: string;
}

export type Scenario = RejectedRun | CompletedRun;

type RawScenario = RawRejectedRun | CompletedRun;

const T1: unknown = [
  {
    counts: {
      cages: ONE,
      closed: ZERO,
      spawns: ZERO,
    },
    error: 'interrupted',
    flags: { startAborts: true },
    name: 'refuses to spawn when the abort arrives during cage construction',
  },
  {
    counts: { cages: ONE, spawns: ZERO },
    error: 'interrupted',
    flags: { startAborts: true, startThrows: true },
    name: 'does not fall back to an offline child when proxy setup aborts and fails',
  },
  {
    body: {
      exitCode: ZERO,
      network: false,
      networkMode: 'disabled',
    },
    counts: {
      cages: TWO,
      closed: ONE,
      spawns: ONE,
    },
    flags: { startThrows: true },
    name: 'falls back to networking off when proxy setup fails without an abort',
  },
  {
    body: { aborted: true, exitCode: NUMBER_130 },
    counts: { kills: ONE, spawns: ONE },
    flags: { spawnAborts: true },
    name: 'kills a child when the abort arrives during spawn',
  },
  {
    counts: { kills: ZERO },
    error: 'interrupted',
    flags: { spawnAborts: true, spawnThrows: true },
    name: 'fails as interrupted when spawn rejects after an abort',
  },
  {
    body: {
      aborted: true,
      exitCode: NUMBER_130,
      timedOut: false,
    },
    counts: { closed: ONE },
    flags: { outputAborts: true, outputThrows: true },
    name: 'reports a child output failure after an abort as interrupted',
  },
  {
    error: 'unsupported',
    flags: { outputThrows: true },
    name: 'reports a child output failure without an abort as unsupported',
    pattern: 'exec failed',
  },
  {
    error: 'unsupported',
    flags: { spawnThrows: true },
    name: 'reports a spawn failure when no abort occurred',
    pattern: 'exec spawn failed',
  },
  {
    counts: {
      cages: ZERO,
      closed: ZERO,
      kills: ZERO,
      spawns: ZERO,
    },
    error: 'unsupported',
    flags: { invalidPolicy: true },
    name: 'rejects an invalid procase policy document',
    pattern: 'Invalid procage policy document',
  },
];

const isRawScenario = function isRawScenario(value: unknown): value is RawScenario {
  const record: Record<string, unknown> = recordOf(value, 'scenario');
  return typeof record.name === 'string' && isRecord(record.flags);
};

const rebuild = function rebuild(raw: DeepReadonly<RawScenario>): Scenario {
  const base = { flags: raw.flags, name: raw.name };
  const counts = typeof raw.counts === 'undefined' ? {} : { counts: raw.counts };
  if (!('error' in raw)) {
    return {
      ...base,
      ...counts,
      body: raw.body,
    };
  }
  const pattern: string | undefined = 'pattern' in raw ? raw.pattern : NO_VALUE;
  const found = typeof pattern === 'string' ? { pattern: new RegExp(pattern, 'u') } : {};
  return {
    ...base,
    ...counts,
    error: raw.error,
    ...found,
  };
};

export const SCENARIOS: readonly Scenario[] = tableRowsOf(T1).map((row: unknown): Scenario => {
  if (!isRawScenario(row)) {
    throw new TypeError('invalid scenario row');
  }
  return rebuild(row);
});
