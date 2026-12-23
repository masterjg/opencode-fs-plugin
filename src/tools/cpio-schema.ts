import {
  archivePathField,
  archiveTextField,
  closedObject,
} from '../core/archive-util.js';
import { archiveModeField } from '../core/schema-fields.js';
import { ONE } from '../core/numbers.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export const cpioSchema = closedObject({
  archive: archivePathField('Archive path (`-F`).'),
  directory: typebox.optional(typebox.string({ description: 'Base directory for member names or extraction.' })),
  input: archiveTextField('Text data to archive when paths are omitted.'),
  member: typebox.optional(typebox.string({ description: 'Archive member name for stream input.' })),
  members: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description: 'Only these members.' })),
  mode: archiveModeField('Operation (`-o`, `-t`, `-i`).'),
  paths: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description: 'Members to create.' })),
  verbose: typebox.optional(typebox.boolean({ description: 'List processed members (`-v`).' })),
});
export type CpioInput = Static<typeof cpioSchema>;
