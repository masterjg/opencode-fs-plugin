import { expect, it } from 'vitest';
import { ByteUnits } from '@/core/support/byte-units.js';
import { lsSupport } from '@support/tools/filesystem/ls-support.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';

const EXECUTABLE_FILE_MODE = 0o755;

it('lists hidden entries with all and almostAll', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('.hidden', 'h');
    await fixture.write('alpha', 'a');
    const tool = new LsTool();
    const plain = await fixture.run(tool, { paths: ['.'] });
    expect(lsSupport.text(plain)).toBe('alpha');
    const almost = lsSupport.text(await fixture.run(tool, { almostAll: true, paths: ['.'] }));
    expect(almost.split('\n')).toContain('.hidden');
    expect(almost.split('\n')).not.toContain('.');
    const all = lsSupport.text(await fixture.run(tool, { all: true, paths: ['.'] }));
    expect(all.split('\n')).toEqual(expect.arrayContaining([
      '.',
      '..',
      '.hidden',
    ]));
  });
});

it('filters names with hide and ignore patterns', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('a.log', 'a');
    await fixture.write('b.txt', 'b');
    await fixture.write('c.md', 'c');
    const tool = new LsTool();
    const hidden = lsSupport.text(await fixture.run(tool, { hide: ['*.log'], paths: ['.'] }));
    expect(hidden).not.toContain('a.log');
    const ignored = lsSupport.text(await fixture.run(tool, { ignore: ['*.txt'], paths: ['.'] }));
    expect(ignored).not.toContain('b.txt');
    const both = lsSupport.text(await fixture.run(tool, {
      hide: ['*.log'],
      ignore: ['*.txt'],
      paths: ['.'],
    }));
    expect(both).toBe('c.md');
    const empties = lsSupport.text(await fixture.run(tool, {
      hide: [],
      ignore: [],
      paths: ['.'],
    }));
    expect(empties).toContain('a.log');
  });
});

it('formats long listings with size, inode, and human columns', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'x'.repeat(ByteUnits.bytesPerKibibyte));
    const tool = new LsTool();
    const long = await fixture.run(tool, {
      long: true,
      numericIds: true,
      paths: ['alpha'],
    });
    expect(lsSupport.text(long)).toContain('1024');
    const human = await fixture.run(tool, {
      human: true,
      long: true,
      numericIds: true,
      paths: ['alpha'],
    });
    expect(lsSupport.text(human)).toContain('1.0K');
    const columns = await fixture.run(tool, {
      inode: true,
      long: true,
      numericIds: true,
      paths: ['alpha'],
      size: true,
    });
    expect(lsSupport.text(columns)).toMatch(/^\d+ \d+ /u);
  });
});

it('formats short listings and all long-mode flag variants', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    const tool = new LsTool();
    expect(lsSupport.text(await fixture.run(tool, { paths: ['alpha'] }))).toBe('alpha');
    expect(lsSupport.text(await fixture.run(tool, { inode: true, paths: ['alpha'] })))
      .toMatch(/^\d+ alpha$/u);
    expect(lsSupport.text(await fixture.run(tool, { paths: ['alpha'], size: true })))
      .toMatch(/^\d+ alpha$/u);
    expect(lsSupport.text(await fixture.run(tool, { numericIds: true, paths: ['alpha'] })))
      .toMatch(/^-/u);
    expect(lsSupport.text(await fixture.run(tool, { noOwner: true, paths: ['alpha'] })))
      .toMatch(/^-/u);
    expect(lsSupport.text(await fixture.run(tool, { noGroup: true, paths: ['alpha'] })))
      .toMatch(/^-/u);
  });
});

it('classifies entries and appends directory slashes', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.write('run', 'r');
    await fixture.chmod('run', EXECUTABLE_FILE_MODE);
    await fixture.mkdir('dir');
    await fixture.link('link', 'alpha');
    const tool = new LsTool();
    const classified = lsSupport.text(await fixture.run(tool, { classify: true, paths: ['.'] }));
    expect(classified.split('\n')).toEqual(expect.arrayContaining([
      'alpha',
      'dir/',
      'link@',
      'run*',
    ]));
    const slashClassified = lsSupport.text(await fixture.run(tool, {
      classify: true,
      paths: ['.'],
      slash: true,
    }));
    expect(slashClassified).toContain('dir/');
    expect(slashClassified).not.toContain('dir//');
    const slash = lsSupport.text(await fixture.run(tool, { paths: ['.'], slash: true }));
    expect(slash.split('\n')).toContain('dir/');
    expect(lsSupport.text(await fixture.run(tool, { paths: ['alpha'], slash: true }))).toBe('alpha');
  });
});

it('prints symlink targets in long listings', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.link('link', 'alpha');
    const result = await fixture.run(new LsTool(), {
      long: true,
      numericIds: true,
      paths: ['link'],
    });
    expect(lsSupport.text(result)).toContain('link -> alpha');
  });
});

it('quotes entry names when requested', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('a b', 'b');
    const tool = new LsTool();
    expect(lsSupport.text(await fixture.run(tool, { paths: ['a b'], quote: true }))).toBe('"a b"');
    expect(lsSupport.text(await fixture.run(tool, { paths: ['a b'] }))).toBe('a b');
  });
});
