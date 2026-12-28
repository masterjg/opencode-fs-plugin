import type { BackgroundFlagDetector } from './background/background-flag-detector.js';
import type { BackgroundSchemaDecorator } from './background/background-schema-decorator.js';
import type { BinaryAwareResultRenderer } from './format/binary-aware-result-renderer.js';
import type { ErrorMapper } from './error-mapper.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SchemaParser } from '../contracts/schema-parser.js';

/** Shared collaborators for schema-decorated tool invocation and registration. */
export interface InvocationServices {
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly detector: BackgroundFlagDetector;
  readonly errorMapper: Ro<ErrorMapper>;
  readonly parser: Ro<SchemaParser>;
  readonly renderer: Ro<BinaryAwareResultRenderer>;
}
