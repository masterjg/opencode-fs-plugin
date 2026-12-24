import { ONE, ZERO } from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NUMBER_123 } from '../numbers.js';
import type { ViolationLike } from './command-relay-support-violation-state.js';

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

const violationBase = function violationBase(
  deniedBy: string,
  operation: string,
  pid: number,
  processName: string,
  target: string,
): ViolationLike {
  return {
    deniedBy,
    message: `${processName} denied ${operation} ${target}`,
    operation,
    pid,
    process: processName,
    repeats: ONE,
    target,
  };
};

/** Builds a proxy denial violation fixture. */
export const proxyDenial: (target: string) => ViolationLike = (target: string): ViolationLike => ({ ...violationBase(
  'allowlist',
  'network-outbound',
  ZERO,
  'proxy',
  target,
), message: `proxy denied ${target}` });

/** Builds a filesystem denial violation fixture. */
export const filesystemDenial: (target: string, operation?: string) => ViolationLike = (
  target: string,
  operation: string = 'file-write-data',
): ViolationLike => ({ ...violationBase(
  'seatbelt',
  operation,
  NUMBER_123,
  'node',
  target,
) });

