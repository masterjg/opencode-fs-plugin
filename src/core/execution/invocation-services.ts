import type { BackgroundRequestDetector } from './background/background-request-detector.js';
import type { BackgroundRunner } from './background-runner.js';
import type { BackgroundSchemaDecorator } from './background/background-schema-decorator.js';
import type { ErrorMapper } from './error-mapper.js';
import type { ResultRenderer } from '../contracts/result-renderer.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SchemaParser } from '../contracts/schema-parser.js';

/** Shared collaborators for schema-decorated tool invocation and registration. */
export interface InvocationServices {
  readonly background: Ro<BackgroundRunner>;
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly detector: Ro<BackgroundRequestDetector>;
  readonly errorMapper: Ro<ErrorMapper>;
  readonly parser: Ro<SchemaParser>;
  readonly renderer: Ro<ResultRenderer>;
}
