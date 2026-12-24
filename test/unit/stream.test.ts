import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  asBufferChunk,
  collect,
  inputStream,
  lines,
  readFiles,
  writeAll,
} from '../../src/core/stream.js';
import { bufferStream, makeRoot } from '../helpers.js';
import { defineSuite, row } from './format-row-types.js';
import {
  ONE,
  THREE,
  ZERO,
} from '../../src/core/numbers.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeRoots } from '../setup-runtime.js';

const tempRoot = async (): Promise<string> => {
  const root: string = await makeRoot();
  runtimeRoots().push(root);
  return root;
};

defineSuite('stream helpers', [
  row('reads files and stdin', async (): Promise<void> => {
    const file: string = path.join(await tempRoot(), 'a');
    await fs.writeFile(file, 'hello');
    expect((await collect(readFiles([file]))).toString()).toBe('hello');
    expect((await collect(inputStream([file], NO_VALUE))).toString()).toBe('hello');
    expect((await collect(inputStream([], bufferStream('stdin')))).toString()).toBe('stdin');
    await expect(collect(inputStream([], NO_VALUE))).rejects.toBeInstanceOf(FsError);
  }),
  row('reports file read errors', async (): Promise<void> => {
    const root: string = await tempRoot();
    await expect(collect(readFiles([path.join(root, 'missing')]))).rejects.toBeInstanceOf(FsError);
  }),
  row('collects with a byte limit', async (): Promise<void> => {
    expect((await collect(bufferStream('abcdef'), THREE)).toString()).toBe('abc');
    expect((await collect(bufferStream(''))).length).toBe(ZERO);
  }),
  row('normalizes string chunks and rejects other chunks', (): void => {
    expect(asBufferChunk('hi').toString()).toBe('hi');
    expect((): Buffer => asBufferChunk(ONE)).toThrow(FsError);
  }),
  row('splits lines and preserves missing trailing newlines', async (): Promise<void> => {
    const output: { newline: boolean; text: string }[] = [];
    for await (const line of lines(bufferStream('a\nb'))) {
      output.push(line);
    }
    expect(output).toEqual([{ newline: true, text: 'a' }, { newline: false, text: 'b' }]);
  }),
  row('writes buffers and appends', async (): Promise<void> => {
    const file: string = path.join(await tempRoot(), 'a');
    await writeAll(file, Buffer.from('one', 'utf8'));
    await writeAll(
      file,
      Buffer.from('two', 'utf8'),
      true,
    );
    expect(await fs.readFile(file, 'utf8')).toBe('onetwo');
    await writeAll(file, bufferStream('three'));
    expect(await fs.readFile(file, 'utf8')).toBe('three');
  }),
  row('reports write errors', async (): Promise<void> => {
    const root: string = await tempRoot();
    await expect(writeAll(root, Buffer.from('x', 'utf8'))).rejects.toBeInstanceOf(FsError);
  }),
]);
