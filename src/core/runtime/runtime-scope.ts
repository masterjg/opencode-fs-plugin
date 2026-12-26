import type { Runtime } from './runtime.js';

/** Provides read and scoped-write access to the active runtime boundary. */
export interface RuntimeScope {
  current(): Runtime;
  run<T>(runtime: Runtime, task: () => T): T;
}
