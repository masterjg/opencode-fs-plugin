import type * as Procage from 'procage';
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
      const base = {
        deniedBy: 'not-granted',
        kind: 'other',
        message: 'denied',
        operation: 'openat',
        pid: magic1,
        process: 'node',
        repeats: magic1,
      };
      const kept: Procage.Violation[] = filterViolations([
        { ...base, target: '/home/user/secret' },
        {
          ...base,
          operation: 'socket',
          target: 'family AF_INET',
        },
        {
          ...base,
          operation: 'network-outbound',
          pid: magic0,
          process: 'relay',
          target: 'Domain("example.org"):443 from 10.10.0.2 (permission denied)',
        },
        { ...base, target: null },
        { ...base, target: 'family AF_NETLINK' },
      ]);
      expect(kept.map((item: DeepReadonly<Violation>): string | null => item.target)).toEqual([
        '/home/user/secret',
        'family AF_INET',
        'Domain("example.org"):443 from 10.10.0.2 (permission denied)',
      ]);
    },
  ],
  [
    'command sandbox helpers',
    'recognizes only a net-proxy capability gap',
    async (): Promise<void> => {
      const api: typeof Procage = await import('procage');
      const makeGapError = (message: string, construct: string, kind: string): unknown => {
        const error: unknown = Reflect.construct(api.CapabilityGapError, [message, [capabilityGap(construct, kind)]]);
        return error;
      };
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
      expect(proxyGapReason(makeGapError(
        'net-ip',
        'net-ip',
        'unsupported',
      ), api)).toBeUndefined();
      expect(
        proxyGapReason(makeGapError(
          'capability gaps: net-proxy on tier t2',
          'net-proxy',
          'approximation',
        ), api),
      ).toBe('capability gaps: net-proxy on tier t2');
      expect(proxyGapReason(makeGapError(
        '',
        'net-proxy',
        'unsupported',
      ), api)).toBe(
        "procage's egress proxy is unavailable on this host",
      );
      expect(isPolicyDocument(null)).toBe(false);
      expect(
        isPolicyDocument({
          fs: [],
          ipc: null,
          net: 'none',
        }),
      ).toBe(false);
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
