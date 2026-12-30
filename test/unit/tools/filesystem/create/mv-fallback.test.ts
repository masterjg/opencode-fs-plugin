import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import type { Input as MvInput } from '@/tools/filesystem/create/mv/input.js';
import { MvTool } from '@/tools/filesystem/create/mv-tool.js';
import type { Ro } from '@/core/readonly/ro.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';
import { toolSupport as writeToolSupport } from '@support/tools/filesystem/write/tool-support.js';

interface RejectionCase {
  readonly code: string;
  readonly input: Ro<MvInput>;
}

const CROSS_DEVICE = {
  runtimeOverrides: { rename: errorSupport.failingFs('EXDEV', 'cross device') },
};

const REJECTIONS: readonly Ro<RejectionCase>[] = [
  { code: 'invalid', input: { destination: 'out' } },
  {
    code: 'not-directory',
    input: { destination: 'missing-dir', sources: ['alpha.txt', 'tree'] },
  },
  { code: 'not-found', input: { destination: 'out', source: 'missing.txt' } },
  { code: 'invalid', input: { destination: 'referent.txt', source: 'sym' } },
  { code: 'invalid', input: { destination: 'tree/inside', source: 'tree' } },
  { code: 'invalid', input: { destination: 'alpha.txt', source: 'alpha.txt' } },
];

it('rejects invalid, missing, and self-referential mv requests', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await fixture.write('referent.txt', 'referent');
    await fixture.link('sym', 'referent.txt');
    const mv = writeToolSupport.bind(fixture, new MvTool());
    await Promise.all(REJECTIONS.map(async (item): Promise<void> => {
      await mv.rejects(item.input, item.code);
    }));
  });
});

it('maps non-cross-device rename failures', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await writeToolSupport.bind(fixture, new MvTool()).rejects(
      { destination: 'out.txt', source: 'alpha.txt' },
      'access',
    );
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  }, {
    runtimeOverrides: { rename: errorSupport.failingFs('EACCES', 'rename denied') },
  });
});

it('falls back to copy-then-remove for files across devices', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    const moved = await writeToolSupport.bind(fixture, new MvTool()).invoke({
      destination: 'copied.txt',
      source: 'alpha.txt',
    });
    expect(moved.metadata).toEqual({ moved: CollectionSizes.single });
    expect(await fixture.read('copied.txt')).toBe('alpha');
    expect(await fixture.exists('alpha.txt')).toBe(false);
  }, CROSS_DEVICE);
});

it('falls back to copy-then-remove for directories across devices', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('source');
    await fixture.write('source/file.txt', 'content');
    const moved = await writeToolSupport.bind(fixture, new MvTool()).invoke({
      destination: 'moved-source',
      source: 'source',
    });
    expect(moved.metadata).toEqual({ moved: CollectionSizes.single });
    expect(await fixture.read('moved-source/file.txt')).toBe('content');
    expect(await fixture.exists('source')).toBe(false);
  }, CROSS_DEVICE);
});

it('refuses cross-device fallback onto symlinks', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeToolSupport.seedSymlinkDestination(fixture);
    await writeToolSupport.bind(fixture, new MvTool()).rejects(
      { destination: 'dest-link', source: 'alpha.txt' },
      'invalid',
    );
    expect(await fixture.read('victim.txt')).toBe('victim');
  }, CROSS_DEVICE);
});

it('reports zero-byte fallback copies as cross-device failures', async (): Promise<void> => {
  await writeFixtureSupport.withAlpha(async (fixture): Promise<void> => {
    await writeToolSupport.bind(fixture, new MvTool()).rejects({
      destination: 'dest.txt',
      noClobber: true,
      source: 'alpha.txt',
    }, 'cross-device');
    expect(await fixture.read('alpha.txt')).toBe('alpha');
  }, {
    runtimeOverrides: {
      /**
       * Handles the rename operation.
       *
       * @param source The source input.
       * @param destination The destination input.
       */
      rename: async (source: string, destination: string): Promise<never> => {
        await fs.writeFile(destination, 'raced');
        throw errorSupport.codedError('EXDEV', `cross device ${source}`);
      },
    },
  });
});

it('reports partial fallback copies as cross-device failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('source');
    await fixture.write('source/a.txt', 'a');
    await fixture.write('source/b.txt', 'b');
    await writeToolSupport.bind(fixture, new MvTool()).rejects({
      destination: 'dest',
      noClobber: true,
      source: 'source',
    }, 'cross-device');
    expect(await fixture.read('source/a.txt')).toBe('a');
  }, {
    runtimeOverrides: {
      /**
       * Handles the rename operation.
       *
       * @param source The source input.
       * @param destination The destination input.
       */
      rename: async (source: string, destination: string): Promise<never> => {
        const target = path.join(destination, 'a.txt');
        await fs.mkdir(destination, { recursive: true });
        await fs.writeFile(target, 'old');
        throw errorSupport.codedError('EXDEV', `cross device ${source}`);
      },
    },
  });
});
