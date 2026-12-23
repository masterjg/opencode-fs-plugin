import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  filesystemDenial,
  type PreparedTarget,
  proxyDenial,
  type ViolationScenario,
} from './command-relay-support-violation-model.js';
import {
  magic1,
  magic2,
  magic4,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeOutside } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { ViolationLike } from './command-relay-support-violation-state.js';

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

