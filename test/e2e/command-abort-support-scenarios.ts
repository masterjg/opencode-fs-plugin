import type { AbortCounters, AbortFlags } from './command-abort-support-state.js';
import { isRecord, recordOf } from '../values.js';
import { decodeJsonRows } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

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

const T1: string = `
[{"counts":{"cages":1,"closed":0,"spawns":0},"error":"interrupted","flags":{"startAborts":true},\
"name":"refuses to spawn when the abort arrives during cage construction"},{"counts":{"cages":1,\
"spawns":0},"error":"interrupted","flags":{"startAborts":true,"startThrows":true},"name":"does not fall \
back to an offline child when proxy setup aborts and fails"},{"body":{"exitCode":0,"network":false,\
"networkMode":"disabled"},"counts":{"cages":2,"closed":1,"spawns":1},"flags":{"startThrows":true},\
"name":"falls back to networking off when proxy setup fails without an abort"},{"body":{"aborted":true,\
"exitCode":130},"counts":{"kills":1,"spawns":1},"flags":{"spawnAborts":true},"name":"kills a child when \
the abort arrives during spawn"},{"counts":{"kills":0},"error":"interrupted","flags":{"spawnAborts":true,\
"spawnThrows":true},"name":"fails as interrupted when spawn rejects after an abort"},\
{"body":{"aborted":true,"exitCode":130,"timedOut":false},"counts":{"closed":1},\
"flags":{"outputAborts":true,"outputThrows":true},"name":"reports a child output failure after an abort \
as interrupted"},{"error":"unsupported","flags":{"outputThrows":true},"name":"reports a child output \
failure without an abort as unsupported","pattern":"exec failed"},{"error":"unsupported",\
"flags":{"spawnThrows":true},"name":"reports a spawn failure when no abort occurred","pattern":"exec \
spawn failed"},{"counts":{"cages":0,"closed":0,"kills":0,"spawns":0},"error":"unsupported",\
"flags":{"invalidPolicy":true},"name":"rejects an invalid procase policy document","pattern":"Invalid \
procage policy document"}]
`;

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

export const SCENARIOS: readonly Scenario[] = decodeJsonRows(T1).map((row: unknown): Scenario => {
  if (!isRawScenario(row)) {
    throw new TypeError('invalid scenario row');
  }
  return rebuild(row);
});
