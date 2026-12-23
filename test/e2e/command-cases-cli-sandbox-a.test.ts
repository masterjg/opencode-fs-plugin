import type * as Procage from 'procage';
import {
  addCommandRoots,
  discoverExternalPaths,
  type PolicyDocument,
} from '../../src/tools/command.js';
import {
  type CaseRow,
  commandSandbox,
  register,
} from './command-support-cli-runner.js';
import {
  outcome,
  runContext,
  violation,
  writeViolation,
} from './command-support-cli-outcome.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';
import { namedKey165 } from '../named-keys.js';

const ROWS: readonly CaseRow[] = [
  [
    'command sandbox helpers',
    'discovers and filters blocked paths',
    async ({ root, sb }): Promise<void> => {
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
  ],
  [
    'command sandbox helpers',
    'ignores paths printed by the child',
    async (): Promise<void> => {
      const stderr
        = "EACCES: permission denied, open '/home/a/x'\npath: '/home/err/evil'\nRead-only file system /home/err/ro\n";
      const stdout = "EACCES /home/out/evil\npath: '/home/out/evil'\n";
      const found: string[] = discoverExternalPaths(
        runContext(await commandSandbox()),
        outcome({
          stderr: Buffer.from(stderr),
          stdout: Buffer.from(stdout),
        }),
      );
      expect(found).toEqual([]);
    },
  ],
  [
    'command sandbox helpers',
    'never treats a relay denial as a filesystem path',
    async (): Promise<void> => {
      const violations: Procage.Violation[] = [
        {
          ...violation('/home/marius/private.example'),
          operation: 'network-outbound',
          pid: magic0,
          process: 'relay',
        },
        { ...violation('/home/c'), operation: 'file-write-data' },
      ];
      const found: string[] = discoverExternalPaths(runContext(await commandSandbox()), outcome({ violations }));
      expect(found).toEqual(['/home/c']);
    },
  ],
  [
    'command sandbox helpers',
    'grants no implicit roots and only the configured command roots',
    async (): Promise<void> => {
      await Promise.resolve();
      const doc: PolicyDocument = {
        fs: [],
        ipc: { [namedKey165]: [] },
        net: 'none',
      };
      addCommandRoots(doc, []);
      expect(doc.fs).toEqual([]);
      addCommandRoots(doc, ['/opt/toolchain', '/opt/toolchain']);
      expect(doc.fs).toEqual([
        { access: 'read', target: { subpath: '/opt/toolchain' } },
        { access: 'exec', target: { subpath: '/opt/toolchain' } },
      ]);
    },
  ],
];

register(ROWS);
