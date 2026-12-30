import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fileLoaderSupport as envFileLoaderSupport } from '@support/environment/env/file-loader-support.js';
import { MAX_ENV_FILE_BYTES } from '@/core/environment/env-file/max-env-file-bytes.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const EXCESS_ENV_FILE_BYTES = 1;

const LOAD_CONCURRENCY = 2;

const REPORTED_SOURCE_INDEX = 2;

it('loads regular files and symlink targets', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({
    link,
    loader,
    write,
  }): Promise<void> => {
    const file: string = await write('.env', '\uFEFFalpha=one\r\nbeta=two\r\n');
    expect(await loader.load(file, 'label')).toEqual({
      alpha: 'one',
      beta: 'two',
    });
    const target: string = await write('real.env', 'gamma=three\n');
    const linked: string = await link('link.env', target);
    expect(await loader.load(linked, 'label')).toEqual({ gamma: 'three' });
  });
});

it('reports missing, dangling, loop, directory, and UTF-8 failures', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({
    dir,
    link,
    loader,
    makeDir,
    write,
  }): Promise<void> => {
    await expect(loader.load(path.join(dir, 'missing.env'), 'label'))
      .rejects.toMatchObject({ code: 'not-found' });
    const dangling: string = await link('dangling.env', path.join(dir, 'absent.env'));
    await expect(loader.load(dangling, 'label')).rejects.toMatchObject({ code: 'not-found' });
    const first: string = path.join(dir, 'loop-a');
    const second: string = path.join(dir, 'loop-b');
    await link('loop-a', second);
    await link('loop-b', first);
    await expect(loader.load(first, 'label')).rejects.toMatchObject({ code: 'access' });
    const directory: string = await makeDir('directory');
    await expect(loader.load(directory, 'label')).rejects.toMatchObject({ code: 'not-file' });
    const invalid: string = await write('invalid.env', Buffer.from('413dfffe0a', 'hex'));
    await expect(loader.load(invalid, 'label')).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('reports detailed missing, UTF-8, and open errors', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({
    dir,
    loader,
    openFailingLoader,
    write,
  }): Promise<void> => {
    const missing: string = path.join(dir, 'missing.env');
    await expect(loader.load(missing, 'label')).rejects.toMatchObject({
      message: 'label: env file not found.',
    });
    const invalid: string = await write('invalid.env', Buffer.from('413dfffe0a', 'hex'));
    await expect(loader.load(invalid, 'label')).rejects.toMatchObject({
      message: 'label: env file is not valid UTF-8.',
    });
    const file: string = await write('open.env', 'alpha=one\n');
    await expect(openFailingLoader('ENOENT').load(file, 'label')).rejects.toMatchObject({
      code: 'not-found',
      message: 'label: env file disappeared while opening.',
    });
    await expect(openFailingLoader('EACCES').load(file, 'label')).rejects.toMatchObject({
      code: 'access',
      message: 'label: cannot open env file: open failure',
    });
  });
});

it('enforces size limits and parser error labels', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({ loader, write }): Promise<void> => {
    const over: string = await write(
      'over.env',
      Buffer.alloc(MAX_ENV_FILE_BYTES + EXCESS_ENV_FILE_BYTES, 'a'),
    );
    await expect(loader.load(over, 'label')).rejects.toMatchObject({
      code: 'invalid',
      message: `label: env file exceeds ${String(MAX_ENV_FILE_BYTES)} bytes.`,
    });
    const bad: string = await write('bad.env', 'alpha=one\nBROKEN\n');
    await expect(loader.load(bad, 'custom-label')).rejects.toThrow(
      /custom-label: line 2: expected KEY=VALUE/u,
    );
  });
});

it('merges files in order and handles empty or aborted batches', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({ loader, write }): Promise<void> => {
    const signal: AbortSignal = new AbortController().signal;
    expect(await loader.loadAll(
      [],
      LOAD_CONCURRENCY,
      signal,
    )).toEqual({});
    const first: string = await write('first.env', 'alpha=one\nbeta=first\nkeep=yes\n');
    const second: string = await write('second.env', 'beta=second\ngamma=three\n');
    const merged: Readonly<Record<string, string>> = await loader.loadAll([
      { index: SequenceIndexes.first, path: first },
      { index: SequenceIndexes.next, path: second },
    ], LOAD_CONCURRENCY, signal);
    expect(merged).toEqual({
      alpha: 'one',
      beta: 'second',
      gamma: 'three',
      keep: 'yes',
    });
    await expect(loader.loadAll(
      [{ index: SequenceIndexes.first, path: first }],
      LOAD_CONCURRENCY,
      AbortSignal.abort(),
    )).rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('reports ordered load failures and non-Fs parser failures', async (): Promise<void> => {
  await envFileLoaderSupport.withLoader(async ({
    dir,
    loader,
    parserFailingLoader,
    write,
  }): Promise<void> => {
    const signal: AbortSignal = new AbortController().signal;
    const first: string = path.join(dir, 'first.env');
    const second: string = path.join(dir, 'second.env');
    await expect(loader.loadAll([
      { index: SequenceIndexes.first, path: first },
      { index: SequenceIndexes.next, path: second },
    ], LOAD_CONCURRENCY, signal)).rejects.toThrow(`commandEnvFiles[0] ("${first}"): env file not found.`);
    await expect(loader.loadAll(
      [{ index: REPORTED_SOURCE_INDEX, path: first }],
      LOAD_CONCURRENCY,
      signal,
    ))
      .rejects.toThrow(/^commandEnvFiles\[2\] \(/u);
    const raw: string = await write('raw.env', 'alpha=one\n');
    await expect(parserFailingLoader().loadAll(
      [{ index: SequenceIndexes.first, path: raw }],
      LOAD_CONCURRENCY,
      signal,
    ))
      .rejects.toMatchObject({ code: 'access', message: 'parser failure' });
  });
});
