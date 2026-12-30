import type { SchemaOptions } from '@sinclair/typebox';

/**
 * Serializable schema tree node stored in JSON tool definitions.
 */
export interface NodeData {
  readonly anyOf?: readonly NodeData[];
  readonly constValue?: string | number | boolean;
  readonly items?: NodeData;
  readonly kind: string;
  readonly optional?: boolean;
  readonly options?: Readonly<SchemaOptions>;
  readonly pattern?: string;
  readonly properties?: Readonly<Record<string, NodeData>>;
  readonly value?: NodeData;
}
