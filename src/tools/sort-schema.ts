import { ONE } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
export const inputSchema = typebox.object(
  {
    check: typebox.optional(typebox.boolean({ description: 'Check whether input is sorted (`-c`).' })),
    checkQuiet: typebox.optional(typebox.boolean({ description: 'Check sortedness without output (`-C`).' })),
    dictionary: typebox.optional(typebox.boolean({ description: 'Consider only blanks and alphanumerics (`-d`).' })),
    field: typebox.optional(typebox.integer({ description: 'Sort by this 1-based field (`-k`).', minimum: ONE })),
    generalNumeric: typebox.optional(
      typebox.boolean({ description: 'Compare general numeric values, including exponents (`-g`).' }),
    ),
    humanNumeric: typebox.optional(
      typebox.boolean({ description: 'Compare human-readable sizes such as 1K, 2M (`-h`).' }),
    ),
    ignoreCase: typebox.optional(typebox.boolean({ description: 'Fold case (`-f`).' })),
    ignoreLeadingBlanks: typebox.optional(typebox.boolean({ description: 'Ignore leading blanks (`-b`).' })),
    ignoreNonPrinting: typebox.optional(typebox.boolean({ description: 'Ignore non-printing characters (`-i`).' })),
    keys: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), {
        description: 'Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4.',
      }),
    ),
    numeric: typebox.optional(typebox.boolean({ description: 'Compare numerically (`-n`).' })),
    paths: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to sort. Omit to read stdin.' }),
    ),
    reverse: typebox.optional(typebox.boolean({ description: 'Reverse the result (`-r`).' })),
    separator: typebox.optional(typebox.string({ description: 'Field separator (`-t`). Default: whitespace.' })),
    stable: typebox.optional(typebox.boolean({ description: 'Disable the last-resort whole-line comparison (`-s`).' })),
    unique: typebox.optional(typebox.boolean({ description: 'Remove duplicate lines (`-u`).' })),
    version: typebox.optional(typebox.boolean({ description: 'Natural version sort (`-V`).' })),
    zeroTerminated: typebox.optional(typebox.boolean({ description: 'NUL-separated records (`-z`).' })),
  },
  { additionalProperties: false },
);
export type Input = Static<typeof inputSchema>;
export interface KeySpec {
  endChar?: number;
  endField?: number;
  modifiers: Set<string>;
  startChar?: number;
  startField: number;
}
