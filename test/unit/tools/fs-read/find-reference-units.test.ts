import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BuildFindPatterns } from '@/tools/find/build-find-patterns.js';
import { findReferenceSupport } from '@support/tools/fs-read/find-reference-support.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { ResolveFindTrashPath } from '@/tools/find/resolve-find-trash-path.js';

it('propagates unexpected identity lookup failures through references', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const references = findReferenceSupport.resolverFor(fixture);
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
