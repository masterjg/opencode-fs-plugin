import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { toolSupport as archiveToolSupport } from '@support/tools/archive/tool-support.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { CpioTool } from '@/tools/archive/cpio-tool.js';

const ARCHIVE_MEMBER_COUNT = 4;
const TRAILING_DATA_BYTE = 1;

it('creates and lists cpio trees', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await archiveToolSupport.seedInputs(fixture, false);
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    const input = archiveToolSupport.createInput('out.cpio', {
      paths: ['a.txt', 'dir'],
      verbose: true,
    });
    const created = await cpio.invoke(input);
    expect(fixture.text(created)).toContain('a.txt');
    expect(created.metadata).toMatchObject({ archive: 'out.cpio', members: ARCHIVE_MEMBER_COUNT });
    const listed = await cpio.invoke(archiveToolSupport.listInput('out.cpio'));
    expect(fixture.text(listed)).toContain('dir/sub.txt');
  });
});

it('filters cpio list members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    await archiveToolSupport.seedInputs(fixture, false);
    await cpio.invoke(archiveToolSupport.createInput('out.cpio', { paths: ['a.txt', 'dir'] }));
    const filtered = await cpio.invoke(archiveToolSupport.listInput('out.cpio', { members: ['a.txt'] }));
    expect(fixture.text(filtered)).toBe('a.txt\n');
    expect(filtered.metadata).toMatchObject({
      archive: 'out.cpio',
      members: CollectionSizes.single,
    });
    const none = await cpio.invoke(archiveToolSupport.listInput('out.cpio', { members: ['missing'] }));
    expect(fixture.text(none)).toBe('\n');
  });
});

it('extracts cpio trees with links', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const archiveInput = archiveToolSupport.createInput('out.cpio', { paths: ['a.txt', 'dir'] });
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    await archiveToolSupport.seedInputs(fixture, false);
    await cpio.invoke(archiveInput);
    await cpio.invoke(archiveToolSupport.extractInput('out.cpio', 'out'));
    expect(await fixture.read('out/a.txt')).toBe('alpha\n');
    expect(await fixture.read('out/dir/sub.txt')).toBe('beta\n');
    expect(await fixture.readlink('out/dir/link')).toBe('sub.txt');
  });
});

it('extracts selected verbose cpio members', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha\n');
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    await cpio.invoke(archiveToolSupport.createInput('one.cpio', { paths: ['a.txt'] }));
    const selected = await cpio.invoke({
      archive: 'one.cpio',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
      verbose: true,
    });
    expect(fixture.text(selected)).toBe('a.txt\n');
    expect(selected.metadata).toMatchObject({ extracted: CollectionSizes.single });
    expect(await fixture.read('one/a.txt')).toBe('alpha\n');
  });
});

it('creates cpio archives relative to a base directory', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('base/inner.txt', 'inner\n');
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    const based = await cpio.invoke({
      archive: 'base.cpio',
      directory: 'base',
      mode: 'create',
      paths: ['inner.txt'],
    });
    expect(based.metadata).toMatchObject({ archive: 'base.cpio', members: CollectionSizes.single });
  });
});

it('resolves relative cpio sources inside the base directory', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/inner.txt', 'inner\n');
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    const created = await cpio.invoke({
      archive: 'relative.cpio',
      directory: 'tree',
      mode: 'create',
      paths: ['inner.txt'],
      verbose: true,
    });
    expect(fixture.text(created)).toBe('inner.txt\n');
    const listed = await cpio.invoke(archiveToolSupport.listInput('relative.cpio'));
    expect(fixture.text(listed)).toContain('inner.txt');
  });
});

it('creates cpio archives from inline input', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    const stream = await cpio.invoke(archiveToolSupport.createInput('stream.cpio', {
      input: 'hello',
      member: 'hello.txt',
      verbose: true,
    }));
    expect(fixture.text(stream)).toBe('hello.txt\n');
    const listed = await cpio.invoke(archiveToolSupport.listInput('stream.cpio'));
    expect(fixture.text(listed)).toBe('hello.txt\n');
    const defaulted = await cpio.invoke(archiveToolSupport.createInput('default.cpio', {
      input: 'stdin',
      paths: [],
    }));
    expect(defaulted.metadata).toMatchObject({
      archive: 'default.cpio',
      members: CollectionSizes.single,
    });
  });
});

it('rejects invalid cpio create requests', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    await cpio.rejects(
      archiveToolSupport.createInput('bad.cpio', { input: 'x', member: '../evil' }),
      'archive',
    );
    await cpio.rejects(archiveToolSupport.createInput('bad.cpio'), 'invalid');
  });
});

it('reports missing, corrupt, and trailing cpio data', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const cpio = archiveToolSupport.bind(fixture, new CpioTool());
    await cpio.rejects(archiveToolSupport.listInput('missing.cpio'), 'not-found');
    await fixture.write('garbage.cpio', 'garbage');
    await cpio.rejects(archiveToolSupport.listInput('garbage.cpio'), 'archive');
    const stream = await cpio.invoke(archiveToolSupport.createInput('stream.cpio', { input: 'hello' }));
    expect(fixture.text(stream)).toBe('');
    const bytes = await fixture.readBytes('stream.cpio');
    await fixture.runtime.fs.writeFile(
      path.join(fixture.root, 'trail.cpio'),
      Buffer.concat([bytes, Buffer.from([TRAILING_DATA_BYTE])]),
    );
    await cpio.rejects(archiveToolSupport.listInput('trail.cpio'), 'archive');
  });
});
