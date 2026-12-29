import type { NodeData as CatalogNodeData } from './node-data.js';

/** Serializable JSON document describing one tool schema and its metadata. */
export interface Document {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: string | boolean;
  readonly schema: CatalogNodeData;
}
