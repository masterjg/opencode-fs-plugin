import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic1,
  magic123,
  magic2,
  magic4,
} from '../magic-numbers.js';
import { type ViolationLike, violationState } from './command-relay-support-violation-state.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeOutside } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';

/** A target prepared by a scenario before the command run. */
export interface PreparedTarget {
  directory?: string;
  target: string;
}

/** Optional permission request assertion for a scenario. */
interface RequestCheck {
  exact?: boolean;
  granted: boolean;
  needle: (prepared: DeepReadonly<PreparedTarget>) => string;
}

interface ScenarioChecks {
  calls: number;
  external: 'none' | 'directory';
  request?: RequestCheck;
  sandboxBlocked?: boolean;
  violation?: { operation: string; target: string };
  violationCount?: number;
}

/** One violation discovery scenario row. */
export interface ViolationScenario {
  checks: ScenarioChecks;
  name: string;
  prepare: () => Promise<PreparedTarget>;
  violations: (target: string) => ViolationLike[];
}

/** One policy rejection scenario row. */
export interface RejectionScenario {
  arrange: () => void;
  name: string;
  verify?: (calls: DeepReadonly<Record<string, unknown>[]>) => void;
}

/**
 * Builds a proxy denial violation fixture.
 *
 * @param target - Denied target.
 * @returns The fixture.
 */
const proxyDenial: (target: string) => ViolationLike = (target: string): ViolationLike => ({
  deniedBy: 'allowlist',
  message: `proxy denied ${target}`,
  operation: 'network-outbound',
  pid: magic0,
  process: 'proxy',
  repeats: magic1,
  target,
});

/**
 * Builds a filesystem denial violation fixture.
 *
 * @param target - Denied target.
 * @param operation - Denied operation.
 * @returns The fixture.
 */
const filesystemDenial: (target: string, operation?: string) => ViolationLike = (
  target: string,
  operation: string = 'file-write-data',
): ViolationLike => ({
  deniedBy: 'seatbelt',
  message: `node denied ${operation} ${target}`,
  operation,
  pid: magic123,
  process: 'node',
  repeats: magic1,
  target,
});

/** Violation discovery table rows. */
export const VIOLATION_SCENARIOS = [
  {
    checks: {
      calls: magic1,
      external: 'none',
      request: { granted: false, needle: (): string => 'private.example' },
      sandboxBlocked: true,
      violation: { operation: 'network-outbound', target: '/home/marius/private.example' },
    },
    name: 'reports a path-like proxy target without granting it as a path',
    prepare: async (): Promise<PreparedTarget> => {
      await Promise.resolve();
      return { target: '/home/marius/private.example' };
    },
    violations: (target: string): ViolationLike[] => [proxyDenial(target)],
  },
  {
    checks: {
      calls: magic2,
      external: 'directory',
      request: {
        exact: true,
        granted: true,
        needle: (prepared: DeepReadonly<PreparedTarget>): string => `${prepared.directory ?? ''}/*`,
      },
    },
    name: 'auto-approves a structured filesystem violation',
    prepare: async (): Promise<PreparedTarget> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      const file: string = path.join(outside.dir, 'granted.txt');
      await fs.writeFile(file, 'x');
      return { directory: outside.dir, target: file };
    },
    violations: (target: string): ViolationLike[] => [filesystemDenial(target)],
  },
  {
    checks: {
      calls: magic2,
      external: 'directory',
      request: {
        exact: true,
        granted: true,
        needle: (prepared: DeepReadonly<PreparedTarget>): string => `${prepared.directory ?? ''}/*`,
      },
      violationCount: magic2,
    },
    name: 'deduplicates approvals for two violations in one directory',
    prepare: async (): Promise<PreparedTarget> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      const first: string = path.join(outside.dir, 'first.txt');
      const second: string = path.join(outside.dir, 'second.txt');
      await fs.writeFile(first, 'x');
      await fs.writeFile(second, 'y');
      return { directory: outside.dir, target: first };
    },
    violations: (target: string): ViolationLike[] => [
      filesystemDenial(target),
      filesystemDenial(path.join(path.dirname(target), 'second.txt')),
    ],
  },
  {
    checks: { calls: magic2, external: 'directory' },
    name: 'auto-approves the nearest existing ancestor of a structured missing path',
    prepare: async (): Promise<PreparedTarget> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      return { directory: outside.dir, target: path.join(
        outside.dir,
        'missing',
        'nested',
        'file.txt',
      ) };
    },
    violations: (target: string): ViolationLike[] => [filesystemDenial(target)],
  },
  {
    checks: {
      calls: magic1,
      external: 'none',
      request: { granted: false, needle: (prepared: DeepReadonly<PreparedTarget>): string => prepared.directory ?? '' },
    },
    name: 'skips a structured target whose stat fails',
    prepare: async (): Promise<PreparedTarget> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      const link: string = path.join(outside.dir, 'dangling');
      await fs.symlink('missing-target', link);
      return { directory: outside.dir, target: link };
    },
    violations: (target: string): ViolationLike[] => [filesystemDenial(target)],
  },
  {
    checks: {
      calls: magic1,
      external: 'none',
      request: { granted: false, needle: (): string => 'oc-fs-command-missing' },
    },
    name: 'ignores a structured target whose only ancestor is the filesystem root',
    prepare: async (): Promise<PreparedTarget> => {
      await Promise.resolve();
      return { target: `/oc-fs-command-missing-${process.pid}/file.txt` };
    },
    violations: (target: string): ViolationLike[] => [filesystemDenial(target)],
  },
  {
    checks: {
      calls: magic1,
      external: 'none',
      request: { granted: false, needle: (prepared: DeepReadonly<PreparedTarget>): string => prepared.directory ?? '' },
      violationCount: magic4,
    },
    name: 'does not grant write access for read or exec path violations',
    prepare: async (): Promise<PreparedTarget> => {
      const outside: { dir: string; file: string } = await makeOutside();
      runtimeRoots().push(outside.dir);
      return { directory: outside.dir, target: `${outside.dir}/secret.txt` };
    },
    violations: (target: string): ViolationLike[] => [
      filesystemDenial(target, 'file-read-data'),
      filesystemDenial(target, 'process-exec'),
      filesystemDenial(target, 'network-outbound'),
      filesystemDenial(target, 'unknown-operation'),
    ],
  },
] satisfies readonly ViolationScenario[];

/** Policy rejection table rows. */
export const REJECTION_SCENARIOS: readonly RejectionScenario[] = [
  {
    arrange: (): void => {
      violationState().rejectCage = true;
    },
    name: 'surfaces a policy rejection instead of hiding it behind the proxy',
  },
  {
    arrange: (): void => {
      violationState().gapOnFirst = true;
      violationState().rejectCage = true;
    },
    name: 'surfaces a policy rejection on the networking-off fallback too',
    verify: (calls: DeepReadonly<Record<string, unknown>[]>): void => {
      expect(calls).toHaveLength(magic2);
      expect(calls[magic0]).toHaveProperty('decide');
      expect(calls[magic1]).not.toHaveProperty('decide');
    },
  },
];
