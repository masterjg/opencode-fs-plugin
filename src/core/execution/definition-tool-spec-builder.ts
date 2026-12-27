import type { IO } from '../contracts/io.js';
import { MutableSchemaParameterCopier } from '../schema/mutable-schema-parameter-copier.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RunContext } from '../contracts/run-context.js';
import type { SchemaParameterCopier } from '../schema/schema-parameter-copier.js';
import type { ToolHandler } from '../contracts/tool-handler.js';
import type { ToolResult } from '../contracts/tool-result.js';
import type { ToolSpec } from '../contracts/tool-spec.js';
import type { ToolSpecBuilder } from './tool-spec-builder.js';
import type { ToolSpecDefinition } from './tool-spec-definition.js';

/** Builds immutable tool specifications from definitions. */
export class DefinitionToolSpecBuilder implements ToolSpecBuilder {
  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  public build<I>(definition: Ro<ToolSpecDefinition<I>>): ToolSpec<I> {
    const handler: ToolHandler<I> = definition.handler;
    return {
      description: definition.description,
      mutates: definition.mutates,
      name: definition.name,
      pipeable: definition.pipeable,
      run: async (
        ctx: Ro<RunContext>,
        input: Ro<I>,
        io: Ro<IO>,
      ): Promise<ToolResult> => await handler.execute(
        ctx,
        input,
        io,
      ),
      schema: this.copier.copy(definition.schema),
    };
  }
}
