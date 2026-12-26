import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    all: schemaOptional(schemaBoolean({ description: 'Print every file, not just directories (`-a`).' })),
    follow: schemaOptional(schemaBoolean({ description: 'Follow symlinks (`-L`).' })),
    human: schemaOptional(schemaBoolean({ description: 'Human-readable sizes (`-h`).' })),
    maxDepth: schemaOptional(schemaInteger({ description: 'Maximum recursion depth (`-d`).', minimum: ZERO })),
    oneFileSystem: schemaOptional(schemaBoolean({ description: 'Stay on the starting filesystem (`-x`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Paths to measure. Default: [\'.\'].' }),
    ),
    summarize: schemaOptional(schemaBoolean({ description: 'Only print a total per argument (`-s`).' })),
    total: schemaOptional(schemaBoolean({ description: 'Print a grand total (`-c`).' })),
  },
  { additionalProperties: false },
);
