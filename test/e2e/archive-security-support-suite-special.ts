import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { createInput, extractInput } from './archive-security-support-ops.js';
import {
  failingStream,
  streamOutput,
} from './archive-security-support-encode.js';
import {
  failingWriter,
  partialWriter,
  stuckWriter,
  writeHandleProxy,
} from './archive-security-support-handle.js';
import {
  type GatedRun,
  runGated,
} from '../gated.js';
import { writeFully, writeOutput } from '../../src/core/safe-output.js';
import type { Body } from './archive-security-support-model.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { fileAt } from './archive-security-support-assert.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { run } from './archive-security-support-gate.js';
import type { SuiteFixture } from './archive-security-support-suite-model.js';
import { tarTool } from '../../src/tools/tar.js';

const cpioOffset = (fieldIndex: number): number => {
  const product: number = fieldIndex * mv('magic8');
  return mv('magic6') + product;
};

const bigSize = (): number => {
  const base: number = mv('magic16') * mv('magic1024') * mv('magic1024');
  return base + mv('magic1');
};

export const bigCreate: Body = async fixture => {
  const size: number = bigSize();
  const data: Buffer = Buffer.alloc(size, mv('magic0x61'));
  data[mv('magic0')] = mv('magic0x53');
  data[size - mv('magic1')] = mv('magic0x45');
  await fs.writeFile(path.join(fixture.root, 'big'), data);
  await run(fixture.sb, [cpioTool, createInput('big.cpio', ['big'])]);
  const header: Buffer = (await fs.readFile(path.join(fixture.root, 'big.cpio')))
    .subarray(mv('magic0'), mv('magic110'));
  expect(header.subarray(cpioOffset(mv('magic6')), cpioOffset(mv('magic7'))).toString('ascii')).toBe(
    size.toString(mv('magic16')).padStart(mv('magic8'), '0'),
  );
};

export const bigRoundTrip = async (fixture: SuiteFixture): Promise<void> => {
  const size: number = bigSize();
  await run(fixture.sb, [cpioTool, extractInput('big.cpio', 'out')]);
  const restored: Buffer = await fs.readFile(path.join(fixture.root, 'out/big'));
  expect(restored.length).toBe(size);
  expect(restored[mv('magic0')]).toBe(mv('magic0x53'));
  expect(restored[size - mv('magic1')]).toBe(mv('magic0x45'));
};

export const partialWrites: (fixture: SuiteFixture, retries?: number) => Promise<void> = async fixture => {
  const partial = partialWriter();
  const proxied = await writeHandleProxy(fixture.root, partial.write);
  try {
    await writeFully(
      proxied.handle,
      Buffer.from('abcdef'),
      mv('magic0'),
    );
  } finally {
    await proxied.close();
  }
  expect(partial.target.toString('utf8')).toBe('abcdef');
  const stuck = await writeHandleProxy(fixture.root, stuckWriter);
  const failing = await writeHandleProxy(fixture.root, failingWriter);
  await eachSequential([stuck, failing], async (entry): Promise<void> => {
    try {
      await expect(writeFully(
        entry.handle,
        Buffer.from('x'),
        mv('magic0'),
      )).rejects.toMatchObject({ code: 'io' });
    } finally {
      await entry.close();
    }
  });
};

type AbortBody = (fixture: SuiteFixture, limit?: number) => Promise<void>;

export const midListAbort: AbortBody = async fixture => {
  let checks: number = mv('magic0');
  const midAbort = function midAbort(): boolean {
    checks += mv('magic1');
    return checks > mv('magic1');
  };
  const controller: AbortController = new AbortController();
  Object.defineProperty(
    controller.signal,
    'aborted',
    { configurable: true, get: midAbort },
  );
  const outcome: GatedRun = await runGated(
    tarTool,
    { archive: 'list.tar', mode: 'list' },
    fixture.sb,
    NO_VALUE,
    { signal: controller.signal },
  );
  expect(outcome.error).toMatchObject({ code: 'interrupted' });
};

type StreamBody = (fixture: SuiteFixture, options?: Readonly<Record<string, string>>) => Promise<void>;

export const streamCheck: StreamBody = async fixture => {
  const target: string = path.join(fixture.root, 'streamed');
  await writeOutput(target, streamOutput());
  const content: string = 'ab';
  const name: string = 'streamed';
  await fileAt({
    content,
    name,
    root: fixture.root,
  });
  await expect(
    writeOutput(path.join(fixture.root, 'failed'), failingStream(true)),
  ).rejects.toMatchObject({ code: 'io' });
};
