import type { EnvFileParser } from './env-file-parser.js';
import type { EnvFileTextReader } from './env-file-text-reader.js';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Collaborators required by the runtime env-file loader. */
export interface EnvFileLoaderDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly parser: Ro<EnvFileParser>;
  readonly runtime: Ro<Runtime>;
  readonly textReader: Ro<EnvFileTextReader>;
}
