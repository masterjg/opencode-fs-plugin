import {
  type Probe,
  probeFor,
  type ProbeOutput,
  probeText,
} from './batch1-system-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findmntTool } from '../../src/tools/findmnt.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { mv } from '../magic-numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

interface QuietInput { paths: string[]; quiet: boolean }

const mountProbe = probeFor('mounts', findmntTool);
const mountpointProbe = probeFor('mountpoint', mountpointTool);
const rootOnly = (sb: DeepReadonly<Sandbox>): { paths: string[] } => ({ paths: [sb.root] });
const rootQuiet = (sb: DeepReadonly<Sandbox>): QuietInput => ({ paths: [sb.root], quiet: true });

const notMount = (result: ProbeOutput): void => {
  expect(result.result.exitCode).toBe(mv('magic1'));
  expect(probeText(result)).toContain('is not a mountpoint');
};
const quiet = (result: ProbeOutput): void => {
  expect(probeText(result)).toBe('');
  expect(result.result.exitCode === mv('magic1')).toBe(true);
};
const hasMounts = function hasMounts(result: ProbeOutput): void {
  expect(result.result.metadata.mounts).toBeGreaterThan(mv('magic0'));
};

/** Probe rows for mounts and mountpoint. */
export const ROWS_B: readonly Probe[] = [
  mountProbe({ noHeader: true }, hasMounts),
  mountProbe({ noHeader: true, paths: ['/'] }, (row): void => expect(probeText(row)).toContain('/')),
  mountProbe({ fsType: 'proc', noHeader: true }, hasMounts),
  mountProbe({ fsType: 'definitely-not-a-fs', noHeader: true }, (row): void => expect(probeText(row)).toBe('')),
  mountpointProbe({ paths: ['/'] }, (row): void => expect(probeText(row)).toContain('/ is a mountpoint')),
  mountpointProbe(rootOnly, notMount),
  mountpointProbe(rootQuiet, quiet),
  mountpointProbe({ paths: ['missing'] }, 'not-found'),
];
