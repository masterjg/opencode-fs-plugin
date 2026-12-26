import {
  RECURSIVE_COPY_FIELD,
  SOURCE_ALIAS_FIELD,
  SOURCES_FIELD,
} from '../core/schema-fields.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { ONE } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    archive: schemaOptional(
      schemaBoolean({ description: 'Archive mode (`-a`): recursive, preserve, keep symlinks.' }),
    ),
    dereference: schemaOptional(
      schemaBoolean({ description: 'Follow source symlinks (`-L`); default true.' }),
    ),
    destination: schemaString({ minLength: ONE }),
    force: schemaOptional(schemaBoolean({ description: 'Overwrite existing destinations (`-f`).' })),
    noClobber: schemaOptional(schemaBoolean({ description: 'Never overwrite existing files (`-n`).' })),
    preserve: schemaOptional(schemaBoolean({ description: 'Preserve mode and timestamps (`-p`).' })),
    recursive: RECURSIVE_COPY_FIELD,
    source: SOURCE_ALIAS_FIELD,
    sources: SOURCES_FIELD,
    update: schemaOptional(schemaBoolean({ description: 'Copy only when the source is newer (`-u`).' })),
    verbose: schemaOptional(schemaBoolean({ description: 'Report copied paths (`-v`).' })),
  },
  { additionalProperties: false },
);
