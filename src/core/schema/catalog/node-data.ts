import type { SchemaOptions } from '@sinclair/typebox';

/** Serializable schema tree node stored in JSON tool definitions. */
export interface CatalogNodeData {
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
