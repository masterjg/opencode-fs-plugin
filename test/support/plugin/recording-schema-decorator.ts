import type { BackgroundSchemaDecorator } from '@/core/execution/background/background-schema-decorator.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/** Schema decorator double recording inputs and returning a fixed schema. */
export class RecordingSchemaDecorator implements BackgroundSchemaDecorator {
  public readonly seen: Ro<TSchema>[] = [];

  private readonly decorated: Ro<TSchema>;

  public constructor(decorated: Ro<TSchema>) {
    this.decorated = decorated;
  }

  public decorate(input: Ro<TSchema>): TSchema {
    this.seen.push(input);
    const params: unknown = this.decorated.params;
    const copied: unknown[] = Array.isArray(params)
      ? params.map((item: unknown): unknown => item)
      : [];
    return { ...this.decorated, params: copied };
  }
}
