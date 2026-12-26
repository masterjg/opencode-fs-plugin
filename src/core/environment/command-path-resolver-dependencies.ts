import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import type { OptionEntryParser } from './option-entry-parser.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Collaborators required by the trusted command-path resolver. */
export interface CommandPathResolverDependencies {
  readonly entries: Ro<OptionEntryParser>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
