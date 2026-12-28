import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BuildFindPatterns } from '@/tools/find/build-find-patterns.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { MatchFindTime } from '@/tools/find/match-find-time.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ParseFindReference } from '@/tools/find/parse-find-reference.js';
import { ResolveFindTrashPath } from '@/tools/find/resolve-find-trash-path.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';

const failingIdentity = (): FileIdentityResolver => ({
  lookupGroup: async (): Promise<string> => await Promise.resolve('group'),
  lookupUser: async (): Promise<string> => await Promise.resolve('user'),
  resolveGid: async (): Promise<number> => await Promise.reject(
    new FsError('group failure', 'access'),
  ),
  resolveUid: async (): Promise<number> => await Promise.reject(new Error('identity failure')),
});

type ResolverFixture = Readonly<{ readonly ctx: Ro<RunContext>; readonly runtime: Ro<Runtime> }>;

/** Builds a find reference resolver for one fixture. */
const resolverFor = (fixture: ResolverFixture): ParseFindReference => new ParseFindReference({
  identity: failingIdentity(),
  metadata: new RuntimeFileMetadataReader({
    errors: new ErrnoErrorNormalizer(),
    runtime: fixture.runtime,
  }),
  numbers: new NumericStatConverter(),
  regexGroups: new NamedRegexGroups(),
  times: new MatchFindTime(() => fixture.runtime.now()),
});

it('propagates unexpected identity lookup failures through references', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const references = resolverFor(fixture);
    const patterns = new BuildFindPatterns().build({});
    await expect(references.resolve(
      fixture.ctx,
      { user: 'name' },
      patterns,
    ))
      .rejects.toThrow('identity failure');
    await expect(references.resolve(
      fixture.ctx,
      { group: 'name' },
      patterns,
    ))
      .rejects.toMatchObject({ code: 'access' });
  });
});

it('falls back to HOME and runtime homedir for trash paths', async (): Promise<void> => {
  const resolver = new ResolveFindTrashPath();
  await findSupport.withFixture((fixture): void => {
    const home = path.join(path.dirname(fixture.root), 'home');
    const expected = path.join(
      home,
      '.local',
      'share',
      'Trash',
    );
    expect(resolver.resolveRoot(fixture.runtime)).toBe(expected);
  }, {
    env: (base: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
      ['HOME', path.join(path.dirname(base), 'home')],
    ]),
  });
  await findSupport.withFixture((fixture): void => {
    const trashPath = path.join(
      fixture.runtime.homedir(),
      '.local',
      'share',
      'Trash',
    );
    expect(resolver.resolveRoot(fixture.runtime)).toBe(trashPath);
  }, { env: (): Readonly<Record<string, string | undefined>> => ({}) });
});
