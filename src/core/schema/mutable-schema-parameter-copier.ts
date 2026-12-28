import type { Ro } from '../support/readonly/ro.js';

import type { TSchema } from '@sinclair/typebox';

/** Copies schema parameter arrays into fresh mutable schema objects. */
export class MutableSchemaParameterCopier {
  private readonly isArray: typeof Array.isArray = Array.isArray;

  public copy(schema: Ro<TSchema>): TSchema {
    const params: unknown = schema.params;
    const copied: unknown[] = this.isArray(params)
      ? params.map((item: unknown): unknown => item)
      : [];
    return { ...schema, params: copied };
  }
}
