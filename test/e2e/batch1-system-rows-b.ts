import { magic0, magic1 } from '../magic-numbers.js';
import { type Probe, probe } from './batch1-system-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findmntTool } from '../../src/tools/findmnt.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Probe rows for mounts and mountpoint. */
export const ROWS_B: readonly Probe[] = [
  probe(
    'mounts',
    findmntTool,
    { noHeader: true },
    (renamed15): void => expect(renamed15.result.metadata.mounts).toBeGreaterThan(magic0),
  ),
  probe(
    'mounts',
    findmntTool,
    { noHeader: true, paths: ['/'] },
    (renamed16): void => expect(renamed16.result.stdout.toString()).toContain('/'),
  ),
  probe(
    'mounts',
    findmntTool,
    { fsType: 'proc', noHeader: true },
    (renamed17): void => expect(renamed17.result.metadata.mounts).toBeGreaterThan(magic0),
  ),
  probe(
    'mounts',
    findmntTool,
    { fsType: 'definitely-not-a-fs', noHeader: true },
    (renamed18): void => expect(renamed18.result.stdout.toString()).toBe(''),
  ),
  probe(
    'mountpoint',
    mountpointTool,
    { paths: ['/'] },
    (renamed19): void => expect(renamed19.result.stdout.toString()).toContain('/ is a mountpoint'),
  ),
  probe(
    'mountpoint',
    mountpointTool,
    (sb: DeepReadonly<Sandbox>): { paths: string[] } => ({ paths: [sb.root] }),
    (renamed20): void => {
      expect(renamed20.result.stdout.toString()).toContain('is not a mountpoint');
      expect(renamed20.result.exitCode).toBe(magic1);
    },
  ),
  probe(
    'mountpoint',
    mountpointTool,
    (sb: DeepReadonly<Sandbox>): { paths: string[]; quiet: boolean } => ({ paths: [sb.root], quiet: true }),
    (renamed21): void => {
      expect(renamed21.result.stdout.toString()).toBe('');
      expect(renamed21.result.exitCode).toBe(magic1);
    },
  ),
  probe(
    'mountpoint',
    mountpointTool,
    { paths: ['missing'] },
    'not-found',
  ),
];
