import type {
  IO,
  RunContext,
  ToolResult,
  ToolSpec,
} from './types.js';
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
import type { DeepReadonly } from './readonly.js';
import { ONE } from './numbers.js';
import { typebox } from './typebox.js';

type ToolMode = 'source' | 'filter' | 'sink';

/**
 * Builds the standard optional `paths` input field.
 * @param description - Field description.
 * @returns The optional path array field.
 */
export const pathsField = function pathsField(description: string): TOptional<TArray<TString>> {
  return typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description }));
};

/**
 * Builds an object schema that rejects unknown fields.
 * @param properties - Schema fields.
 * @returns The closed object schema.
 */
export const closedObject = function closedObject<T extends TProperties>(properties: T): TObject<T> {
  return typebox.object(properties, { additionalProperties: false });
};

/**
 * Builds a schema with only the standard `paths` field.
 * @param description - Field description.
 * @returns The closed path-only schema.
 */
export const pathsSchema = function pathsSchema(description: string): TObject<{ paths: TOptional<TArray<TString>> }> {
  return closedObject({ paths: pathsField(description) });
};

/**
 * Builds an optional boolean field.
 * @param description - Field description.
 * @returns The optional boolean field.
 */
export const boolField = function boolField(description: string): TOptional<TBoolean> {
  return typebox.optional(typebox.boolean({ description }));
};

/**
 * Builds a bounded optional integer field.
 * @param description - Field description.
 * @param minimum - Smallest accepted value.
 * @param maximum - Largest accepted value, when bounded.
 * @returns The optional integer field.
 */
export const intField = function intField(description: string, minimum: number, maximum?: number): TOptional<TInteger> {
  return typebox.optional(
    typebox.integer({
      minimum,
      ...typeof maximum === 'undefined' ? {} : { maximum },
      description,
    }),
  );
};

/**
 * Builds an optional string field.
 * @param description - Field description.
 * @param minLength - Smallest accepted length, when bounded.
 * @returns The optional string field.
 */
export const textField = (description: string, minLength?: number): TOptional<TString> => typebox.optional(
  typebox.string({ ...typeof minLength === 'undefined' ? {} : { minLength }, description }),
);

/**
 * Builds one tool declaration with the shared defaults.
 * @param mode - Pipe mode.
 * @param name - Tool name.
 * @param description - Tool description.
 * @param schema - Input schema.
 * @param run - Tool implementation.
 * @param mutates - Whether the tool mutates files.
 * @returns The tool spec.
 */
export const defineTool = function defineTool<S extends TSchema>(
  ...[
    mode,
    name,
    description,
    schema,
    run,
    mutates = false,
  ]: readonly [
    ToolMode,
    string,
    string,
    S,
    (
      ctx: DeepReadonly<RunContext>,
      input: DeepReadonly<Static<S>>,
      io: DeepReadonly<IO>,
    ) => Promise<ToolResult>,
    boolean?,
  ]
): ToolSpec<Static<S>> {
  return {
    description,
    mutates,
    name,
    pipeable: mode,
    run,
    schema,
  };
};
