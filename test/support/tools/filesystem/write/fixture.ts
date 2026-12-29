import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

/** Complete writable fixture with mutation, query, and invocation helpers. */
export interface WriteFixture {
  readonly chmod: (relative: string, mode: number) => Promise<void>;
  readonly ctx: Ro<RunContext>;
  readonly exists: (relative: string) => Promise<boolean>;
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly lstat: (relative: string) => Promise<Stats>;
  readonly mkdir: (relative: string) => Promise<string>;
  readonly permission: Ro<RecordingPermissionGate>;
  readonly read: (relative: string) => Promise<string>;
  readonly readlink: (relative: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly stat: (relative: string) => Promise<Stats>;
  readonly utimes: (
    relative: string,
    atime: Ro<Date>,
    mtime: Ro<Date>,
  ) => Promise<void>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}
