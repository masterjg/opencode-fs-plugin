import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { cpioTool, hexField } from '../../src/tools/cpio.js';
import {
  magic0,
  magic0o120777,
  magic0x100000000,
  magic0xffffffff,
  magic1,
  magic1p5,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

/** Tests refusing an archive symlink entry over an existing destination. */
export const symlinkExistsTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'symlink.cpio',
    support.encodeCpio([
      {
        mode: magic0o120777,
        name: 'link',
        target: 'target',
      },
    ]),
  );
  await fs.mkdir(path.join(root, 'out'));
  await fs.writeFile(path.join(root, 'out/link'), 'keep');
  await support.run(
    cpioTool,
    {
      archive: 'symlink.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
    'archive',
  );
  await support.file(path.join(root, 'out/link'), 'keep');
  await support.link(path.join(root, 'out/link'), false);
};

/** Tests cpio hex field boundaries. */
export const hexFieldTest = async (): Promise<void> => {
  await Promise.resolve();
  expect(hexField(magic0)).toBe('00000000');
  expect(hexField(magic0xffffffff)).toBe('ffffffff');
  for (const value of [
    -magic1,
    magic1p5,
    Number.NaN,
    magic0x100000000,
  ]) {
    expect((): string => hexField(value)).toThrow(/out of range/u);
  }
};

const makeMalformedResult = (): ToolResult => {
  const malformed: ToolResult = {
    exitCode: magic0,
    metadata: {},
    stdout: Buffer.alloc(magic0),
  };
  Object.defineProperty(
    malformed,
    'stdout',
    { value: NO_VALUE },
  );
  return malformed;
};

/** Tests preserving empty pipe output for a non-Buffer stage result. */
export const malformedPipeTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const mutable: { run: typeof teeTool.run } = teeTool;
  const original: typeof teeTool.run = mutable.run;
  const malformed: ToolResult = makeMalformedResult();
  mutable.run = async (): Promise<ToolResult> => {
    await Promise.resolve();
    return malformed;
  };
  try {
    const run = await support.run(
      pipeTool,
      {
        input: 'y\n',
        output: 'empty-out',
        stages: [{ args: { content: 'x' }, tool: 'tee' }],
      },
      sb,
    );
    expect(run.result?.stdout.toString()).toBe('');
    await support.file(path.join(root, 'empty-out'), '');
  } finally {
    mutable.run = original;
  }
};
