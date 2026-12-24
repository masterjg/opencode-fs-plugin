import * as path from 'node:path';
import {
  booleanOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  filesystemDenial,
  type PreparedTarget,
  proxyDenial,
  type ViolationScenario,
} from './command-relay-support-violation-model.js';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { decodeJsonRows } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { prepareOf } from './command-relay-support-violation-prepare.js';
import type { ViolationLike } from './command-relay-support-violation-state.js';

type ScenarioChecks = ViolationScenario['checks'];
type RequestCheck = NonNullable<ScenarioChecks['request']>;
type Needle = (prepared: DeepReadonly<PreparedTarget>) => string;
type Violations = (target: string) => ViolationLike[];

const needles: Readonly<Record<string, Needle>> = {
  dir: (value: DeepReadonly<PreparedTarget>): string => value.directory ?? '',
  dirStar: (value: DeepReadonly<PreparedTarget>): string => `${value.directory ?? ''}/*`,
  missing: (): string => 'oc-fs-command-missing',
  private: (): string => 'private.example',
};

const makers: Readonly<Record<string, Violations>> = {
  filesystem: (target: string): ViolationLike[] => [filesystemDenial(target)],
  four: (target: string): ViolationLike[] => [
    filesystemDenial(target, 'file-read-data'),
    filesystemDenial(target, 'process-exec'),
    filesystemDenial(target, 'network-outbound'),
    filesystemDenial(target, 'unknown-operation'),
  ],
  proxy: (target: string): ViolationLike[] => [proxyDenial(target)],
  two: (target: string): ViolationLike[] => [
    filesystemDenial(target),
    filesystemDenial(path.join(path.dirname(target), 'second.txt')),
  ],
};

const lookup = function lookup<T>(
  table: Readonly<Record<string, T>>,
  code: string,
  label: string,
): T {
  const found: T | undefined = table[code];
  if (typeof found === 'undefined') {
    throw new TypeError(`unknown ${label}: ${code}`);
  }
  return found;
};

/** Parses and validates an external directory mode. */
const parseExternal = function parseExternal(value: unknown): 'none' | 'directory' {
  const mode: string = stringOf(value, 'external');
  if (mode === 'none') {
    return 'none';
  }
  if (mode === 'directory') {
    return 'directory';
  }
  throw new TypeError('invalid external mode');
};

const numberOf = function numberOf(value: unknown, label: string): number {
  if (typeof value !== 'number') {
    throw new TypeError(`${label} must be a number`);
  }
  return value;
};

const buildRequest = function buildRequest(value: unknown): RequestCheck {
  const record: Record<string, unknown> = recordOf(value, 'request');
  const base: RequestCheck = {
    granted: booleanOf(record.granted, 'granted'),
    needle: lookup(
      needles,
      stringOf(record.needle, 'needle'),
      'needle',
    ),
  };
  return record.exact === true ? { exact: true, ...base } : base;
};

const buildChecks = (value: unknown): ScenarioChecks => {
  const record: Record<string, unknown> = recordOf(value, 'checks');
  const external: 'none' | 'directory' = parseExternal(record.external);
  const calls: number = numberOf(record.calls, 'calls');
  const checks: ScenarioChecks = { calls, external };
  if (record.request !== NO_VALUE) {
    checks.request = buildRequest(record.request);
  }
  if (record.sandboxBlocked === true) {
    checks.sandboxBlocked = true;
  }
  const rawViolation: unknown = record.violation;
  if (rawViolation !== NO_VALUE) {
    const violation: Record<string, unknown> = recordOf(rawViolation, 'violation');
    checks.violation = {
      operation: stringOf(violation.operation, 'operation'),
      target: stringOf(violation.target, 'target'),
    };
  }
  if (typeof record.violationCount === 'number') {
    checks.violationCount = record.violationCount;
  }
  return checks;
};

const scenarioOfRow = function scenarioOfRow(row: unknown): ViolationScenario {
  const tuple: unknown[] = Array.isArray(row) ? row : [];
  return {
    checks: buildChecks(tuple[ONE]),
    name: stringOf(tuple[ZERO], 'name'),
    prepare: async (): Promise<PreparedTarget> => await prepareOf(tuple[TWO]),
    violations: lookup(
      makers,
      stringOf(tuple[THREE], 'violations'),
      'violations',
    ),
  };
};

/** Decodes the violation discovery table rows. */
export const decodeViolationScenarios = function decodeViolationScenarios(text: string): readonly ViolationScenario[] {
  return decodeJsonRows(text).map(scenarioOfRow);
};
