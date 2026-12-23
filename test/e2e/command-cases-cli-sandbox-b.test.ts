import {
  blockedHint,
  filterViolations,
  isSandboxBlocked,
  proxyGapReason,
} from '../../src/tools/command.js';
import {
  capabilityGap,
  outcome,
  violation,
} from './command-support-cli-outcome.js';
import { type CaseRow, register } from './command-support-cli-runner.js';
import { magic0, magic1 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { isPolicyDocument } from '../../src/tools/command-policy.js';
import type { Violation } from '../../src/tools/command-types.js';

const BASE_VIOLATION = {
  deniedBy: 'not-granted',
  kind: 'other',
  message: 'denied',
  operation: 'openat',
  pid: magic1,
  process: 'node',
  repeats: magic1,
};

const filterViolationsTest = (): void => {
  const kept: Violation[] = filterViolations([
    { ...BASE_VIOLATION, target: '/home/user/secret' },
    {
      ...BASE_VIOLATION,
      operation: 'socket',
      target: 'family AF_INET',
    },
    {
      ...BASE_VIOLATION,
      operation: 'network-outbound',
      pid: magic0,
      process: 'relay',
      target: 'Domain("example.org"):443 from 10.10.0.2 (permission denied)',
    },
    { ...BASE_VIOLATION, target: null },
    { ...BASE_VIOLATION, target: 'family AF_NETLINK' },
  ]);
  expect(kept.map((item: DeepReadonly<Violation>): string | null => item.target)).toEqual([
    '/home/user/secret',
    'family AF_INET',
    'Domain("example.org"):443 from 10.10.0.2 (permission denied)',
  ]);
};

type ProcageApi = DeepReadonly<Record<string, unknown>>;

const makeGapError = (
  api: ProcageApi,
  message: string,
  construct: string,
  kind: string,
): unknown => {
  const ctor: unknown = Reflect.get(api, 'CapabilityGapError');
  if (typeof ctor !== 'function') {
    throw new TypeError('missing CapabilityGapError');
  }
  const error: unknown = Reflect.construct(ctor, [message, [capabilityGap(construct, kind)]]);
  return error;
};

const proxyGapReasonTest = (api: ProcageApi): void => {
  expect(proxyGapReason(new Error('x'), api)).toBeUndefined();
  expect(proxyGapReason(new Error('x'), null)).toBeUndefined();
  expect(proxyGapReason(new Error('x'), {})).toBeUndefined();
  const fakeApi: Record<string, unknown> = { ...api };
  Reflect.set(
    fakeApi,
    'CapabilityGapError',
    magic0,
  );
  expect(proxyGapReason(new Error('x'), fakeApi)).toBeUndefined();
  const oddGapError: unknown = makeGapError(
    api,
    'odd gaps',
    'net-proxy',
    'unsupported',
  );
  if (oddGapError instanceof Error) {
    Reflect.set(
      oddGapError,
      'gaps',
      [null, magic0],
    );
  }
  expect(proxyGapReason(oddGapError, api)).toBeUndefined();
};

const proxyGapMessageTest = (api: ProcageApi): void => {
  expect(proxyGapReason(makeGapError(
    api,
    'net-ip',
    'net-ip',
    'unsupported',
  ), api)).toBeUndefined();
  expect(
    proxyGapReason(makeGapError(
      api,
      'capability gaps: net-proxy on tier t2',
      'net-proxy',
      'approximation',
    ), api),
  ).toBe('capability gaps: net-proxy on tier t2');
  expect(proxyGapReason(makeGapError(
    api,
    '',
    'net-proxy',
    'unsupported',
  ), api)).toBe(
    "procage's egress proxy is unavailable on this host",
  );
};

const policyDocumentTest = (): void => {
  expect(isPolicyDocument(null)).toBe(false);
  expect(
    isPolicyDocument({
      fs: [],
      ipc: null,
      net: 'none',
    }),
  ).toBe(false);
};

const ROWS: readonly CaseRow[] = [
  [
    'command sandbox helpers',
    'classifies blocked results',
    async (): Promise<void> => {
      await Promise.resolve();
      expect(isSandboxBlocked(outcome({ violations: [violation('/home/a')] }))).toBe(true);
      expect(isSandboxBlocked(outcome({ exitCode: magic1, stderr: Buffer.from('EACCES') }))).toBe(true);
      expect(isSandboxBlocked(outcome())).toBe(false);
    },
  ],
  [
    'command sandbox helpers',
    'keeps actionable violations only',
    async (): Promise<void> => {
      await Promise.resolve();
      filterViolationsTest();
    },
  ],
  [
    'command sandbox helpers',
    'recognizes only a net-proxy capability gap',
    async (): Promise<void> => {
      const loaded = await import('procage');
      const api: Record<string, unknown> = { ...loaded };
      proxyGapReasonTest(api);
      proxyGapMessageTest(api);
      policyDocumentTest();
    },
  ],
  [
    'command sandbox helpers',
    'explains a blocked run for each network mode',
    async (): Promise<void> => {
      await Promise.resolve();
      expect(blockedHint('proxy')).toMatch(/fs_command_network/u);
      expect(blockedHint('disabled')).toMatch(/Networking is disabled/u);
    },
  ],
];

register(ROWS);
