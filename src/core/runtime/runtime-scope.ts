import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from './runtime.js';

/** Provides read and scoped-write access to the active runtime boundary. */
export interface RuntimeScope {
  readonly current: () => Runtime;
  readonly run: <T>(runtime: Ro<Runtime>, task: () => T) => T;
}
