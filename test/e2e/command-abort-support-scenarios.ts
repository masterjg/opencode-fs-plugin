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
W3siY291bnRzIjp7ImNhZ2VzIjoxLCJjbG9zZWQiOjAsInNwYXducyI6MH0sImVycm9yIjoiaW50ZXJydXB0ZWQiLCJmbGFncyI6
eyJzdGFydEFib3J0cyI6dHJ1ZX0sIm5hbWUiOiJyZWZ1c2VzIHRvIHNwYXduIHdoZW4gdGhlIGFib3J0IGFycml2ZXMgZHVyaW5n
IGNhZ2UgY29uc3RydWN0aW9uIn0seyJjb3VudHMiOnsiY2FnZXMiOjEsInNwYXducyI6MH0sImVycm9yIjoiaW50ZXJydXB0ZWQi
LCJmbGFncyI6eyJzdGFydEFib3J0cyI6dHJ1ZSwic3RhcnRUaHJvd3MiOnRydWV9LCJuYW1lIjoiZG9lcyBub3QgZmFsbCBiYWNr
IHRvIGFuIG9mZmxpbmUgY2hpbGQgd2hlbiBwcm94eSBzZXR1cCBhYm9ydHMgYW5kIGZhaWxzIn0seyJib2R5Ijp7ImV4aXRDb2Rl
IjowLCJuZXR3b3JrIjpmYWxzZSwibmV0d29ya01vZGUiOiJkaXNhYmxlZCJ9LCJjb3VudHMiOnsiY2FnZXMiOjIsImNsb3NlZCI6
MSwic3Bhd25zIjoxfSwiZmxhZ3MiOnsic3RhcnRUaHJvd3MiOnRydWV9LCJuYW1lIjoiZmFsbHMgYmFjayB0byBuZXR3b3JraW5n
IG9mZiB3aGVuIHByb3h5IHNldHVwIGZhaWxzIHdpdGhvdXQgYW4gYWJvcnQifSx7ImJvZHkiOnsiYWJvcnRlZCI6dHJ1ZSwiZXhp
dENvZGUiOjEzMH0sImNvdW50cyI6eyJraWxscyI6MSwic3Bhd25zIjoxfSwiZmxhZ3MiOnsic3Bhd25BYm9ydHMiOnRydWV9LCJu
YW1lIjoia2lsbHMgYSBjaGlsZCB3aGVuIHRoZSBhYm9ydCBhcnJpdmVzIGR1cmluZyBzcGF3biJ9LHsiY291bnRzIjp7ImtpbGxz
IjowfSwiZXJyb3IiOiJpbnRlcnJ1cHRlZCIsImZsYWdzIjp7InNwYXduQWJvcnRzIjp0cnVlLCJzcGF3blRocm93cyI6dHJ1ZX0s
Im5hbWUiOiJmYWlscyBhcyBpbnRlcnJ1cHRlZCB3aGVuIHNwYXduIHJlamVjdHMgYWZ0ZXIgYW4gYWJvcnQifSx7ImJvZHkiOnsi
YWJvcnRlZCI6dHJ1ZSwiZXhpdENvZGUiOjEzMCwidGltZWRPdXQiOmZhbHNlfSwiY291bnRzIjp7ImNsb3NlZCI6MX0sImZsYWdz
Ijp7Im91dHB1dEFib3J0cyI6dHJ1ZSwib3V0cHV0VGhyb3dzIjp0cnVlfSwibmFtZSI6InJlcG9ydHMgYSBjaGlsZCBvdXRwdXQg
ZmFpbHVyZSBhZnRlciBhbiBhYm9ydCBhcyBpbnRlcnJ1cHRlZCJ9LHsiZXJyb3IiOiJ1bnN1cHBvcnRlZCIsImZsYWdzIjp7Im91
dHB1dFRocm93cyI6dHJ1ZX0sIm5hbWUiOiJyZXBvcnRzIGEgY2hpbGQgb3V0cHV0IGZhaWx1cmUgd2l0aG91dCBhbiBhYm9ydCBh
cyB1bnN1cHBvcnRlZCIsInBhdHRlcm4iOiJleGVjIGZhaWxlZCJ9LHsiZXJyb3IiOiJ1bnN1cHBvcnRlZCIsImZsYWdzIjp7InNw
YXduVGhyb3dzIjp0cnVlfSwibmFtZSI6InJlcG9ydHMgYSBzcGF3biBmYWlsdXJlIHdoZW4gbm8gYWJvcnQgb2NjdXJyZWQiLCJw
YXR0ZXJuIjoiZXhlYyBzcGF3biBmYWlsZWQifSx7ImNvdW50cyI6eyJjYWdlcyI6MCwiY2xvc2VkIjowLCJraWxscyI6MCwic3Bh
d25zIjowfSwiZXJyb3IiOiJ1bnN1cHBvcnRlZCIsImZsYWdzIjp7ImludmFsaWRQb2xpY3kiOnRydWV9LCJuYW1lIjoicmVqZWN0
cyBhbiBpbnZhbGlkIHByb2Nhc2UgcG9saWN5IGRvY3VtZW50IiwicGF0dGVybiI6IkludmFsaWQgcHJvY2FnZSBwb2xpY3kgZG9j
dW1lbnQifV0=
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
