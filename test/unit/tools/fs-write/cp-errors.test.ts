import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CpTool } from '@/tools/cp-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

it('rejects missing sources and directories without recursive', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    await expect(writeFixtureSupport.invoke(
      new CpTool(),
      fixture,
      { destination: 'out' },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'out',
      source: 'tree',
    })).rejects.toMatchObject({ code: 'not-file' });
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'out',
      source: 'missing.txt',
    })).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('rejects multiple sources without a directory destination', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.mkdir('tree');
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'missing-dir',
      recursive: true,
      sources: ['alpha.txt', 'tree'],
    })).rejects.toMatchObject({ code: 'not-directory' });
  });
});

it('rejects self copies and directory copies into themselves', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.mkdir('tree');
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'alpha.txt',
      source: 'alpha.txt',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'tree/inside',
      recursive: true,
      source: 'tree',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects hard-linked same-inode destinations and referent targets', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('hard-source.txt', 'hard');
    await fixture.runtime.fs.link(
      path.join(fixture.root, 'hard-source.txt'),
      path.join(fixture.root, 'hard-dest.txt'),
    );
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      destination: 'hard-dest.txt',
      source: 'hard-source.txt',
    })).rejects.toMatchObject({ code: 'invalid' });
    await fixture.write('referent.txt', 'referent');
    await fixture.link('sym', 'referent.txt');
    await expect(writeFixtureSupport.invoke(new CpTool(), fixture, {
      dereference: false,
      destination: 'referent.txt',
      recursive: true,
      source: 'sym',
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});
