import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { chunkStream } from '@support/chunk-stream.js';
import { GunzipTool } from '@/tools/archive/gunzip-tool.js';
import { GzipTool } from '@/tools/archive/gzip-tool.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';

const STORE_COMPRESSION_LEVEL = 0;

const NO_OUTPUT_BYTES = 0;

it('compresses files with keep and force', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    const compressed = await fixture.invoke(new GzipTool(), {
      keep: true,
      paths: ['a.txt'],
    });
    expect(compressed.metadata).toMatchObject({ files: ['a.txt'] });
    expect(await fixture.exists('a.txt')).toBe(true);
    expect(await fixture.exists('a.txt.gz')).toBe(true);
    await expect(fixture.invoke(new GzipTool(), { paths: ['a.txt'] }))
      .rejects.toMatchObject({ code: 'exists' });
    await fixture.invoke(new GzipTool(), {
      force: true,
      paths: ['a.txt'],
    });
    expect(await fixture.exists('a.txt')).toBe(false);
  });
});

it('prints compressed bytes to stdout at level zero', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('b.txt', 'beta\n');
    const stdout = await fixture.invoke(new GzipTool(), {
      level: STORE_COMPRESSION_LEVEL,
      paths: ['b.txt'],
      stdout: true,
    });
    expect(stdout.metadata).toMatchObject({ files: ['b.txt'] });
    expect(stdout.stdout.length > NO_OUTPUT_BYTES).toBe(true);
    expect(await fixture.exists('b.txt')).toBe(true);
  });
});

it('decompresses files and resolves existing output conflicts', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    await fixture.invoke(new GzipTool(), { paths: ['a.txt'] });
    await fixture.invoke(new GunzipTool(), { paths: ['a.txt.gz'] });
    expect(await fixture.read('a.txt')).toBe('alpha\n');
    expect(await fixture.exists('a.txt.gz')).toBe(false);
    await fixture.invoke(new GzipTool(), { paths: ['a.txt'] });
    await fixture.invoke(new GunzipTool(), { keep: true, paths: ['a.txt.gz'] });
    expect(await fixture.exists('a.txt.gz')).toBe(true);
    await expect(fixture.invoke(new GunzipTool(), { paths: ['a.txt.gz'] }))
      .rejects.toMatchObject({ code: 'exists' });
    await fixture.invoke(new GunzipTool(), { force: true, paths: ['a.txt.gz'] });
    expect(await fixture.exists('a.txt.gz')).toBe(false);
  });
});

it('decompresses with a custom suffix', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('b.txt', 'beta\n');
    await fixture.invoke(new GzipTool(), { paths: ['b.txt'] });
    await fixture.runtime.fs.rename(
      `${fixture.root}/b.txt.gz`,
      `${fixture.root}/b.txt.data`,
    );
    await fixture.invoke(new GunzipTool(), {
      paths: ['b.txt.data'],
      suffix: '.data',
    });
    expect(await fixture.read('b.txt')).toBe('beta\n');
  });
});

it('reports invalid suffixes and corrupt gzip data', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('c.data', 'raw');
    await expect(fixture.invoke(new GunzipTool(), { paths: ['c.data'] }))
      .rejects.toMatchObject({ code: 'invalid' });
    await fixture.write('bad.gz', 'not gzip');
    await expect(fixture.invoke(new GunzipTool(), { paths: ['bad.gz'] }))
      .rejects.toMatchObject({ code: 'io' });
  });
});

it('transforms stdin and rejects missing inputs', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const compressed = await fixture.invoke(new GzipTool(), {}, {
      stdin: chunkStream([Buffer.from('hello')]),
    });
    const decompressed = await fixture.invoke(new GunzipTool(), {}, {
      stdin: chunkStream([compressed.stdout]),
    });
    expect(decompressed.stdout.toString()).toBe('hello');
    expect(decompressed.metadata).toMatchObject({ stdin: true });
    await expect(fixture.invoke(new GzipTool(), {})).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.invoke(new GunzipTool(), {}))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('ignores unlink failures after compressing', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('keep.txt', 'x');
    const runtime = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      /**
       * Handles the unlink operation.
       */
      unlink: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('unlink failed');
      },
    });
    const ctx = runContextSupport.create({
      runtime,
      sandbox: fixture.sandbox,
    });
    const result = await new GzipTool().run(
      ctx,
      { paths: ['keep.txt'] },
      {},
    );
    expect(result.metadata).toMatchObject({ files: ['keep.txt'] });
    expect(await fixture.exists('keep.txt.gz')).toBe(true);
  });
});
