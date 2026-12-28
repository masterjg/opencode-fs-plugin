import type { IO } from '@/core/contracts/io.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SchemaParameterCopier } from '@/core/schema/schema-parameter-copier.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSchemaProvider } from './tool-schema-provider.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Tool specification metadata and execution supplied by schema and handler instances. */
export class CatalogTool<I> implements ToolSpec<I> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: PipeMode;

  public readonly schema: TSchema;

  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  private readonly handler: Ro<ToolHandler<I>>;

  public constructor(schema: Ro<ToolSchemaProvider>, handler: Ro<ToolHandler<I>>) {
    this.description = schema.description;
    this.mutates = schema.mutates;
    this.name = schema.name;
    this.pipeable = schema.pipeable;
    this.schema = this.copier.copy(schema.schema);
    this.handler = handler;
  }

  public async run(
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
