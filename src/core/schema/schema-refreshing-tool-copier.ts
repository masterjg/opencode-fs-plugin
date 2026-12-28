import type { AnyTool } from '../contracts/any-tool.js';
import type { AnyToolCopying } from './any-tool-copying.js';
import { MutableSchemaParameterCopier } from './mutable-schema-parameter-copier.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SchemaParameterCopier } from './schema-parameter-copier.js';

/** Copies tool specifications while replacing schemas with mutable deep copies. */
export class SchemaRefreshingToolCopier implements AnyToolCopying {
  private readonly copier: Ro<SchemaParameterCopier>;

  public constructor(copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier()) {
    this.copier = copier;
  }

  public copy(tool: Ro<AnyTool>): AnyTool {
    return {
      ...tool,
      schema: this.copier.copy(tool.schema),
    };
  }
}
