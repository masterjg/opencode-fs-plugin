import { optionalStringArray, PATHS_ALIAS_FIELD } from '../core/schema-fields.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
} from '../core/schema-builder.js';

/** Schema for cat input options. */
export const catInputSchema = schemaObject(
  {
    number: schemaOptional(schemaBoolean({ description: 'Number all output lines (`-n`).' })),
    numberNonBlank: schemaOptional(schemaBoolean({ description: 'Number only non-blank lines (`-b`).' })),
    path: PATHS_ALIAS_FIELD,
    paths: optionalStringArray('Files to concatenate. Omit to read stdin.'),
    showEnds: schemaOptional(schemaBoolean({ description: 'Show line ends as `$` (`-E`).' })),
    showNonPrinting: schemaOptional(schemaBoolean({ description: 'Show non-printing characters (`-v`).' })),
    showTabs: schemaOptional(schemaBoolean({ description: 'Show tabs as `^I` (`-T`).' })),
    squeezeBlank: schemaOptional(schemaBoolean({ description: 'Collapse repeated blank lines (`-s`).' })),
  },
  { additionalProperties: false },
);
