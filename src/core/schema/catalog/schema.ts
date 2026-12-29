import type { Document as CatalogDocument } from '@/core/schema/catalog/document.js';
import type { NodeData as CatalogNodeData } from '@/core/schema/catalog/node-data.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';
import type { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema provider built from a JSON tool schema document. */
export class Schema {
  public readonly schema: TSchema;

  private readonly builder: Ro<TypeBoxSchemaBuilder>;

  private readonly document: CatalogDocument;

  private readonly mode: PipeMode;

  public constructor(document: Ro<CatalogDocument>, builder: Ro<TypeBoxSchemaBuilder>) {
    this.builder = builder;
    this.document = document;
    this.mode = Schema.pipeMode(document.pipeable);
    this.schema = this.buildNode(document.schema);
  }

  public get description(): string {
    return this.document.description;
  }

  public get mutates(): boolean {
    return this.document.mutates;
  }

  public get name(): string {
    return this.document.name;
  }

  public get pipeable(): PipeMode {
    return this.mode;
  }

  private static pipeMode(value: string | boolean): PipeMode {
    if (value === false) {
      return false;
    }
    if (value === 'source' || value === 'filter' || value === 'sink') {
      return value;
    }
    throw new FsError(`Unknown tool pipe mode: ${String(value)}`, 'invalid');
  }

  public build(): TSchema {
    return this.schema;
  }

  private buildArray(node: CatalogNodeData): TSchema {
    if (typeof node.items === 'undefined') {
      throw new FsError('Catalog array schema is missing items.', 'invalid');
    }
    return this.builder.array(this.buildNode(node.items), node.options);
  }

  private buildBranches(node: CatalogNodeData): TSchema[] {
    if (typeof node.anyOf === 'undefined' || node.anyOf.length === CollectionSizes.empty) {
      throw new FsError('Catalog union schema is missing branches.', 'invalid');
    }
    return node.anyOf.map((branch: CatalogNodeData): TSchema => this.buildNode(branch));
  }

  private buildKind(node: CatalogNodeData): TSchema {
    switch (node.kind) {
      case 'String':
        return this.builder.string(node.options);
      case 'Boolean':
        return this.builder.boolean(node.options);
      case 'Integer':
        return this.builder.integer(node.options);
      case 'Unknown':
        return this.builder.unknown(node.options);
      case 'Literal':
        return this.buildLiteral(node);
      case 'Array':
        return this.buildArray(node);
      case 'Object':
        return this.builder.object(this.buildProperties(node), node.options);
      case 'Union':
        return this.builder.union(this.buildBranches(node), node.options);
      case 'Record':
        return this.buildRecord(node);
      default:
        throw new FsError(`Unknown catalog schema kind: ${node.kind}`, 'invalid');
    }
  }

  private buildLiteral(node: CatalogNodeData): TSchema {
    if (typeof node.constValue === 'undefined') {
      throw new FsError('Catalog literal schema is missing constValue.', 'invalid');
    }
    return this.builder.literal(node.constValue, node.options);
  }

  private buildNode(node: CatalogNodeData): TSchema {
    const core: TSchema = this.buildKind(node);
    if (node.optional ?? false) {
      return this.builder.optional(core);
    }
    return core;
  }

  private buildProperties(node: CatalogNodeData): Record<string, TSchema> {
    const properties: Record<string, TSchema> = {};
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      properties[key] = this.buildNode(child);
    }
    return properties;
  }

  private buildRecord(node: CatalogNodeData): TSchema {
    if (typeof node.pattern === 'undefined' || typeof node.value === 'undefined') {
      throw new FsError('Catalog record schema is missing pattern or value.', 'invalid');
    }
    return this.builder.record(
      node.pattern,
      this.buildNode(node.value),
      node.options,
    );
  }
}
