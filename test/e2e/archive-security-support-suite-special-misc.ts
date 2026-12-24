import * as path from 'node:path';
import { NUMBER_1_5, NUMBER_4294967296 } from '../numbers.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { expect } from 'vitest';
import { file } from './archive-security-support-assert.js';
import { HEX_FFFFFFFF } from '../../src/core/numbers-base.js';
import { hexField } from '../../src/tools/cpio.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { run } from './archive-security-support-gate.js';
import type { SuiteFixture } from './archive-security-support-suite-model.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

export const hexFieldCheck = (): void => {
  expect(hexField(ZERO)).toBe('00000000');
  expect(hexField(HEX_FFFFFFFF)).toBe('ffffffff');
  for (const value of [
    -ONE,
    NUMBER_1_5,
    Number.NaN,
    NUMBER_4294967296,
  ]) {
    expect((): string => hexField(value)).toThrow(/out of range/u);
  }
};

const malformedResult = (): ToolResult => {
  const malformed: ToolResult = {
    exitCode: ZERO,
    metadata: {},
    stdout: Buffer.alloc(ZERO),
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
