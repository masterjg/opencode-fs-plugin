import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';

/** Schema provider carrying the metadata required for tool specifications. */
export interface ToolSchemaProvider extends SchemaProvider {
  readonly build: () => TSchema;
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
}
