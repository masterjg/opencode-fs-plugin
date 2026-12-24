import {
  archiveMode,
  MEMBERS_FIELD,
  optionalStringArray,
  VERBOSE_MEMBERS_FIELD,
} from '../core/schema-fields.js';
import {
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { ONE } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';

export type CpioInput = Static<typeof cpioSchema>;
export const cpioSchema = schemaObject(
  {
    archive: schemaString({ description: 'Archive path (`-F`).', minLength: ONE }),
    directory: schemaOptional(schemaString({ description: 'Base directory for member names or extraction.' })),
    input: schemaOptional(schemaString({ description: 'Text data to archive when paths are omitted.' })),
    member: schemaOptional(schemaString({ description: 'Archive member name for stream input.' })),
    members: MEMBERS_FIELD,
    mode: archiveMode('Operation (`-o`, `-t`, `-i`).'),
    paths: optionalStringArray('Members to create.'),
    verbose: VERBOSE_MEMBERS_FIELD,
  },
  { additionalProperties: false },
);

