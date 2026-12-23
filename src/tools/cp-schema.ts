import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TProperties,
  TSchema,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { mutableSchema } from '../core/schema.js';
import { ONE } from '../core/numbers.js';
import type { ToolSpec } from '../core/types.js';
import { typebox } from '../core/typebox.js';

/*
 * Schema field and read-only spec builders. Exporting aliases keeps the
 * Public names stable while sharing one declaration block.
 */
const builders = {
  bool: (description: string): TOptional<TBoolean> => typebox.optional(typebox.boolean({ description })),
  closed: <T extends TProperties>(properties: T): TObject<T> =>
    typebox.object(properties, { additionalProperties: false }),
  int: (description: string, minimum: number, maximum?: number): TOptional<TInteger> =>
    typebox.optional(
      typebox.integer(
        typeof maximum === 'undefined'
          ? { description, minimum }
          : {
            description,
            maximum,
            minimum,
          },
      ),
    ),
  read: <I>(
    name: string,
    description: string,
    schema: DeepReadonly<TSchema>,
    run: ToolSpec<I>['run'],
  ): ToolSpec<I> => ({
    description,
    mutates: false,
    name,
    pipeable: false,
    run,
    schema: mutableSchema(schema),
  }),
  string: (description: string): TOptional<TString> => typebox.optional(typebox.string({ description })),
};
export const flagField = builders.bool;
export const stringField = builders.string;
export const intField = builders.int;
export const closedObject = builders.closed;
export const readTool = builders.read;

/**
 * Builds a tool spec that mutates the filesystem.
 *
 * @param name - Tool name.
 * @param description - Tool description.
 * @param schema - Input schema.
 * @param run - Tool implementation.
 * @param mutates - Whether the tool mutates the filesystem.
 * @returns The tool spec.
 */
export const mutationTool = <I>(
  name: string,
  description: string,
  schema: DeepReadonly<TSchema>,
  run: ToolSpec<I>['run'],
  mutates: boolean = true,
): ToolSpec<I> => ({
  description,
  mutates,
  name,
  pipeable: false,
  run,
  schema: mutableSchema(schema),
});

/** Source and destination fields shared by cp and mv. */
export const transferFields = {
  destination: typebox.string({ minLength: ONE }),
  source: typebox.optional(typebox.string({ description: 'Alias for a single element of `sources`.', minLength: ONE })),
  sources: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE })),
};

/** Overwrite field for cp. */
const overwriteField: TOptional<TBoolean> = flagField('Overwrite existing destinations (`-f`).');
export type Input = Static<typeof inputSchema>;
export const inputSchema: TObject<{
  archive: TOptional<TBoolean>;
  dereference: TOptional<TBoolean>;
  destination: TString;
  force: TOptional<TBoolean>;
  noClobber: TOptional<TBoolean>;
  preserve: TOptional<TBoolean>;
  recursive: TOptional<TBoolean>;
  source: TOptional<TString>;
  sources: TOptional<TArray<TString>>;
  update: TOptional<TBoolean>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  ...transferFields,
  archive: flagField('Archive mode (`-a`): recursive, preserve, keep symlinks.'),
  dereference: flagField('Follow source symlinks (`-L`); default true.'),
  force: overwriteField,
  noClobber: flagField('Never overwrite existing files (`-n`).'),
  preserve: typebox.optional(typebox.boolean({ description: 'Preserve mode and timestamps (`-p`).' })),
  recursive: typebox.optional(typebox.boolean({ description: 'Copy directories recursively (`-r`, `-R`).' })),
  update: flagField('Copy only when the source is newer (`-u`).'),
  verbose: typebox.optional(typebox.boolean({ description: 'Report copied paths (`-v`).' })),
});
