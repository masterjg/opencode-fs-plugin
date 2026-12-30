import type { SchemaDecorator as BackgroundSchemaDecorator } from '@/core/execution/background/schema-decorator.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/**
 * Schema decorator double recording inputs and returning a fixed schema.
 */
export class SchemaDecorator implements BackgroundSchemaDecorator {
  public readonly seen: Ro<TSchema>[] = [];

  private readonly decorated: Ro<TSchema>;

  /**
   * Creates the schema decorator instance.
   *
   * @param decorated The decorated input.
   */
  public constructor(decorated: Ro<TSchema>) {
    this.decorated = decorated;
  }

  /**
   * Handles the decorate operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public decorate(input: Ro<TSchema>): TSchema {
    this.seen.push(input);
    const params: unknown = this.decorated.params;
    const copied: unknown[] = Array.isArray(params)
      ? params.map((item: unknown): unknown => item)
      : [];
    return { ...this.decorated, params: copied };
  }
}
