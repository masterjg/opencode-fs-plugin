import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';

/**
 * Summarized permission request output for gate scenario assertions.
 */
export interface Outcome {
  readonly expected: readonly {
    readonly action: string;
    readonly resources: readonly string[];
    readonly save: readonly string[];
  }[];
  readonly name: string;
  readonly raw: readonly PermissionAssertInput[];
  readonly requests: readonly {
    readonly action: string;
    readonly resources: readonly string[];
    readonly save: readonly string[];
  }[];
}
