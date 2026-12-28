import type { AnyTool } from '../contracts/any-tool.js';

import { MutableSchemaParameterCopier } from './mutable-schema-parameter-copier.js';
import type { Ro } from '../support/readonly/ro.js';

/** Copies tool specifications while replacing schemas with mutable deep copies. */
export class SchemaRefreshingToolCopier {
  private readonly copier: MutableSchemaParameterCopier;

  public constructor(copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier()) {
    this.copier = copier;
  }

  public copy(tool: Ro<AnyTool>): AnyTool {
    return {
      ...tool,
      schema: this.copier.copy(tool.schema),
    };
  }
}
