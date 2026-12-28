import type { CatalogNodeData } from './catalog-node-data.js';

/** Serializable JSON document describing one tool schema and its metadata. */
export interface CatalogDocument {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: string | boolean;
  readonly schema: CatalogNodeData;
}
