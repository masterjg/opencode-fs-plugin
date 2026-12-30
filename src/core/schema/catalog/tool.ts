import type { Schema as CatalogSchema } from '@/core/schema/catalog/schema.js';
import type { IO } from '@/core/contracts/io.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { TSchema } from '@sinclair/typebox';

/**
 * Tool specification metadata and execution supplied by schema and handler instances.
 */
export class Tool<I> implements ToolSpec<I> {
  public readonly description: string;

  public readonly mutates: boolean;

  public readonly name: string;

  public readonly pipeable: PipeMode;

  public readonly schema: TSchema;

  private readonly copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier();

  private readonly handler: Ro<ToolHandler<I>>;

  /**
   * Creates the tool instance.
   *
   * @param schema The schema input.
   * @param handler The handler input.
   */
  public constructor(schema: Ro<CatalogSchema>, handler: Ro<ToolHandler<I>>) {
    this.description = schema.description;
    this.mutates = schema.mutates;
    this.name = schema.name;
    this.pipeable = schema.pipeable;
    this.schema = this.copier.copy(schema.schema);
    this.handler = handler;
  }

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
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
