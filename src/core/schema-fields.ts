import {
  schemaArray,
  schemaBoolean,
  schemaLiteral,
  schemaOptional,
  schemaString,
  schemaUnion,
} from './schema-builder.js';
import type {
  TArray,
  TBoolean,
  TLiteral,
  TOptional,
  TString,
  Union as TypeBoxUnion,
} from '@sinclair/typebox';
import { ONE } from './numbers.js';

/** Builds an optional string list field with a required item length. */
export const optionalStringArray = function optionalStringArray(
  description: string,
): TOptional<TArray<TString>> {
  return schemaOptional(schemaArray(schemaString({ minLength: ONE }), { description }));
};

/** Builds a required non-empty string list field. */
const stringArray = function stringArray(): TArray<TString> {
  return schemaArray(schemaString({ minLength: ONE }), { minItems: ONE });
};

/** Builds an optional alias string field. */
const optionalAlias = function optionalAlias(
  description: string,
  minLength: boolean = true,
): TOptional<TString> {
  return schemaOptional(schemaString(minLength ? { description, minLength: ONE } : { description }));
};

/** Builds an optional boolean flag field. */
const optionalFlag = function optionalFlag(description: string): TOptional<TBoolean> {
  return schemaOptional(schemaBoolean({ description }));
};

type ArchiveMode = 'create' | 'list' | 'extract';

/** Builds the shared archive operation selector. */
export const archiveMode = function archiveMode(
  description: string,
): TypeBoxUnion<[
  TLiteral<ArchiveMode>,
  TLiteral<ArchiveMode>,
  TLiteral<ArchiveMode>,
]> {
  return schemaUnion(
    [
      schemaLiteral('create'),
      schemaLiteral('list'),
      schemaLiteral('extract'),
    ],
    { description },
  );
};

/** Required non-empty paths list. */
export const REQUIRED_PATHS_FIELD = stringArray();

/** Optional non-empty paths list without a description. */
export const OPTIONAL_NONEMPTY_PATHS_FIELD = schemaOptional(stringArray());

/** Optional archive member name filter. */
export const MEMBERS_FIELD = optionalStringArray('Only these members.');

/** Optional source alias used by copy-like tools. */
export const SOURCE_ALIAS_FIELD = optionalAlias('Alias for a single element of `sources`.');

/** Optional multi-source list used by copy-like tools. */
export const SOURCES_FIELD = schemaOptional(stringArray());

/** Optional recursive-copy flag. */
export const RECURSIVE_COPY_FIELD = optionalFlag('Copy directories recursively (`-r`, `-R`).');

/** Optional path alias with a non-empty constraint. */
export const PATHS_ALIAS_FIELD = optionalAlias('Alias for a single element of `paths`.');

/** Optional path alias without a length constraint. */
export const PATHS_ALIAS_PLAIN_FIELD = optionalAlias('Alias for a single element of `paths`.', false);

/** Optional paths field for stdin-capable readers. */
export const READ_PATHS_FIELD = optionalStringArray('Files to read. Omit to read stdin.');

/** Optional quiet-headers flag. */
export const QUIET_HEADERS_FIELD = optionalFlag('Never print file headers (`-q`).');

/** Optional verbose-headers flag. */
export const VERBOSE_HEADERS_FIELD = optionalFlag('Always print file headers (`-v`).');

/** Optional output-overwrite flag. */
export const OVERWRITE_OUTPUT_FIELD = optionalFlag('Overwrite existing output (`-f`).');

/** Optional keep-input flag. */
export const KEEP_INPUT_FIELD = optionalFlag('Keep the input file (`-k`).');

/** Optional verbose-members flag. */
export const VERBOSE_MEMBERS_FIELD = optionalFlag('List processed members (`-v`).');
