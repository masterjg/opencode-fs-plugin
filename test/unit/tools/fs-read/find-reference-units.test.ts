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
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';

it('propagates unexpected identity lookup failures through references', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const identity: FileIdentityResolver = {
      lookupGroup: async (): Promise<string> => await Promise.resolve('group'),
      lookupUser: async (): Promise<string> => await Promise.resolve('user'),
      resolveGid: async (): Promise<number> => await Promise.reject(
        new FsError('group failure', 'access'),
      ),
      resolveUid: async (): Promise<number> => await Promise.reject(new Error('identity failure')),
    };
    const references = new ParseFindReference({
      identity,
      metadata: new RuntimeFileMetadataReader({
        errors: new ErrnoErrorNormalizer(),
        runtime: fixture.runtime,
      }),
      numbers: new NumericStatConverter(),
      regexGroups: new NamedRegexGroups(),
      times: new MatchFindTime(() => fixture.runtime.now()),
    });
    const patterns = new BuildFindPatterns().build({});
    await expect(references.resolve(fixture.ctx, { user: 'name' }, patterns))
      .rejects.toThrow('identity failure');
    await expect(references.resolve(fixture.ctx, { group: 'name' }, patterns))
      .rejects.toMatchObject({ code: 'access' });
  });
});

it('falls back to HOME and runtime homedir for trash paths', async (): Promise<void> => {
  const resolver = new ResolveFindTrashPath();
  await findSupport.withFixture((fixture): void => {
    const root = path.join(path.dirname(fixture.root), 'home', '.local', 'share', 'Trash');
    expect(resolver.resolve(fixture.runtime).root).toBe(root);
  }, { env: (root: string): Readonly<Record<string, string | undefined>> => ({
    HOME: path.join(path.dirname(root), 'home'),
  }) });
  await findSupport.withFixture((fixture): void => {
    const root = path.join(fixture.runtime.homedir(), '.local', 'share', 'Trash');
    expect(resolver.resolve(fixture.runtime).root).toBe(root);
  }, { env: (): Readonly<Record<string, string | undefined>> => ({}) });
});
