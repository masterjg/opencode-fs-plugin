import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';

/** Shared writable sandbox fixture fields. */
export interface SandboxFixture<R extends Runtime = TestRuntime> {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly root: string;
  readonly runtime: Ro<R>;
  readonly sandbox: Ro<Sandbox>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}
