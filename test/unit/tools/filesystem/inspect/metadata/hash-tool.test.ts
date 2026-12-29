import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { Stream as HashStream } from '@/tools/filesystem/inspect/hash/stream.js';
import { hashSupport } from '@support/tools/filesystem/hash-support.js';
import { HashTool } from '@/tools/filesystem/inspect/hash-tool.js';

const HELLO_SHA256 = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';
const HELLO_MD5 = '5d41402abc4b2a76b9719d911017c592';
const WORLD_MD5 = '7d793037a0760186574b0282f2f435e7';
const HELLO_SHA1 = 'aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d';
const EMPTY_SHA512 = 'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce'
  + '47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e';

it('exposes hash metadata and hashes a path alias', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    const tool = new HashTool();
    await fixture.write('alpha.txt', 'hello');
    expect(tool.name).toBe('hash');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe('sink');
    const result = await hashSupport.invoke(
      tool,
      fixture,
      { path: 'alpha.txt' },
    );
    expect(hashSupport.text(result)).toBe(`${HELLO_SHA256}  alpha.txt\n`);
    expect(result.metadata).toEqual({ algorithm: 'sha256', files: ['alpha.txt'] });
    expect(result.exitCode).toBe(ExitCodes.success);
  });
});

it('tags md5 checksums from explicit files', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'hello');
    const result = await hashSupport.invoke(new HashTool(), fixture, {
      algorithm: 'md5',
      files: ['alpha.txt'],
      tag: true,
    });
    expect(hashSupport.text(result)).toBe(`MD5 (alpha.txt) = ${HELLO_MD5}\n`);
    expect(result.metadata).toEqual({ algorithm: 'md5', files: ['alpha.txt'] });
  });
});

it('hashes multiple path targets in order', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'hello');
    await fixture.write('bravo.txt', 'world');
    const result = await hashSupport.invoke(new HashTool(), fixture, {
      algorithm: 'md5',
      paths: ['alpha.txt', 'bravo.txt'],
    });
    expect(hashSupport.text(result)).toBe(`${HELLO_MD5}  alpha.txt\n${WORLD_MD5}  bravo.txt\n`);
    expect(result.metadata).toEqual({ algorithm: 'md5', files: ['alpha.txt', 'bravo.txt'] });
  });
});

it('prefers files over a path alias when both are given', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (workspace): Promise<void> => {
    await workspace.write('alpha.txt', 'hello');
    await workspace.write('bravo.txt', 'world');
    const tool = new HashTool();
    const result = await hashSupport.invoke(tool, workspace, {
      files: ['alpha.txt'],
      path: 'bravo.txt',
    });
    expect(hashSupport.text(result)).toBe(`${HELLO_SHA256}  alpha.txt\n`);
    expect(result.metadata).toEqual({ algorithm: 'sha256', files: ['alpha.txt'] });
  });
});

it('hashes standard input chunks with sha1', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    const result = await hashSupport.invoke(new HashTool(), fixture, { algorithm: 'sha1' }, {
      stdin: chunkStream([Buffer.from('he'), Buffer.from('llo')]),
    });
    expect(hashSupport.text(result)).toBe(`${HELLO_SHA1}  -\n`);
    expect(result.metadata).toEqual({ algorithm: 'sha1', stdin: true });
    expect(result.exitCode).toBe(ExitCodes.success);
  });
});

it('hashes empty files with sha512', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    await fixture.write('empty.txt', '');
    const result = await hashSupport.invoke(new HashTool(), fixture, {
      algorithm: 'sha512',
      path: 'empty.txt',
    });
    expect(hashSupport.text(result)).toBe(`${EMPTY_SHA512}  empty.txt\n`);
  });
});

it('hashes an empty async stream directly', async (): Promise<void> => {
  const digest: string = await new HashStream().digest('sha512', chunkStream<Buffer>([]));
  expect(digest).toBe(EMPTY_SHA512);
});

it('rejects requests without files or stdin', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    const tool = new HashTool();
    await expect(hashSupport.invoke(
      tool,
      fixture,
      {},
    )).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(hashSupport.invoke(
      tool,
      fixture,
      { files: [] },
    )).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(hashSupport.invoke(
      tool,
      fixture,
      { paths: [] },
    )).rejects.toMatchObject({
      code: 'invalid',
    });
  });
});

it('maps directory read failures to not-file', async (): Promise<void> => {
  await hashSupport.withHashFixture(async (fixture): Promise<void> => {
    await fixture.write('dir/file.txt', 'hello');
    await expect(hashSupport.invoke(
      new HashTool(),
      fixture,
      { path: 'dir' },
    )).rejects.toMatchObject({
      code: 'not-file',
    });
  });
});
