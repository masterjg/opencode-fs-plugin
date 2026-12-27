import type { SchemaOptions, TSchema } from '@sinclair/typebox';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { ToolSchemaProvider } from './tool-schema-provider.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface CatalogNodeData {
  readonly anyOf?: readonly CatalogNodeData[];
  readonly constValue?: string | number | boolean;
  readonly items?: CatalogNodeData;
  readonly kind: string;
  readonly optional?: boolean;
  readonly options?: Readonly<SchemaOptions>;
  readonly pattern?: string;
  readonly properties?: Readonly<Record<string, CatalogNodeData>>;
  readonly value?: CatalogNodeData;
}
