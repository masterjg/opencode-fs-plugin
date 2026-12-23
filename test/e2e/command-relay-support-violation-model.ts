import {
  magic0,
  magic1,
  magic123,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { ViolationLike } from './command-relay-support-violation-state.js';

/** A target prepared by a scenario before the command run. */
export interface PreparedTarget {
  directory?: string;
  target: string;
}

/** Optional permission request assertion for a scenario. */
export interface RequestCheck {
  exact?: boolean;
  granted: boolean;
  needle: (prepared: DeepReadonly<PreparedTarget>) => string;
}

export interface ScenarioChecks {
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
export const proxyDenial: (target: string) => ViolationLike = (target: string): ViolationLike => ({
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
export const filesystemDenial: (target: string, operation?: string) => ViolationLike = (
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

