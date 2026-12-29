import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';
import type { MaterializedEntry } from '@/core/archive/extraction/materialized-entry.js';
import {
  ApplyingArchiveFileWriter as ModeApplyingArchiveFileWriter,
} from '@/core/archive/mode/applying-archive-file-writer.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';

const MODE_MASK = 0o1000;
const EIGHT = 8;
const OCTAL_755 = 0o755;
const OCTAL_644 = 0o644;
const TARGET_MODE = 0o120000;

const target = (root: string, name: string): ResolvedTarget => ({
  full: path.join(root, name),
  outside: false,
  realAncestor: root,
  requested: name,
});

it('writes plain and mode-aware archive output files', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const writer = new SafeArchiveOutputWriter();
    const plain = path.join(fixture.root, 'plain.bin');
    await writer.write(
      fixture.ctx,
      plain,
      Buffer.from('plain'),
    );
    expect(await fixture.runtime.fs.readFile(plain, 'utf8')).toBe('plain');
    const modePath = path.join(fixture.root, 'mode.bin');
    await writer.writeWithMode(
      fixture.ctx,
      modePath,
      Buffer.from('mode'),
      OCTAL_755,
    );
    const stats = await fixture.runtime.fs.stat(modePath);
    const codec = new PosixFileModeCodec(fixture.runtime);
    expect((stats.mode % MODE_MASK).toString(EIGHT)).toBe(
      codec.safeMode(OCTAL_755).toString(EIGHT),
    );
  });
});

it('reports aborted and missing archive output paths', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const plain = path.join(fixture.root, 'aborted.bin');
    const writer = new SafeArchiveOutputWriter();
    const abortedCtx = runContextSupport.aborted(fixture);
    await expect(writer.write(
      abortedCtx,
      plain,
      Buffer.from('x'),
    ))
      .rejects.toMatchObject({ code: 'interrupted' });
    const missing = path.join(
      fixture.root,
      'missing',
      'out.bin',
    );
    await expect(writer.write(
      fixture.ctx,
      missing,
      Buffer.from('x'),
    ))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('writes nested archive files with explicit modes', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const fileWriter = new ModeApplyingArchiveFileWriter();
    const leaf = path.join(
      fixture.root,
      'nested',
      'leaf.txt',
    );
    await fileWriter.write(
      fixture.ctx,
      leaf,
      Buffer.from('leaf'),
      OCTAL_644,
    );
    expect(await fixture.read('nested/leaf.txt')).toBe('leaf');
  });
});

it('materializes archive directories', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const materializer = new FileSystemArchiveMaterializer();
    const directory: MaterializedEntry = {
      kind: 'directory',
      mode: OCTAL_755,
      target: target(fixture.root, 'made'),
    };
    await materializer.materialize(fixture.ctx, directory);
    expect(await fixture.exists('made')).toBe(true);
  });
});

it('materializes archive symlinks and rejects empty link targets', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const materializer = new FileSystemArchiveMaterializer();
    const symlink: MaterializedEntry = {
      kind: 'symlink',
      linkname: 'made',
      mode: TARGET_MODE,
      target: target(fixture.root, 'sym'),
    };
    await materializer.materialize(fixture.ctx, symlink);
    expect(await fixture.readlink('sym')).toBe('made');
    const emptyLink: MaterializedEntry = {
      kind: 'symlink',
      mode: TARGET_MODE,
      target: target(fixture.root, 'bad-link'),
    };
    await expect(materializer.materialize(fixture.ctx, emptyLink))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('materializes archive file payloads and empty files', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const materializer = new FileSystemArchiveMaterializer();
    await materializer.materialize(fixture.ctx, {
      data: Buffer.from('payload'),
      kind: 'file',
      mode: OCTAL_644,
      target: target(fixture.root, 'payload.txt'),
    });
    expect(await fixture.read('payload.txt')).toBe('payload');
    await materializer.materialize(fixture.ctx, {
      kind: 'file',
      mode: OCTAL_644,
      target: target(fixture.root, 'empty.txt'),
    });
    expect(await fixture.read('empty.txt')).toBe('');
  });
});
