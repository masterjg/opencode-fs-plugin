import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { ONE } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    check: schemaOptional(schemaBoolean({ description: 'Check whether input is sorted (`-c`).' })),
    checkQuiet: schemaOptional(schemaBoolean({ description: 'Check sortedness without output (`-C`).' })),
    dictionary: schemaOptional(
      schemaBoolean({ description: 'Consider only blanks and alphanumerics (`-d`).' }),
    ),
    field: schemaOptional(schemaInteger({ description: 'Sort by this 1-based field (`-k`).', minimum: ONE })),
    generalNumeric: schemaOptional(
      schemaBoolean({ description: 'Compare general numeric values, including exponents (`-g`).' }),
    ),
    humanNumeric: schemaOptional(
      schemaBoolean({ description: 'Compare human-readable sizes such as 1K, 2M (`-h`).' }),
    ),
    ignoreCase: schemaOptional(schemaBoolean({ description: 'Fold case (`-f`).' })),
    ignoreLeadingBlanks: schemaOptional(schemaBoolean({ description: 'Ignore leading blanks (`-b`).' })),
    ignoreNonPrinting: schemaOptional(
      schemaBoolean({ description: 'Ignore non-printing characters (`-i`).' }),
    ),
    keys: schemaOptional(
      schemaArray(
        schemaString({ minLength: ONE }),
        { description: 'Sort keys in GNU -k syntax, e.g. 2,2n or 1,1 2.2,2.4.' },
      ),
    ),
    numeric: schemaOptional(schemaBoolean({ description: 'Compare numerically (`-n`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to sort. Omit to read stdin.' }),
    ),
    reverse: schemaOptional(schemaBoolean({ description: 'Reverse the result (`-r`).' })),
    separator: schemaOptional(schemaString({ description: 'Field separator (`-t`). Default: whitespace.' })),
    stable: schemaOptional(
      schemaBoolean({ description: 'Disable the last-resort whole-line comparison (`-s`).' }),
    ),
    unique: schemaOptional(schemaBoolean({ description: 'Remove duplicate lines (`-u`).' })),
    version: schemaOptional(schemaBoolean({ description: 'Natural version sort (`-V`).' })),
    zeroTerminated: schemaOptional(schemaBoolean({ description: 'NUL-separated records (`-z`).' })),
  },
  { additionalProperties: false },
);

export type KeySpec = { endChar?: number; endField?: number }
  & { modifiers: Set<string>; startChar?: number }
  & { startField: number };
