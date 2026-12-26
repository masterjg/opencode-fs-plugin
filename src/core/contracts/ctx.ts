import type { Ro } from '../support/readonly/ro.js';
import type { RunContext } from './run-context.js';

/** Shorthand for the deeply readonly per-call tool context. */
export type Ctx = Ro<RunContext>;
