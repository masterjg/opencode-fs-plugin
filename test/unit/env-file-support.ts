import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  type EnvFileReader,
  type EnvFileSource,
  loadEnvFile,
  parseEnvFile,
} from '../../src/core/env-file.js';
import { expect, it } from 'vitest';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** A successful parse case: input text and its expected map. */
type OkCase = readonly [input: string, expected: Record<string, string>];

/** A failing parse case: input text, message pattern, and optional hidden text. */
type BadCase = readonly [
  input: string,
  pattern: RegExp,
  hidden?: string,
];

/** Parser assertions for one test case. */
interface ParserExpectation {
  errors?: readonly BadCase[];
  maps?: readonly OkCase[];
}

/** A named test body, synchronous or asynchronous. */
export type TestRow = readonly [name: string, run: () => void | Promise<void>];

/** Creates a tracked temporary directory. */
export const makeDir = async function makeDir(): Promise<string> {
  const dir: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-env-file-'));
  runtimeRoots().push(dir);
  return dir;
};

/** Builds an env-file source descriptor. */
export const source = (file: string, index: number): EnvFileSource => ({ index, path: file });

/** Creates a reader that yields at most a fixed number of bytes per call. */
export const fakeReader = (data: DeepReadonly<Buffer>, chunkSize: number = data.length): EnvFileReader => ({
  async read(
    buffer: DeepReadonly<Buffer>,
    offset: number,
    length: number,
    position: number,
  ): Promise<{ bytesRead: number }> {
    await Promise.resolve();
    const end: number = Math.min(position + Math.min(length, chunkSize), data.length);
    const chunk: Buffer = data.subarray(position, end);
    chunk.copy(buffer, offset);
    return { bytesRead: chunk.length };
  },
});

/** Runs an action and returns the message of the error it throws. */
const messageOf = (action: () => unknown): string => {
  try {
    action();
  } catch (error: unknown) {
    return errorOf(error).message;
  }
  throw new Error('expected the action to throw');
};

/** Asserts the parser results described by one table row. */
export const expectParser = (expectation: DeepReadonly<ParserExpectation>): void => {
  for (const [input, expected] of expectation.maps ?? []) {
    expect(parseEnvFile(input, 'test.env')).toEqual(expected);
  }
  for (const [
    input,
    pattern,
    hidden,
  ] of expectation.errors ?? []) {
    const message: string = messageOf((): Record<string, string> => parseEnvFile(input, 'test.env'));
    expect(message).toMatch(pattern);
    if (hidden !== NO_VALUE) {
      expect(message).not.toContain(hidden);
    }
  }
};

/** Asserts that each line is rejected as an invalid name without echoing it. */
export const expectInvalidNames = (lines: readonly string[]): void => {
  for (const line of lines) {
    const message: string = messageOf((): Record<string, string> => parseEnvFile(line, 'test.env'));
    expect(message).toMatch(/line 1: invalid environment variable name\./u);
    expect(message).not.toContain('BAD');
    expect(message).not.toContain('1BAD');
  }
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
    entries.map(
      async ([
        name,
        content,
        mode,
      ]): Promise<void> => await fs.writeFile(
        path.join(dir, name),
        content,
        { mode },
      ),
    ),
  );
  return files;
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
  } else {
    const target: string = path.join(dir, kind === 'target' ? 'real.env' : 'absent.env');
    if (kind === 'target') {
      await fs.writeFile(target, content);
    }
    await fs.symlink(target, link);
  }
  return link;
};

/** Creates a socket file and registers its server cleanup. */
export const socketFile = async (): Promise<string> => {
  const dir: string = await makeDir();
  const file: string = path.join(dir, 'env.sock');
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
    server.once('error', reject);
    server.listen(file, resolve);
  });
  const closeServer = async function closeServer(): Promise<void> {
    await new Promise<void>((resolve: () => void): void => {
      server.close((): void => resolve());
    });
  };
  runtimeCleanups().push(closeServer);
  return file;
};

/** Asserts loading a file fails with the given error code. */
export const expectLoadError = async (file: string, code: string): Promise<void> => {
  await expect(loadEnvFile(file, 'label')).rejects.toMatchObject({ code });
};

/** Runs an async action and returns the thrown error, if any. */
export const capture = async (action: () => Promise<unknown>): Promise<Error | undefined> => {
  try {
    await action();
  } catch (error: unknown) {
    return errorOf(error);
  }
  return NO_VALUE;
};

/** Asserts that a merge failure names only the first configured file. */
export const expectFirstFileError = (message: string): void => {
  expect(message).toContain('commandEnvFiles[0] ("');
  expect(message).toContain('first.env');
  expect(message).not.toContain('second.env');
};

/** Registers named test rows in the current suite. */
export const register = (rows: readonly TestRow[]): void => {
  for (const [name, run] of rows) {
    it(name, run);
  }
};
