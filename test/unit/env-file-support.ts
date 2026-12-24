import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  type EnvFileReader,
  type EnvFileSource,
  loadEnvFile,
} from '../../src/core/env-file.js';
import { row, type Row } from './format-row-types.js';
import {
  runtimeCleanups,
  runtimeRoots,
} from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** A named test body, synchronous or asynchronous. */
export type TestRow = Row;

export {
  envMap,
  envText,
  expectInvalidNames,

  parseBad,
  parseOk,
} from './env-file-parser-support.js';
export { row };

/** Creates a tracked temporary directory. */
export const makeDir = async function makeDir(): Promise<string> {
  const dir: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-env-file-'));
  runtimeRoots().push(dir);
  return dir;
};

/** Builds an env-file source descriptor. */
export const source = (file: string, index: number): EnvFileSource => ({ index, path: file });

interface ReadOutcome {
  bytesRead: number;
}

/** Creates a reader that yields at most a fixed number of bytes per call. */
export const fakeReader = (data: DeepReadonly<Buffer>, chunkSize: number = data.length): EnvFileReader => {
  const read = async (
    buffer: DeepReadonly<Buffer>,
    offset: number,
    length: number,
    position: number,
  ): Promise<ReadOutcome> => {
    await Promise.resolve();
    const span: number = Math.min(length, chunkSize);
    const end: number = Math.min(position + span, data.length);
    const chunk: Buffer = data.subarray(position, end);
    chunk.copy(buffer, offset);
    const outcome: ReadOutcome = { bytesRead: chunk.length };
    return outcome;
  };
  const reader: EnvFileReader = { read };
  return reader;
};

/** Writes tracked temporary files and returns their paths in order. */
export const tempFiles = async (
  entries: DeepReadonly<readonly (readonly [
    string,
string | Buffer,
number?,
  ])[]>,
): Promise<string[]> => {
  const dir: string = await makeDir();
  const files: string[] = entries.map(([name]): string => path.join(dir, name));
  await Promise.all(
    entries.map(async ([
      name,
      content,
      mode,
    ]): Promise<void> => await fs.writeFile(
      path.join(dir, name),
      content,
      { mode },
    )),
  );
  return files;
};

/** Writes one tracked temporary file and returns its path. */
export const tempFile = async (
  content: DeepReadonly<string | Buffer>,
  name: string = '.env',
  mode?: number,
): Promise<string> => {
  const dir: string = await makeDir();
  const file: string = path.join(dir, name);
  await fs.writeFile(
    file,
    content,
    mode === NO_VALUE ? {} : { mode },
  );
  return file;
};

/** Creates a symlink fixture and returns its path. */
export const symlinkFixture = async (
  kind: 'target' | 'dangling' | 'loop',
  linkName: string,
  content: string = '',
): Promise<string> => {
  const dir: string = await makeDir();
  const link: string = path.join(dir, linkName);
  if (kind === 'loop') {
    const peer: string = path.join(dir, 'b.env');
    await fs.symlink(peer, link);
    await fs.symlink(link, peer);
    return link;
  }
  const target: string = path.join(dir, kind === 'target' ? 'real.env' : 'absent.env');
  if (kind === 'target') {
    await fs.writeFile(target, content);
  }
  await fs.symlink(target, link);
  return link;
};

/** Creates a socket file and registers its server cleanup. */
export const socketFile = async (): Promise<string> => {
  const file: string = path.join(await makeDir(), 'env.sock');
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
    server.once('error', reject);
    server.listen(file, resolve);
  });
  runtimeCleanups().push(async (): Promise<void> => await new Promise<void>((resolve): void => {
    server.close((): void => resolve());
  }));
  return file;
};

/** Runs an async action and returns the thrown error, if any. */
export const capture = async (action: () => Promise<unknown>): Promise<Error | undefined> => {
  const settled: readonly PromiseSettledResult<unknown>[] = await Promise.allSettled([action()]);
  const first: PromiseSettledResult<unknown> | undefined = settled[mv('magic0')];
  if (first === NO_VALUE || first.status !== 'rejected') {
    return NO_VALUE;
  }
  return errorOf(first.reason);
};

/** Asserts loading a file fails with the given error code. */
export const expectLoadError = async function expectLoadError(file: string, code: string): Promise<void> {
  const settled = await Promise.allSettled([loadEnvFile(file, 'label')]);
  const result = settled[mv('magic0')];
  if (result.status !== 'rejected') {
    throw new Error('expected the load to fail');
  }
  expect(result.reason).toHaveProperty('code', code);
};

/** Asserts that a merge failure names only the first configured file. */
export const expectFirstFileError = (message: string): void => {
  const expected: readonly string[] = ['commandEnvFiles[0] ("', 'first.env'];
  expected.forEach((text: string): void => {
    expect(message).toContain(text);
  });
  const forbidden: string = 'second.env';
  const check: () => void = (): void => {
    expect(message).not.toContain(forbidden);
  };
  check();
};
