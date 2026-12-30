import type { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import type { SchemaDecorator as BackgroundSchemaDecorator } from '@/core/execution/background/schema-decorator.js';
import type { BinaryAwareResultRenderer } from '@/core/execution/binary-aware-result-renderer.js';
import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SchemaParser } from '@/core/contracts/schema-parser.js';

/**
 * Shared collaborators for schema-decorated tool invocation and registration.
 */
export interface InvocationServices {
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly detector: BackgroundFlagDetector;
  readonly errorMapper: Ro<ErrorMapper>;
  readonly parser: Ro<SchemaParser>;
  readonly renderer: Ro<BinaryAwareResultRenderer>;
}
