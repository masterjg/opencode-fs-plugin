import * as path from 'node:path';
import { expect } from 'vitest';
import { file } from './archive-security-support-assert.js';
import { hexField } from '../../src/tools/cpio.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { run } from './archive-security-support-gate.js';
import type { SuiteFixture } from './archive-security-support-suite-model.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

export const hexFieldCheck = (): void => {
  expect(hexField(mv('magic0'))).toBe('00000000');
  expect(hexField(mv('magic0xffffffff'))).toBe('ffffffff');
  for (const value of [
    -mv('magic1'),
    mv('magic1p5'),
    Number.NaN,
    mv('magic0x100000000'),
  ]) {
    expect((): string => hexField(value)).toThrow(/out of range/u);
  }
};

const malformedResult = (): ToolResult => {
  const malformed: ToolResult = {
    exitCode: mv('magic0'),
    metadata: {},
    stdout: Buffer.alloc(mv('magic0')),
  };
  Object.defineProperty(
    malformed,
    'stdout',
    { value: NO_VALUE },
  );
  return malformed;
};

export const malformedPipe: (fixture: SuiteFixture) => Promise<void> = async fixture => {
  const mutable: { run: typeof teeTool.run } = teeTool;
  const original: typeof teeTool.run = mutable.run;
  const malformed: ToolResult = malformedResult();
  mutable.run = async (): Promise<ToolResult> => {
    await Promise.resolve();
    return malformed;
  };
  const pipeInput: Readonly<Record<string, unknown>> = {
    input: 'y\n',
    output: 'empty-out',
    stages: [{ args: { content: 'x' }, tool: 'tee' }],
  };
  try {
    const outcome = await run(fixture.sb, [pipeTool, pipeInput]);
    expect(outcome.result?.stdout.toString()).toBe('');
    await file(path.join(fixture.root, 'empty-out'), '');
  } finally {
    mutable.run = original;
  }
};
