import type { Sandbox } from './sandbox.js';

/** Creates a canonical path sandbox for a project root. */
export interface SandboxFactory {
  readonly create: (rawRoot: string) => Promise<Sandbox>;
}
