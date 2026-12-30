import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

/**
 * Creates a canonical path sandbox for a project root.
 */
export interface Factory {
  readonly create: (rawRoot: string) => Promise<Sandbox>;
}
