import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import { FindTime as MatchFindTime } from '@/tools/search/find/match/find-time.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { ParseFindReference } from '@/tools/search/find/expressions/parse-find-reference.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';

/**
 * Provides failing identity lookups for reference error tests.
 *
 * @returns The resulting value.
 */
const failingIdentity = (): FileIdentityResolver => ({
  /**
   * Handles the lookup group operation.
   *
   * @returns The resulting value.
   */
  lookupGroup: async (): Promise<string> => await Promise.resolve('group'),

  /**
   * Handles the lookup user operation.
   *
   * @returns The resulting value.
   */
  lookupUser: async (): Promise<string> => await Promise.resolve('user'),

  /**
   * Resolves the gid.
   *
   * @returns The resulting value.
   */
  resolveGid: async (): Promise<number> => await Promise.reject(
    new FsError('group failure', 'access'),
  ),

  /**
   * Resolves the uid.
   *
   * @returns The resulting value.
   */
  resolveUid: async (): Promise<number> => await Promise.reject(new Error('identity failure')),
});

/**
 * Builds a find reference resolver with failing identity lookups.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const resolverFor = (
  fixture: Readonly<{ readonly runtime: Ro<Runtime> }>,
): ParseFindReference => new ParseFindReference({
  identity: failingIdentity(),
  metadata: new RuntimeFileMetadataReader({
    errors: new ErrnoErrorNormalizer(),
    runtime: fixture.runtime,
  }),
  numbers: new NumericStatConverter(),
  regexGroups: new NamedRegexGroups(),
  times: new MatchFindTime((): number => fixture.runtime.now()),
});

/**
 * Shared find reference resolver fixtures.
 */
export const referenceSupport = { resolverFor };
