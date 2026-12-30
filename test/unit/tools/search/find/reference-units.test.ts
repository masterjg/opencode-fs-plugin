import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BuildFindPatterns } from '@/tools/search/find/build-find-patterns.js';
import { referenceSupport as findReferenceSupport } from '@support/tools/search/reference-support.js';
import { support as findSupport } from '@support/tools/search/find/support.js';
import { XdgHomeTrash } from '@/core/fs/trash/xdg-home-trash.js';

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
  await findSupport.withFixture((fixture): void => {
    const resolver = new XdgHomeTrash(fixture.runtime);
    const home = path.join(path.dirname(fixture.root), 'home');
    const expected = path.join(
      home,
      '.local',
      'share',
      'Trash',
    );
    expect(resolver.resolve().root).toBe(expected);
  }, {
    /**
     * Handles the env operation.
     *
     * @param base The base input.
     * @returns The resulting value.
     */
    env: (base: string): Readonly<Record<string, string | undefined>> => Object.fromEntries([
      ['HOME', path.join(path.dirname(base), 'home')],
    ]),
  });
  await findSupport.withFixture((fixture): void => {
    const resolver = new XdgHomeTrash(fixture.runtime);
    const trashPath = path.join(
      fixture.runtime.homedir(),
      '.local',
      'share',
      'Trash',
    );
    expect(resolver.resolve().root).toBe(trashPath);
  }, {
    /**
     * Implements the configured callback.
     *
     * @returns The resulting value.
     */
    env: (): Readonly<Record<string, string | undefined>> => ({}),
  });
});
