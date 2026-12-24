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
import type { CaseRun } from './command-support-cli-runner.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { isPolicyDocument } from '../../src/tools/command-policy.js';
import { mv } from '../magic-numbers.js';
import type { Violation } from '../../src/tools/command-types.js';
const BASE_VIOLATION = {
  deniedBy: 'not-granted',
  kind: 'other',
  message: 'denied',
  operation: 'openat',
  pid: mv('magic1'),
  process: 'node',
  repeats: mv('magic1'),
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
      pid: mv('magic0'),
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
interface GapSpec {
  readonly construct: string;
  readonly kind: string;
  readonly message: string;
}

const makeGapError = (api: ProcageApi, spec: Readonly<GapSpec>): unknown => {
  const ctor: unknown = Reflect.get(api, 'CapabilityGapError');
  if (typeof ctor !== 'function') {
    throw new TypeError('missing CapabilityGapError');
  }
  return Reflect.construct(ctor, [spec.message, [capabilityGap(spec.construct, spec.kind)]]);
};

const proxySpec = function proxySpec(kind: string, message: string): GapSpec {
  return {
    construct: 'net-proxy',
    kind,
    message,
  };
};

const proxyGapReasonTest = (api: ProcageApi): void => {
  expect(proxyGapReason(new Error('x'), api)).toBeUndefined();
  expect(proxyGapReason(new Error('x'), null)).toBeUndefined();
  expect(proxyGapReason(new Error('x'), {})).toBeUndefined();
  const fakeApi: Record<string, unknown> = { ...api };
  Reflect.set(
    fakeApi,
    'CapabilityGapError',
    mv('magic0'),
  );
  expect(proxyGapReason(new Error('x'), fakeApi)).toBeUndefined();
  const oddGapError: unknown = makeGapError(api, proxySpec('unsupported', 'odd gaps'));
  if (oddGapError instanceof Error) {
    Reflect.set(
      oddGapError,
      'gaps',
      [null, mv('magic0')],
    );
  }
  expect(proxyGapReason(oddGapError, api)).toBeUndefined();
};

const proxyGapMessageTest = (api: ProcageApi): void => {
  const netIp: GapSpec = {
    construct: 'net-ip',
    kind: 'unsupported',
    message: 'net-ip',
  };
  expect(proxyGapReason(makeGapError(api, netIp), api)).toBeUndefined();
  const t2Message: string = 'capability gaps: net-proxy on tier t2';
  const t2: unknown = makeGapError(api, proxySpec('approximation', t2Message));
  expect(proxyGapReason(t2, api)).toBe('capability gaps: net-proxy on tier t2');
  const empty: unknown = makeGapError(api, proxySpec('unsupported', ''));
  expect(proxyGapReason(empty, api)).toBe("procage's egress proxy is unavailable on this host");
};

const sandboxBList: readonly CaseRun[] = [
  async function sandboxHook0(): Promise<void> {
    expect(isSandboxBlocked(outcome({ violations: [violation('/home/a')] }))).toBe(true);
    expect(isSandboxBlocked(outcome({ exitCode: mv('magic1'), stderr: Buffer.from('EACCES') }))).toBe(true);
    expect(isSandboxBlocked(outcome())).toBe(false);
    await Promise.resolve();
  },
  async function sandboxHook1(): Promise<void> {
    await Promise.resolve();
    filterViolationsTest();
  },
  async function sandboxHook2(): Promise<void> {
    const loaded = await import('procage');
    const api: Record<string, unknown> = { ...loaded };
    proxyGapReasonTest(api);
    proxyGapMessageTest(api);
    expect(isPolicyDocument(null)).toBe(false);
    expect(isPolicyDocument({
      fs: [],
      ipc: null,
      net: 'none',
    })).toBe(false);
  },
  async function sandboxHook3(): Promise<void> {
    expect(blockedHint('proxy')).toMatch(/fs_command_network/u);
    expect(blockedHint('disabled')).toMatch(/Networking is disabled/u);
    await Promise.resolve();
  },
];
export { sandboxBList as sandboxBHooks };
