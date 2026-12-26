import type * as Procage from 'procage';
import {
  addCommandRoots,
  discoverExternalPaths,
  type PolicyDocument,
} from '../../src/tools/command.js';
import {
  type CaseRun,
  commandSandbox,
  type RunContext,
} from './command-support-cli-runner.js';
import {
  outcome,
  runContext,
  violation,
  writeViolation,
} from './command-support-cli-outcome.js';
import { expect } from 'vitest';
import { withProperty } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';

const sandboxAList: readonly CaseRun[] = [
  async ({ root, sb }: RunContext): Promise<void> => {
    await Promise.resolve();
    const violations: Procage.Violation[] = [
      writeViolation('/home/b'),
      writeViolation('/home/a/x'),
      writeViolation(`${root}/inside`),
      { ...writeViolation(''), target: null },
      writeViolation('family AF_INET'),
      violation('/home/read'),
      { ...violation('/home/exec'), operation: 'process-exec' },
      { ...violation('/home/qname'), operation: 'network-outbound' },
    ];
    const found: string[] = discoverExternalPaths(runContext(sb), outcome({ violations }));
    expect(found.sort()).toEqual(['/home/a/x', '/home/b']);
  },
  async (): Promise<void> => {
    const stderr
      = "EACCES: permission denied, open '/home/a/x'\npath: '/home/err/evil'\nRead-only file system /home/err/ro\n";
    const stdout = "EACCES /home/out/evil\npath: '/home/out/evil'\n";
    const text = { stderr: Buffer.from(stderr), stdout: Buffer.from(stdout) };
    const found: string[] = discoverExternalPaths(runContext(await commandSandbox()), outcome(text));
    expect(found).toEqual([]);
  },
  async (): Promise<void> => {
    const violations: Procage.Violation[] = [
      {
        ...violation('/home/marius/private.example'),
        operation: 'network-outbound',
        pid: ZERO,
        process: 'relay',
      },
      { ...violation('/home/c'), operation: 'file-write-data' },
    ];
    const found: string[] = discoverExternalPaths(runContext(await commandSandbox()), outcome({ violations }));
    expect(found).toEqual(['/home/c']);
  },
  async (): Promise<void> => {
    await Promise.resolve();
    const doc: PolicyDocument = {
      ...{ fs: [], ipc: { ...withProperty('unix_sockets', []) } },
      ...{ net: 'none' },
    };
    addCommandRoots(doc, []);
    expect(doc.fs).toEqual([]);
    addCommandRoots(doc, ['/opt/toolchain', '/opt/toolchain']);
    expect(doc.fs).toEqual([
      { access: 'read', target: { subpath: '/opt/toolchain' } },
      { access: 'exec', target: { subpath: '/opt/toolchain' } },
    ]);
    await Promise.resolve();
  },
];
export const sandboxAHooks = sandboxAList;
