import {
  FOUR,
  ONE,
  TWO,
} from '../../src/core/numbers.js';
import { decodeViolationScenarios } from './command-relay-support-violation-table.js';
import type { ViolationScenario } from './command-relay-support-violation-model.js';

const T1: unknown = [
  [
    'reports a path-like proxy target without granting it as a path',
    {
      calls: ONE,
      external: 'none',
      request: { granted: false, needle: 'private' },
      sandboxBlocked: true,
      violation: { operation: 'network-outbound', target: '/home/marius/private.example' },
    },
    { kind: 'private' },
    'proxy',
  ],
  [
    'auto-approves a structured filesystem violation',
    {
      calls: TWO,
      external: 'directory',
      request: {
        exact: true,
        granted: true,
        needle: 'dirStar',
      },
    },
    { kind: 'granted' },
    'filesystem',
  ],
  [
    'deduplicates approvals for two violations in one directory',
    {
      calls: TWO,
      external: 'directory',
      request: {
        exact: true,
        granted: true,
        needle: 'dirStar',
      },
      violationCount: TWO,
    },
    { kind: 'two' },
    'two',
  ],
  [
    'auto-approves the nearest existing ancestor of a structured missing path',
    { calls: TWO, external: 'directory' },
    { kind: 'missing' },
    'filesystem',
  ],
  [
    'skips a structured target whose stat fails',
    {
      calls: ONE,
      external: 'none',
      request: { granted: false, needle: 'dir' },
    },
    { kind: 'dangling' },
    'filesystem',
  ],
  [
    'ignores a structured target whose only ancestor is the filesystem root',
    {
      calls: ONE,
      external: 'none',
      request: { granted: false, needle: 'missing' },
    },
    { kind: 'root' },
    'filesystem',
  ],
  [
    'does not grant write access for read or exec path violations',
    {
      calls: ONE,
      external: 'none',
      request: { granted: false, needle: 'dir' },
      violationCount: FOUR,
    },
    { kind: 'secret' },
    'four',
  ],
];

/** Violation discovery table rows. */
export const VIOLATION_SCENARIOS: readonly ViolationScenario[] = decodeViolationScenarios(T1);
